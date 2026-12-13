import { NativeModules } from 'react-native';
import * as VideoThumbnails from 'expo-video-thumbnails';
import type { OcrResult } from '@/services/ocr';

interface Recognizer {
  recognize(imageUri: string): Promise<{ text?: string } | string>;
}

let cachedLocal: Recognizer | null | undefined = undefined;
let cachedLegacy: Recognizer | null | undefined = undefined;

function describeError(error: unknown): string {
  if (error instanceof Error) return error.message;
  return String(error);
}

/**
 * Our own Expo module (modules/alms-ocr). It decodes the bitmap explicitly, so
 * a corrupt or empty file produces a readable error instead of the native
 * null-pointer crash the third-party bridge threw.
 */
function getLocalRecognizer(): Recognizer | null {
  if (cachedLocal !== undefined) return cachedLocal;
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const mod = require('../modules/alms-ocr');
    const recognizer = (mod?.default ?? mod) as Recognizer | undefined;
    if (recognizer && typeof recognizer.recognize === 'function') {
      cachedLocal = recognizer;
      return recognizer;
    }
    cachedLocal = null;
    return null;
  } catch (error) {
    console.error('[alms-ocr] local module unavailable:', describeError(error));
    cachedLocal = null;
    return null;
  }
}

function getLegacyRecognizer(): Recognizer | null {
  if (cachedLegacy !== undefined) return cachedLegacy;
  try {
    // Kept as a fallback for builds made before modules/alms-ocr existed.
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const mod = require('@react-native-ml-kit/text-recognition');
    const recognizer = (mod?.default ?? mod) as Recognizer | undefined;
    if (recognizer && typeof recognizer.recognize === 'function') {
      cachedLegacy = recognizer;
      return recognizer;
    }
    cachedLegacy = null;
    return null;
  } catch (error) {
    console.error('[alms-ocr] legacy module unavailable:', describeError(error));
    cachedLegacy = null;
    return null;
  }
}

export function isOnDeviceOcrAvailable(): boolean {
  return getLocalRecognizer() !== null || getLegacyRecognizer() !== null;
}

export async function recognizeImageText(imageUri: string): Promise<OcrResult> {
  const local = getLocalRecognizer();

  if (local) {
    try {
      const res = await local.recognize(imageUri);
      const text = typeof res === 'string' ? res : res?.text ?? '';
      return { text, available: true };
    } catch (error) {
      const message = describeError(error);
      console.error('[alms-ocr] recognize failed for', imageUri, message);
      return { text: '', available: true, error: message };
    }
  }

  const legacy = getLegacyRecognizer();
  if (!legacy) {
    return {
      text: '',
      available: false,
      error: 'The text recognition module is not linked in this build.',
    };
  }

  try {
    const res = await legacy.recognize(imageUri);
    const text = typeof res === 'string' ? res : res?.text ?? '';
    return { text, available: true };
  } catch (error) {
    const message = describeError(error);
    console.error('[alms-ocr] legacy recognize failed for', imageUri, message);
    return {
      text: '',
      available: Boolean(NativeModules?.TextRecognition),
      error: message,
    };
  }
}

const VIDEO_SAMPLE_TIMESTAMPS_MS = [1000, 3000, 6000];

export async function recognizeVideoText(videoUri: string): Promise<OcrResult> {
  let firstThumbnail: string | null = null;
  const collectedTexts: string[] = [];
  let moduleAvailable = isOnDeviceOcrAvailable();
  let lastError: string | undefined;

  if (!moduleAvailable) {
    return {
      text: '',
      available: false,
      thumbnailUri: null,
      error: 'The text recognition module is not linked in this build.',
    };
  }

  for (const time of VIDEO_SAMPLE_TIMESTAMPS_MS) {
    try {
      const frame = await VideoThumbnails.getThumbnailAsync(videoUri, {
        time,
        quality: 0.7,
      });
      if (!firstThumbnail && frame.uri) {
        firstThumbnail = frame.uri;
      }
      if (frame.uri) {
        const frameOcr = await recognizeImageText(frame.uri);
        if (frameOcr.error) {
          lastError = frameOcr.error;
          moduleAvailable = frameOcr.available;
        } else if (frameOcr.text.trim()) {
          collectedTexts.push(frameOcr.text.trim());
        }
      }
    } catch (error) {
      // Video might be shorter than 6s — keep the frames already captured.
      lastError = lastError ?? describeError(error);
    }
  }

  return {
    text: collectedTexts.join('\n'),
    available: moduleAvailable,
    thumbnailUri: firstThumbnail,
    error: collectedTexts.length > 0 ? undefined : lastError,
  };
}
