/**
 * Tiny semver-ish helpers for comparing the installed app version with the
 * latest GitHub release tag (e.g. "v1.0.7" vs "1.0.7").
 */

export function parseVersion(input: string | null | undefined): number[] | null {
  if (!input) return null;
  const match = input.trim().match(/v?(\d+)(?:\.(\d+))?(?:\.(\d+))?/i);
  if (!match) return null;
  return [Number(match[1] ?? 0), Number(match[2] ?? 0), Number(match[3] ?? 0)];
}

/** Returns 1 when a > b, -1 when a < b, 0 when equal. */
export function compareVersions(a: number[] | null, b: number[] | null): number {
  if (!a && !b) return 0;
  if (!a) return -1;
  if (!b) return 1;
  for (let i = 0; i < 3; i += 1) {
    const left = a[i] ?? 0;
    const right = b[i] ?? 0;
    if (left !== right) return left > right ? 1 : -1;
  }
  return 0;
}

export function formatVersion(version: number[] | null): string {
  return version ? version.join('.') : '—';
}

/** Strips markdown noise so release notes read cleanly inside the modal. */
export function cleanReleaseNotes(body: string | null | undefined): string {
  if (!body) return '';
  return body
    .replace(/!\[[^\]]*\]\([^)]*\)/g, '')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/^#{1,6}\s*/gm, '')
    .replace(/[*_`>]/g, '')
    .replace(/\r/g, '')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}
