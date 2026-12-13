import * as VideoThumbnails from 'expo-video-thumbnails';
import type { OcrResult } from '@/services/ocr';

interface TextRecognitionModule {
  recognize(imageUri: string): Promise<{ text?: string } | string>;
}

let cachedRecognizer: TextRecognitionModule | null | undefined = undefined;

function getNativeRecognizer(): TextRecognitionModule | null {
  if (cachedRecognizer !== undefined) {
    return cachedRecognizer;
  }
  try {
    // Dynamic require prevents crashes in Expo Go where ML Kit native bindings are absent
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const mod = require('@react-native-ml-kit/text-recognition');
    const recognizer = (mod?.default ?? mod) as TextRecognitionModule | undefined;
    if (recognizer && typeof recognizer.recognize === 'function') {
      cachedRecognizer = recognizer;
      return cachedRecognizer;
    }
    cachedRecognizer = null;
    return null;
  } catch {
    cachedRecognizer = null;
    return null;
  }
}

export function isOnDeviceOcrAvailable(): boolean {
  return getNativeRecognizer() !== null;
}

export async function recognizeImageText(imageUri: string): Promise<OcrResult> {
  const recognizer = getNativeRecognizer();
  if (!recognizer) {
    return { text: '', available: false };
  }
  try {
    const res = await recognizer.recognize(imageUri);
    const text = typeof res === 'string' ? res : res?.text ?? '';
    return { text, available: true };
  } catch {
    return { text: '', available: false };
  }
}

const VIDEO_SAMPLE_TIMESTAMPS_MS = [1000, 3000, 6000];

export async function recognizeVideoText(videoUri: string): Promise<OcrResult> {
  let firstThumbnail: string | null = null;
  const collectedTexts: string[] = [];
  let ocrAvailable = isOnDeviceOcrAvailable();

  try {
    for (const time of VIDEO_SAMPLE_TIMESTAMPS_MS) {
      try {
        const frame = await VideoThumbnails.getThumbnailAsync(videoUri, {
          time,
          quality: 0.7,
        });
        if (!firstThumbnail && frame.uri) {
          firstThumbnail = frame.uri;
        }
        if (frame.uri && ocrAvailable) {
          const frameOcr = await recognizeImageText(frame.uri);
          if (!frameOcr.available) {
            ocrAvailable = false;
          } else if (frameOcr.text.trim()) {
            collectedTexts.push(frameOcr.text.trim());
          }
        }
      } catch {
        // Video might be shorter than 6s — continue with frames we already captured
      }
    }
  } catch {
    return { text: '', available: false, thumbnailUri: firstThumbnail };
  }

  return {
    text: collectedTexts.join('\n'),
    available: ocrAvailable,
    thumbnailUri: firstThumbnail,
  };
}
