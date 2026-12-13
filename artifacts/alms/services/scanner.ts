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
      scannedFiles: 0,
      newDonations: 0,
      ocrAvailable: false,
      message: 'Status folder scanning runs on Android APK builds.',
    };
  }

  if (!directoryUri) {
    return {
      scannedFiles: 0,
      newDonations: 0,
      ocrAvailable: isOnDeviceOcrAvailable(),
      message: 'No WhatsApp Status folder selected yet.',
    };
  }

  const ocrReady = isOnDeviceOcrAvailable();
  let entries: string[] = [];

  try {
    entries = await FileSystem.StorageAccessFramework.readDirectoryAsync(directoryUri);
  } catch {
    return {
      scannedFiles: 0,
      newDonations: 0,
      ocrAvailable: ocrReady,
      message: 'Could not read the selected folder. Re-grant folder access in Settings.',
    };
  }

  const mediaDir = await ensureMediaDir();
  let scannedFiles = 0;
  let newDonations = 0;

  for (const entryUri of entries) {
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
    const alreadySeen = await isFileSeen(fileKey);
    if (alreadySeen) continue;

    scannedFiles += 1;

    // Copy immediately into the app's own document directory before WhatsApp's 24h expiry
    const safeFileName = `${Date.now()}_${fileName.replace(/[^a-zA-Z0-9._-]/g, '_')}`;
    const localDest = `${mediaDir}${safeFileName}`;

    try {
      await FileSystem.StorageAccessFramework.copyAsync({
        from: entryUri,
        to: localDest,
      });
    } catch {
      continue;
    }

    const ocrResult =
      mediaType === 'video'
        ? await recognizeVideoText(localDest)
        : await recognizeImageText(localDest);

    if (!ocrResult.available) {
      // Remove temp copy so it can be scanned once installed as APK with ML Kit
      try {
        await FileSystem.deleteAsync(localDest, { idempotent: true });
      } catch {
        // ignore
      }
      return {
        scannedFiles,
        newDonations,
        ocrAvailable: false,
        message: 'On-device OCR requires the installed Android APK build (not Expo Go).',
      };
    }

    await markFileSeen(fileKey);

    const parsed = parseDonationText(ocrResult.text);
    if (!parsed) {
      // Not a donation status — remove copied media to keep storage clean
      try {
        await FileSystem.deleteAsync(localDest, { idempotent: true });
      } catch {
        // ignore
      }
      continue;
    }

    const record: DonationRecord = {
      id: `${Date.now()}_${Math.random().toString(36).slice(2, 9)}`,
      file_key: fileKey,
      file_path: localDest,
      thumbnail_path: ocrResult.thumbnailUri ?? null,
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

  return {
    scannedFiles,
    newDonations,
    ocrAvailable: true,
    message:
      newDonations > 0
        ? `Found ${newDonations} new donation ${newDonations === 1 ? 'request' : 'requests'}.`
        : scannedFiles > 0
          ? `Scanned ${scannedFiles} new ${scannedFiles === 1 ? 'status' : 'statuses'} — no donation requests found.`
          : 'Up to date. No new statuses to scan.',
  };
}
