/* 즐부 허브 — Google Play 인앱결제 연결 (안드로이드 앱 WebView 전용)
 *
 * 앱(MainActivity)이 window.ZlbuBilling 을 주입하고, 아래 두 함수로 결과를 돌려줍니다.
 *   window.ZlbuBilling.purchase(productId)   구매창 열기
 *   window.ZlbuBilling.restore()             이미 산 비소모성 상품 다시 확인
 *   window.ZlbuBilling.syncProducts()        상품 목록·가격 다시 조회
 * 네이티브 → 웹 콜백 (window.ZlbuBillingReceive):
 *   onStoreReady(productsJson)   [{"id":"zlbu_pdf_gyeongmae","price":"₩7,000","title":"경매근육 PDF"}, ...]
 *   onPurchase(sku, state, purchaseToken)  state = "consumed"(후원) | "owned"(전자책)
 *                                          purchaseToken 은 앱이 넘겨줄 때만 있다(서버 구매 확인용)
 *   onPurchaseFailed(sku, message)
 *   onRestore(ownedJson)         ["zlbu_pdf_gyeongmae", ...]
 *
 * 브라우저(크롬·사파리·설치형 PWA)에는 이 다리가 없으므로, 결제는 기존 페이앱(카드·간편결제)으로
 * 그대로 열립니다. 이 파일은 앱 안에서만 쓰입니다.
 */
