/* 즐부 허브 — 탭 라우팅 · 앵커 이동 · 설치 · 오프라인 캐시 */
(function () {
  "use strict";

  /* ---------- 방문자 통계(GA4) 이벤트 ---------- */
  function track(name, params) {
    try {
      if (typeof window.gtag === "function") window.gtag("event", name, params || {});
    } catch (e) {}
  }

  /* ---------- 앱(안드로이드 앱 WebView) 안인지 판별 ---------- */
  var IS_APP = document.documentElement.classList.contains("is-app") ||
    /ZlbuHub\//i.test(navigator.userAgent) ||
    /(?:^|[?&])app=1(?:&|$)/.test(window.location.search);

  var TABS = ["auction", "analyze", "home", "videos", "deed", "lecture", "challenge", "admin"];
  var DEFAULT_TAB = "home";
  var ALIAS = { tools: "home", calc: "home", risk: "home", faq: "home", store: "lecture", books: "lecture" };
  var buttons = Array.prototype.slice.call(document.querySelectorAll("[data-tab]"));
  var views = {
    auction: document.getElementById("view-auction"),
    analyze: document.getElementById("view-analyze"),
    home: document.getElementById("view-home"),
    videos: document.getElementById("view-videos"),
    deed: document.getElementById("view-deed"),
    lecture: document.getElementById("view-lecture"),
    challenge: document.getElementById("view-challenge"),
    admin: document.getElementById("view-admin")
  };

  function isValid(name) {
    return TABS.indexOf(name) !== -1;
  }

  /* 관리자 탭 열람 권한 — 카카오 로그인으로 확인된 대표님(isOwner) 또는 이 기기의 대표 지정 */
  function canSeeAdmin() {
    try {
      if (window.ZLBU_AUTH && typeof window.ZLBU_AUTH.user === "function") {
        var u = window.ZLBU_AUTH.user();
        if (u && u.isOwner === true) return true;
      }
    } catch (e) {}
    try {
      return window.localStorage.getItem("zlbu_owner_stats") === "1";
    } catch (e) {
      return false;
    }
  }

  function scrollToId(id) {
    var target = document.getElementById(id);
    if (!target) return;
    var top = target.getBoundingClientRect().top + window.pageYOffset - 58;
    window.scrollTo({ top: top < 0 ? 0 : top, behavior: "smooth" });
  }

  function activate(name, opts) {
    if (ALIAS[name]) name = ALIAS[name];
    if (!isValid(name)) name = DEFAULT_TAB;
    /* 비관리자가 #admin 으로 직접 들어오면 홈으로 */
    if (name === "admin" && !canSeeAdmin()) {
      name = DEFAULT_TAB;
      try { history.replaceState(null, "", "#" + name); } catch (e) {}
    }

    TABS.forEach(function (key) {
      var view = views[key];
      if (!view) return;
      var on = key === name;
      if (on && view.hidden) {
        view.hidden = false;
        view.classList.remove("is-entering");
        void view.offsetWidth; // 애니메이션 재생
        view.classList.add("is-entering");
      } else if (!on) {
        view.hidden = true;
        view.classList.remove("is-entering");
      }
    });

    buttons.forEach(function (btn) {
      var on = btn.getAttribute("data-tab") === name;
      btn.classList.toggle("is-active", on);
      if (btn.getAttribute("role") === "tab") btn.setAttribute("aria-selected", on ? "true" : "false");
      if (on) {
        btn.setAttribute("aria-current", "page");
      } else {
        btn.removeAttribute("aria-current");
      }
      if (btn.classList.contains("tab")) btn.tabIndex = on ? 0 : -1;
    });

    var push = !opts || opts.push !== false;
    if (push) {
      var target = "#" + name;
      if (window.location.hash !== target) {
        try {
          history.replaceState(null, "", target);
        } catch (e) {
          window.location.hash = name;
        }
      }
      window.scrollTo({ top: 0, behavior: "auto" });
    }
    if (push) track("tab_view", { tab_name: name });
    try {
      window.dispatchEvent(new CustomEvent("zlbu:tab", { detail: name }));
    } catch (e) {}
  }

  buttons.forEach(function (btn) {
    btn.addEventListener("click", function () {
      activate(btn.getAttribute("data-tab"));
    });
    btn.addEventListener("keydown", function (ev) {
      if (ev.key !== "ArrowRight" && ev.key !== "ArrowLeft") return;
      var group = Array.prototype.slice.call(
        btn.closest("nav").querySelectorAll("[data-tab]")
      );
      var i = group.indexOf(btn);
      var next = ev.key === "ArrowRight" ? (i + 1) % group.length : (i - 1 + group.length) % group.length;
      ev.preventDefault();
      group[next].focus();
      activate(group[next].getAttribute("data-tab"));
    });
  });

  document.querySelectorAll("[data-go]").forEach(function (el) {
    el.addEventListener("click", function () {
      activate(el.getAttribute("data-go"));
    });
  });

  // 홈 안의 도구로 이동 (#calc · #risk)
  document.querySelectorAll("[data-scroll]").forEach(function (el) {
    el.addEventListener("click", function (ev) {
      ev.preventDefault();
      if (views.home.hidden) activate("home", { push: false });
      setTimeout(function () { scrollToId(el.getAttribute("data-scroll")); }, 40);
    });
  });

  window.addEventListener("hashchange", function () {
    var name = window.location.hash.replace("#", "");
    if (ALIAS[name] || isValid(name)) {
      activate(name, { push: false });
      if (ALIAS[name] === "home" && name !== "home") {
        setTimeout(function () { scrollToId(name); }, 60);
      }
    }
  });

  var initial = window.location.hash.replace("#", "");
  if (ALIAS[initial]) {
    activate(initial, { push: false });
    if (ALIAS[initial] === "home" && initial !== "home") {
      setTimeout(function () { scrollToId(initial); }, 120);
    }
  } else {
    activate(isValid(initial) ? initial : DEFAULT_TAB, { push: false });
  }

  /* ---------- 홈 화면 설치 ---------- */
  var deferredPrompt = null;
  var btnTop = document.getElementById("installBtn");
  var btnCard = document.getElementById("installBtn2");

  function showInstallButtons(show) {
    if (IS_APP) show = false;
    [btnTop, btnCard].forEach(function (b) {
      if (b) b.hidden = !show;
    });
  }

  window.addEventListener("beforeinstallprompt", function (ev) {
    ev.preventDefault();
    deferredPrompt = ev;
    showInstallButtons(true);
  });

  function promptInstall() {
    /* 안드로이드 크롬처럼 설치 팝업이 있는 브라우저는 팝업을 띄우고,
       아이폰·인앱 브라우저·팝업이 없는 브라우저는 안내 모달로 이어집니다. */
    if (!deferredPrompt) { openGuide(); return; }
    deferredPrompt.prompt();
    deferredPrompt.userChoice.then(function (choice) {
      if (choice && choice.outcome === "accepted") showInstallButtons(false);
      deferredPrompt = null;
    });
  }

  [btnTop, btnCard].forEach(function (b) {
    if (b) b.addEventListener("click", promptInstall);
  });

  window.addEventListener("appinstalled", function () {
    showInstallButtons(false);
  });

  var isIOS = /iPad|iPhone|iPod/.test(navigator.userAgent) ||
    (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
  var standalone = window.matchMedia("(display-mode: standalone)").matches ||
    window.navigator.standalone === true;
  /* 카카오톡·인스타그램·네이버 등 앱 안의 브라우저 — 사파리/크롬으로 넘겨야 설치됩니다 */
  var inAppBrowser = /KAKAOTALK|NAVER|Instagram|FBAN|FBAV|FB_IAB|Line\/|DaumApps|everytimeapp|Snapchat|Twitter/i.test(navigator.userAgent);

  /* 아이폰엔 beforeinstallprompt가 없어 설치 버튼이 영영 숨겨졌습니다.
     설치가 될 수 있는 화면이면 버튼을 띄우고, 누르면 안내 모달로 이어집니다. */
  if (!IS_APP && !standalone) showInstallButtons(true);

  /* ---------- 공유 링크 위 ‘홈 화면에 설치’ 버튼 (항상 노출) ---------- */
  var btnAnchor = document.getElementById("installTop");
  var anchorLabel = document.getElementById("installTopLabel");
  var guide = document.getElementById("installGuide");
  var guideBody = document.getElementById("installGuideBody");
  var guideTitle = document.getElementById("installGuideTitle");
  var guideCopy = document.getElementById("installGuideCopy");
  var guideClose = document.getElementById("installGuideClose");

  function closeGuide() { if (guide) guide.hidden = true; }

  function openGuide() {
    if (!guideBody) return;
    var ua = navigator.userAgent;
    var msg, title = "홈 화면에 설치하기", showCopy = false;
    if (standalone) {
      title = "이미 설치되어 있어요";
      msg = "이미 <b>홈 화면에 설치되어</b> 앱처럼 열리고 있습니다. 주소창 없이 전체 화면으로 쓰시면 됩니다.";
    } else if (inAppBrowser && /iPhone|iPad|iPod/i.test(ua)) {
      title = "Safari로 먼저 열어 주세요";
      msg = "지금은 <b>카카오톡·인스타그램 같은 앱 안의 브라우저</b>입니다. 아이폰은 <b>사파리에서만</b> 홈 화면에 추가할 수 있어요.<br><br>" +
        "① 오른쪽 위 <b>⋯</b>(또는 공유 아이콘)를 누릅니다.<br>" +
        "② <b>‘Safari로 열기’</b>를 누릅니다.<br>" +
        "③ 사파리에서 하단 <b>공유(□↑)</b> → <b>‘홈 화면에 추가’</b> → <b>‘추가’</b>를 누릅니다.";
      showCopy = true;
    } else if (/iPhone|iPad|iPod/i.test(ua)) {
      title = "아이폰은 공유(□↑)로 설치해요";
      msg = "사파리 하단의 <b>공유 아이콘(□↑)</b>을 누른 뒤 목록에서 <b>‘홈 화면에 추가’</b>를 고르고, 오른쪽 위 <b>‘추가’</b>를 누르면 앱처럼 열립니다.";
      showCopy = true;
    } else if (inAppBrowser) {
      title = "Chrome으로 먼저 열어 주세요";
      msg = "지금은 <b>앱 안의 브라우저</b>입니다. 안드로이드도 앱 안에서는 설치가 막히니 크롬으로 넘겨 주세요.<br><br>" +
        "① 오른쪽 위 <b>⋯</b> → <b>‘다른 브라우저로 열기’</b>(Chrome)<br>" +
        "② 크롬 오른쪽 위 <b>⋮</b> → <b>‘홈 화면에 추가’</b>(또는 ‘앱 설치’)<br>" +
        "③ <b>‘추가’ / ‘설치’</b>를 누릅니다.";
      showCopy = true;
    } else if (/Android/i.test(ua)) {
      msg = "크롬 오른쪽 위 <b>⋮ 메뉴</b>를 누른 뒤 <b>‘홈 화면에 추가’</b>(또는 ‘앱 설치’)를 선택하면 앱처럼 열립니다.<br><br>안드로이드 크롬에서는 설치 팝업이 자동으로 뜨기도 합니다. 잠시 뒤 다시 눌러 보세요.";
    } else {
      msg = "주소창 오른쪽의 <b>설치 아이콘</b>이나 브라우저 메뉴의 <b>‘설치’ / ‘홈 화면에 추가’</b>를 선택하면 앱처럼 열립니다.";
    }
    guideBody.innerHTML = msg;
    if (guideTitle) guideTitle.textContent = title;
    if (guideCopy) guideCopy.hidden = !showCopy;
    if (guide) guide.hidden = false;
  }

  if (guideCopy) {
    guideCopy.addEventListener("click", function () {
      copyText(SHARE_URL).then(function (ok) {
        if (ok) showToast("링크가 복사되었어요! 사파리 주소창에 붙여넣어 주세요.", true);
        else showToast("복사가 막혔어요. 주소를 길게 눌러 직접 복사해 주세요.", false);
      });
    });
  }

  if (btnAnchor) {
    btnAnchor.addEventListener("click", function () {
      if (deferredPrompt) { promptInstall(); return; }
      openGuide();
    });
  }
  if (guideClose) guideClose.addEventListener("click", closeGuide);
  if (guide) guide.addEventListener("click", function (ev) {
    if (ev.target === guide) closeGuide();
  });

  /* 앱 안에서는 설치 안내(상단 버튼·설치 카드)가 필요 없습니다 */
  if (IS_APP) {
    showInstallButtons(false);
    if (btnAnchor) {
      btnAnchor.hidden = true;
      btnAnchor.setAttribute("aria-hidden", "true");
    }
    var installCardEl = document.getElementById("installCard");
    if (installCardEl) installCardEl.hidden = true;
  }

  if (standalone && btnAnchor) {
    btnAnchor.classList.add("is-installed");
    if (anchorLabel) anchorLabel.textContent = "홈 화면에 설치됨";
    /* 홈 화면에서 연 PWA 는 브라우저입니다 — 설치는 이미 된 상태라 카드를 접습니다. */
    showInstallButtons(false);
    var installCardSa = document.getElementById("installCard");
    if (installCardSa) installCardSa.hidden = true;
  }

  if (isIOS && !standalone) {
    var card = document.getElementById("installCard");
    if (card) {
      var p = card.querySelector("p");
      if (p) p.textContent = "사파리 하단의 공유 버튼 → ‘홈 화면에 추가’를 누르면 앱처럼 열립니다.";
    }
  }

  /* ---------- 외부 링크 클릭 이벤트 ---------- */
  document.addEventListener("click", function (ev) {
    var el = ev.target;
    while (el && el !== document && el.tagName !== "A") el = el.parentNode;
    if (!el || el === document) return;
    var href = el.getAttribute("href") || "";
    if (href.indexOf("pf.kakao.com") !== -1 || href.indexOf("open.kakao.com") !== -1) {
      track("kakao_click", { link_text: (el.textContent || "").trim().slice(0, 40) });
    } else if (href.indexOf("book.html") !== -1) {
      track("book_click", { link_text: (el.textContent || "").trim().slice(0, 40) });
    } else if (href.indexOf("support.html") !== -1) {
      track("support_click", { link_text: (el.textContent || "").trim().slice(0, 40), place: IS_APP ? "app" : "web" });
    }
  }, true);

  /* ---------- 초대·공유 링크 (앱·허브 모두 같은 허브 주소) ---------- */
  /* 앱 안에서도 설치 링크가 아니라 즐부 허브 웹 주소를 복사·공유합니다.
     아이톄·안드로이드 상관없이 받는 사람이 브라우저에서 바로 열고 홈 화면에 추가할 수 있습니다. */
  var HUB_URL = "https://zlbu.kr/";
  var SHARE_URL = HUB_URL;
  var SHARE_LABEL = "즐부 허브 링크 복사";
  var COPIED_LABEL = "즐부 허브 링크가 복사되었어요!";
  var SHARE_NOTE = "친구·수강생에게 보내면 이 도구함이 그대로 열립니다";
  /* 공유·복사에 함께 실리는 안내멘트 — 주소만 붙여도 링크 미리보기(OG)에 같은 문구가 뜹니다 */
  var SHARE_TITLE = "즐부 — 실전 경·공매·셀프등기 무료 도구함";
  var SHARE_TEXT = "추천경매·물건분석·낙찰가 계산기·셀프등기·대출상담·인테리어까지, 회원가입 없이 무료로 보세요.";
  /* 복사는 [안내멘트 + 주소] 한 덩어리로 — 카톡에 붙여넣으면 문구와 미리보기가 함께 간다 */
  var SHARE_CLIP = SHARE_TEXT + "\n" + SHARE_URL;

  var toastEl = document.getElementById("toast");
  var toastTimer = 0;
  /* ok === true → 초록(성공), ok === false → 주황(주의), ok === undefined → 금색(안내) */
  function showToast(msg, ok) {
    if (!toastEl) return;
    toastEl.textContent = msg;
    toastEl.style.borderColor =
      ok === true
        ? "rgba(111, 206, 158, 0.5)"
        : ok === false
          ? "rgba(255, 122, 60, 0.55)"
          : "rgba(174, 132, 44, 0.55)";
    toastEl.style.color = ok === true ? "#15764a" : ok === false ? "#a8450f" : "#7d5a12";
    toastEl.classList.add("is-on");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { toastEl.classList.remove("is-on"); }, 2400);
  }

  /* i18n.js 가 고른 언어(ko/en)에 맞는 문구 — 사전이 없거나 한국어면 ko 문구 그대로 */
  function L(key, ko) {
    try {
      var I = window.ZLBU_I18N;
      if (I && I.lang && I.lang() === "en") {
        var v = I.t(key);
        if (v) return v;
      }
    } catch (e) {}
    return ko;
  }

  /* 구형 브라우저·비보안 컨텍스트용 복사 폴백 */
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
    var sel = document.getSelection();
    var prev = sel && sel.rangeCount ? sel.getRangeAt(0) : null;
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
    if (prev && sel && sel.rangeCount === 0) {
      try { sel.addRange(prev); } catch (e) {}
    }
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

  var shareBtn = document.getElementById("shareLink");
  var shareLabel = document.getElementById("shareLabel");
  var shareNote = document.getElementById("shareNote");
  var shareMore = document.getElementById("shareMore");
  var labelTimer = 0;

  if (shareLabel) shareLabel.textContent = L("share.shareLabel", SHARE_LABEL);
  if (shareNote) {
    if (IS_APP) {
      shareNote.hidden = true;
      shareNote.setAttribute("aria-hidden", "true");
    } else {
      shareNote.textContent = L("share.shareNote", SHARE_NOTE);
    }
  }
  if (shareBtn) shareBtn.setAttribute("aria-label", L("share.shareLabel", SHARE_LABEL));

  function flashCopied() {
    if (!shareBtn || !shareLabel) return;
    shareBtn.classList.add("is-copied");
    shareLabel.textContent = L("share.copied", COPIED_LABEL);
    clearTimeout(labelTimer);
    labelTimer = setTimeout(function () {
      shareBtn.classList.remove("is-copied");
      shareLabel.textContent = L("share.shareLabel", SHARE_LABEL);
    }, 2600);
  }

  if (shareBtn) {
    shareBtn.addEventListener("click", function () {
      copyText(SHARE_CLIP).then(function (ok) {
        track("invite_copy", { ok: ok, target: IS_APP ? "app" : "web" });
        if (ok) {
          showToast(COPIED_LABEL, true);
          flashCopied();
        } else {
          showToast("복사가 막혔어요. 주소를 직접 복사해 주세요.", false);
          try { window.prompt("아래 주소를 복사해 붙여넣어 주세요", SHARE_URL); } catch (e) {}
        }
      });
    });
  }

  /* 모바일에서는 공유 시트도 함께 제공. 앱(WebView)에서는 navigator.share 가 없어도
     오른쪽 [공유] 버튼은 항상 그대로 두고, 누르면 링크 복사로 동작합니다. */
  if (shareMore && (navigator.share || IS_APP)) {
    shareMore.hidden = false;
    shareMore.addEventListener("click", function () {
      if (navigator.share) {
        navigator.share({ title: SHARE_TITLE, text: SHARE_TEXT, url: SHARE_URL }).then(
          function () { track("invite_share", { method: "sheet", target: IS_APP ? "app" : "web" }); },
          function () {}
        );
        return;
      }
      /* WebView 등 공유 시트가 없는 환경: 링크 복사로 대신 */
      copyText(SHARE_CLIP).then(function (ok) {
        track("invite_share", { method: "copy", ok: ok, target: IS_APP ? "app" : "web" });
        if (ok) {
          showToast("링크가 복사되었어요! 카톡·문자에 붙여넣어 주세요.", true);
          flashCopied();
        } else {
          showToast("복사가 막혔어요. 주소를 직접 복사해 주세요.", false);
          try { window.prompt("아래 주소를 복사해 붙여넣어 주세요", SHARE_URL); } catch (e) {}
        }
      });
    });
  }

  /* ---------- 「웹툰」 준비 중 안내 (data-webtoon-soon="1") · 2026-12-29
     webtoon.zlbu.kr 이 아직 배포 전이라 가짜 404 링크로 보내지 않는다.
     배포가 열리면 마크업의 data-webtoon-soon 을 "0" 으로 바꾸면 data-webtoon-href 로 열린다. */
  var soonEls = Array.prototype.slice.call(document.querySelectorAll("[data-webtoon-soon]"));
  soonEls.forEach(function (el) {
    el.addEventListener("click", function (ev) {
      if (el.getAttribute("data-webtoon-soon") === "1") {
        ev.preventDefault();
        showToast(
          L("toast.webtoonSoon", "매일 저녁 8시 연재 오픈 준비 중이에요"),
          undefined
        );
        track("webtoon_soon", { from: el.getAttribute("data-stat") || "nav" });
        return;
      }
      var href = el.getAttribute("data-webtoon-href") || "";
      if (!href) return;
      ev.preventDefault();
      try {
        window.open(href, "_blank", "noopener");
      } catch (e) {
        window.location.href = href;
      }
    });
  });

  /* ---------- 서비스 워커 ---------- */
  if ("serviceWorker" in navigator) {
    var secure = window.location.protocol === "https:" ||
      window.location.hostname === "localhost" ||
      window.location.hostname === "127.0.0.1";
    if (secure) {
      window.addEventListener("load", function () {
        var hadController = !!navigator.serviceWorker.controller;
        var reloaded = false;
        navigator.serviceWorker.addEventListener("controllerchange", function () {
          if (hadController && !reloaded) {
            reloaded = true;
            window.location.reload();
          }
        });
        navigator.serviceWorker.register("sw.js", { updateViaCache: "none" })
          .then(function (reg) { try { reg.update(); } catch (_) {} })
          .catch(function () {});
      });
    }
  }
})();
