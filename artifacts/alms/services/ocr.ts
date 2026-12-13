export interface OcrResult {
  text: string;
  available: boolean;
  thumbnailUri?: string | null;
}

export function isOnDeviceOcrAvailable(): boolean {
  return false;
}

export async function recognizeImageText(_imageUri: string): Promise<OcrResult> {
  return { text: '', available: false };
}

export async function recognizeVideoText(_videoUri: string): Promise<OcrResult> {
  return { text: '', available: false, thumbnailUri: null };
}
