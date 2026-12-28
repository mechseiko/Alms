import { Platform } from 'react-native';

let cachedPlayInstall: boolean | null = null;

/**
 * Returns true when the app was installed by the Google Play Store. Play-
 * installed builds must update through Play instead of downloading an APK.
 */
export async function isPlayStoreInstall(): Promise<boolean> {
  if (cachedPlayInstall !== null) return cachedPlayInstall;
  if (Platform.OS !== 'android') {
    cachedPlayInstall = false;
    return false;
  }
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const mod = require('../modules/alms-ocr');
    const native = mod?.default ?? mod;
    if (native && typeof native.getInstallSource === 'function') {
      const source = await native.getInstallSource();
      cachedPlayInstall = source === 'com.android.vending';
      return cachedPlayInstall;
    }
  } catch {
    // Native helper unavailable — treat as sideloaded.
  }
  cachedPlayInstall = false;
  return false;
}
