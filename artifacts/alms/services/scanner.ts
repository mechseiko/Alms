import { Platform } from 'react-native';
import * as Crypto from 'expo-crypto';
import * as FileSystem from 'expo-file-system/legacy';
import type { DonationRecord, MediaType, WhatsAppSource } from '@/types/alms';
import {
  deleteUnsavedOlderThan,
  insertDonation,
  isFileSeen,
  markFileSeen,
} from '@/services/database';
import {
  isOnDeviceOcrAvailable,
  recognizeImageText,
  recognizeVideoText,
} from '@/services/ocr';
import type { OcrResult } from '@/services/ocr';
import {
  DONATION_KEYWORDS,
  NIGERIAN_BANKS,
  parseDonationText,
} from '@/services/parser';
import { simplifyAiError, verifyDonationWithAi } from '@/services/ai';

const WHATSAPP_STATUSES_SUBPATH =
  'Android/media/com.whatsapp/WhatsApp/Media/.Statuses';
const WHATSAPP_BUSINESS_STATUSES_SUBPATH =
  'Android/media/com.whatsapp.w4b/WhatsApp Business/Media/.Statuses';
const WHATSAPP_MEDIA_FALLBACK =
  'Android/media/com.whatsapp/WhatsApp/Media';
const WHATSAPP_BUSINESS_MEDIA_FALLBACK =
  'Android/media/com.whatsapp.w4b/WhatsApp Business/Media';

const SUPPORTED_IMAGE_EXT = ['.jpg', '.jpeg', '.png'];
const SUPPORTED_VIDEO_EXT = ['.mp4'];
const THREE_DAYS_MS = 3 * 24 * 60 * 60 * 1000;
// One scan only handles a slice of the backlog so it always finishes; the rest
// is picked up by the next scan instead of leaving a spinner running forever.
const MAX_FILES_PER_SCAN = 30;
const FILE_TIMEOUT_MS = 15_000;
const AI_TIMEOUT_MS = 40_000;

export interface AiScanOptions {
  apiKey: string;
}

export interface FolderPermissionResult {
  granted: boolean;
  directoryUri: string | null;
  reason?: string;
}

export interface ScanSummary {
  filesFound: number;
  scannedFiles: number;
  newDonations: number;
  ocrAvailable: boolean;
  message: string;
}

function getInitialSafUri(source: WhatsAppSource, useFallback = false): string | undefined {
  if (Platform.OS !== 'android') return undefined;
  const { StorageAccessFramework } = FileSystem;
  if (!StorageAccessFramework?.getUriForDirectoryInRoot) return undefined;

  const path =
    source === 'whatsapp_business'
      ? useFallback
        ? WHATSAPP_BUSINESS_MEDIA_FALLBACK
        : WHATSAPP_BUSINESS_STATUSES_SUBPATH
      : useFallback
        ? WHATSAPP_MEDIA_FALLBACK
        : WHATSAPP_STATUSES_SUBPATH;

  try {
    return StorageAccessFramework.getUriForDirectoryInRoot(path);
  } catch {
    return undefined;
  }
}

export async function requestStatusFolderPermission(
  source: WhatsAppSource,
  useFallback = false
): Promise<FolderPermissionResult> {
  if (Platform.OS !== 'android') {
    return {
      granted: false,
      directoryUri: null,
      reason: 'WhatsApp Status folder access is only available on Android devices.',
    };
  }

  try {
    const initialUri = getInitialSafUri(source, useFallback);
    const permission =
      await FileSystem.StorageAccessFramework.requestDirectoryPermissionsAsync(
        initialUri
      );

    if (permission.granted && permission.directoryUri) {
      return {
        granted: true,
        directoryUri: permission.directoryUri,
      };
    }

    return {
      granted: false,
      directoryUri: null,
      reason: 'Folder access was not granted.',
    };
  } catch (error) {
    const msg = error instanceof Error ? error.message : 'Unable to open folder picker.';
    return {
      granted: false,
      directoryUri: null,
      reason: msg,
    };
  }
}

function getFileNameFromUri(uri: string): string {
  const decoded = decodeURIComponent(uri);
  const parts = decoded.split(/[/:]/);
  return parts[parts.length - 1] || `status_${Date.now()}`;
}

function detectMediaType(fileName: string): MediaType | null {
  const lower = fileName.toLowerCase();
  if (SUPPORTED_IMAGE_EXT.some((ext) => lower.endsWith(ext))) return 'image';
  if (SUPPORTED_VIDEO_EXT.some((ext) => lower.endsWith(ext))) return 'video';
  return null;
}

