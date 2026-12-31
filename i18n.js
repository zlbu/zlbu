/* 즐부 허브 — 한국어 / English 언어 전환 (2026-12-29 · 상단 KR / EN 토글)
 * ------------------------------------------------------------------
 *  · 기본은 한국어(KR). 토글을 누르면 이 기기에 기억(localStorage "zlbu_lang")하고
 *    헤더 · 히어로 제목/설명 · 홈 카드 전체 · 운세·트렌드·웹툰(썰물)·수면(Healu Sleep) 4총사 · 하단 탭이
 *    즉시 영어(EN)로 바뀐다. 다시 누르면 한국어로 돌아온다.
 *  · 바뀌는 요소는 마크업에 data-i18n(텍스트) · data-i18n-html(태그 포함) · data-i18n-title(툴팁)이 붙은 것만.
 *    처음 한국어 원문은 data-ko-txt 등에 보관해 두었다가 되돌릴 때 쓴다.
 *  · 추천경매 물건의 주소·단지명처럼 데이터 고유명사는 그대로 둔다.
 *  · 다른 스크립트가 쓰는 공개 API: window.ZLBU_I18N.lang() · .t(key) · .setLang("ko"|"en")
 */
(function () {
  "use strict";

  var KEY = "zlbu_lang";
  var EN = {
    "brand.tagline": "Free auction & self-registration toolkit",
    "hdr.install": "Add to Home",
    "hdr.share": "Share",
    "hdr.support": "Donate",

    "nav.home": "Home",
    "nav.auction": "Auctions",
    "nav.analyze": "Analyze",
    "nav.videos": "Videos",
    "nav.deed": "Self-Reg",
    "nav.lecture": "Books",
    "nav.challenge": "Challenge",
    "nav.fate": "Fate",
    "nav.trend": "Trends",
    "nav.webtoon": "Webtoon · Sseolmul",
    "nav.webtoonTitle": "Sseolmul — Zlbu economy webtoon",
    "nav.sleep": "Sleep",
    "nav.sleepTitle": "Sleep · Healu Sleep — Healu sleep music & 3D sleep rooms",
    "nav.admin": "Admin",

    "hero.eyebrow": "Hands-on auction & public sale — from theory to registration and eviction · Zlbu",
    "hero.title": "Auctions · public sale · <span style=\"white-space:nowrap\">self-reg</span><br><em>Free toolkit</em>",
    "hero.desc": "Recommended auctions, property analysis, bid-profit calculator, self-registration, loan advisors and interior matching — free, no sign-up.",

    "card.auction.t": "Auctions",
    "card.auction.s": "Apartment auctions by price range",
    "card.calc.t": "Bid & Profit Calc",
    "card.calc.s": "After-tax return",
    "card.risk.t": "Title Red Flags",
    "card.risk.s": "5-second check",
    "card.deed.t": "Self-Registration",
    "card.deed.s": "Documents & fees",
    "card.videos.t": "Free Lectures",
    "card.videos.s": " videos",

    "card.loan.t": "Loan Advisor",
    "card.loan.s": "Auto-filled from case no.",
    "card.interior.t": "Interior Match",
    "card.interior.s": "One local partner",

    "quad.challenge.t": "Search Challenge",
    "quad.challenge.s": "1 case a day · starts on the 1st",
    "quad.analyze.t": "Property Analysis",
    "quad.analyze.s": "Auction & public sale · 8 checks",
    "quad.checksheet.t": "Final Check Sheet",
    "quad.checksheet.s": "15 cases → 2 charts, graph save",
    "quad.consult.t": "1:1 Consult <em class=\"hero__quadBadge\">₩100k</em>",
    "quad.consult.s": "60 min · KakaoTalk after payment",

    "tri.fate.t": "Fortune · FateLens",
    "tri.fate.d": "Saju, tarot & dreams — lucky days, today's color, fate number",
    "tri.fate.s": "Saju · face & palm · tarot · I Ching",
    "tri.trend.t": "Trends · TrendLens",
    "tri.trend.d": "12 money genres by views · Global\u00a0&\u00a0Korea TOP 100",
    "tri.trend.s": "Long-form & Shorts · daily",
    "tri.webtoon.t": "Webtoon · Sseolmul",
    "tri.webtoon.d": "New episode every Friday at 8 PM KST",
    "tri.webtoon.s": "Read now →",
    "tri.webtoon.title": "Sseolmul — Zlbu economy webtoon",
    "tri.sleep.t": "Sleep · Healu Sleep",
    "tri.sleep.d": "Sleep music & 20 quiet 3D rooms",
    "tri.sleep.s": "Listen now →",
    "tri.sleep.title": "Sleep · Healu Sleep — Healu sleep music & 20 quiet 3D rooms",

    "card.books.t": "Zlbu Books (PDF)",
    "card.books.s": "One book ₩7,000 — incl. English editions<br>Set ₩11,000 · Toolkit pack ₩19,000 · instant download",
    "card.support.t": "Support Zlbu &#10084;",
    "card.support.s": "Keeps the free tools & lectures open · from a cup of coffee",

    "share.installLabel": "Install to Home Screen",
    "share.installSub": "Opens full-screen like an app, with no address bar",
    "share.shareLabel": "Copy Zlbu invite link",
    "share.shareNote": "Friends and students who open it get this toolkit as is",
    "share.shareMore": "Share",
    "share.copied": "Zlbu hub link copied!",

    "tab.home": "Home",
    "tab.auction": "Auctions",
    "tab.analyze": "Analyze",
    "tab.videos": "Lectures",
    "tab.deed": "Self-Reg",
    "tab.lecture": "Books",
    "tab.challenge": "Challenge",
    "tab.admin": "Admin",

    "toast.webtoonSoon": "The webtoon series updates every Friday at 8 PM KST — coming soon!"
  };

  function read() {
    try {
      return window.localStorage.getItem(KEY) === "en" ? "en" : "ko";
    } catch (e) {
      return "ko";
    }
  }

  function lang() {
    return read();
  }

  /* 영어일 때만 영어 문구를, 한국어면 null 을 돌려준다 (호출한 쪽이 한국어 원문을 쓰도록) */
  function t(key) {
    if (read() !== "en") return null;
    return Object.prototype.hasOwnProperty.call(EN, key) ? EN[key] : null;
  }

  function each(sel, fn) {
    Array.prototype.forEach.call(document.querySelectorAll(sel), fn);
  }

  /* auth.js 가 상단에 그리는 로그인 버튼 — 비로그인 라벨만 고른 언어로 바꾼다 */
  function patchAuthBtn() {
    var ab = document.getElementById("zlbuAuthBtn");
    if (!ab) return;
    var logged = false;
    try {
      logged = !!(window.ZLBU_AUTH && window.ZLBU_AUTH.user && window.ZLBU_AUTH.user());
    } catch (e) {}
    if (logged) return;
    var en = read() === "en";
    var sp = ab.querySelector("span");
    var want = en ? "Log in" : "로그인";
    if (sp && sp.textContent !== want) sp.textContent = want;
    var aria = en ? "Sign in with Kakao or Google" : "카카오·구글로 로그인";
    if (ab.getAttribute("aria-label") !== aria) ab.setAttribute("aria-label", aria);
  }

  function apply() {
    var en = read() === "en";
    var root = document.documentElement;
    root.lang = en ? "en" : "ko";
    root.setAttribute("data-lang", en ? "en" : "ko");

    each("[data-i18n]", function (el) {
      var k = el.getAttribute("data-i18n");
      if (!el.hasAttribute("data-ko-txt")) el.setAttribute("data-ko-txt", el.textContent);
      el.textContent = en && EN[k] != null ? EN[k] : el.getAttribute("data-ko-txt");
    });
    each("[data-i18n-html]", function (el) {
      var k = el.getAttribute("data-i18n-html");
      if (!el.hasAttribute("data-ko-html")) el.setAttribute("data-ko-html", el.innerHTML);
      el.innerHTML = en && EN[k] != null ? EN[k] : el.getAttribute("data-ko-html");
    });
    each("[data-i18n-title]", function (el) {
      var k = el.getAttribute("data-i18n-title");
      if (!el.hasAttribute("data-ko-title")) el.setAttribute("data-ko-title", el.getAttribute("title") || "");
      el.setAttribute("title", en && EN[k] != null ? EN[k] : el.getAttribute("data-ko-title"));
    });
    each("[data-lang-toggle]", function (btn) {
      btn.setAttribute("aria-pressed", en ? "true" : "false");
    });
    patchAuthBtn();
  }

  function setLang(next) {
    var v = next === "en" ? "en" : "ko";
    try {
      window.localStorage.setItem(KEY, v);
    } catch (e) {}
    apply();
  }

  document.addEventListener("click", function (ev) {
    var b = ev.target && ev.target.closest ? ev.target.closest("[data-lang-toggle]") : null;
    if (!b) return;
    ev.preventDefault();
    setLang(read() === "en" ? "ko" : "en");
  });

  apply();

  /* auth.js 상태가 바뀌면 로그인 버튼 라벨을 다시 맞춘다 */
  try {
    if (window.ZLBU_AUTH && typeof window.ZLBU_AUTH.onChange === "function") {
      window.ZLBU_AUTH.onChange(function () {
        patchAuthBtn();
      });
    }
  } catch (e) {}
  setTimeout(patchAuthBtn, 500);
  setTimeout(patchAuthBtn, 1800);
  try {
    var ab0 = document.getElementById("zlbuAuthBtn");
    if (ab0 && window.MutationObserver) {
      new MutationObserver(function () {
        patchAuthBtn();
      }).observe(ab0, { childList: true, subtree: true });
    }
  } catch (e) {}

  window.ZLBU_I18N = { lang: lang, t: t, setLang: setLang, apply: apply };
})();
