export interface OcrResult {
  text: string;
  available: boolean;
  thumbnailUri?: string | null;
  /** Present when text recognition failed for this specific image/video. */
  error?: string;
}

export function isOnDeviceOcrAvailable(): boolean {
  return false;
}

export async function recognizeImageText(_imageUri: string): Promise<OcrResult> {
  return { text: '', available: false, error: 'Text recognition runs in the Android app.' };
}

export async function recognizeVideoText(_videoUri: string): Promise<OcrResult> {
  return {
    text: '',
    available: false,
    thumbnailUri: null,
    error: 'Text recognition runs in the Android app.',
  };
}