const STATUS_DIR_NAMES = new Set(['.statuses', 'statuses']);

/**
 * WhatsApp keeps statuses in `.../Media/.Statuses`. If the user picks the
 * parent `Media` folder instead (common, because the picker hides dot
 * folders), descend only into the status folders — never into the rest of
 * WhatsApp's media, which would mean OCR'ing every chat photo.
 */
async function collectStatusFiles(
  rootUri: string
): Promise<{ files: string[]; rootReadable: boolean }> {
  const files: string[] = [];
  const visited = new Set<string>();
  let rootReadable = false;

  const visit = async (uri: string, depth: number): Promise<void> => {
    if (depth > 2 || visited.has(uri)) return;
    visited.add(uri);

    let entries: string[] = [];
    try {
      entries = await FileSystem.StorageAccessFramework.readDirectoryAsync(uri);
      if (depth === 0) rootReadable = true;
    } catch {
      return;
    }

    for (const entry of entries) {
      const name = getFileNameFromUri(entry);
      if (detectMediaType(name)) {
        files.push(entry);
        continue;
      }
      if (depth < 2 && STATUS_DIR_NAMES.has(name.toLowerCase())) {
        await visit(entry, depth + 1);
      }
    }
  };

  await visit(rootUri, 0);
  return { files, rootReadable };
}

function withTimeout<T>(promise: Promise<T>, ms: number, label: string): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => {
      reject(new Error(`${label} timed out after ${Math.round(ms / 1000)}s`));
    }, ms);
    promise.then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      (error) => {
        clearTimeout(timer);
        reject(error);
      }
    );
  });
}

function normalizeAccountNumber(value: string): string | null {
  const digits = value.replace(/\D/g, '');
  return digits.length === 10 ? digits : null;
}

function looksLikeDonationCandidate(text: string): boolean {
  if (!text.trim()) return false;
  if (/\d(?:[ \t-]*\d){7,}/.test(text)) return true;
  const lower = text.toLowerCase();
  if (DONATION_KEYWORDS.some((keyword) => lower.includes(keyword))) return true;
  return NIGERIAN_BANKS.some((bank) =>
    bank.patterns.some((pattern) => pattern.test(text))
  );
}

async function readImageBase64(
  uri: string
): Promise<{ data: string; mimeType: string } | null> {
  try {
    const data = await FileSystem.readAsStringAsync(uri, {
      encoding: FileSystem.EncodingType.Base64,
    });
    if (!data) return null;
    const lower = uri.toLowerCase();
    const mimeType = lower.endsWith('.png') ? 'image/png' : 'image/jpeg';
    return { data, mimeType };
  } catch {
    return null;
  }
}

async function safeFileSize(uri: string): Promise<number> {
  try {
    const info = await FileSystem.getInfoAsync(uri);
    if (info.exists && 'size' in info && typeof info.size === 'number') {
      return info.size;
    }
  } catch {
    // unreadable
  }
  return 0;
}

async function deleteQuietly(uri: string): Promise<void> {
  try {
    await FileSystem.deleteAsync(uri, { idempotent: true });
  } catch {
    // ignore
  }
}

/**
 * Copies a status out of WhatsApp's folder and verifies bytes actually landed.
 * expo-file-system can resolve a SAF copy without writing anything (for
 * example when the document has no display name), which used to leave a
 * missing/empty file behind — and then OCR would fail with a misleading
 * "text recognition unavailable" message.
 */
async function copyStatusFile(fromUri: string, toPath: string): Promise<boolean> {
  try {
    await FileSystem.StorageAccessFramework.copyAsync({
      from: fromUri,
      to: toPath,
    });
  } catch {
    // Fall through to the read/write path below.
  }

  if ((await safeFileSize(toPath)) > 0) {
    return true;
  }

  try {
    const base64 = await FileSystem.readAsStringAsync(fromUri, {
      encoding: FileSystem.EncodingType.Base64,
    });
    if (!base64) return false;
    await FileSystem.writeAsStringAsync(toPath, base64, {
      encoding: FileSystem.EncodingType.Base64,
    });
  } catch {
    return false;
  }

  return (await safeFileSize(toPath)) > 0;
}

async function ensureMediaDir(): Promise<string> {
  const base = FileSystem.documentDirectory;
  if (!base) {
    throw new Error('App document directory is unavailable.');
  }
  const dir = `${base}alms_media/`;
  const info = await FileSystem.getInfoAsync(dir);
  if (!info.exists) {
    await FileSystem.makeDirectoryAsync(dir, { intermediates: true });
  }
  return dir;
}

