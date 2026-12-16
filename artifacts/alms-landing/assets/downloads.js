/**
 * Live APK download count from GitHub Releases.
 *
 * Sums every .apk asset's download_count across the repo's releases. While
 * the request is in flight the markup shows a skeleton; the number is set
 * when the API answers. If the API is rate-limited or offline, the
 * data-download-fallback value is shown instead.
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
      nodes.forEach((node) => {
        const fallback = node.getAttribute('data-download-fallback');
        if (fallback) node.textContent = fallback;
      });
    });
}