(function () {
  "use strict";

  /* 상품 목록 — Play Console 에 만든 상품 ID 와 반드시 같아야 합니다.
     won 은 표시용 기준가(원). 실제 청구 금액은 Play Console 가격이고, 앱은 Play 가 준
     지역화 가격(price)을 우선 보여 줍니다. */
  var SUPPORT = [
    { productId: "zlbu_support_1000", won: 1000, label: "1,000원", note: "커피 한 모금" },
    { productId: "zlbu_support_5000", won: 5000, label: "5,000원", note: "커피 한 잔" },
    { productId: "zlbu_support_10000", won: 10000, label: "10,000원", note: "응원 한 마디" },
    { productId: "zlbu_support_30000", won: 30000, label: "30,000원", note: "든든한 후원" },
    { productId: "zlbu_support_50000", won: 50000, label: "50,000원", note: "오래 쓰는 도구" }
  ];

  var BOOKS = [
    { productId: "zlbu_pdf_gyeongmae", id: "gyeongmae", won: 7000, title: "경매근육" },
    { productId: "zlbu_pdf_imdae", id: "imdae", won: 7000, title: "임대근육" },
    { productId: "zlbu_pdf_set", id: "set", won: 11000, title: "근육 2부작 세트" },
    /* 2026-12-23 『아무것도 아닌 암(앎)』 전자책 판매 중지 — 새 구매 버튼은 books.html PLAY_PIDS 에서 뺐다.
       이미 산 사람의 구매 복원(restore)이 깨지지 않도록 이 상품 ID 매핑만 남긴다. */
    { productId: "zlbu_pdf_am", id: "am", won: 7000, title: "아무것도 아닌 암(앎)" },
    /* 2026-12-20 『1억 근육』 전자책 판매 중지 — 새 구매 버튼은 books.html PLAY_PIDS 에서 뺐다.
       이미 산 사람의 구매 복원(restore)이 깨지지 않도록 이 상품 ID 매핑만 남긴다. */
    { productId: "zlbu_pdf_1eok", id: "1eok", won: 7000, title: "1억 근육" }
  ];

  /* 세트를 사면 두 권이 함께 열립니다. */
  var SET_INCLUDES = { set: ["gyeongmae", "imdae"] };
  var BOOK_BY_PRODUCT = {};
  for (var i = 0; i < BOOKS.length; i++) BOOK_BY_PRODUCT[BOOKS[i].productId] = BOOKS[i];
  for (var j = 0; j < SUPPORT.length; j++) BOOK_BY_PRODUCT[SUPPORT[j].productId] = SUPPORT[j];

  var hasBridge = !!(window.ZlbuBilling && typeof window.ZlbuBilling.purchase === "function");
  var catalog = {};          /* productId → { price, title } (Play 가 알려 준 실제 상품) */
  var owned = {};            /* bookId → true */
  var badges = [];           /* 응원 배지 [{ id, at }] — 응원 패스를 사면 앱에 남는다 */
  var pending = null;        /* 구매창이 열린 상품 */

  function emit(name, detail) {
    try { window.dispatchEvent(new CustomEvent("zlbu:" + name, { detail: detail || {} })); } catch (e) {}
  }

  function wonText(n) { return Number(n).toLocaleString("ko-KR") + "원"; }

  function parse(json, fallback) {
    try { var v = JSON.parse(json); return v == null ? fallback : v; } catch (e) { return fallback; }
  }

  function markOwned(productId) {
    var book = BOOK_BY_PRODUCT[productId];
    if (!book) return;
    var ids = SET_INCLUDES[book.id] || [book.id];
    for (var k = 0; k < ids.length; k++) owned[ids[k]] = true;
    try {
      localStorage.setItem("zlbu.ownedBooks", JSON.stringify(owned));
    } catch (e) {}
  }

  function supportDef(productId) {
    for (var i = 0; i < SUPPORT.length; i++) if (SUPPORT[i].productId === productId) return SUPPORT[i];
    return null;
  }

  /** 응원 패스를 사면 응원 배지가 남는다(디지털 상품 — 앱 안에서 보이는 혜택). */
  function markSupport(productId) {
    var def = supportDef(productId);
    if (!def) return;
    badges.push({ id: def.productId, won: def.won, label: def.label, at: new Date().toISOString().slice(0, 10) });
    try { localStorage.setItem("zlbu.supportBadges", JSON.stringify(badges)); } catch (e) {}
  }

  function loadBadges() {
    try {
      var saved = parse(localStorage.getItem("zlbu.supportBadges"), []);
      if (Array.isArray(saved)) badges = saved;
    } catch (e) {}
  }

  function loadOwned() {
    try {
      var saved = parse(localStorage.getItem("zlbu.ownedBooks"), {});
      if (saved && typeof saved === "object") owned = saved;
    } catch (e) {}
  }

  function available(productId) { return !!catalog[productId]; }

  /* Play 가 알려 준 가격(예: ₩10,000) 또는 기준가 */
  function priceText(productId) {
    var hit = catalog[productId];
    if (hit && hit.price) return hit.price;
    var def = BOOK_BY_PRODUCT[productId];
    return def ? wonText(def.won) : "";
  }

  function sync() {
    if (!hasBridge) return;
    try {
      if (typeof window.ZlbuBilling.syncProducts === "function") window.ZlbuBilling.syncProducts();
      else if (typeof window.ZlbuBilling.queryProducts === "function") window.ZlbuBilling.queryProducts();
    } catch (e) {}
  }

  function buy(productId) {
    if (!hasBridge) return false;
    if (!available(productId)) {
      emit("error", { productId: productId, message: "이 상품은 아직 준비 중입니다." });
      return false;
    }
    pending = productId;
    try {
      window.ZlbuBilling.purchase(productId);
      return true;
    } catch (e) {
      pending = null;
      emit("error", { productId: productId, message: "결제창을 열지 못했습니다." });
      return false;
    }
  }

  window.ZlbuBillingReceive = {
    onStoreReady: function (productsJson) {
      var list = parse(productsJson, []);
      catalog = {};
      for (var i = 0; i < list.length; i++) {
        if (list[i] && list[i].id) catalog[list[i].id] = list[i];
      }
      emit("ready", { catalog: catalog });
    },
    onPurchase: function (sku, state, purchaseToken) {
      pending = null;
      markOwned(sku);
      markSupport(sku);
      emit("purchase", { productId: sku, state: state || "owned", token: purchaseToken || "" });
    },
    onPurchaseFailed: function (sku, message) {
      pending = null;
      emit("error", { productId: sku || pending, message: message || "결제가 끝나지 않았습니다." });
    },
    onRestore: function (ownedJson) {
      var list = parse(ownedJson, []);
      for (var i = 0; i < list.length; i++) markOwned(list[i]);
      emit("ready", { catalog: catalog });
    }
  };

  loadOwned();
  loadBadges();
  if (hasBridge) {
    /* 앱 연결은 페이지가 뜨기 전에 끝나 있을 수 있어 첫 응답을 놓칠 수 있습니다.
       그래서 잠깐 동안 몇 번 더 물어봅니다(상품 조회는 값싼 호출입니다). */
    var tries = 0;
    (function ping() {
      sync();
      if (++tries < 6) setTimeout(ping, 700);
    })();
    window.addEventListener("load", function () { setTimeout(sync, 200); });
  }

  window.ZlbuPay = {
    isApp: hasBridge,
    SUPPORT: SUPPORT,
    BOOKS: BOOKS,
    hasBridge: function () { return hasBridge; },
    sync: sync,
    buy: buy,
    available: available,
    priceText: priceText,
    isOwned: function (bookId) { return !!owned[bookId]; },
    supportBadges: function () { return badges.slice(); },
    restore: function () {
      if (!hasBridge) return;
      try { window.ZlbuBilling.restore(); } catch (e) {}
    }
  };
})();