async function buildFileKey(fileName: string, size: number | undefined): Promise<string> {
  const raw = `${fileName}::${size ?? 0}`;
  try {
    return await Crypto.digestStringAsync(
      Crypto.CryptoDigestAlgorithm.SHA256,
      raw
    );
  } catch {
    return raw;
  }
}

export async function cleanupExpiredUnsavedDonations(): Promise<number> {
  const cutoff = Date.now() - THREE_DAYS_MS;
  const deletedPaths = await deleteUnsavedOlderThan(cutoff);

  if (Platform.OS !== 'web') {
    for (const filePath of deletedPaths) {
      try {
        const info = await FileSystem.getInfoAsync(filePath);
        if (info.exists) {
          await FileSystem.deleteAsync(filePath, { idempotent: true });
        }
      } catch {
        // ignore missing local file
      }
    }
  }

  return deletedPaths.length;
}

export async function scanGrantedDirectory(
  directoryUri: string | null,
  autoDeleteUnsaved: boolean,
  onProgress?: (done: number, total: number) => void,
  aiOptions?: AiScanOptions
): Promise<ScanSummary> {
  if (autoDeleteUnsaved) {
    await cleanupExpiredUnsavedDonations();
  }

  if (Platform.OS !== 'android') {
    return {
      filesFound: 0,
      scannedFiles: 0,
      newDonations: 0,
      ocrAvailable: false,
      message: 'Status folder scanning runs on Android APK builds.',
    };
  }

  if (!directoryUri) {
    return {
      filesFound: 0,
      scannedFiles: 0,
      newDonations: 0,
      ocrAvailable: isOnDeviceOcrAvailable(),
      message: 'No WhatsApp Status folder selected yet.',
    };
  }

  const ocrReady = isOnDeviceOcrAvailable();
  const listing = await collectStatusFiles(directoryUri);

  if (!listing.rootReadable) {
    return {
      filesFound: 0,
      scannedFiles: 0,
      newDonations: 0,
      ocrAvailable: ocrReady,
      message:
        'Could not read the selected folder. Re-grant folder access in Settings.',
    };
  }

  if (listing.files.length === 0) {
    return {
      filesFound: 0,
      scannedFiles: 0,
      newDonations: 0,
      ocrAvailable: ocrReady,
      message:
        'No status photos or videos in that folder. Grant access to Android/media/com.whatsapp/WhatsApp/Media/.Statuses, and open a status in WhatsApp first.',
    };
  }

  const mediaDir = await ensureMediaDir();

  // Work out which statuses are new first, so progress is real and the scan
  // can cap itself instead of grinding through the whole folder every time.
  const pending: {
    uri: string;
    fileName: string;
    mediaType: MediaType;
    fileKey: string;
  }[] = [];

  for (const entryUri of listing.files) {
    const fileName = getFileNameFromUri(entryUri);
    const mediaType = detectMediaType(fileName);
    if (!mediaType) continue;

    let size = 0;
    try {
      const info = await FileSystem.getInfoAsync(entryUri);
      if (info.exists && 'size' in info && typeof info.size === 'number') {
        size = info.size;
      }
    } catch {
      size = 0;
    }

    const fileKey = await buildFileKey(fileName, size);
    if (await isFileSeen(fileKey)) continue;

    pending.push({ uri: entryUri, fileName, mediaType, fileKey });
  }

  // SAF lists children in creation order, so the tail holds the newest statuses.
  // Handle those first — a flyer you just watched should not wait behind a
  // backlog of older ones.
  const batch = pending.slice(-MAX_FILES_PER_SCAN).reverse();
  const remaining = pending.length - batch.length;

  let scannedFiles = 0;
  let newDonations = 0;
  let copyFailures = 0;
  const ocrErrors: string[] = [];
  let moduleUnavailable = false;
  let aiVerifiedCount = 0;
  let aiRejectedCount = 0;
  const aiErrorMessages: string[] = [];

  for (let index = 0; index < batch.length; index += 1) {
    const item = batch[index];
    onProgress?.(index + 1, batch.length);
    scannedFiles += 1;

    const { uri: entryUri, fileName, mediaType, fileKey } = item;
    const safeFileName = `${Date.now()}_${fileName.replace(/[^a-zA-Z0-9._-]/g, '_')}`;
    const localDest = `${mediaDir}${safeFileName}`;

    try {
      // Read images straight from the granted SAF URI first. This does not
      // depend on the copy succeeding, so a flyer is never lost to a storage
      // quirk, and the copy below is only needed for thumbnails/offline use.
      let ocrResult: OcrResult | null = null;
      if (mediaType === 'image') {
        const direct = await withTimeout(
          recognizeImageText(entryUri),
          FILE_TIMEOUT_MS,
          'Reading status'
        );
        if (!direct.error) {
          ocrResult = direct;
        } else if (!direct.available) {
          moduleUnavailable = true;
          break;
        }
      }

      const copied = await withTimeout(
        copyStatusFile(entryUri, localDest),
        FILE_TIMEOUT_MS,
        'Copying status'
      ).catch(() => false);
      if (!copied) copyFailures += 1;

      if (!ocrResult && copied) {
        ocrResult =
          mediaType === 'video'
            ? await withTimeout(
                recognizeVideoText(localDest),
                FILE_TIMEOUT_MS,
                'Reading video status'
              )
            : await withTimeout(
                recognizeImageText(localDest),
                FILE_TIMEOUT_MS,
                'Reading status'
              );
      }

      if (!ocrResult) {
        // Nothing read and nothing copied — remember the attempt so this file
        // cannot force the same slow work on every scan.
        await markFileSeen(fileKey);
        continue;
      }

      if (!ocrResult.available) {
        moduleUnavailable = true;
        if (copied) await deleteQuietly(localDest);
        break;
      }

      if (ocrResult.error) {
        ocrErrors.push(ocrResult.error);
        if (copied) await deleteQuietly(localDest);
        await markFileSeen(fileKey);
        continue;
      }

      if (!ocrResult.text.trim()) {
        // Readable status with no text (photo, blank frame) — not a donation.
        if (copied) await deleteQuietly(localDest);
        await markFileSeen(fileKey);
        continue;
      }

      const ocrText = ocrResult.text;
      const localParsed = parseDonationText(ocrText);
      let parsed = localParsed;
      let rejectedByAi = false;
      let aiVerified = false;

      // AI verification: only candidates worth checking are sent, so ordinary
      // statuses do not cost an API call. The model gets the image too, so it
      // can read digits the OCR missed and veto false positives.
      if (
        aiOptions?.apiKey &&
        (localParsed !== null || looksLikeDonationCandidate(ocrText))
      ) {
        const imageSource =
          mediaType === 'video'
            ? ocrResult.thumbnailUri
            : copied
              ? localDest
              : entryUri;
        const image = imageSource ? await readImageBase64(imageSource) : null;

        try {
          const outcome = await withTimeout(
            verifyDonationWithAi({
              apiKey: aiOptions.apiKey,
              ocrText,
              imageBase64: image?.data ?? null,
              imageMimeType: image?.mimeType ?? null,
            }),
            AI_TIMEOUT_MS,
            'AI verification'
          );

          if (outcome.ok) {
            if (!outcome.verdict.isDonation) {
              rejectedByAi = true;
              aiRejectedCount += 1;
            } else {
              const aiAccount = normalizeAccountNumber(
                outcome.verdict.accountNumber
              );
              if (aiAccount) {
                parsed = {
                  account_number: aiAccount,
                  bank:
                    outcome.verdict.bank ||
                    localParsed?.bank ||
                    'Nigerian Bank',
                  account_name:
                    outcome.verdict.accountName ||
                    localParsed?.account_name ||
                    'Account holder not detected',
                  cause:
                    outcome.verdict.cause ||
                    localParsed?.cause ||
                    'Donation request from WhatsApp Status',
                  // The AI is authoritative for the amount once it has verified
                  // the flyer; never fall back to a local "raised" figure.
                  amount_needed: outcome.verdict.amountNeeded || null,
                  matchedKeywords: localParsed?.matchedKeywords ?? [],
                };
                aiVerified = true;
                aiVerifiedCount += 1;
              } else if (!parsed) {
                rejectedByAi = true;
                aiRejectedCount += 1;
              }
            }
          } else if (aiErrorMessages.length < 1) {
            aiErrorMessages.push(outcome.error);
          }
        } catch (error) {
          if (aiErrorMessages.length < 1) {
            aiErrorMessages.push(
              error instanceof Error ? error.message : String(error)
            );
          }
        }
      }

      if (rejectedByAi || !parsed) {
        // Not a donation (or rejected by AI) — keep storage clean.
        if (copied) await deleteQuietly(localDest);
        await markFileSeen(fileKey);
        continue;
      }

      await markFileSeen(fileKey);

      const record: DonationRecord = {
        id: `${Date.now()}_${Math.random().toString(36).slice(2, 9)}`,
        file_key: fileKey,
        file_path: copied ? localDest : '',
        thumbnail_path: ocrResult.thumbnailUri ?? (copied ? localDest : null),
        type: mediaType,
        ocr_text: ocrText,
        account_number: parsed.account_number,
        bank: parsed.bank,
        account_name: parsed.account_name,
        cause: parsed.cause,
        amount_needed: parsed.amount_needed,
        seen_at: Date.now(),
        status: 'new',
        saved: false,
        note: '',
        poster_phone: '',
        ai_verified: aiVerified,
      };

      await insertDonation(record);
      newDonations += 1;
    } catch (error) {
      ocrErrors.push(error instanceof Error ? error.message : String(error));
      await deleteQuietly(localDest);
      await markFileSeen(fileKey);
    }
  }

  if (moduleUnavailable) {
    return {
      filesFound: listing.files.length,
      scannedFiles,
      newDonations,
      ocrAvailable: false,
      message:
        'Text recognition is not working in this build. ' +
        (ocrErrors[0]
          ? `Error: ${ocrErrors[0].slice(0, 160)}`
          : 'The native OCR module is missing.'),
    };
  }

  const baseMessage =
    newDonations > 0
      ? `Found ${newDonations} new donation ${newDonations === 1 ? 'request' : 'requests'}.`
      : scannedFiles > 0
        ? `Checked ${scannedFiles} new ${scannedFiles === 1 ? 'status' : 'statuses'} — no donation details found.`
        : `Up to date. ${listing.files.length} status ${listing.files.length === 1 ? 'file' : 'files'} already checked.`;

  const ocrNote =
    ocrErrors.length > 0
      ? ` ${ocrErrors.length} could not be read (${ocrErrors[0].slice(0, 100)}).`
      : '';

  const queueNote =
    remaining > 0
      ? ` ${remaining} more ${remaining === 1 ? 'status is' : 'statuses are'} queued — scan again to continue.`
      : '';

  const aiNotes =
    (aiVerifiedCount > 0
      ? ` AI verified ${aiVerifiedCount}.`
      : '') +
    (aiRejectedCount > 0
      ? ` AI rejected ${aiRejectedCount} non-donation ${aiRejectedCount === 1 ? 'match' : 'matches'}.`
      : '') +
    (aiErrorMessages.length > 0
      ? ` AI check skipped: ${simplifyAiError(aiErrorMessages[0])}.`
      : '');

  return {
    filesFound: listing.files.length,
    scannedFiles,
    newDonations,
    ocrAvailable: true,
    message:
      copyFailures > 0 && newDonations === 0
        ? `Found ${pending.length} new status ${pending.length === 1 ? 'file' : 'files'} but could not copy them. Re-grant folder access in Settings.${queueNote}`
        : copyFailures > 0
          ? `${baseMessage} ${copyFailures} ${copyFailures === 1 ? 'file' : 'files'} could not be copied.${ocrNote}${aiNotes}${queueNote}`
          : `${baseMessage}${ocrNote}${aiNotes}${queueNote}`,
  };
}

