
// Alingora Cash Book — Service Worker
// Precaches the app shell so the app opens with no network at all, and
// runtime-caches everything else (including the Google Fonts / Font Awesome
// CDN files) the first time it's fetched so later visits work offline too.

const CACHE_NAME = 'alingora-cashbook-v3';

// Update this list if you rename/move any page or add new ones.
const APP_SHELL = [
    './',
    'index.html',
    'manifest.json',
    'scripts/dexie.min.js',
    'icons/icon-192.png',
    'icons/icon-512.png',
    'icons/apple-touch-icon.png',
    'icons/favicon.png',
    'profile/loans.html',
    'profile/savings.html',
    'calculator/calculator.html',
    'history/history.html',
    'about/about.html',
    'about/images/alingora-mark.png',
    'about/images/founder.jpg',
    'feedback/feedback.html'
];

self.addEventListener('install', (event) => {
    event.waitUntil(
        caches.open(CACHE_NAME)
            .then((cache) => cache.addAll(APP_SHELL))
            .catch((err) => {
                // Don't let one missing/renamed file block installation of the rest
                console.warn('Some app-shell files failed to precache:', err);
            })
    );
    self.skipWaiting();
});

self.addEventListener('activate', (event) => {
    event.waitUntil(
        caches.keys().then((keys) =>
            Promise.all(keys.filter((key) => key !== CACHE_NAME).map((key) => caches.delete(key)))
        )
    );
    self.clients.claim();
});

self.addEventListener('fetch', (event) => {
    const request = event.request;
    if (request.method !== 'GET') return;

    // Page navigations (e.g. profile/loans.html?id=123, profile/savings.html?id=456)
    // carry a query string that's different for every record. Ignore it when
    // looking up the cache so these pages are found offline no matter which
    // id is in the URL — the id is read by the page's own JS at runtime.
    const matchOptions = request.mode === 'navigate' ? { ignoreSearch: true } : undefined;

    event.respondWith(
        caches.match(request, matchOptions).then((cachedResponse) => {
            // Stale-while-revalidate: serve the cached copy instantly, then
            // quietly refresh it in the background whenever there is a network.
            const networkFetch = fetch(request)
                .then((networkResponse) => {
                    if (networkResponse && networkResponse.ok) {
                        const clone = networkResponse.clone();
                        caches.open(CACHE_NAME).then((cache) => cache.put(request, clone));
                    }
                    return networkResponse;
                })
                .catch(() => null);

            if (cachedResponse) {
                networkFetch; // refresh in background, ignore result here
                return cachedResponse;
            }

            return networkFetch.then((networkResponse) => {
                if (networkResponse) return networkResponse;
                // Fully offline and nothing cached yet: fall back to the app shell
                // for page navigations so the user still lands somewhere usable.
                if (request.mode === 'navigate') {
                    return caches.match('index.html');
                }
                return new Response('', { status: 504, statusText: 'Offline' });
            });
        })
    );
});

