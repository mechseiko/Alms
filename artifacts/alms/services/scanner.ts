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
import { parseDonationText } from '@/services/parser';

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
  autoDeleteUnsaved: boolean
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
  let scannedFiles = 0;
  let newDonations = 0;
  let copyFailures = 0;
  const ocrErrors: string[] = [];
  let moduleUnavailable = false;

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

    scannedFiles += 1;

    const safeFileName = `${Date.now()}_${fileName.replace(/[^a-zA-Z0-9._-]/g, '_')}`;
    const localDest = `${mediaDir}${safeFileName}`;

    // Read images straight from the granted SAF URI first. This does not
    // depend on the copy succeeding, so a flyer is never lost to a storage
    // quirk, and the copy below is only needed for thumbnails/offline use.
    let ocrResult: OcrResult | null = null;
    if (mediaType === 'image') {
      const direct = await recognizeImageText(entryUri);
      if (!direct.error) {
        ocrResult = direct;
      } else if (!direct.available) {
        moduleUnavailable = true;
        break;
      } else {
        ocrErrors.push(direct.error);
      }
    }

    const copied = await copyStatusFile(entryUri, localDest);
    if (!copied) {
      copyFailures += 1;
      if (!ocrResult) continue;
    }

    if (!ocrResult) {
      ocrResult =
        mediaType === 'video'
          ? await recognizeVideoText(localDest)
          : await recognizeImageText(localDest);
    }

    if (!ocrResult.available) {
      moduleUnavailable = true;
      if (copied) await deleteQuietly(localDest);
      break;
    }

    if (ocrResult.error) {
      if (copied) await deleteQuietly(localDest);
      continue;
    }

    if (!ocrResult.text.trim()) {
      // Readable status with no text (photo, blank frame) — not a donation.
      if (copied) await deleteQuietly(localDest);
      await markFileSeen(fileKey);
      continue;
    }

    const parsed = parseDonationText(ocrResult.text);
    if (!parsed) {
      // Not a donation status — remove copied media to keep storage clean.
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
      ocr_text: ocrResult.text,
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
    };

    await insertDonation(record);
    newDonations += 1;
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

  return {
    filesFound: listing.files.length,
    scannedFiles,
    newDonations,
    ocrAvailable: true,
    message:
      copyFailures > 0 && newDonations === 0
        ? `Found ${listing.files.length} status ${listing.files.length === 1 ? 'file' : 'files'} but could not copy them. Re-grant folder access in Settings.`
        : copyFailures > 0
          ? `${baseMessage} ${copyFailures} ${copyFailures === 1 ? 'file' : 'files'} could not be copied.${ocrNote}`
          : `${baseMessage}${ocrNote}`,
  };
}
