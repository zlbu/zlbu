/* 즐부 허브 — 탭 라우팅 · 앵커 이동 · 설치 · 오프라인 캐시 */
(function () {
  "use strict";

  /* ---------- 방문자 통계(GA4) 이벤트 ---------- */
  function track(name, params) {
    try {
      if (typeof window.gtag === "function") window.gtag("event", name, params || {});
    } catch (e) {}
  }

  var TABS = ["home", "videos", "deed", "lecture", "challenge"];
  var ALIAS = { tools: "home", calc: "home", risk: "home", store: "lecture", books: "lecture" };
  var buttons = Array.prototype.slice.call(document.querySelectorAll("[data-tab]"));
  var views = {
    home: document.getElementById("view-home"),
    videos: document.getElementById("view-videos"),
    deed: document.getElementById("view-deed"),
    lecture: document.getElementById("view-lecture"),
    challenge: document.getElementById("view-challenge")
  };

  function isValid(name) {
    return TABS.indexOf(name) !== -1;
  }

  function scrollToId(id) {
    var target = document.getElementById(id);
    if (!target) return;
    var top = target.getBoundingClientRect().top + window.pageYOffset - 58;
    window.scrollTo({ top: top < 0 ? 0 : top, behavior: "smooth" });
  }

  function activate(name, opts) {
    if (ALIAS[name]) name = ALIAS[name];
    if (!isValid(name)) name = "home";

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
    activate(isValid(initial) ? initial : "home", { push: false });
  }

  /* ---------- 홈 화면 설치 ---------- */
  var deferredPrompt = null;
  var btnTop = document.getElementById("installBtn");
  var btnCard = document.getElementById("installBtn2");

  function showInstallButtons(show) {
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
    if (!deferredPrompt) return;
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

  var isIOS = /iPad|iPhone|iPod/.test(navigator.userAgent);
  var standalone = window.matchMedia("(display-mode: standalone)").matches ||
    window.navigator.standalone === true;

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
    }
  }, true);

  /* ---------- 서비스 워커 ---------- */
  if ("serviceWorker" in navigator) {
    var secure = window.location.protocol === "https:" ||
      window.location.hostname === "localhost" ||
      window.location.hostname === "127.0.0.1";
    if (secure) {
      window.addEventListener("load", function () {
        navigator.serviceWorker.register("sw.js").catch(function () {});
      });
    }
  }
})();
