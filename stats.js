/* 즐부 허브 — 대표 전용 방문자 통계 · 탭별 조회수 · 클릭 집계 · 관리자 탭
   - 카운터: abacus.jasoncameron.dev (무료·키 없음·CORS 허용, 응답 {"value":N}, 한도 30회/10초)
   - 일반 방문자: 배지·관리자 탭 숨김, 하루 1회 방문 집계, 탭별 조회수(tab-<name>, tab-<name>-YYYY-MM-DD) 집계,
     구매·전환 링크 클릭 집계
   - 대표(카카오 로그인으로 isOwner=true 확인, 또는 이 기기 대표 지정 zlbu_owner_stats="1"): 조회만 하므로
     대표 접속·탭 이동·클릭으로 수치가 오르지 않음
   - 대표 지정(옛 방식): ?admin=zlbu · ?owner=1 로 한 번 접속, 또는 좌상단 '즐부' 로고 5회 연속 탭(토글)
   - 헤더 배지(오늘 N · 총 N)를 누르면 '관리자' 탭(#admin)이 열린다 */
(function () {
  "use strict";

  /* ================= 설정 ================= */
  var API = "https://abacus.jasoncameron.dev";
  var NS = window.ZLBU_STATS_NS || "zlbu.github.io";   /* 카운터 네임스페이스(사이트 도메인) */
  var TOTAL_KEY = "total";                /* 총 방문자 */
  var DAILY_PREFIX = "daily-";            /* 오늘 방문자: daily-YYYY-MM-DD (KST) */
  var TAB_PREFIX = "tab-";                /* 탭별 조회수: tab-<name> (누적) · tab-<name>-YYYY-MM-DD (일일) */
  var CLICK_PREFIX = "click-";            /* 링크 클릭: click-<key> */
  var OWNER_KEY = "zlbu_owner_stats";
  var VISIT_KEY = "zlbu_visit_day";
  var TOKEN_KEY = "zlbu_auth_token_v1";
  var REFRESH_MS = 45000;                 /* 배지 자동 갱신 */
  var TAP_GAP_MS = 1500;                  /* 로고 연속 탭 허용 간격 */
  var CLICK_TTL_MS = 5 * 60 * 1000;       /* 클릭 수치 캐시 유효시간 */
  var OPEN_TTL_MS = 60 * 1000;            /* 관리자 탭을 열 때 백그라운드 재확인 기준(1분) */
  var VISIT_STALE_MS = 24 * 60 * 60 * 1000; /* 방문 수치 캐시는 하루까지 표시용으로만 사용 */
  var CACHE_KEY = "zlbu_clk_cache";
  var ADMIN_CACHE_KEY = "zlbu_admin_cache_v2";
  var TREND_DAYS = 7;

  /* abacus 한도는 IP당 30회/10초이고, 서버(Redis)는 '마지막 요청에서 10초를 완전히 쉬어야' 0으로 돌아간다.
     그래서 조회는 28회씩 몰아 보내고(3개씩 큐), 28회를 채우거나 429 를 받으면 10.2초 멈췄다가 다시 보낸다. */
  var RL_MAX = 28;
  var RL_PAUSE_MS = 10200;
  var READ_PARALLEL = 3;
  var READ_GAP_MS = 60;
  var RATE_BLOCK_UNTIL = 0;
  var READ_TRIES = 4;
  var burstSent = 0;
  var lastSentAt = 0;

  /* ================= 관리자 탭에 보여 줄 탭별 조회수 ================= */
  var TABS = [
    { key: "home", label: "홈" },
    { key: "auction", label: "추천경매" },
    { key: "analyze", label: "물건분석" },
    { key: "videos", label: "무료강의" },
    { key: "deed", label: "셀프등기" },
    { key: "lecture", label: "강의/저서" },
    { key: "challenge", label: "챌린지" }
  ];

  /* ================= 클릭 집계 항목 =================
     buy: 오른쪽에 나란히 보여 줄 「실제 구매건수」를 이어 줄 키
          전자책·도구는 books.js 의 상품 id, 묶음은 "set" · "pack", 응원은 "support"
          "external" = 외부 판매처·상담·채널(클릭만 집계), "none" = 허브 안 화면 이동·기능(구매 없음) */
  var CLICK_ITEMS = [
    { g: "책 구매", key: "book-gyeongmae", label: "『경매근육』 종이·PDF", buy: "gyeongmae" },
    { g: "책 구매", key: "book-imdae", label: "『임대근육』 세트·출간알림", buy: "imdae" },
    { g: "책 구매", key: "book-set", label: "근육 2부작 세트", buy: "set" },
    { g: "책 구매", key: "book-1eok", label: "『1억 근육』", buy: "1eok" },
    { g: "책 구매", key: "book-am", label: "『아무것도 아닌 암(앎)』", buy: "am" },
    { g: "책 구매", key: "book-seoul", label: "『서울 서울 서울』", buy: "seoul" },
    { g: "책 구매", key: "book-auction30", label: "경매 전과정 실전 30쪽 템플릿", buy: "auction30" },
    { g: "책 구매", key: "book-contracts10", label: "계약서 템플릿 10종 + 작성법", buy: "contracts10" },
    { g: "책 구매", key: "book-gs", label: "『GS AI시대의 학생부와 대학입시』", buy: "gs" },
    { g: "책 구매", key: "book-oral", label: "『AI시대 면접 구술 대비』", buy: "oral" },
    { g: "책 구매", key: "book-csat-en", label: "『수능영어 29~40번 작살내기』", buy: "csat-en" },
    { g: "책 구매", key: "book-csat-ko", label: "『10년 수능국어 고전·현대 문학』", buy: "csat-ko" },
    { g: "책 구매", key: "book-seoul-en", label: "『Seoul, Seoul, Seoul』 English Edition", buy: "seoul-en" },
    { g: "책 구매", key: "book-comeback", label: "『The Comeback Muscle』 English Edition", buy: "comeback" },
    { g: "책 구매", key: "link-pack", label: "즐부 실행팩(2부작+계약서10+등기3)", buy: "pack" },
    { g: "책 구매", key: "link-selfreg3", label: "셀프등기 자동완성 3종 세트", buy: "selfreg3" },
    { g: "책 구매", key: "link-bonus3", label: "도구 3종 세트(체크리스트·임장표·달력)", buy: "bonus3" },
    { g: "책 구매", key: "books-direct", label: "책 전체 목록(홈 바로가기)", buy: "none" },

    { g: "서비스·상담", key: "link-kmong", label: "크몽 1:1 컨설팅", buy: "external" },
    { g: "서비스·상담", key: "link-soomgo", label: "숨고 상담", buy: "external" },
    { g: "서비스·상담", key: "link-kakao", label: "카카오톡 1:1 상담", buy: "external" },
    { g: "서비스·상담", key: "link-openchat", label: "카카오톡 오픈채팅", buy: "external" },
    { g: "서비스·상담", key: "link-consult-form", label: "1:1 상담 결제(10만원)", buy: "external" },
    { g: "서비스·상담", key: "link-classu", label: "클래스유 수강", buy: "external" },
    { g: "서비스·상담", key: "link-class101", label: "클래스101 수강", buy: "external" },
    { g: "서비스·상담", key: "link-challenge-form", label: "챌린지 신청서", buy: "external" },
    { g: "서비스·상담", key: "link-challenge-guide", label: "챌린지 안내", buy: "external" },
    { g: "서비스·상담", key: "link-publish-kakao", label: "출판 문의 카카오톡", buy: "external" },
    { g: "서비스·상담", key: "link-publish-openchat", label: "출판 오픈채팅", buy: "external" },
    { g: "서비스·상담", key: "link-fate", label: "운세 FateLens(상단·채널)", buy: "external" },
    { g: "서비스·상담", key: "link-fate-home", label: "운세 FateLens(홈 카드)", buy: "external" },
    { g: "서비스·상담", key: "link-sleep", label: "수면 Healu Sleep(상단·채널)", buy: "external" },
    { g: "서비스·상담", key: "link-sleep-home", label: "수면 Healu Sleep(홈 카드)", buy: "external" },

    { g: "무료강의", key: "link-youtube", label: "유튜브 채널", buy: "external" },
    { g: "무료강의", key: "link-youtube-videos", label: "유튜브 영상 카드", buy: "external" },
    { g: "무료강의", key: "link-youtube-playlists", label: "유튜브 재생목록", buy: "external" },
    { g: "무료강의", key: "link-healu", label: "힐유 수면 채널", buy: "external" },
    { g: "무료강의", key: "link-healu-app", label: "힐유 수면 앱", buy: "external" },

    { g: "응원", key: "link-support", label: "응원 페이지(후원하기)", buy: "support" },
    { g: "응원", key: "link-support-home", label: "홈 응원하기 버튼", buy: "support" },

    { g: "채널", key: "link-channels", label: "블로그·카페·브런치·티스토리·인스타", buy: "external" },

    { g: "공유·설치", key: "ui-share", label: "허브 링크 공유", buy: "none" },
    { g: "공유·설치", key: "ui-install", label: "앱 설치", buy: "none" },

    { g: "무료 도구·이동", key: "ui-loan", label: "대출상담 연결", buy: "none" },
    { g: "무료 도구·이동", key: "ui-interior", label: "인테리어 연결", buy: "none" },
    { g: "무료 도구·이동", key: "ui-analyze", label: "물건분석 열기", buy: "none" },
    { g: "무료 도구·이동", key: "link-check-sheet", label: "셀프등기 체크리스트", buy: "none" },
    { g: "무료 도구·이동", key: "link-check-sheet-home", label: "체크리스트(홈)", buy: "none" },
    { g: "무료 도구·이동", key: "check-sheet-analyze-top", label: "체크리스트(물건분석 상단)", buy: "none" }
  ];

  var badge = document.getElementById("visitStat");
  var elToday = document.getElementById("visitToday");
  var elTotal = document.getElementById("visitTotal");
  if (!badge || !elToday || !elTotal) return;

  var viewAdmin = document.getElementById("view-admin");
  var clickBox = document.getElementById("adminClicks");
  var checkBox = document.getElementById("adminChecks");
  var pToday = document.getElementById("adminToday");
  var pTotal = document.getElementById("adminTotal");
  var pStamp = document.getElementById("adminStamp");
  var trendBox = document.getElementById("adminTrend");
  var tabsBox = document.getElementById("adminTabs");
  var refreshBtn = document.getElementById("adminRefresh");
  var chAppliedEl = document.getElementById("chApplied");
  var chCancelledEl = document.getElementById("chCancelled");
  var chActiveEl = document.getElementById("chActive");
  var chNewEl = document.getElementById("chNew");
  var chRetryEl = document.getElementById("chRetry");
  var chContinueEl = document.getElementById("chContinue");
  var chPauseEl = document.getElementById("chPause");
  var chFeeSumEl = document.getElementById("chFeeSum");
  var chRefundSumEl = document.getElementById("chRefundSum");
  var chHistBox = document.getElementById("adminChHistory");

  /* 실제 구매건수(결제완료) — 서버(/api/book-order?admin=1&summary=1)가 주문 기록을 집계해 준다 */
  var ORDER_API = String(window.ZLBU_ORDER_API || "https://zlbu-auction-api.vercel.app/api/book-order").replace(/\/+$/, "");
  var BUY_CACHE_KEY = "zlbu_admin_buy_v1";
  var buyBooksEl = document.getElementById("adminBuyBooks");
  var buyBooksAmtEl = document.getElementById("adminBuyBooksAmt");
  var buySupportEl = document.getElementById("adminBuySupport");
  var buySupportAmtEl = document.getElementById("adminBuySupportAmt");
  var buyAttemptEl = document.getElementById("adminBuyAttempt");
  var buyCancelEl = document.getElementById("adminBuyCancel");
  var buyNoteEl = document.getElementById("adminBuyNote");

  /* 챌린지 신청·취소 누적 내역 — 서버(/api/challenge?admin=1&history=1)가 비공개 Blob 에 기록한 것
     대표 로그인 토큰(Bearer)으로 인증하고, 없으면 기존 관리자 열쇠(zlbu_challenge_admin)를 보낸다. */
  var CH_API = String(window.ZLBU_CHALLENGE_API || "https://zlbu-auction-api.vercel.app/api/challenge").replace(/\/+$/, "");
  var CH_CACHE_KEY = "zlbu_admin_challenge_v1";
  var CH_ADMIN_KEY = "zlbu_challenge_admin";
  var CH_LIST_LIMIT = 60;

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
    return kstDayOffset(0);
  }

  /* 오늘 기준 offset일 전/후 날짜(KST, YYYY-MM-DD) */
  function kstDayOffset(off) {
    var d = new Date(Date.now() + 9 * 3600 * 1000 + off * 86400000);
    function p(n) { return (n < 10 ? "0" : "") + n; }
    return d.getUTCFullYear() + "-" + p(d.getUTCMonth() + 1) + "-" + p(d.getUTCDate());
  }

  function recentDays(n) {
    var out = [];
    for (var i = n - 1; i >= 0; i--) out.push(kstDayOffset(-i));
    return out;   /* 오래된 날 → 오늘 */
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

  /* ================= 대표(소유자) 판별 ================= */
  /* 서버(isOwnerUser)와 같은 기본 대표 이메일 — 로그인 계정의 이메일로도 대표를 판별한다. */
  var OWNER_EMAILS = ["ilgoom0228@gmail.com", "iuuime@naver.com"];

  function authUser() {
    try {
      return window.ZLBU_AUTH && typeof window.ZLBU_AUTH.user === "function" ? window.ZLBU_AUTH.user() : null;
    } catch (e) { return null; }
  }

  function isOwner() {
    var u = authUser();
    if (u && u.isOwner === true) return true;
    if (u && u.email && OWNER_EMAILS.indexOf(String(u.email).toLowerCase()) !== -1) return true;
    return lsGet(OWNER_KEY) === "1";
  }

  function setAdminButtons(on) {
    var list = document.querySelectorAll('[data-tab="admin"]');
    for (var i = 0; i < list.length; i++) list[i].hidden = !on;
  }

  function fmt(n) {
    if (n === null || typeof n === "undefined" || isNaN(n)) return "–";
    return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  }

  /* 화면 표시값 — 값이 있으면 숫자, 없으면 확인 중(…) / 확인 실패(–) */
  function shown(n, busy) {
    if (typeof n === "number" && !isNaN(n)) return fmt(n);
    return busy ? "…" : "–";
  }

  /* ================= 카운터 API + 레이트리밋 큐 ================= */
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

  function read(key) {
    return counter("/get/" + NS + "/" + key).catch(function (err) {
      var m = /HTTP (\d+)/.exec(String(err && err.message ? err.message : err));
      if (m && m[1] === "429") RATE_BLOCK_UNTIL = Date.now() + RL_PAUSE_MS + 300;  /* 한도 초과 → 10초 넘게 완전히 쉰다 */
      return null;
    });
  }

  /* 조회 요청은 모두 이 큐로 — 3개씩 나가되 한 번에 28회를 넘기지 않는다 */
  var readQueue = [];
  var readActive = 0;
  var pumpTimer = 0;

  function rlWait() {
    var now = Date.now();
    if (RATE_BLOCK_UNTIL) {
      if (RATE_BLOCK_UNTIL > now) return RATE_BLOCK_UNTIL - now;
      RATE_BLOCK_UNTIL = 0;
      burstSent = 0;
    }
    if (burstSent >= RL_MAX) {
      var wait = lastSentAt + RL_PAUSE_MS - now;
      if (wait > 0) return wait;
      burstSent = 0;
    }
    return 0;
  }

  function queueRead(key, cb) {
    readQueue.push({ key: key, cb: cb, tries: 0 });
    pumpReads();
  }

  function pumpReads() {
    if (pumpTimer) return;
    while (readActive < READ_PARALLEL && readQueue.length) {
      var wait = rlWait();
      if (wait > 0) {
        pumpTimer = window.setTimeout(function () { pumpTimer = 0; pumpReads(); }, wait + 50);
        return;
      }
      var job = readQueue.shift();
      readActive += 1;
      burstSent += 1;
      lastSentAt = Date.now();
      (function (j) {
        read(j.key).then(function (v) {
          readActive -= 1;
          if (v === null && j.tries < READ_TRIES) {
            /* 실패한 요청은 큐 뒤로 다시 넣어 한도가 풀린 뒤 다시 받는다 */
            j.tries += 1;
            readQueue.push(j);
          } else {
            try { j.cb(v); } catch (e) {}
          }
          window.setTimeout(pumpReads, READ_GAP_MS);
        });
      })(job);
    }
  }

  /* ================= 집계 제외: 대표 방문 · 테스트·자동화·미리보기 =================
     - 대표: ?owner=… 로 들어온 방문 · 오너 플래그(zlbu_owner_stats) · 대표 계정 로그인(isOwner / 대표 이메일)
     - 테스트·봇·미리보기: navigator.webdriver · localhost/127.0.0.1/.vercel.app · ?notrack=1
     이런 방문은 방문·탭 조회수·클릭 히트를 하나도 보내지 않는다(countVisit · countTab · 클릭 집계 공통). */
  var OWNER_PARAM_SEEN = false;
  (function detectTrackFlags() {
    try {
      var q = new URLSearchParams(window.location.search);
      if (q.has("owner") || (q.get("admin") || "").toLowerCase() === "zlbu") OWNER_PARAM_SEEN = true;
      if (q.get("notrack") === "1") window.sessionStorage.setItem("zlbu_notrack", "1");
    } catch (e) {}
  })();

  function isTrackTestEnv() {
    try {
      if (navigator.webdriver === true) return true;
      var h = String(window.location.hostname || "").toLowerCase();
      if (h === "localhost" || h === "127.0.0.1" || h === "0.0.0.0" || h === "[::1]" || h === "::1" || /\.vercel\.app$/i.test(h)) return true;
      if (new URLSearchParams(window.location.search).get("notrack") === "1") return true;
      if (window.sessionStorage.getItem("zlbu_notrack") === "1") return true;
    } catch (e) {}
    return false;
  }

  function isCountExcluded() {
    return OWNER_PARAM_SEEN || isOwner() || isTrackTestEnv();
  }

  /* ================= 방문 집계: 브라우저·날짜당 1회, 대표 모드에서는 조회만 ================= */
  function countVisit() {
    if (isCountExcluded()) return;                    /* 대표·테스트 방문은 집계 제외 */
    var today = kstToday();
    if (lsGet(VISIT_KEY) === today) return;            /* 같은 날 재방문·새로고침 제외 */
    lsSet(VISIT_KEY, today);
    hit(TOTAL_KEY).catch(function () {});
    hit(DAILY_PREFIX + today).catch(function () {});
  }

  var visitTried = false;
  function tryCountVisit() {
    if (visitTried) return;
    visitTried = true;
    countVisit();
  }

  function hasAuthToken() {
    return !!lsGet(TOKEN_KEY);
  }

  /* ================= 탭별 조회수 집계 (일반 방문자만) ================= */
  var lastTab = "";

  function isCountedTab(name) {
    for (var i = 0; i < TABS.length; i++) if (TABS[i].key === name) return true;
    return false;
  }

  function countTab(name) {
    if (!name || name === "admin" || !isCountedTab(name)) return;
    if (lastTab === name) return;                      /* 같은 세션에서 직전과 같은 탭은 다시 세지 않음 */
    lastTab = name;
    if (isCountExcluded()) return;
    var today = kstToday();
    hit(TAB_PREFIX + name).catch(function () {});
    hit(TAB_PREFIX + name + "-" + today).catch(function () {});
  }

  function currentTabName() {
    var h = String(window.location.hash || "").replace(/^#/, "");
    if (isCountedTab(h)) return h;
    var b = document.querySelector('.topnav__btn.is-active[data-tab], .tab.is-active[data-tab]');
    var n = b ? b.getAttribute("data-tab") : "home";
    return isCountedTab(n) ? n : "home";
  }

  /* ================= 데이터 저장소 (방문자·탭 조회수 캐시 = 관리자 탭 SWR) ================= */
  function loadAdminCache() {
    var empty = { at: 0, vAt: 0, days: {}, total: null, tabs: {} };
    try {
      var raw = lsGet(ADMIN_CACHE_KEY);
      if (!raw) return empty;
      var o = JSON.parse(raw);
      if (!o || typeof o !== "object") return empty;
      return {
        at: o.at || 0,
        vAt: o.vAt || 0,
        days: o.days && typeof o.days === "object" ? o.days : {},
        total: typeof o.total === "number" ? o.total : null,
        tabs: o.tabs && typeof o.tabs === "object" ? o.tabs : {}
      };
    } catch (e) { return empty; }
  }

  var adminData = loadAdminCache();
  var adminLoading = false;
  var adminRenderTimer = 0;

  function saveAdminCache() {
    try { lsSet(ADMIN_CACHE_KEY, JSON.stringify(adminData)); } catch (e) {}
  }

  function cachedToday() {
    var v = adminData.days[kstToday()];
    if (typeof v !== "number") return null;            /* 어제 값은 오늘 방문으로 쓰지 않음 */
    if (adminData.vAt && Date.now() - adminData.vAt > VISIT_STALE_MS) return null;
    return v;
  }

  function cachedTotal() {
    if (typeof adminData.total !== "number") return null;
    if (adminData.vAt && Date.now() - adminData.vAt > VISIT_STALE_MS) return null;
    return adminData.total;
  }

  /* ================= 헤더 배지 ================= */
  var timer = 0;
  var ownerShown = false;

  function paintBadge(todayN, totalN, busy) {
    elToday.textContent = shown(todayN, busy);
    elTotal.textContent = shown(totalN, busy);
    var label = "오늘 방문자 " +
      (typeof todayN === "number" ? todayN + "명" : (busy ? "확인 중" : "집계 중")) +
      ", 총 방문자 " +
      (typeof totalN === "number" ? totalN + "명" : (busy ? "확인 중" : "집계 중")) +
      " · 관리자 탭 열기";
    badge.setAttribute("aria-label", label);
    badge.setAttribute("title", label);
  }

  function paintVisits(busy) {
    var t = cachedToday();
    var n = cachedTotal();
    paintBadge(t, n, busy);
    if (pToday) pToday.textContent = shown(t, busy);
    if (pTotal) pTotal.textContent = shown(n, busy);
  }

  function loadBadge() {
    if (!isOwner()) return Promise.resolve();
    paintVisits(true);                     /* 캐시값 즉시 표시 */
    return new Promise(function (resolve) {
      var pending = 2;
      function done() {
        pending -= 1;
        if (pending <= 0) { paintVisits(false); resolve(); }
      }
      queueRead(DAILY_PREFIX + kstToday(), function (v) {
        if (typeof v === "number") {
          adminData.days[kstToday()] = v;
          adminData.vAt = Date.now();
          saveAdminCache();
        }
        done();
      });
      queueRead(TOTAL_KEY, function (v) {
        if (typeof v === "number") {
          adminData.total = v;
          adminData.vAt = Date.now();
          saveAdminCache();
        }
        done();
      });
    });
  }

  function show() {
    ownerShown = true;
    badge.hidden = false;
    document.body.classList.add("is-owner");
    setAdminButtons(true);
    loadBadge();
    if (!timer) {
      timer = window.setInterval(function () {
        if (!document.hidden) loadBadge();
      }, REFRESH_MS);
    }
  }

  function hide() {
    ownerShown = false;
    badge.hidden = true;
    document.body.classList.remove("is-owner");
    setAdminButtons(false);
    var h = String(window.location.hash || "").replace(/^#/, "");
    if (h === "admin" || (viewAdmin && !viewAdmin.hidden)) {
      /* 관리자 탭을 보고 있다가 권한이 사라지면 홈으로 */
      var homeBtn = document.querySelector('.topnav [data-tab="home"], .tabbar [data-tab="home"]');
      if (homeBtn) homeBtn.click();
      else window.location.hash = "#home";
    }
    if (timer) { window.clearInterval(timer); timer = 0; }
  }

  /* ================= 토스트(앱 공용 #toast 재사용) ================= */
  var toastTimer = 0;
  function toast(msg, ok) {
    var el = document.getElementById("toast");
    if (!el) return;
    el.textContent = msg;
    el.style.borderColor = ok ? "rgba(111, 206, 158, 0.5)" : "rgba(255, 122, 60, 0.55)";
    el.style.color = ok ? "#15764a" : "#a8450f";
    el.classList.add("is-on");
    window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(function () { el.classList.remove("is-on"); }, 2400);
  }

  /* ================= 클릭 집계 캐시 ================= */
  var clickCache = loadClickCache();
  var clickLoading = false;
  var clickActiveLeft = 0;
  var checksBuilt = false;
  var swInfo = { ok: false, v: "–", s: "" };
  var buyCache = loadBuyCache();
  var buyLoading = false;
  var buyNote = "";

  function loadBuyCache() {
    var empty = { at: 0, summary: null };
    try {
      var raw = lsGet(BUY_CACHE_KEY);
      if (!raw) return empty;
      var o = JSON.parse(raw);
      if (!o || typeof o !== "object" || !o.summary || typeof o.summary !== "object") return empty;
      return { at: o.at || 0, summary: o.summary };
    } catch (e) { return empty; }
  }

  function saveBuyCache() {
    try { lsSet(BUY_CACHE_KEY, JSON.stringify({ at: buyCache.at, summary: buyCache.summary })); } catch (e) {}
  }

  function loadClickCache() {
    var empty = { at: 0, values: {} };
    try {
      var raw = lsGet(CACHE_KEY);
      if (!raw) return empty;
      var o = JSON.parse(raw);
      if (!o || typeof o !== "object" || !o.values) return empty;
      if (o.p !== CLICK_PREFIX) return empty;   /* 키 체계가 바뀐 옛 캐시는 버린다 */
      return { at: o.at || 0, values: o.values || {} };
    } catch (e) { return empty; }
  }

  function saveCache() {
    try {
      lsSet(CACHE_KEY, JSON.stringify({ at: clickCache.at, p: CLICK_PREFIX, values: clickCache.values }));
    } catch (e) {}
  }

  function rowHTML(label, value, extra, cls) {
    return '<div class="adminRow' + (cls ? " " + cls : "") + '">' +
      '<span class="adminRow__l">' + label + '</span>' +
      '<b class="adminRow__v">' + value + "</b>" +
      (extra ? '<span class="adminRow__s">' + extra + "</span>" : "") +
      "</div>";
  }

  function won(n) {
    if (n === null || typeof n === "undefined" || isNaN(n)) return "–";
    return fmt(Math.round(Number(n) || 0)) + "원";
  }

  /* 항목 하나의 실제 결제 결과 — state: ok(집계 있음) · loading · error · ext(외부) · none(구매 없음) */
  function buyParts(it) {
    if (!it || !it.buy || it.buy === "none") return { state: "none" };
    if (it.buy === "external") return { state: "ext" };
    var s = buyCache.summary;
    if (!s) return { state: buyLoading ? "loading" : (buyNote ? "error" : "loading") };
    if (it.buy === "support") {
      var sp = s.support || {};
      return { state: "ok", count: Number(sp.paidOrders) || 0, amount: Number(sp.paidRevenue) || 0 };
    }
    var items = (s.books && s.books.items) || {};
    var b = items[it.buy];
    if (!b) return { state: "ok", count: 0, amount: 0 };
    return { state: "ok", count: Number(b.paidCount) || 0, amount: Number(b.paidAmount) || 0 };
  }

  function buyCellHTML(it) {
    var p = buyParts(it);
    if (p.state === "ext") return '<span class="adminBuy__ext">외부</span>';
    if (p.state === "none" || p.state === "error") return '<span class="adminBuy__none">–</span>';
    if (p.state === "loading") return '<span class="adminBuy__none">…</span>';
    if (!p.count) return '<b class="adminBuy__n is-zero">0건</b>';
    return '<b class="adminBuy__n">' + fmt(p.count) + '건</b>' +
      (p.amount ? '<span class="adminBuy__a">' + won(p.amount) + '</span>' : "");
  }

  function buyRowHTML(it, hasClick, v, pending) {
    return '<div class="adminRow adminRow--buy">' +
      '<span class="adminRow__l">' + it.label + '</span>' +
      '<span class="adminBuy__c">' + (hasClick ? fmt(v) + "회" : pending) + '</span>' +
      '<span class="adminBuy__b">' + buyCellHTML(it) + '</span>' +
      '</div>';
  }

  function groupBuySum(list) {
    if (!buyCache.summary) return null;
    var seen = {};
    var paid = 0, amount = 0, has = false;
    for (var i = 0; i < list.length; i++) {
      var b = list[i].buy;
      if (!b || b === "external" || b === "none" || seen[b]) continue;
      var p = buyParts(list[i]);
      if (p.state !== "ok") continue;
      seen[b] = 1;
      has = true;
      paid += p.count;
      amount += p.amount;
    }
    return has ? { paid: paid, amount: amount } : null;
  }

  function renderBuySummary() {
    var s = buyCache.summary;
    var pending = buyLoading || !s ? "…" : null;
    var b = s && s.books ? s.books : null;
    var sp = s && s.support ? s.support : null;
    if (buyBooksEl) buyBooksEl.textContent = b ? fmt(b.paidOrders) + "건" : (buyNote ? "–" : (pending || "–"));
    if (buyBooksAmtEl) buyBooksAmtEl.textContent = b ? won(b.paidRevenue) : "–";
    if (buySupportEl) buySupportEl.textContent = sp ? fmt(sp.paidOrders) + "건" : (buyNote ? "–" : (pending || "–"));
    if (buySupportAmtEl) buySupportAmtEl.textContent = sp ? won(sp.paidRevenue) : "–";
    if (buyAttemptEl) buyAttemptEl.textContent = b ? fmt(b.attemptOrders) + "건" : (buyNote ? "–" : (pending || "–"));
    if (buyCancelEl) buyCancelEl.textContent = b ? fmt(b.cancelledOrders) + "건" : (buyNote ? "–" : (pending || "–"));
    if (buyNoteEl) {
      if (buyNote) buyNoteEl.textContent = buyNote;
      else if (s && s.generatedAt) buyNoteEl.textContent = "결제완료는 허브 페이앱 결제 기준입니다(교보·예스24·크몽 등 외부 판매처 제외) · " + kstStamp(Date.parse(s.generatedAt) || Date.now()) + " 집계";
      else buyNoteEl.textContent = "결제완료는 허브 페이앱 결제 기준입니다(교보·예스24·크몽 등 외부 판매처 제외)";
    }
  }

  function renderClicks() {
    if (!clickBox) return;
    renderBuySummary();
    var html = '<div class="adminClicksHead"><span>항목</span><b>클릭수</b><b>실제 구매(결제완료)</b></div>';
    var group = "";
    var sum = 0;
    var known = 0;
    var groupItems = [];
    var pending = clickLoading ? "…" : "–";   /* 캐시값은 즉시, 아직 없는 값만 … */
    for (var i = 0; i < CLICK_ITEMS.length; i++) {
      var it = CLICK_ITEMS[i];
      if (it.g !== group) {
        if (group) {
          var gs = groupBuySum(groupItems);
          if (gs) {
            html += '<div class="adminRow adminRow--sum adminRow--buy">' +
              '<span class="adminRow__l">' + group + " 합계</span>" +
              '<span class="adminBuy__c">' + (known ? fmt(sum) + "회" : "–") + '</span>' +
              '<span class="adminBuy__b"><b class="adminBuy__n">' + fmt(gs.paid) + '건</b>' + (gs.amount ? '<span class="adminBuy__a">' + won(gs.amount) + '</span>' : '') + '</span>' +
              '</div>';
          } else {
            html += rowHTML(group + " 합계", known ? fmt(sum) : "–", "", "adminRow--sum");
          }
        }
        group = it.g;
        sum = 0;
        known = 0;
        groupItems = [];
        html += '<div class="adminGroup">' + group + "</div>";
      }
      groupItems.push(it);
      var v = clickCache.values[it.key];
      var has = typeof v === "number";
      if (has) { sum += v; known += 1; }
      html += buyRowHTML(it, has, v, pending);
    }
    if (group) {
      var gl = groupBuySum(groupItems);
      if (gl) {
        html += '<div class="adminRow adminRow--sum adminRow--buy">' +
          '<span class="adminRow__l">' + group + " 합계</span>" +
          '<span class="adminBuy__c">' + (known ? fmt(sum) + "회" : "–") + '</span>' +
          '<span class="adminBuy__b"><b class="adminBuy__n">' + fmt(gl.paid) + '건</b>' + (gl.amount ? '<span class="adminBuy__a">' + won(gl.amount) + '</span>' : '') + '</span>' +
          '</div>';
      } else {
        html += rowHTML(group + " 합계", known ? fmt(sum) : "–", "", "adminRow--sum");
      }
    }
    clickBox.innerHTML = html;
  }

  function loadBuys(force) {
    if (!isOwner()) return;
    var now = Date.now();
    var stale = !buyCache.at || now - buyCache.at > CLICK_TTL_MS;
    if (!force && !stale) return;
    if (buyLoading) return;
    buyLoading = true;
    buyNote = "";
    renderClicks();
    var headers = { Accept: "application/json" };
    var tok = lsGet(TOKEN_KEY);
    if (tok) headers["Authorization"] = "Bearer " + tok;
    var adm = lsGet(CH_ADMIN_KEY);
    if (adm) headers["X-Admin-Token"] = adm;
    fetch(ORDER_API + "?admin=1&summary=1" + (force ? "&fresh=1" : ""), { headers: headers, cache: "no-store" })
      .then(function (r) { return r.json().catch(function () { return {}; }).then(function (d) { return { s: r.status, d: d }; }); })
      .then(function (res) {
        buyLoading = false;
        if (res.s !== 200 || !res.d || res.d.ok !== true || !res.d.summary) {
          if (!buyCache.summary) {
            buyNote = (res.s === 401 || res.s === 403)
              ? "대표 로그인(카카오)으로 들어오면 실제 결제 건수가 보입니다."
              : "실제 결제 건수를 불러오지 못했습니다.";
          }
          renderClicks();
          return;
        }
        buyCache.at = Date.now();
        buyCache.summary = res.d.summary;
        saveBuyCache();
        renderClicks();
      })
      .catch(function () {
        buyLoading = false;
        if (!buyCache.summary) buyNote = "실제 결제 건수를 불러오지 못했습니다.";
        renderClicks();
      });
  }

  function loadClicks(force) {
    if (!isOwner()) return;
    var now = Date.now();
    var stale = !clickCache.at || now - clickCache.at > CLICK_TTL_MS;
    if (!force && !stale) { renderClicks(); return; }
    if (clickLoading) return;
    clickCache.at = now;
    clickLoading = true;
    clickActiveLeft = CLICK_ITEMS.length;
    renderClicks();
    for (var i = 0; i < CLICK_ITEMS.length; i++) {
      (function (key) {
        queueRead(CLICK_PREFIX + key, function (v) {
          if (typeof v === "number") { clickCache.values[key] = v; saveCache(); }
          clickActiveLeft -= 1;
          if (clickActiveLeft <= 0) {
            clickActiveLeft = 0;
            clickLoading = false;
            saveCache();
          }
          renderClicks();
        });
      })(CLICK_ITEMS[i].key);
    }
  }

  /* ================= 관리자 탭 — 방문자 요약 · 7일 추이 · 탭별 조회수 ================= */
  function renderSummary(busy) {
    if (pToday) pToday.textContent = shown(cachedToday(), busy);
    if (pTotal) pTotal.textContent = shown(cachedTotal(), busy);
    if (pStamp) {
      if (adminData.at) {
        pStamp.textContent = kstStamp(adminData.at) + " 기준 · 방문자·탭 조회수 실시간" + (busy ? " · 새로 확인 중" : "");
      } else {
        pStamp.textContent = busy ? "확인 중" : "–";
      }
    }
  }

  function renderTrend(busy) {
    if (!trendBox) return;
    var today = kstToday();
    var days = recentDays(TREND_DAYS);
    var max = 0;
    var i, v;
    for (i = 0; i < days.length; i++) {
      v = adminData.days[days[i]];
      if (typeof v === "number" && v > max) max = v;
    }
    var html = "";
    for (i = 0; i < days.length; i++) {
      var d = days[i];
      v = adminData.days[d];
      var has = typeof v === "number";
      var pct = has && max > 0 ? Math.max(4, Math.round((v / max) * 100)) : 0;
      var label = d.slice(5).replace("-", ".") + (d === today ? " 오늘" : "");
      html += '<div class="adminTrend__row' + (d === today ? " is-today" : "") + '">' +
        '<span class="adminTrend__d">' + label + "</span>" +
        '<span class="adminTrend__bar"><i style="width:' + pct + '%"></i></span>' +
        '<b class="adminTrend__v">' + (has ? fmt(v) : (busy ? "…" : "–")) + "</b>" +
        "</div>";
    }
    trendBox.innerHTML = html;
  }

  function renderTabs(busy) {
    if (!tabsBox) return;
    var today = kstToday();
    var html = '<div class="adminTabRow adminTabRow--head">' +
      "<span>탭</span><b>오늘</b><b>누적</b></div>";
    for (var i = 0; i < TABS.length; i++) {
      var t = TABS[i];
      var r = adminData.tabs[t.key] || {};
      var todayV = r.day === today && typeof r.today === "number" ? r.today : null;
      var totalV = typeof r.total === "number" ? r.total : null;
      html += '<div class="adminTabRow">' +
        '<span class="adminTabRow__l">' + t.label + "</span>" +
        "<b>" + shown(todayV, busy) + "</b>" +
        "<b>" + shown(totalV, busy) + "</b>" +
        "</div>";
    }
    tabsBox.innerHTML = html;
  }

  function renderAdmin(busy) {
    renderSummary(busy);
    renderTrend(busy);
    renderTabs(busy);
  }

  function scheduleAdminRender() {
    if (adminRenderTimer) return;
    adminRenderTimer = window.setTimeout(function () {
      adminRenderTimer = 0;
      renderAdmin(adminLoading);
    }, 80);
  }

  /* ================= 챌린지 신청·취소 누적 내역 ================= */
  var chCache = loadChCache();
  var chLoading = false;
  var chNote = "";
  var chEditingKey = "";
  var chBusyKey = "";

  function chKeyOf(e) {
    return String(e.id || "") + "|" + String(e.action || "") + "|" + String(e.at || "");
  }

  function chAuthHeaders(withJson) {
    var headers = { Accept: "application/json" };
    if (withJson) headers["Content-Type"] = "application/json";
    var tok = lsGet(TOKEN_KEY);
    if (tok) headers["Authorization"] = "Bearer " + tok;
    var adm = lsGet(CH_ADMIN_KEY);
    if (adm) headers["X-Admin-Token"] = adm;
    return headers;
  }

  function loadChCache() {
    var empty = { at: 0, summary: null, events: [] };
    try {
      var raw = lsGet(CH_CACHE_KEY);
      if (!raw) return empty;
      var o = JSON.parse(raw);
      if (!o || typeof o !== "object") return empty;
      return {
        at: o.at || 0,
        summary: o.summary && typeof o.summary === "object" ? o.summary : null,
        events: Array.isArray(o.events) ? o.events : []
      };
    } catch (e) { return empty; }
  }

  function saveChCache() {
    try { lsSet(CH_CACHE_KEY, JSON.stringify(chCache)); } catch (e) {}
  }

  function escHtml(s) {
    return String(s == null ? "" : s)
      .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;").replace(/'/g, "&#39;");
  }

  /* ISO 시각 → KST 「MM.DD HH:MM」 */
  function kstShort(iso) {
    var t = Date.parse(iso);
    if (isNaN(t)) return "";
    var s = new Date(t + 9 * 3600 * 1000).toISOString();
    return s.slice(5, 10).replace("-", ".") + " " + s.slice(11, 16);
  }

  function renderChallenge(busy) {
    var s = chCache.summary;
    var mb = s && s.monthBreakdown ? s.monthBreakdown : null;
    if (chAppliedEl) chAppliedEl.textContent = s && typeof s.applied === "number" ? fmt(s.applied) : (busy ? "…" : "–");
    if (chCancelledEl) chCancelledEl.textContent = s && typeof s.cancelled === "number" ? fmt(s.cancelled) : (busy ? "…" : "–");
    if (chActiveEl) chActiveEl.textContent = s && typeof s.monthActive === "number" ? fmt(s.monthActive) : (busy ? "…" : "–");
    if (chNewEl) chNewEl.textContent = mb && typeof mb.new === "number" ? fmt(mb.new) : (busy ? "…" : "–");
    if (chRetryEl) chRetryEl.textContent = mb && typeof mb.retry === "number" ? fmt(mb.retry) : (busy ? "…" : "–");
    if (chContinueEl) chContinueEl.textContent = mb && typeof mb.continue === "number" ? fmt(mb.continue) : (busy ? "…" : "–");
    if (chPauseEl) chPauseEl.textContent = mb && typeof mb.pause === "number" ? fmt(mb.pause) : (busy ? "…" : "–");
    if (chFeeSumEl) chFeeSumEl.textContent = s && typeof s.monthFeeSum === "number" ? fmt(s.monthFeeSum) + "원" : (busy ? "…" : "–");
    if (chRefundSumEl) chRefundSumEl.textContent = s && typeof s.monthRefundSum === "number" ? fmt(s.monthRefundSum) + "원" : (busy ? "…" : "–");
    if (!chHistBox) return;
    var list = chCache.events || [];
    if (!list.length) {
      var msg = chNote || (busy ? "불러오는 중…" : "아직 신청·취소 기록이 없습니다.");
      chHistBox.innerHTML = '<p class="adminChEmpty">' + escHtml(msg) + "</p>";
      return;
    }
    var html = "";
    for (var i = 0; i < list.length; i++) {
      var e = list[i] || {};
      var act = e.action === "cancel" ? "cancel" : "apply";
      var eApply = e.kind === "new" ? (e.applyType || "") : "";
      var badgeCls = act === "cancel" ? "is-cancel"
        : e.kind === "pause" ? "is-pause"
        : e.kind === "new" ? (eApply === "retry" ? "is-retry" : "is-new")
        : e.kind === "teatime" ? "is-teatime"
        : "is-apply";
      var badgeTxt = act === "cancel" ? "취소"
        : e.kind === "pause" ? "중단휴식"
        : e.kind === "new" ? (eApply === "retry" ? "재도전" : eApply === "new" ? "신규" : "신규재도전")
        : e.kind === "teatime" ? "티타임"
        : "지속완주";
      var meta = [];
      if (e.nickname && e.nickname !== e.name) meta.push("닉네임 " + e.nickname);
      if (e.roundLabel) meta.push(e.roundLabel);
      if (e.month) meta.push(String(e.month).replace("-", "."));
      var fee = Number(e.fee) || 0;
      var feeTxt = e.kind === "pause" ? "-70,000원" : (fee > 0 ? fmt(fee) + "원" : "무료");
      var feeCls = e.kind === "pause" ? "adminChFee is-refund" : "adminChFee";
      var when = kstShort(e.at) || String(e.at || "");
      var key = chKeyOf(e);
      var isEd = chEditingKey === key;
      var isBusy = chBusyKey === key;
      html += '<div class="adminChRow" data-ch-key="' + escHtml(key) + '">' +
        '<span class="adminChBadge ' + badgeCls + '">' + badgeTxt + "</span>" +
        '<span class="adminChMain">' +
          '<b class="adminChName">' + escHtml(e.name || "") + "</b>" +
          '<span class="adminChMeta">' + escHtml(meta.join(" · ")) + "</span>" +
        "</span>" +
        '<span class="adminChSide">' +
          '<span class="adminChWhen">' + escHtml(when) + "</span>" +
          '<span class="' + feeCls + '">' + feeTxt + "</span>" +
        "</span>" +
        '<span class="adminChActions">' +
          '<button type="button" class="adminChBtn" data-ch-edit="' + escHtml(key) + '"' + (isBusy ? " disabled" : "") + '>' + (isEd ? "닫기" : "수정") + "</button>" +
          '<button type="button" class="adminChBtn is-del" data-ch-del="' + escHtml(key) + '"' + (isBusy ? " disabled" : "") + ">삭제</button>" +
        "</span>" +
        "</div>";
      if (isEd) {
        var curKind = e.kind || "continue";
        var curRound = e.round || "24";
        var curApply = e.kind === "new" ? (e.applyType || "") : "";
        html += '<div class="adminChEdit" data-ch-form="' + escHtml(key) + '">' +
          '<input type="text" class="adminChInp" data-ch-f="name" value="' + escHtml(e.name || "") + '" maxlength="20" placeholder="이름·닉네임">' +
          '<select class="adminChSel" data-ch-f="kind">' +
            '<option value="continue"' + (curKind === "continue" ? " selected" : "") + '>지속 완주자</option>' +
            '<option value="new"' + (curKind === "new" ? " selected" : "") + '>신규·재도전</option>' +
            '<option value="pause"' + (curKind === "pause" ? " selected" : "") + '>중단·휴식</option>' +
            '<option value="teatime"' + (curKind === "teatime" ? " selected" : "") + '>티타임만 참석</option>' +
          "</select>" +
          '<select class="adminChSel" data-ch-f="applyType"' + (curKind === "new" ? "" : " disabled") + '>' +
            '<option value="new"' + (curApply === "new" ? " selected" : "") + '>신규</option>' +
            '<option value="retry"' + (curApply === "retry" ? " selected" : "") + '>재도전</option>' +
            '<option value=""' + (!curApply ? " selected" : "") + '>구분 미기록(옛 신청)</option>' +
          "</select>" +
          '<select class="adminChSel" data-ch-f="round"' + (curKind === "new" || curKind === "teatime" ? " disabled" : "") + '>' +
            '<option value="24"' + (curRound === "24" ? " selected" : "") + '>24회 이상 (무료)</option>' +
            '<option value="20"' + (curRound === "20" ? " selected" : "") + '>20회 이상</option>' +
            '<option value="12"' + (curRound === "12" ? " selected" : "") + '>12회 이상</option>' +
            '<option value="6"' + (curRound === "6" ? " selected" : "") + '>6회 이상</option>' +
            '<option value="3"' + (curRound === "3" ? " selected" : "") + '>3~5회</option>' +
            '<option value="1"' + (curRound === "1" ? " selected" : "") + '>1~2회</option>' +
          "</select>" +
          '<button type="button" class="adminChBtn is-save" data-ch-save="' + escHtml(key) + '"' + (isBusy ? " disabled" : "") + '>저장</button>' +
        "</div>";
      }
    }
    chHistBox.innerHTML = html;
  }

  function findChEventByKey(key) {
    var list = chCache.events || [];
    for (var i = 0; i < list.length; i++) {
      if (chKeyOf(list[i]) === key) return list[i];
    }
    return null;
  }

  if (chHistBox) {
    chHistBox.addEventListener("change", function (ev) {
      var sel = ev.target && ev.target.getAttribute && ev.target.getAttribute("data-ch-f") === "kind" ? ev.target : null;
      if (!sel) return;
      var formBox = sel.closest ? sel.closest(".adminChEdit") : null;
      var rSel = formBox ? formBox.querySelector('[data-ch-f="round"]') : null;
      if (rSel) rSel.disabled = (sel.value === "new" || sel.value === "teatime");
      var aSel = formBox ? formBox.querySelector('[data-ch-f="applyType"]') : null;
      if (aSel) aSel.disabled = (sel.value !== "new");
    });

    chHistBox.addEventListener("click", function (ev) {
      var btn = ev.target && ev.target.closest ? ev.target.closest("button") : null;
      if (!btn) return;
      var edKey = btn.getAttribute("data-ch-edit");
      if (edKey) {
        chEditingKey = (chEditingKey === edKey) ? "" : edKey;
        renderChallenge(false);
        return;
      }
      var delKey = btn.getAttribute("data-ch-del");
      if (delKey) {
        var eDel = findChEventByKey(delKey);
        if (!eDel) return;
        if (!window.confirm((eDel.name || "이 기록") + " (" + (eDel.action === "cancel" ? "취소" : "신청") + ") 내역을 완전히 삭제할까요?\n유효 신청이면 이번 달 신청에서도 함께 지워집니다.")) return;
        chBusyKey = delKey;
        renderChallenge(false);
        fetch(CH_API + "?admin=1", {
          method: "DELETE",
          headers: chAuthHeaders(true),
          body: JSON.stringify({ id: eDel.id, action: eDel.action, at: eDel.at, purgeEvent: true })
        }).then(function (r) { return r.json().catch(function () { return {}; }).then(function (d) { return { s: r.status, d: d }; }); })
          .then(function (res) {
            chBusyKey = "";
            if (res.s !== 200 || !res.d || !res.d.ok) {
              window.alert((res.d && res.d.message) || "삭제하지 못했습니다.");
              renderChallenge(false);
              return;
            }
            if (chEditingKey === delKey) chEditingKey = "";
            loadChallengeHistory(true);
          }).catch(function () {
            chBusyKey = "";
            window.alert("삭제 중 네트워크 오류가 발생했습니다.");
            renderChallenge(false);
          });
        return;
      }
      var saveKey = btn.getAttribute("data-ch-save");
      if (saveKey) {
        var eSave = findChEventByKey(saveKey);
        if (!eSave) return;
        var formBox = btn.closest ? btn.closest(".adminChEdit") : null;
        if (!formBox) return;
        var nVal = String((formBox.querySelector('[data-ch-f="name"]') || {}).value || "").trim();
        var kVal = String((formBox.querySelector('[data-ch-f="kind"]') || {}).value || "continue");
        var aVal = String((formBox.querySelector('[data-ch-f="applyType"]') || {}).value || "");
        if (kVal !== "new") aVal = "";
        var rVal = String((formBox.querySelector('[data-ch-f="round"]') || {}).value || "");
        if (!nVal) { window.alert("이름·닉네임을 적어 주세요."); return; }
        chBusyKey = saveKey;
        renderChallenge(false);
        fetch(CH_API + "?admin=1", {
          method: "PATCH",
          headers: chAuthHeaders(true),
          body: JSON.stringify({ id: eSave.id, action: eSave.action, at: eSave.at, eventEdit: true, name: nVal, kind: kVal, applyType: aVal, round: rVal })
        }).then(function (r) { return r.json().catch(function () { return {}; }).then(function (d) { return { s: r.status, d: d }; }); })
          .then(function (res) {
            chBusyKey = "";
            if (res.s !== 200 || !res.d || !res.d.ok) {
              window.alert((res.d && res.d.message) || "수정하지 못했습니다.");
              renderChallenge(false);
              return;
            }
            chEditingKey = "";
            loadChallengeHistory(true);
          }).catch(function () {
            chBusyKey = "";
            window.alert("수정 중 네트워크 오류가 발생했습니다.");
            renderChallenge(false);
          });
      }
    });
  }

  function loadChallengeHistory(force) {
    if (!isOwner()) return;
    var now = Date.now();
    var stale = !chCache.at || now - chCache.at > OPEN_TTL_MS;
    renderChallenge(chLoading);
    if (!force && !stale) return;
    if (chLoading) return;
    chLoading = true;
    chNote = "";
    renderChallenge(true);

    var headers = { Accept: "application/json" };
    var tok = lsGet(TOKEN_KEY);
    if (tok) headers["Authorization"] = "Bearer " + tok;
    var adm = lsGet(CH_ADMIN_KEY);
    if (adm) headers["X-Admin-Token"] = adm;

    fetch(CH_API + "?admin=1&history=1&limit=" + CH_LIST_LIMIT, { headers: headers, cache: "no-store" })
      .then(function (r) { return r.json().catch(function () { return {}; }).then(function (d) { return { s: r.status, d: d }; }); })
      .then(function (res) {
        chLoading = false;
        if (res.s !== 200 || !res.d || res.d.ok !== true) {
          if ((res.s === 401 || res.s === 403) && !chCache.summary) {
            chNote = "대표 로그인(카카오)으로 들어오면 챌린지 내역이 보입니다.";
          } else if (!chCache.summary) {
            chNote = "챌린지 내역을 불러오지 못했습니다.";
          }
          renderChallenge(false);
          return;
        }
        chCache.at = Date.now();
        chCache.summary = res.d.summary && typeof res.d.summary === "object" ? res.d.summary : null;
        chCache.events = Array.isArray(res.d.events) ? res.d.events : [];
        saveChCache();
        renderChallenge(false);
      })
      .catch(function () {
        chLoading = false;
        if (!chCache.summary) chNote = "챌린지 내역을 불러오지 못했습니다.";
        renderChallenge(false);
      });
  }

  function setTabValue(name, field, v, today) {
    if (typeof v !== "number") return;
    var r = adminData.tabs[name];
    if (!r || typeof r !== "object") r = adminData.tabs[name] = { total: null, today: null, day: today };
    r[field] = v;
    if (field === "today") r.day = today;
  }

  function loadAdmin(force) {
    if (!isOwner() || !viewAdmin) return;
    var now = Date.now();
    var stale = !adminData.at || now - adminData.at > OPEN_TTL_MS;

    renderAdmin(adminLoading || (force || stale));   /* 열자마자 캐시값(오늘·총·7일·탭) 표시 */
    loadChallengeHistory(force);
    loadClicks(force);
    loadBuys(force);
    if (!checksBuilt) { checksBuilt = true; loadSw(); }
    renderChecks();

    if (!force && !stale) return;
    if (adminLoading) return;

    adminLoading = true;
    adminData.at = now;
    scheduleAdminRender();

    var today = kstToday();
    var jobs = [];
    var days = recentDays(TREND_DAYS);
    var justFetched = adminData.vAt && now - adminData.vAt < 15000;
    var skipToday = justFetched && typeof adminData.days[today] === "number";
    var skipTotal = justFetched && typeof adminData.total === "number";

    for (var i = 0; i < days.length; i++) {
      (function (d) {
        if (d === today && skipToday) return;   /* 방금 배지가 받은 오늘·총 값은 다시 받지 않아 요청을 아낀다 */
        jobs.push({
          key: DAILY_PREFIX + d,
          apply: function (v) { if (typeof v === "number") { adminData.days[d] = v; adminData.vAt = Date.now(); } }
        });
      })(days[i]);
    }
    if (!skipTotal) {
      jobs.push({
        key: TOTAL_KEY,
        apply: function (v) { if (typeof v === "number") { adminData.total = v; adminData.vAt = Date.now(); } }
      });
    }
    for (var j = 0; j < TABS.length; j++) {
      (function (name) {
        jobs.push({
          key: TAB_PREFIX + name,
          apply: function (v) { setTabValue(name, "total", v, today); }
        });
        jobs.push({
          key: TAB_PREFIX + name + "-" + today,
          apply: function (v) { setTabValue(name, "today", v, today); }
        });
      })(TABS[j].key);
    }

    var pending = jobs.length;
    for (var k = 0; k < jobs.length; k++) {
      (function (job) {
        queueRead(job.key, function (v) {
          job.apply(v);
          pending -= 1;
          if (v !== null) saveAdminCache();
          if (pending <= 0) {
            pending = 0;
            adminLoading = false;
            saveAdminCache();
          }
          scheduleAdminRender();
        });
      })(jobs[k]);
    }
  }

  /* ================= 허브 기능 점검 ================= */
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

  /* ================= 관리자 탭 열기 (배지 클릭) ================= */
  function openAdminTab() {
    if (!isOwner()) return;
    var btn = document.querySelector('.topnav [data-tab="admin"], .tabbar [data-tab="admin"]');
    if (btn && !btn.hidden) { btn.click(); return; }
    window.location.hash = "#admin";
  }

  if (badge) {
    badge.addEventListener("click", function (e) {
      e.preventDefault();
      openAdminTab();
    });
  }

  if (refreshBtn) {
    refreshBtn.addEventListener("click", function () {
      if (!isOwner()) return;
      loadAdmin(true);
      loadClicks(true);
      loadBuys(true);
      loadSw();
    });
  }

  /* ================= 로그인 상태(onChange) 연동 ================= */
  var authHooked = false;

  function onAuthChange() {
    if (isOwner()) {
      if (!ownerShown) show();          /* 처음 대표로 확인될 때만 — 페이지 로드 직후 중복 조회 방지 */
      if (String(window.location.hash || "").replace(/^#/, "") === "admin") loadAdmin(false);
    } else if (ownerShown) {
      hide();
    }
    tryCountVisit();
  }

  function hookAuth() {
    if (authHooked) return true;
    var A = window.ZLBU_AUTH;
    if (!A || typeof A.onChange !== "function") return false;
    authHooked = true;
    A.onChange(onAuthChange);
    return true;
  }

  /* ================= 탭 이동 이벤트 (app.js → zlbu:tab) ================= */
  window.addEventListener("zlbu:tab", function (ev) {
    var name = ev && ev.detail;
    countTab(name);
    if (name === "admin") loadAdmin(false);
  });

  /* ================= 클릭 집계(일반 방문자만) ================= */
  document.addEventListener("click", function (e) {
    var el = e.target && e.target.closest ? e.target.closest("[data-stat]") : null;
    if (!el) return;
    if (isCountExcluded()) return;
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
      var u = authUser();
      if (u && u.isOwner === true) {
        toast("카카오 로그인으로 대표님이 확인되어 계속 표시됩니다", true);
      } else {
        hide();
        toast("대표 전용 표시를 껐습니다", false);
      }
    } else {
      lsSet(OWNER_KEY, "1");
      show();
      toast("대표 전용 방문자 표시를 켰습니다", true);
    }
  }

  var brand = document.querySelector(".topbar .brand");
  if (brand) brand.addEventListener("click", onBrandTap);

  /* ================= 시작 ================= */
  hookAuth();
  if (!authHooked) {
    var hookTries = 0;
    var hookTimer = window.setInterval(function () {
      if (hookAuth() || ++hookTries > 20) window.clearInterval(hookTimer);
    }, 150);
  }

  if (isOwner()) show();
  else {
    badge.hidden = true;
    document.body.classList.remove("is-owner");
    setAdminButtons(false);
  }

  /* 방문 집계 — 로그인 세션이 있으면 /me 로 대표 여부가 확인된 뒤에 센다 */
  if (hasAuthToken()) window.setTimeout(tryCountVisit, 2500);
  else tryCountVisit();

  /* 지금 보고 있는 탭 1회 집계 (app.js 의 첫 zlbu:tab 은 이 스크립트보다 먼저 나가므로 직접 센다) */
  countTab(currentTabName());

  if (isOwner() && String(window.location.hash || "").replace(/^#/, "") === "admin") loadAdmin(false);

  document.addEventListener("visibilitychange", function () {
    if (!document.hidden && isOwner()) {
      loadBadge();
      if (viewAdmin && !viewAdmin.hidden) loadAdmin(false);
    }
  });
})();
