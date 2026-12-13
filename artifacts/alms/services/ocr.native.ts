import { NativeModules } from 'react-native';
import * as VideoThumbnails from 'expo-video-thumbnails';
import type { OcrResult } from '@/services/ocr';

interface TextRecognitionModule {
  recognize(imageUri: string): Promise<{ text?: string } | string>;
}

let cachedRecognizer: TextRecognitionModule | null | undefined = undefined;

function hasNativeOcrModule(): boolean {
  return Boolean(NativeModules?.TextRecognition);
}

function getNativeRecognizer(): TextRecognitionModule | null {
  if (cachedRecognizer !== undefined) {
    return cachedRecognizer;
  }
  try {
    // Dynamic require keeps web/Expo Go bundles from crashing where the
    // native bindings are absent.
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const mod = require('@react-native-ml-kit/text-recognition');
    const recognizer = (mod?.default ?? mod) as TextRecognitionModule | undefined;
    if (recognizer && typeof recognizer.recognize === 'function') {
      cachedRecognizer = recognizer;
      return cachedRecognizer;
    }
    cachedRecognizer = null;
    return null;
  } catch (error) {
    console.error('[alms-ocr] could not load native module', describeError(error));
    cachedRecognizer = null;
    return null;
  }
}

function describeError(error: unknown): string {
  if (error instanceof Error) return error.message;
  return String(error);
}

export function isOnDeviceOcrAvailable(): boolean {
  return hasNativeOcrModule() && getNativeRecognizer() !== null;
}

export async function recognizeImageText(imageUri: string): Promise<OcrResult> {
  const recognizer = getNativeRecognizer();
  if (!recognizer) {
    return {
      text: '',
      available: false,
      error: 'The ML Kit text recognition module is not linked in this build.',
    };
  }
  try {
    const res = await recognizer.recognize(imageUri);
    const text = typeof res === 'string' ? res : res?.text ?? '';
    return { text, available: true };
  } catch (error) {
    const message = describeError(error);
    console.error('[alms-ocr] recognize failed for', imageUri, message);
    return {
      text: '',
      // The module exists; this particular image could not be read.
      available: hasNativeOcrModule(),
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
      error: 'The ML Kit text recognition module is not linked in this build.',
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
