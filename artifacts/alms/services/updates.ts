import Constants from 'expo-constants';
import { cleanReleaseNotes, parseVersion } from '@/services/version';

export const RELEASES_API =
  'https://api.github.com/repos/mechseiko/Alms/releases/latest';
export const LATEST_APK_URL =
  'https://github.com/mechseiko/Alms/releases/latest/download/alms.apk';
export const PLAY_STORE_URL =
  'https://play.google.com/store/apps/details?id=app.alms.donations';

export interface LatestRelease {
  tag: string;
  version: number[] | null;
  name: string;
  notes: string;
  downloadUrl: string;
}

export function installedVersion(): string {
  return Constants.expoConfig?.version ?? '1.0.0';
}

export async function fetchLatestRelease(): Promise<LatestRelease> {
  const res = await fetch(RELEASES_API, {
    headers: { Accept: 'application/vnd.github+json' },
  });
  if (!res.ok) {
    throw new Error(
      res.status === 404
        ? 'No published release was found on GitHub yet.'
        : `GitHub returned ${res.status}. Try again in a minute.`
    );
  }

  const data = (await res.json()) as {
    tag_name?: string;
    name?: string;
    body?: string;
    assets?: { name: string; browser_download_url: string }[];
  };

  const apk = data.assets?.find((asset) =>
    asset.name?.toLowerCase().endsWith('.apk')
  );

  return {
    tag: data.tag_name ?? '',
    version: parseVersion(data.tag_name) ?? parseVersion(data.name),
    name: data.name ?? data.tag_name ?? '',
    notes: cleanReleaseNotes(data.body),
    downloadUrl: apk?.browser_download_url ?? LATEST_APK_URL,
  };
}
