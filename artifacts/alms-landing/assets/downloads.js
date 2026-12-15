/**
 * Live APK download count from GitHub Releases.
 *
 * Sums every .apk asset's download_count across the repo's releases. The
 * markup carries the last known total so the line still shows something if
 * the API is rate-limited or offline.
 */
const count = (node) => Number(node) || 0;

const totalApkDownloads = async () => {
  const response = await fetch(
    'https://api.github.com/repos/mechseiko/Alms/releases?per_page=100',
    { cache: 'no-store' },
  );
  if (!response.ok) throw new Error(`GitHub returned ${response.status}`);

  const releases = await response.json();
  if (!Array.isArray(releases)) throw new Error('Unexpected releases payload');

  return releases.reduce(
    (total, release) =>
      total +
      (Array.isArray(release.assets) ? release.assets : [])
        .filter((asset) => /\.apk$/i.test(asset.name || ''))
        .reduce((assetTotal, asset) => assetTotal + count(asset.download_count), 0),
    0,
  );
};

const nodes = document.querySelectorAll('[data-download-count]');

if (nodes.length) {
  totalApkDownloads()
    .then((total) => {
      const formatted = total.toLocaleString('en-US');
      nodes.forEach((node) => {
        node.textContent = formatted;
      });
    })
    .catch(() => {
      // Keep the static fallback already in the markup.
    });
}
