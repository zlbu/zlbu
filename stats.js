/* 즐부 허브 — 대표 전용 방문자 통계 · 클릭 집계 · 관리자 점검창
   - 카운터: abacus.jasoncameron.dev (무료·키 없음·CORS 허용, 응답 {"value":N})
   - 일반 방문자: 배지 숨김, 하루 1회만 방문 집계, 구매·전환 링크 클릭 집계
   - 대표 기기(zlbu_owner_stats="1"): 조회만 하므로 대표 접속·클릭으로 수치가 오르지 않음
   - 대표 지정: ?admin=zlbu · ?owner=1 로 한 번 접속, 또는 좌상단 '즐부' 로고 5회 연속 탭(토글)
   - 배지(오늘 N · 총 N)를 누르면 관리자 점검창이 열린다 */
(function () {
  "use strict";

  /* ================= 설정 ================= */
  var API = "https://abacus.jasoncameron.dev";
  var NS = window.ZLBU_STATS_NS || "zlbu.github.io";   /* 카운터 네임스페이스(사이트 도메인) */
  var TOTAL_KEY = "total";                /* 총 방문자 */
  var DAILY_PREFIX = "daily-";            /* 오늘 방문자: daily-YYYY-MM-DD (KST) */
  var CLICK_PREFIX = "click-";            /* 링크 클릭: click-<key> */
  var OWNER_KEY = "zlbu_owner_stats";
  var VISIT_KEY = "zlbu_visit_day";
  var REFRESH_MS = 45000;                 /* 배지 자동 갱신 */
  var TAP_GAP_MS = 1500;                  /* 로고 연속 탭 허용 간격 */
  var PANEL_TTL_MS = 5 * 60 * 1000;       /* 점검창 클릭 수치 캐시 유효시간 */
  var OPEN_TTL_MS = 60 * 1000;            /* 점검창을 열 때 백그라운드 재확인 기준(1분) */
  var VISIT_STALE_MS = 24 * 60 * 60 * 1000; /* 방문 수치 캐시는 하루까지 표시용으로만 사용 */
  var CACHE_KEY = "zlbu_clk_cache";

  /* ================= 클릭 집계 항목 ================= */
  var CLICK_ITEMS = [
    { g: "책 구매", key: "book-gyeongmae", label: "『경매근육』 종이·PDF" },
    { g: "책 구매", key: "book-imdae", label: "『임대근육』 세트·출간알림" },
    { g: "책 구매", key: "book-1eok", label: "『1억 근육』" },
    { g: "책 구매", key: "book-am", label: "『아무것도 아닌 암(앎)』" },
    { g: "책 구매", key: "book-set", label: "근육 2부작 세트 안내" },

    { g: "서비스·상담", key: "link-kmong", label: "크몽 1:1 컨설팅" },
    { g: "서비스·상담", key: "link-soomgo", label: "숨고 상담" },
    { g: "서비스·상담", key: "link-kakao", label: "카카오톡 1:1 상담" },
    { g: "서비스·상담", key: "link-openchat", label: "카카오톡 오픈채팅" },
    { g: "서비스·상담", key: "link-consult-form", label: "1:1 상담 결제(10만원)" },
    { g: "서비스·상담", key: "link-classu", label: "클래스유 수강" },
    { g: "서비스·상담", key: "link-class101", label: "클래스101 수강" },

    { g: "무료강의", key: "link-youtube", label: "유튜브 채널" },
    { g: "무료강의", key: "link-youtube-videos", label: "유튜브 영상 카드" },
    { g: "무료강의", key: "link-youtube-playlists", label: "유튜브 재생목록" },
    { g: "무료강의", key: "link-healu", label: "힐유 수면 채널" },

    { g: "채널", key: "link-channels", label: "블로그·카페·브런치·티스토리·인스타" },

    { g: "공유·설치", key: "ui-share", label: "허브 링크 공유" },
    { g: "공유·설치", key: "ui-install", label: "앱 설치" }
  ];

  var badge = document.getElementById("visitStat");
  var elToday = document.getElementById("visitToday");
  var elTotal = document.getElementById("visitTotal");
  if (!badge || !elToday || !elTotal) return;

  /* ================= 저장소 (차단 환경에서도 스크립트는 계속 동작) ================= */
  function lsGet(k) { try { return window.localStorage.getItem(k); } catch (e) { return null; } }
  function lsSet(k, v) { try { window.localStorage.setItem(k, v); return true; } catch (e) { return false; } }
  function lsDel(k) { try { window.localStorage.removeItem(k); } catch (e) {} }

  /* ================= 한국 시간 날짜(YYYY-MM-DD) ================= */
  function kstToday() {
    try {
      var s = new Intl.DateTimeFormat("en-CA", {
        timeZone: "Asia/Seoul", year: "numeric", month: "2-digit", day: "2-digit"
      }).format(new Date());
      if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
    } catch (e) {}
    var d = new Date(Date.now() + 9 * 3600 * 1000);
    function p(n) { return (n < 10 ? "0" : "") + n; }
    return d.getUTCFullYear() + "-" + p(d.getUTCMonth() + 1) + "-" + p(d.getUTCDate());
  }

  function kstStamp(ms) {
    var d = typeof ms === "number" && ms > 0 ? new Date(ms) : new Date();
    var today = kstToday();
    try {
      var t = new Intl.DateTimeFormat("en-GB", {
        timeZone: "Asia/Seoul", hour: "2-digit", minute: "2-digit", hour12: false
      }).format(d);
      return today + " " + t;
    } catch (e) { return today; }
  }

  function isOwner() { return lsGet(OWNER_KEY) === "1"; }

  function fmt(n) {
    if (n === null || typeof n === "undefined" || isNaN(n)) return "–";
    return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  }

  /* 화면 표시값 — 값이 있으면 숫자, 없으면 확인 중(…) / 확인 실패(–) */
  function shown(n, busy) {
    if (typeof n === "number" && !isNaN(n)) return fmt(n);
    return busy ? "…" : "–";
  }

  /* ================= 카운터 API ================= */
  function counter(path, opts) {
    var o = opts || {};
    return fetch(API + path, {
      method: "GET",
      mode: "cors",
      cache: "no-store",
      credentials: "omit",
      referrerPolicy: "no-referrer",
      keepalive: !!o.keepalive
    }).then(function (res) {
      if (res.status === 404) return { value: 0 };     /* 아직 없는 키 = 0 */
      if (!res.ok) throw new Error("HTTP " + res.status);
      return res.json();
    }).then(function (json) {
      return json && typeof json.value === "number" ? json.value : null;
    });
  }

  function hit(key) {
    return counter("/hit/" + NS + "/" + key, { keepalive: true });
  }

  function read(key, tries) {
    return counter("/get/" + NS + "/" + key).catch(function () {
      /* 한도 초과·일시 오류는 한 번만 잠시 뒤 재시도 */
      if ((tries || 0) > 0) return null;
      return new Promise(function (res) { window.setTimeout(res, 2500); })
        .then(function () { return read(key, 1); });
    });
  }

  /* ================= 방문 집계: 브라우저·날짜당 1회, 대표 모드에서는 조회만 ================= */
  function countVisit() {
    if (isOwner()) return;                            /* 대표 접속은 집계 제외 */
    var today = kstToday();
    if (lsGet(VISIT_KEY) === today) return;            /* 같은 날 재방문·새로고침 제외 */
    lsSet(VISIT_KEY, today);
    hit(TOTAL_KEY).catch(function () {});
    hit(DAILY_PREFIX + today).catch(function () {});
  }

  /* ================= 헤더 배지 ================= */
  var timer = 0;

  function paintBadge(todayN, totalN, busy) {
    elToday.textContent = shown(todayN, busy);
    elTotal.textContent = shown(totalN, busy);
    var label = "오늘 방문자 " +
      (typeof todayN === "number" ? todayN + "명" : (busy ? "확인 중" : "집계 중")) +
      ", 총 방문자 " +
      (typeof totalN === "number" ? totalN + "명" : (busy ? "확인 중" : "집계 중")) +
      " · 관리자 점검창 열기";
    badge.setAttribute("aria-label", label);
    badge.setAttribute("title", label);
  }

  /* ================= 마지막 값 바로 표시(SWR) =================
     localStorage에 남겨 둔 직전 수치를 즉시 보여 주고, 네트워크 응답이 오면
     조용히 최신값으로 교체한다. 그래서 점검창이 열리는 순간 –로 비어 보이지 않는다. */
  function cachedToday() {
    if (clickCache.todayDay !== kstToday()) return null;   /* 어제 값은 오늘 방문으로 쓰지 않음 */
    if (typeof clickCache.today !== "number") return null;
    if (clickCache.vAt && Date.now() - clickCache.vAt > VISIT_STALE_MS) return null;
    return clickCache.today;
  }

  function cachedTotal() {
    if (typeof clickCache.total !== "number") return null;
    if (clickCache.vAt && Date.now() - clickCache.vAt > VISIT_STALE_MS) return null;
    return clickCache.total;
  }

  function paintVisits(busy) {
    var t = cachedToday();
    var n = cachedTotal();
    paintBadge(t, n, busy);
    if (pToday) pToday.textContent = shown(t, busy);
    if (pTotal) pTotal.textContent = shown(n, busy);
    if (pStamp) {
      if (clickCache.vAt) {
        pStamp.textContent = kstStamp(clickCache.vAt) + " 기준 · 방문자는 실시간" + (busy ? " · 새로 확인 중" : "");
      } else {
        pStamp.textContent = busy ? "확인 중" : "–";
      }
    }
  }

  function applyVisits(todayN, totalN) {
    if (typeof todayN === "number") { clickCache.today = todayN; clickCache.todayDay = kstToday(); }
    if (typeof totalN === "number") clickCache.total = totalN;
    if (typeof todayN === "number" || typeof totalN === "number") {
      clickCache.vAt = Date.now();
      saveCache();
    }
  }

  function loadBadge() {
    if (!isOwner()) return Promise.resolve();
    paintVisits(true);                     /* 캐시값 즉시 표시 */
    return Promise.all([
      read(DAILY_PREFIX + kstToday()),
      read(TOTAL_KEY)
    ]).then(function (r) {
      applyVisits(r[0], r[1]);             /* 성공한 값만 갱신(실패하면 직전 값 유지) */
      paintVisits(false);
    });
  }

  function show() {
    badge.hidden = false;
    document.body.classList.add("is-owner");
    loadBadge();
    if (!timer) {
      timer = window.setInterval(function () {
        if (!document.hidden) loadBadge();
      }, REFRESH_MS);
    }
  }

  function hide() {
    badge.hidden = true;
    document.body.classList.remove("is-owner");
    closePanel();
    if (timer) { window.clearInterval(timer); timer = 0; }
  }

  /* ================= 토스트(앱 공용 #toast 재사용) ================= */
  var toastTimer = 0;
  function toast(msg, ok) {
    var el = document.getElementById("toast");
    if (!el) return;
    el.textContent = msg;
    el.style.borderColor = ok ? "rgba(111, 206, 158, 0.5)" : "rgba(255, 122, 60, 0.55)";
    el.style.color = ok ? "#dcf7e8" : "#ffd9c6";
    el.classList.add("is-on");
    window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(function () { el.classList.remove("is-on"); }, 2400);
  }

  /* ================= 관리자 점검창 ================= */
  var panel = document.getElementById("adminPanel");
  var clickBox = document.getElementById("adminClicks");
  var checkBox = document.getElementById("adminChecks");
  var pToday = document.getElementById("adminToday");
  var pTotal = document.getElementById("adminTotal");
  var pStamp = document.getElementById("adminStamp");

  var clickCache = loadCache();
  var clickLoading = false;
  var checksBuilt = false;
  var swInfo = { ok: false, v: "–", s: "" };

  function loadCache() {
    var empty = { at: 0, values: {}, today: null, todayDay: "", total: null, vAt: 0 };
    try {
      var raw = lsGet(CACHE_KEY);
      if (!raw) return empty;
      var o = JSON.parse(raw);
      if (!o || typeof o !== "object" || !o.values) return empty;
      if (o.p !== CLICK_PREFIX) return empty;   /* 키 체계가 바뀐 옛 캐시는 버린다 */
      return {
        at: o.at || 0,
        values: o.values || {},
        today: typeof o.today === "number" ? o.today : null,
        todayDay: typeof o.todayDay === "string" ? o.todayDay : "",
        total: typeof o.total === "number" ? o.total : null,
        vAt: o.vAt || 0
      };
    } catch (e) { return empty; }
  }

  function saveCache() {
    try {
      lsSet(CACHE_KEY, JSON.stringify({
        at: clickCache.at,
        p: CLICK_PREFIX,
        values: clickCache.values,
        today: clickCache.today,
        todayDay: clickCache.todayDay,
        total: clickCache.total,
        vAt: clickCache.vAt
      }));
    } catch (e) {}
  }

  function rowHTML(label, value, extra, cls) {
    return '<div class="adminRow' + (cls ? " " + cls : "") + '">' +
      '<span class="adminRow__l">' + label + '</span>' +
      '<b class="adminRow__v">' + value + "</b>" +
      (extra ? '<span class="adminRow__s">' + extra + "</span>" : "") +
      "</div>";
  }

  function renderClicks() {
    if (!clickBox) return;
    var html = "";
    var group = "";
    var sum = 0;
    var known = 0;
    var pending = clickLoading ? "…" : "–";   /* 캐시값은 즉시, 아직 없는 값만 … */
    for (var i = 0; i < CLICK_ITEMS.length; i++) {
      var it = CLICK_ITEMS[i];
      if (it.g !== group) {
        if (group) {
          html += rowHTML(group + " 합계", known ? fmt(sum) : "–", "", "adminRow--sum");
        }
        group = it.g;
        sum = 0;
        known = 0;
        html += '<div class="adminGroup">' + group + "</div>";
      }
      var v = clickCache.values[it.key];
      var has = typeof v === "number";
      if (has) { sum += v; known += 1; }
      html += '<div class="adminRow">' +
        '<span class="adminRow__l">' + it.label + "</span>" +
        '<b class="adminRow__v">' + (has ? fmt(v) : pending) + "</b>" +
        "</div>";
    }
    if (group) html += rowHTML(group + " 합계", known ? fmt(sum) : "–", "", "adminRow--sum");
    clickBox.innerHTML = html;
  }

  function loadClicks(force, ttl) {
    var now = Date.now();
    var stale = !clickCache.at || now - clickCache.at > (ttl || PANEL_TTL_MS);
    if (!force && !stale) { renderClicks(); return; }
    if (clickLoading) return;
    clickCache.at = now;
    clickLoading = true;

    /* 한도(30회/10초) 안에서 3개씩 병렬로 조회 */
    var idx = 0;
    var active = 0;
    function pump() {
      while (active < 3 && idx < CLICK_ITEMS.length) {
        (function (key) {
          active += 1;
          read(CLICK_PREFIX + key).then(function (v) {
            if (typeof v === "number") { clickCache.values[key] = v; saveCache(); }   /* 받은 값부터 바로 저장 */
            active -= 1;
            renderClicks();
            window.setTimeout(pump, 90);
          });
        })(CLICK_ITEMS[idx++].key);
      }
      if (idx >= CLICK_ITEMS.length && active === 0 && clickLoading) {
        clickLoading = false;
        saveCache();
        renderClicks();
      }
    }
    renderClicks();
    pump();
  }

  function checkRows() {
    var rows = [];

    /* 추천 경매 */
    var A = window.ZLBU_AUCTIONS || {};
    var items = (A.items || []).length;
    var meta = A.meta || {};
    rows.push({
      ok: items > 0,
      l: "추천 경매",
      v: items ? items + "건" : "없음",
      s: meta.updatedLabel || meta.updatedAt || ""
    });

    /* 계산기 */
    var calcOut = document.getElementById("calcOut");
    var calcIn = document.getElementById("mAvg");
    var toolsJs = !!document.querySelector('script[src^="tools.js"]');
    rows.push({
      ok: !!(calcOut && calcIn && toolsJs),
      l: "낙찰가·매매차익 계산기",
      v: (calcOut && calcIn && toolsJs) ? "정상" : "확인 필요",
      s: "취득세·명도비·세후 수익"
    });

    /* 셀프등기 안내 */
    var types = 0;
    ["sale", "auction", "gongmae"].forEach(function (t) {
      if (document.querySelector('.dg-tab[data-guide-type="' + t + '"]')) types += 1;
    });
    var guide = document.getElementById("deedGuide");
    var steps = guide ? guide.querySelectorAll(".dg-step").length : 0;
    var deedOk = types === 3 && steps > 0;
    rows.push({
      ok: deedOk,
      l: "셀프등기 안내",
      v: deedOk ? "정상" : "확인 필요",
      s: "경매·공매·일반매매 " + types + "/3 · 단계 " + steps
    });

    /* 무료 강의 */
    var V = window.ZLBU_VIDEOS || [];
    rows.push({
      ok: V.length > 0,
      l: "무료 강의",
      v: V.length ? V.length + "편" : "없음",
      s: "유튜브 @zlbutv"
    });

    /* 상담 사례 */
    var cases = document.querySelectorAll(".case__who").length;
    rows.push({
      ok: cases > 0,
      l: "챌린지 상담 사례",
      v: cases ? cases + "명" : "없음",
      s: "상담 탭"
    });

    /* GA4 — gtag 로드 여부 + 동의모드에서 수집이 거부된 상태인지까지 확인 */
    var gaOk = typeof window.gtag === "function" && !!window.dataLayer;
    var consentDenied = false;
    try {
      var dl = window.dataLayer || [];
      for (var di = 0; di < dl.length; di++) {
        var cmd = dl[di];
        if (!cmd || cmd[0] !== "consent") continue;
        var arg = cmd[2] || null;                 /* gtag('consent','default',{...}) */
        if (arg && typeof arg === "object" &&
            (arg.analytics_storage === "denied" || arg.ad_storage === "denied")) {
          consentDenied = true;
        }
      }
    } catch (e) {}
    rows.push({
      ok: gaOk && !consentDenied,
      l: "GA4 측정",
      v: !gaOk ? "확인 필요" : (consentDenied ? "수집 차단" : "수집 중"),
      s: consentDenied ? "동의 기본값이 거부 — 수집 안 됨" : "G-GEZ2Y9KWJ4"
    });

    /* 서비스 워커 캐시 */
    rows.push({ ok: swInfo.ok, l: "서비스워커 캐시", v: swInfo.v, s: swInfo.s });

    return rows;
  }

  function renderChecks() {
    if (!checkBox) return;
    var rows = checkRows();
    var html = "";
    for (var i = 0; i < rows.length; i++) {
      var r = rows[i];
      html += '<div class="adminRow">' +
        '<span class="adminDot' + (r.ok ? " is-ok" : " is-warn") + '" aria-hidden="true"></span>' +
        '<span class="adminRow__l">' + r.l + "</span>" +
        (r.s ? '<span class="adminRow__s">' + r.s + "</span>" : "") +
        '<b class="adminRow__v">' + r.v + "</b>" +
        "</div>";
    }
    checkBox.innerHTML = html;
  }

  function loadSw() {
    fetch("sw.js?ts=" + Date.now(), { cache: "no-store" }).then(function (r) { return r.text(); }).then(function (t) {
      var m = t.match(/zlbu-hub-v[\d.]+/);
      swInfo.ok = !!m;
      swInfo.v = m ? m[0].replace("zlbu-hub-", "") : "확인 필요";
      swInfo.s = (navigator.serviceWorker && navigator.serviceWorker.controller)
        ? "이 기기 적용 중" : "이 기기 미적용";
      renderChecks();
    }).catch(function () {
      swInfo.v = "확인 실패";
      renderChecks();
    });
  }

  function loadPanel(force) {
    if (!isOwner()) return;
    paintVisits(true);        /* 열자마자 직전 캐시값(오늘·총 방문) 표시 */
    renderClicks();           /* 열자마자 직전 캐시값(클릭 수) 표시 */
    Promise.all([read(DAILY_PREFIX + kstToday()), read(TOTAL_KEY)]).then(function (r) {
      applyVisits(r[0], r[1]);
      paintVisits(false);     /* 최신값으로 매끄럽게 교체 */
    });
    loadClicks(force, OPEN_TTL_MS);   /* 캐시값을 먼저 그리고 뒤에서 최신값으로 교체 */
    if (!checksBuilt) { checksBuilt = true; loadSw(); }
    renderChecks();
  }

  function openPanel() {
    if (!isOwner() || !panel) return;
    panel.hidden = false;
    document.body.classList.add("is-panel");
    loadPanel(false);
    var x = document.getElementById("adminPanelClose");
    if (x && x.focus) { try { x.focus(); } catch (e) {} }
  }

  function closePanel() {
    if (!panel || panel.hidden) return;
    panel.hidden = true;
    document.body.classList.remove("is-panel");
    loadBadge();
  }

  if (panel) {
    var closeEls = panel.querySelectorAll("[data-admin-close]");
    for (var ci = 0; ci < closeEls.length; ci++) {
      closeEls[ci].addEventListener("click", closePanel);
    }
    var rBtn = document.getElementById("adminPanelRefresh");
    if (rBtn) rBtn.addEventListener("click", function () { loadPanel(true); });
    var dBtn = document.getElementById("adminPanelDone");
    if (dBtn) dBtn.addEventListener("click", closePanel);
    document.addEventListener("keydown", function (e) {
      if (e.key === "Escape" || e.keyCode === 27) closePanel();
    });
  }

  /* ================= 클릭 집계(관리자 본인 클릭 제외) ================= */
  document.addEventListener("click", function (e) {
    var el = e.target && e.target.closest ? e.target.closest("[data-stat]") : null;
    if (!el) return;
    if (isOwner()) return;
    var key = el.getAttribute("data-stat");
    if (!key) return;
    hit(CLICK_PREFIX + key).catch(function () {});
  }, true);

  /* ================= 대표 지정 (?admin=zlbu · ?owner=1) ================= */
  (function ownerFromUrl() {
    try {
      var q = new URLSearchParams(window.location.search);
      var admin = (q.get("admin") || "").toLowerCase();
      var owner = q.get("owner") || "";
      if (admin !== "zlbu" && owner !== "1") return;
      lsSet(OWNER_KEY, "1");
      q.delete("admin");
      q.delete("owner");
      var qs = q.toString();
      var url = window.location.pathname + (qs ? "?" + qs : "") + window.location.hash;
      window.history.replaceState(null, "", url);   /* 주소창·공유 링크에 관리자 흔적을 남기지 않음 */
    } catch (e) {}
  })();

  /* ================= 좌상단 '즐부' 로고 5회 연속 탭 → 표시/숨김 토글 ================= */
  var tapCount = 0;
  var lastTap = 0;
  function onBrandTap() {
    var now = Date.now();
    if (now - lastTap > TAP_GAP_MS) tapCount = 0;
    lastTap = now;
    tapCount += 1;
    if (tapCount < 5) return;
    tapCount = 0;
    if (isOwner()) {
      lsDel(OWNER_KEY);
      hide();
      toast("대표 전용 표시를 껐습니다", false);
    } else {
      lsSet(OWNER_KEY, "1");
      show();
      toast("대표 전용 방문자 표시를 켰습니다", true);
    }
  }

  var brand = document.querySelector(".topbar .brand");
  if (brand) brand.addEventListener("click", onBrandTap);

  /* ================= 시작 ================= */
  countVisit();
  if (isOwner()) show();

  badge.addEventListener("click", function (e) {
    e.preventDefault();
    if (panel && panel.hidden) openPanel();
  });

  document.addEventListener("visibilitychange", function () {
    if (!document.hidden && isOwner()) {
      loadBadge();
      if (panel && !panel.hidden) loadPanel(false);
    }
  });
})();
