/* 즐부 허브 서비스 워커 — 셸은 캐시, 문서는 네트워크 우선 */
const VERSION = "zlbu-hub-v2.7.80";

const SHELL = [
  "./",
  "./index.html",
  "./loan.html",
  "./interior.html",
  "./books.html",
  "./books-catalog.js?v=4",
  "./book.html",
  "./support.html",
  "./consult.html",
  "./challenge.html",
  "./lectures.html",
  "./challenge-guide.html",
  "./check-sheet.html",
  "./check-guide.html",
  "./check-sheet.js?v=11",
  "./auth.js?v=12",
  "./board-comments.js?v=3",
  "./board-comments.css?v=4",
  "./privacy.html",
  "./styles.css?v=314",
  "./app.js?v=268",
  "./i18n.js?v=5",
  "./hall-fit.js?v=1",
  "./challenge-year.js?v=1",
  "./videos.js",
  "./auctions.js?v=269",
  "./auction.js?v=257",
  "./analyze.js?v=35",
  "./analyze.html",
  "./loan.js?v=21",
  "./interior.js?v=6",
  "./subpage.js?v=8",
  "./billing.js?v=5",
  "./buyer.js?v=2",
  "./support-comments.js?v=9",
  "./support-comments.css?v=6",
  "./tools.js?v=256",
  "./deed.js?v=235",
  "./stats.js?v=18",
  "./deed.css?v=234",
  "./manifest.json",
  "./assets/hero-city.jpg",
  "./assets/profile.jpg",
  "./assets/book-gyeongmae.jpg",
  "./assets/book-auction30.jpg?v=3",
  "./assets/book-contracts10.jpg?v=1",
  "./assets/book-selfreg3.jpg?v=1",
  "./assets/book-1eok.jpg",
  "./assets/book-am.jpg",
  "./assets/book-imdae.jpg?v=7",
  "./assets/book-seoul.jpg?v=1",
  "./assets/book-gs.jpg",
  "./assets/book-oral.jpg?v=2",
  "./assets/book-csat-en.jpg?v=2",
  "./assets/book-csat-ko.jpg?v=2",
  "./assets/book-seoul-en.jpg?v=1",
  "./assets/book-comeback.jpg?v=1",
  "./assets/classu-thumb.jpg",
  "./assets/classu-cover.jpg",
  "./assets/auction/lgmetro.png",
  "./assets/auction/insville.png",
  "./assets/auction/doosan.png",
  "./assets/auction/daejam.png",
  "./assets/auction/centum.png",
  "./assets/auction/gwangmyeong.png",
  "./assets/auction/seongseo5.jpg",
  "./assets/auction/eobang.jpg",
  "./assets/auction/songrim.jpg",
  "./assets/auction/gangnam.jpg",
  "./assets/auction/goeun.jpg",
  "./assets/auction/luchestar.jpg",
  "./assets/class101-thumb.jpg",
  "./assets/icon-192.png",
  "./assets/icon-512.png",
  "./assets/icon-maskable-512.png",
  "./assets/apple-touch-icon.png",
  "./assets/favicon-32.png"
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(VERSION)
      .then((cache) => cache.addAll(SHELL))
      .then(() => self.skipWaiting())
      .catch(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => {
        /* 이전 버전 캐시(zlbu-hub-v*·예전 이름 캐시 포함)를 전부 지우고 지금 VERSION 하나만 남긴다. */
        const stale = keys.filter((key) => key !== VERSION);
        return Promise.all(stale.map((key) => caches.delete(key))).then(() => stale.length);
      })
      .then(() => self.clients.claim())
      .then(() => caches.keys())
      .then((left) => {
        /* 남은 캐시가 VERSION 하나뿐인지 확인 — 아직 남으면 한 번 더 지운다 */
        const rest = left.filter((key) => key !== VERSION);
        return rest.length ? Promise.all(rest.map((key) => caches.delete(key))) : null;
      })
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;

  const url = new URL(req.url);

  // 다른 사이트(유튜브 썸네일 등)는 그대로 네트워크로
  if (url.origin !== self.location.origin) return;

  // 문서: 항상 네트워크(캐시 우회) 우선, 실패하면 캐시
  if (req.mode === "navigate") {
    event.respondWith(
      fetch(new Request(req, { cache: "no-store" }))
        .then((res) => {
          const copy = res.clone();
          caches.open(VERSION).then((cache) => cache.put(req, copy)).catch(() => {});
          return res;
        })
        .catch(() => caches.match(req).then((hit) => hit || caches.match("./index.html")))
    );
    return;
  }

  // 정적 자산: 캐시 우선
  event.respondWith(
    caches.match(req).then((hit) => {
      if (hit) return hit;
      return fetch(req).then((res) => {
        if (res && res.status === 200 && res.type === "basic") {
          const copy = res.clone();
          caches.open(VERSION).then((cache) => cache.put(req, copy)).catch(() => {});
        }
        return res;
      });
    })
  );
});
