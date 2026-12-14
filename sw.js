// One UI Sim 서비스 워커 (v1.0.0-beta6)
// 목적: 설치 후 네트워크가 없어도 시뮬레이터 화면이 열리게 한다.
// 전략: 같은 출처의 정적 파일은 "캐시 먼저 보여 주고, 뒤에서 새로 받아 캐시 갱신"(stale-while-revalidate).
//       다른 출처(술래잡기, 정위치를 지나치기 전에 등 외부 iframe)는 가로채지 않는다.
// 업데이트: 파일을 바꾸면 아래 CACHE_VERSION 을 올린다. 올리면 다음 방문부터 새 파일이 쓰인다.

const CACHE_VERSION = "one-ui-sim-v1.0.0-beta6";

const PRECACHE_URLS = [
    "./",
    "./index.html",
    "./manifest.webmanifest",
    "./css/style.css",
    "./css/home.css",
    "./css/lockscreen.css",
    "./css/panel.css",
    "./js/clock.js",
    "./js/navigation.js",
    "./js/panel-gesture.js",
    "./js/notification-panel.js",
    "./js/quick-settings.js",
    "./js/main.js",
    "./js/pwa.js",
    "./apps/calculator.html",
    "./apps/internet.html",
    "./apps/clock.html",
    "./apps/S.AI.html",
    "./icons/S_AI-logo.svg",
    "./icons/icon-192.png",
    "./icons/icon-512.png",
    "./icons/icon-maskable-512.png",
    "./icons/apple-touch-icon.png"
];

self.addEventListener("install", event => {
    event.waitUntil(
        caches.open(CACHE_VERSION).then(cache => cache.addAll(PRECACHE_URLS)).then(() => self.skipWaiting())
    );
});

self.addEventListener("activate", event => {
    event.waitUntil(
        caches.keys()
            .then(keys => Promise.all(keys.filter(key => key !== CACHE_VERSION).map(key => caches.delete(key))))
            .then(() => self.clients.claim())
    );
});

self.addEventListener("fetch", event => {
    const request = event.request;
    if (request.method !== "GET") return;
    const url = new URL(request.url);
    if (url.origin !== self.location.origin) return;          // 외부 사이트는 그대로 네트워크로

    event.respondWith(staleWhileRevalidate(event));
});

async function staleWhileRevalidate(event) {
    const request = event.request;
    const cache = await caches.open(CACHE_VERSION);
    const cached = await cache.match(request, { ignoreSearch: true });

    const network = fetch(request)
        .then(response => {
            if (response && response.ok && response.type === "basic") cache.put(request, response.clone());
            return response;
        })
        .catch(() => null);

    if (cached) {
        event.waitUntil(network);                              // 캐시를 보여 준 뒤에도 갱신이 끝날 때까지 워커를 살려 둔다
        return cached;
    }
    const fresh = await network;
    if (fresh) return fresh;

    // 페이지 이동인데 캐시도 네트워크도 없으면 시뮬레이터 본체로 돌려보낸다.
    if (request.mode === "navigate") {
        const shell = await cache.match("./index.html");
        if (shell) return shell;
    }
    return Response.error();
}
