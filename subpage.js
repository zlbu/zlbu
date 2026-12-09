/* ============================================================
   즐부 허브 — 모든 페이지 공통 상단 [공유] 버튼
   (홈·추천경매·물건분석·무료강의·셀프등기·책·상담 탭과 독립 페이지)
   ------------------------------------------------------------
   1) 상단 [공유] 버튼
      · navigator.share 가 있으면 공유 시트를 연다
      · 없으면(앱 WebView·구형 브라우저) 주소를 클립보드에 복사하고 토스트로 알린다
   2) 공유 주소는 이 페이지의 주소 — 물건분석에서 넘어온 물건번호·법원·주소는
      함께 실어 보내 받는 사람도 같은 물건으로 열리게 한다 (이름·소득 같은 입력값은
      주소에 담기지 않고 이 기기에만 남는다)
   ============================================================ */
(function () {
  "use strict";

  var SHARE_PARAMS = ["caseNo", "case", "court", "itemNo", "addr", "address", "area"];

  function track(name, params) {
    try {
      if (typeof window.gtag === "function") window.gtag("event", name, params || {});
    } catch (e) {}
  }

  function toastEl() {
    var t = document.getElementById("toast");
    if (t) return t;
    /* 토스트 자리가 없는 페이지 — 공유 안내가 묻히지 않게 하나 만들어 둔다 */
    t = document.createElement("div");
    t.id = "toast";
    t.className = "toast";
    t.setAttribute("role", "status");
    t.setAttribute("aria-live", "polite");
    t.style.cssText = "position:fixed;left:50%;bottom:calc(96px + env(safe-area-inset-bottom,0px));transform:translate(-50%,14px);z-index:120;max-width:calc(100% - 32px);padding:12px 16px;border-radius:999px;background:rgba(10,18,32,.97);border:1px solid rgba(111,206,158,.5);color:#dcf7e8;font-size:13px;font-weight:700;text-align:center;opacity:0;pointer-events:none;transition:opacity .18s,transform .18s;box-shadow:0 12px 30px -12px rgba(0,0,0,.9)";
    document.body.appendChild(t);
    return t;
  }

  function showToast(msg, ok) {
    var t = toastEl();
    if (!t) return;
    t.textContent = msg;
    t.style.borderColor = ok === false ? "rgba(255, 122, 60, 0.55)" : "rgba(111, 206, 158, 0.5)";
    t.style.color = ok === false ? "#ffd9c6" : "#dcf7e8";
    t.classList.add("is-on");
    /* 페이지마다 토스트 CSS 가 달라서 위치·투명도는 여기서 직접 맞춘다 */
    t.style.opacity = "1";
    t.style.transform = "translate(-50%,0)";
    clearTimeout(showToast.__t);
    showToast.__t = setTimeout(function () {
      t.classList.remove("is-on");
      t.style.opacity = "";
      t.style.transform = "";
    }, 2600);
  }

  /* 다른 스크립트에서도 쓸 수 있게 */
  window.zlbuToast = showToast;

  function legacyCopy(text) {
    var ok = false;
    var ta = document.createElement("textarea");
    ta.value = text;
    ta.setAttribute("readonly", "");
    ta.style.position = "fixed";
    ta.style.top = "0";
    ta.style.left = "-9999px";
    ta.style.fontSize = "16px";
    ta.style.opacity = "0";
    document.body.appendChild(ta);
    try {
      ta.contentEditable = "true";
      ta.focus();
      ta.select();
      ta.setSelectionRange(0, text.length);
      ok = document.execCommand("copy");
    } catch (e) {
      ok = false;
    }
    document.body.removeChild(ta);
    return ok;
  }

  function copyText(text) {
    if (navigator.clipboard && navigator.clipboard.writeText && window.isSecureContext) {
      return navigator.clipboard.writeText(text).then(
        function () { return true; },
        function () { return legacyCopy(text); }
      );
    }
    return Promise.resolve(legacyCopy(text));
  }

  /* 이 페이지 주소 — 물건을 함께 보낼 때만 그 값도 붙이고, 홈의 탭(#analyze 등)은 그대로 실어 보낸다 */
  function shareUrl() {
    var path = window.location.pathname.replace(/index\.html$/, "");
    var url = window.location.origin + path;
    /* 홈은 탭 해시까지 붙이지 않고 도구함 첫 화면 주소 그대로 공유한다 */
    if (/^\/zlbu\/?$/.test(path)) return window.location.origin + "/zlbu/";
    var q = [];
    try {
      var s = new URLSearchParams(window.location.search);
      SHARE_PARAMS.forEach(function (k) {
        var v = s.get(k);
        if (v) q.push(k + "=" + encodeURIComponent(v));
      });
    } catch (e) {}
    if (q.length) url += "?" + q.join("&");
    var hash = String(window.location.hash || "");
    if (hash && hash !== "#") url += hash;
    return url;
  }

  var btn = document.getElementById("pageShare");
  if (!btn) return;

  var baseTitle = btn.getAttribute("data-share-title") || document.title;
  /* 홈처럼 안내멘트를 따로 둔 페이지는 data-share-text 를 싣고, 없으면 페이지 제목을 쓴다 */
  var shareText = btn.getAttribute("data-share-text") || baseTitle;
  var timer = 0;

  function flashCopied() {
    btn.classList.add("is-copied");
    var label = btn.querySelector("b") || btn.querySelector("span");
    if (label) {
      var was = label.textContent;
      label.textContent = "복사됨";
      clearTimeout(timer);
      timer = setTimeout(function () {
        btn.classList.remove("is-copied");
        label.textContent = was;
      }, 2400);
    }
  }

  function copyShare() {
    var url = shareUrl();
    copyText(url).then(function (ok) {
      track("page_share", { method: "copy", ok: ok, page: window.location.pathname });
      if (ok) {
        showToast("링크가 복사되었어요 — 카톡·문자에 붙여넣어 주세요.", true);
        flashCopied();
      } else {
        showToast("복사가 막혔어요. 주소창의 주소를 직접 복사해 주세요.", false);
        try { window.prompt("아래 주소를 복사해 붙여넣어 주세요", url); } catch (e) {}
      }
    });
  }

  btn.addEventListener("click", function () {
    if (navigator.share) {
      var data = {
        title: baseTitle,
        text: shareText,
        url: shareUrl()
      };
      navigator.share(data).then(
        function () { track("page_share", { method: "sheet", ok: true, page: window.location.pathname }); },
        function (err) {
          /* 사용자가 공유를 취소(AbortError)한 것이면 그대로 두고, 다른 실패는 복사로 대신한다 */
          if (err && err.name === "AbortError") return;
          copyShare();
        }
      );
      return;
    }
    copyShare();
  });

  /* 공유 시트가 없고 클립보드도 막힌 환경(비보안 컨텍스트)은 copyText 안에서 처리한다 */
  if (!navigator.share && !(navigator.clipboard && navigator.clipboard.writeText)) {
    btn.setAttribute("aria-label", "이 페이지 주소 복사");
  }
})();
