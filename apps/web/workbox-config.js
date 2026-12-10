// Workbox service worker for the PWA, generated after `expo export` (see the "build" script).
// Precaches the app shell so the installed app opens offline; API calls are never cached here
// (live data and its offline copy are handled by the app's own sync layer).
module.exports = {
  globDirectory: 'dist/',
  globPatterns: ['**/*.{html,js,css,json,ico,png,svg,ttf,otf,woff,woff2}'],
  globIgnores: ['sw.js', 'workbox-*.js'],
  swDest: 'dist/sw.js',
  // Single-page app: any navigation (deep link, reload) is served the cached index.html.
  navigateFallback: '/index.html',
  navigateFallbackDenylist: [/^\/_expo\//, /^\/_vercel\//, /\/[^/?]+\.[a-z0-9]+$/i],
  // Expo puts a content hash in bundle file names, so those never need a revision query.
  dontCacheBustURLsMatching: /\/_expo\/static\//,
  maximumFileSizeToCacheInBytes: 12 * 1024 * 1024,
  cleanupOutdatedCaches: true,
  clientsClaim: true,
  skipWaiting: true,
  sourcemap: false,
};