export interface OcrDiagnosticSample {
  name: string;
  text: string;
  error?: string;
}

export interface OcrDiagnostic {
  moduleAvailable: boolean;
  filesFound: number;
  samples: OcrDiagnosticSample[];
}

/**
 * Runs text recognition over a few real status files so the Settings screen can
 * show what the scanner actually reads, instead of a vague "not working".
 */
export async function diagnoseOcr(
  directoryUri: string | null,
  limit = 3
): Promise<OcrDiagnostic> {
  const moduleAvailable = isOnDeviceOcrAvailable();
  if (!directoryUri) {
    return { moduleAvailable, filesFound: 0, samples: [] };
  }

  const listing = await collectStatusFiles(directoryUri);
  const images = listing.files.filter(
    (uri) => detectMediaType(getFileNameFromUri(uri)) === 'image'
  );

  const samples: OcrDiagnosticSample[] = [];
  // Test the newest photos — those are what the user just posted.
  for (const uri of images.slice(-limit)) {
    const name = getFileNameFromUri(uri);
    if (!moduleAvailable) {
      samples.push({ name, text: '', error: 'ML Kit module is missing.' });
      continue;
    }
    try {
      const result = await withTimeout(
        recognizeImageText(uri),
        20_000,
        'Text recognition'
      );
      samples.push({
        name,
        text: result.text.slice(0, 600),
        error: result.error,
      });
    } catch (error) {
      samples.push({
        name,
        text: '',
        error: error instanceof Error ? error.message : String(error),
      });
    }
  }

  return { moduleAvailable, filesFound: listing.files.length, samples };
}
