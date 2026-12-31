/* 즐부 허브 로그인 — 카카오·구글 간편 로그인 + 기기 동기화 (프론트엔드)
 * ------------------------------------------------------------------
 *  · 로그인하지 않아도 지금처럼 이 기기(localStorage)에 그대로 저장된다.
 *  · 로그인하면 찜(관심물건)·메모가 계정에 붙어 다른 기기에서도 이어진다.
 *  · 로그인은 백엔드(https://zlbu-auction-api.vercel.app/api/auth/*)로 넘겼다가
 *    다시 허브로 돌아오고, 돌아온 주소의 #t=… 토큰을 이 브라우저에만 둔다.
 *
 *  공개 API (다른 스크립트가 쓸 수 있게)
 *    ZLBU_AUTH.user()          지금 로그인한 사람 {name, picture, provider, email, isOwner} 또는 null
 *    ZLBU_AUTH.open()          로그인 창 열기
 *    ZLBU_AUTH.syncNow()       지금 바로 동기화
 *    ZLBU_AUTH.onChange(fn)    로그인 상태가 바뀔 때 부를 함수
 *    ZLBU_AUTH.pushDoc(k, v)   임의의 자료를 계정에 올리기 (예: 대출 상담 입력값)
 *
 *  FateLens(fate.zlbu.kr) · TrendLens(trend.zlbu.kr) 자동 로그인
 *    · 로그인한 사람이 「운세」·「트렌드」 링크(a[href^="https://fate.zlbu.kr"] · a[href^="https://trend.zlbu.kr"])를 누르면
 *      POST /api/auth/fate-handoff 로 60초·1회용 코드를 받아 https://fate.zlbu.kr/?auth_code=… · https://trend.zlbu.kr/?auth_code=… 로 연다.
 *      (repo-api 의 fate-exchange 가 fate · trend 두 Origin 을 모두 허용하므로 같은 endpoint 를 그대로 쓴다)
 *    · 코드는 난수뿐(이메일·생년월일·장기 토큰 없음)이고 각 사이트가 확인 즉시 URL 에서 지운다.
 *    · 로그인하지 않았거나 발급에 실패하면 기존처럼 fate.zlbu.kr · trend.zlbu.kr 로 그냥 이동한다.
 *    · 2026-12-31: Vercel Blob Advanced Operations 절약을 위해 자동 로그인 핸드오프를 끈다(FATE_SSO_ENABLED = false).
 *      꺼져 있으면 클릭을 가로채지 않고 일반 링크(https://fate.zlbu.kr/ · https://trend.zlbu.kr/)로 그냥 이동한다.
 *      다시 켤 때 true (1/20 이후). FateLens·TrendLens 자체의 카카오·구글·네이버 직접 로그인은 그대로 동작한다.
 */
(function () {
  "use strict";

  var API = String(window.ZLBU_AUTH_API || "https://zlbu-auction-api.vercel.app").replace(/\/+$/, "");
  var TOKEN_KEY = "zlbu_auth_token_v1";
  var USER_KEY = "zlbu_auth_user_v1";
  var SAVED_KEY = "zlbu_saved_properties_v1";
  var SAVED_LAST = "zlbu_saved_last_v1";
  var SAVED_TOMB = "zlbu_saved_tomb_v1";
  var SHEET_KEY = "zlbu_check_sheet_v1";
  var SHEET_HIST_KEY = "zlbu_check_sheet_history_v1";
  var SHEET_HIST_TOMB = "zlbu_check_sheet_hist_tomb_v1";
  var PUSH_DELAY = 1600;

  var state = { user: null, busy: false, syncing: false, listeners: [] };
  var pushTimer = null;
  var sheetTimer = null;
  var histTimer = null;
  var pullingSheet = false;
  var lastPushAt = 0;
  var DEBUG = false;

  /* 네이버 로그인 — 네이버 앱 검수 승인 전(3~4영업일)까지는 버튼만 '검수 중' 안내로 두고
     /api/auth/naver 로 이동하지 않는다. 승인되면 이 값을 false 로 바꾸면 원래대로 동작한다. */
  var NAVER_REVIEW = false;
  var NAVER_SOON_MSG = "네이버 로그인은 검수 승인 후 곧 오픈됩니다. 카카오·구글 로그인을 이용해 주세요.";

  /* 로그인 왕복 점검용 — 주소에 ?authdebug=1 로 들어오면 결과를 화면 아래에 남긴다 */
  function debug(text) {
    var on = false;
    try {
      on = DEBUG || sessionStorage.getItem("zlbu_auth_debug") === "1";
    } catch (e) {
      on = DEBUG;
    }
    if (!on) return;
    var el = document.getElementById("zlbuAuthDebug");
    if (!el) {
      el = document.createElement("div");
      el.id = "zlbuAuthDebug";
      el.style.cssText = "position:fixed;left:8px;right:8px;bottom:8px;z-index:9999;padding:8px 10px;border-radius:10px;background: #ffffff;color: #7d5a12;font:11px/1.5 monospace;white-space:pre-wrap;border:1px solid #d9b25f66";
      document.body.appendChild(el);
    }
    el.textContent = (el.textContent ? el.textContent + "\n" : "") + text;
  }

  /* ---------- 작은 도구 ---------- */

  function read(key) {
    try {
      return localStorage.getItem(key);
    } catch (e) {
      return null;
    }
  }
  function write(key, val) {
    try {
      localStorage.setItem(key, val);
      return true;
    } catch (e) {
      return false;
    }
  }
  function drop(key) {
    try {
      localStorage.removeItem(key);
    } catch (e) {}
  }
  function parse(raw, fallback) {
    if (!raw) return fallback;
    try {
      var v = JSON.parse(raw);
      return v == null ? fallback : v;
    } catch (e) {
      return fallback;
    }
  }
  function esc(s) {
    return String(s == null ? "" : s)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }
  function isArr(v) {
    return Object.prototype.toString.call(v) === "[object Array]";
  }

  function token() {
    return read(TOKEN_KEY) || "";
  }
  function storedUser() {
    return parse(read(USER_KEY), null);
  }

  function toast(msg, ok) {
    var el = document.getElementById("zlbuAuthToast");
    if (!el) {
      el = document.createElement("div");
      el.id = "zlbuAuthToast";
      el.className = "authToast";
      el.setAttribute("role", "status");
      el.setAttribute("aria-live", "polite");
      document.body.appendChild(el);
    }
    el.textContent = msg;
    el.classList.toggle("is-bad", ok === false);
    el.classList.add("is-on");
    clearTimeout(el._t);
    el._t = setTimeout(function () {
      el.classList.remove("is-on");
    }, 3600);
  }

  /* ---------- 서버 호출 ---------- */

  function api(path, options) {
    var opt = options || {};
    var headers = opt.headers || {};
    headers["Content-Type"] = "application/json";
    var t = token();
    if (t && opt.auth !== false) headers["Authorization"] = "Bearer " + t;
    return fetch(API + path, {
      method: opt.method || "GET",
      headers: headers,
      body: opt.body ? JSON.stringify(opt.body) : undefined
    }).then(function (res) {
      return res
        .json()
        .catch(function () {
          return null;
        })
        .then(function (json) {
          return { status: res.status, body: json || {} };
        });
    });
  }

  /* ---------- 화면 ---------- */

  var STYLE = [
    ".authBtn{display:inline-flex;align-items:center;gap:6px;min-height:38px;padding:0 12px;border-radius:999px;",
    "border: 1px solid rgba(174,132,44,0.483);background: linear-gradient(180deg,rgba(174,132,44,0.16),rgba(174,132,44,0.06));",
    "color: #7d5a12;font:inherit;font-size:12.5px;font-weight:800;letter-spacing:-.01em;cursor:pointer;white-space:nowrap}",
    ".authBtn:hover{border-color: rgba(174,132,44,0.862);color: #132036}",
    ".authBtn svg{width:15px;height:15px;flex:0 0 auto}",
    ".authBtn img{width:22px;height:22px;border-radius:50%;object-fit:cover;background: #ffffff}",
    ".authBtn__dot{width:6px;height:6px;border-radius:50%;background:#4ecb8b;box-shadow: 0 0 0 2px rgba(23,118,74,0.11)}",
    ".authBtn.is-busy{opacity:.6;pointer-events:none}",
    ".authFloat{position:fixed;top:64px;right:10px;z-index:60;box-shadow: 0 10px 24px -14px rgba(27,40,66,0.27)}",
    ".authSheet{position:fixed;inset:0;z-index:900;display:none;align-items:flex-end;justify-content:center;",
    "background: rgba(255,255,255,0.66);backdrop-filter:blur(3px);padding:0}",
    ".authSheet.is-on{display:flex}",
    ".authSheet__card{width:100%;max-width:430px;margin:0 0 0;padding:20px 18px 18px;border-radius:22px 22px 0 0;",
    "background: linear-gradient(180deg,#ffffff,#ffffff 88%);border: 1px solid rgba(174,132,44,0.253);border-bottom:0;",
    "box-shadow: 0 -18px 50px -20px rgba(27,40,66,0.285);color: #132036;font-family:inherit}",
    "@media(min-width:700px){.authSheet{align-items:center;padding:24px}.authSheet__card{border-radius:22px;border-bottom: 1px solid rgba(174,132,44,0.253)}}",
    ".authSheet__x{float:right;width:34px;height:34px;border-radius:50%;border: 1px solid rgba(26,42,70,0.126);",
    "background:transparent;color: #3a475d;font-size:16px;cursor:pointer;line-height:1}",
    ".authSheet h3{margin:2px 0 6px;font-size:17px;font-weight:800;letter-spacing:-.02em}",
    ".authSheet p{margin:0 0 14px;font-size:12.5px;line-height:1.6;color: #3a475d}",
    ".authSheet p b{color: #7d5a12;font-weight:700}",
    ".authPick{display:flex;flex-direction:column;gap:9px;margin-top:6px}",
    ".authPick button{display:flex;align-items:center;justify-content:center;gap:8px;min-height:50px;border-radius:14px;",
    "border:0;font:inherit;font-size:14.5px;font-weight:800;cursor:pointer}",
    ".authPick .kakao{background:#fee500;color:#1a1a1a}",
    ".authPick .naver{background:#03c75a;color:#fff}",
    ".authPick .google{background: #ffffff;color:#1f1f1f;border:1px solid #dadce0}",
    ".authPick .google svg{width:18px;height:18px}",
    ".authPick .kakao svg{width:18px;height:18px}",
    ".authPick .naver svg{width:16px;height:16px}",
    ".authPick .naver.is-soon{background:#eef6f0;color:#2f5b47;border:1px dashed #a9cdb8;cursor:default}",
    ".authPick .naver.is-soon svg path{fill:#2f7a56}",
    ".authPick .naver .authSoon{display:inline-block;padding:1px 7px;border-radius:999px;background:#ffffff;border:1px solid #a9cdb8;color:#2f5b47;font-size:11px;font-weight:800;letter-spacing:-.01em}",
    ".authPick button:disabled{opacity:.55;cursor:default}",
    ".authSheet__foot{margin-top:13px;font-size:11.5px;line-height:1.65;color: #4a5870}",
    ".authSheet__foot a{color: #3a475d}",
    ".authMe{display:flex;align-items:center;gap:12px;margin:4px 0 14px}",
    ".authMe img,.authMe .av{width:46px;height:46px;border-radius:50%;object-fit:cover;background: #ffffff;",
    "display:flex;align-items:center;justify-content:center;font-weight:800;color: #7d5a12}",
    ".authMe strong{display:block;font-size:15px}",
    ".authMe span{font-size:12px;color: #3a475d}",
    ".authRows{display:flex;flex-direction:column;gap:8px}",
    ".authRows button{min-height:44px;border-radius:12px;border: 1px solid rgba(26,42,70,0.117);",
    "background: #ffffff;color: #132036;font:inherit;font-size:13px;font-weight:700;cursor:pointer}",
    ".authRows button.is-quiet{color: #3a475d}",
    ".authToast{position:fixed;left:50%;bottom:22px;transform:translate(-50%,16px);z-index:950;max-width:min(92vw,430px);",
    "padding:11px 15px;border-radius:12px;background: #ffffff;color: #132036;border: 1px solid rgba(174,132,44,0.391);",
    "font-size:12.5px;font-weight:700;line-height:1.5;box-shadow: 0 16px 34px -18px rgba(27,40,66,0.285);",
    "opacity:0;pointer-events:none;transition:opacity .18s,transform .18s;text-align:center}",
    ".authToast.is-on{opacity:1;transform:translate(-50%,0)}",
    ".authToast.is-bad{border-color: rgba(196,110,62,0.5)}"
  ].join("");

  function ensureStyle() {
    if (document.getElementById("zlbuAuthStyle")) return;
    var s = document.createElement("style");
    s.id = "zlbuAuthStyle";
    s.textContent = STYLE;
    document.head.appendChild(s);
  }

  function iconUser() {
    return '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 12.2a4.1 4.1 0 1 0 0-8.2 4.1 4.1 0 0 0 0 8.2Zm0 2c-4 0-7.2 2.2-7.2 4.9 0 .6.5 1.1 1.1 1.1h12.2c.6 0 1.1-.5 1.1-1.1 0-2.7-3.2-4.9-7.2-4.9Z" fill="currentColor"/></svg>';
  }
  function iconKakao() {
    return '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3.5c-5 0-9 3.1-9 6.9 0 2.5 1.6 4.6 4.1 5.9l-.9 3.2c-.1.4.3.7.6.5l3.6-2.3c.5.1 1 .1 1.6.1 5 0 9-3.1 9-6.9s-4-7.4-9-7.4Z" fill="#1a1a1a"/></svg>';
  }
  function iconNaver() {
    return '<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M13.6 10.6 6.1 0H0v20h6.4V9.4L13.9 20H20V0h-6.4z" fill="#fff"/></svg>';
  }
  function iconGoogle() {
    return '<svg viewBox="0 0 18 18" aria-hidden="true"><path fill="#4285F4" d="M17.6 9.2c0-.6-.1-1.2-.2-1.7H9v3.3h4.8a4.1 4.1 0 0 1-1.8 2.7v2.2h2.9c1.7-1.6 2.7-3.9 2.7-6.5Z"/><path fill="#34A853" d="M9 18c2.4 0 4.5-.8 6-2.2l-2.9-2.2c-.8.5-1.8.9-3.1.9-2.4 0-4.4-1.6-5.1-3.8H.9v2.3A9 9 0 0 0 9 18Z"/><path fill="#FBBC05" d="M3.9 10.7a5.4 5.4 0 0 1 0-3.4V5H.9a9 9 0 0 0 0 8l3-2.3Z"/><path fill="#EA4335" d="M9 3.6c1.3 0 2.5.5 3.4 1.3l2.6-2.6A9 9 0 0 0 .9 5l3 2.3C4.6 5.1 6.6 3.6 9 3.6Z"/></svg>';
  }

  function headerHost() {
    return (
      document.querySelector(".topbar__acts") ||
      document.querySelector(".top__acts") ||
      null
    );
  }

  function render() {
    ensureStyle();
    var host = headerHost();
    var btn = document.getElementById("zlbuAuthBtn");
    if (!btn) {
      btn = document.createElement("button");
      btn.id = "zlbuAuthBtn";
      btn.type = "button";
      btn.className = "authBtn";
      btn.addEventListener("click", function () {
        if (state.user) openSheet();
        else openSheet();
      });
      if (host && host.classList && (host.classList.contains("topbar__acts") || host.classList.contains("top__acts"))) {
        host.insertBefore(btn, host.firstChild);
      } else if (host) {
        host.appendChild(btn);
      } else {
        btn.classList.add("authFloat");
        document.body.appendChild(btn);
      }
    }
    var u = state.user;
    btn.classList.toggle("is-busy", state.busy);
    if (u) {
      var face = u.picture
        ? '<img src="' + esc(u.picture) + '" alt="">'
        : '<span class="av" style="width:22px;height:22px;border-radius:50%;background: #ffffff;display:inline-flex;align-items:center;justify-content:center;font-size:10px;color: #7d5a12">' +
          esc((u.name || "?").slice(0, 1)) +
          "</span>";
      btn.innerHTML = face + "<span>" + esc((u.name || "회원").slice(0, 10)) + "</span>" + '<i class="authBtn__dot" aria-hidden="true"></i>';
      btn.setAttribute("aria-label", (u.name || "회원") + " 계정 열기");
    } else {
      btn.innerHTML = iconUser() + "<span>로그인</span>";
      btn.setAttribute("aria-label", "카카오·네이버·구글로 로그인");
    }
  }

  function sheetEl() {
    var el = document.getElementById("zlbuAuthSheet");
    if (el) return el;
    el = document.createElement("div");
    el.id = "zlbuAuthSheet";
    el.className = "authSheet";
    el.setAttribute("role", "dialog");
    el.setAttribute("aria-modal", "true");
    el.setAttribute("aria-labelledby", "zlbuAuthTitle");
    el.addEventListener("click", function (ev) {
      if (ev.target === el) closeSheet();
    });
    document.body.appendChild(el);
    return el;
  }

  function openSheet() {
    ensureStyle();
    var el = sheetEl();
    el.innerHTML = state.user ? signedInHtml() : signedOutHtml();
    el.classList.add("is-on");
    document.documentElement.style.overflow = "hidden";
    var first = el.querySelector("button,a");
    if (first) try { first.focus(); } catch (e) {}
  }

  function closeSheet() {
    var el = document.getElementById("zlbuAuthSheet");
    if (el) el.classList.remove("is-on");
    document.documentElement.style.overflow = "";
  }

  function isInAppBrowser() {
    var ua = navigator.userAgent || "";
    return /KAKAOTALK|NAVER|Instagram|FBAN|FBAV|DaumApps|Line\/|BAND|everytimeApp|;\s*wv\)/i.test(ua);
  }

  function isAndroid() {
    return /Android/i.test(navigator.userAgent || "");
  }

  function openExternalBrowser() {
    var href = location.href;
    if (isAndroid()) {
      var noProto = href.replace(/^https?:\/\//i, "");
      location.href = "intent://" + noProto + "#Intent;scheme=https;package=com.android.chrome;end";
      return;
    }
    try {
      window.open(href, "_blank");
    } catch (e) {}
    toast("오른쪽 위 또는 아래 [다른 브라우저(사파리·크롬)로 열기]를 눌러 주세요.", false);
  }

  function signedOutHtml() {
    var inApp = isInAppBrowser();
    var inAppBox = inApp
      ? '<div style="margin:10px 0 4px;padding:10px 12px;border-radius:10px;background: #ffffff;border:1px solid #fed7aa;color:#9a3412;font-size:12.5px;line-height:1.5">' +
        '<b>카카오톡·네이버 앱 안에서는 Google 로그인이 차단됩니다.</b><br>' +
        '<b>카카오 로그인</b>을 쓰시거나 외부 브라우저에서 열어 주세요.' +
        (isAndroid()
          ? ' <button type="button" data-auth="ext" style="margin-top:6px;display:inline-block;padding:5px 10px;border-radius:8px;border:1px solid #fb923c;background: #ffffff;color:#9a3412;font-weight:700;cursor:pointer">크롬으로 열기</button>'
          : " (메뉴 ⋮ → 다른 브라우저로 열기)") +
        "</div>"
      : "";
    return (
      '<div class="authSheet__card">' +
      '<button class="authSheet__x" type="button" data-auth="close" aria-label="닫기">✕</button>' +
      '<h3 id="zlbuAuthTitle">로그인</h3>' +
      '<p>로그인하면 <b>찜한 물건·메모·최근 본 물건</b>이 계정에 붙어 다른 기기에서도 그대로 이어집니다. 로그인하지 않아도 지금처럼 이 기기에 저장됩니다.</p>' +
      inAppBox +
      '<div class="authPick">' +
      '<button type="button" class="kakao" data-auth="kakao">' + iconKakao() + "카카오로 시작하기</button>" +
      '<button type="button" class="naver' + (NAVER_REVIEW ? " is-soon" : "") + '" data-auth="naver"' + (NAVER_REVIEW ? ' aria-disabled="true"' : "") + ">" + iconNaver() + "네이버로 시작하기" + (NAVER_REVIEW ? '<span class="authSoon">검수 중</span>' : "") + "</button>" +
      '<button type="button" class="google" data-auth="google">' + iconGoogle() + "Google로 시작하기</button>" +
      "</div>" +
      '<div class="authSheet__foot">처음 오셨다면 이 버튼이 곧 가입입니다. 이름·프로필 사진만 받고, 광고 문자는 보내지 않습니다. · <a href="privacy.html" target="_blank" rel="noopener">개인정보 처리방침</a></div>' +
      "</div>"
    );
  }

  function signedInHtml() {
    var u = state.user;
    var face = u.picture
      ? '<img src="' + esc(u.picture) + '" alt="">'
      : '<span class="av">' + esc((u.name || "?").slice(0, 1)) + "</span>";
    var provider = u.provider === "kakao" ? "카카오 로그인" : u.provider === "naver" ? "네이버 로그인" : "Google 로그인";
    return (
      '<div class="authSheet__card">' +
      '<button class="authSheet__x" type="button" data-auth="close" aria-label="닫기">✕</button>' +
      '<div class="authMe">' +
      face +
      "<div><strong>" +
      esc(u.name || "회원") +
      "</strong><span>" +
      provider +
      (u.email ? " · " + esc(u.email) : "") +
      "</span></div>" +
      "</div>" +
      '<div class="authRows">' +
      '<button type="button" data-auth="sync">' +
      (state.syncing ? "동기화 중…" : "지금 동기화") +
      "</button>" +
      '<button type="button" data-auth="renew">다른 기기로 이어받기 (서버 자료 불러오기)</button>' +
      '<button type="button" class="is-quiet" data-auth="logout">로그아웃</button>' +
      "</div>" +
      '<div class="authSheet__foot">찜·메모는 로그인한 계정에 자동으로 저장됩니다. 로그아웃해도 이 기기에 있던 자료는 지워지지 않습니다.</div>' +
      "</div>"
    );
  }

  /* ---------- 로그인·로그아웃 ---------- */

  function go(provider) {
    if (provider === "naver" && NAVER_REVIEW) {
      toast(NAVER_SOON_MSG);
      return;
    }
    if (provider === "google" && isInAppBrowser()) {
      toast("카톡·네이버 앱에서는 Google 로그인이 차단됩니다. 크롬·사파리로 열거나 카카오 로그인을 이용해 주세요.", false);
      if (isAndroid()) openExternalBrowser();
      return;
    }
    state.busy = true;
    render();
    var back = location.pathname + location.search;
    try {
      sessionStorage.setItem("zlbu_auth_back", back);
      if (DEBUG) sessionStorage.setItem("zlbu_auth_debug", "1");
    } catch (e) {}
    location.href = API + "/api/auth/" + provider;
  }

  function logout() {
    state.busy = true;
    render();
    api("/api/auth/logout", { method: "POST", auth: false }).catch(function () {});
    drop(TOKEN_KEY);
    drop(USER_KEY);
    state.user = null;
    state.busy = false;
    closeSheet();
    render();
    notify();
    toast("로그아웃했습니다. 이 기기에 저장된 찜·메모는 그대로 있습니다.");
  }

  function setSession(tok, user) {
    if (tok) write(TOKEN_KEY, tok);
    if (user) write(USER_KEY, JSON.stringify(user));
    state.user = user || null;
    render();
    notify();
  }

  function refreshMe() {
    if (!token()) {
      state.user = null;
      render();
      return Promise.resolve(null);
    }
    return api("/api/auth/me")
      .then(function (r) {
        if (r.status === 200 && r.body && r.body.user) {
          setSession(null, r.body.user);
          return r.body.user;
        }
        if (r.status === 401) {
          drop(TOKEN_KEY);
          drop(USER_KEY);
          state.user = null;
          render();
        }
        return null;
      })
      .catch(function () {
        return storedUser();
      });
  }

  /* ---------- 찜·메모 동기화 ---------- */

  function savedList() {
    var o = parse(read(SAVED_KEY), null);
    var list = isArr(o) ? o : (o && o.items) || [];
    if (!isArr(list)) return [];
    return list.filter(function (x) {
      return x && x.caseNo;
    });
  }

  function savedWriteLocal(list) {
    write(SAVED_KEY, JSON.stringify({ v: 1, items: list }));
    try {
      window.dispatchEvent(new Event("zlbu:saved"));
    } catch (e) {}
    /* analyze.js 는 storage 이벤트로 목록을 다시 그린다(다른 탭 기준) */
    try {
      window.dispatchEvent(new StorageEvent("storage", { key: SAVED_KEY, newValue: read(SAVED_KEY) }));
    } catch (e) {}
  }

  function stamp(item) {
    var t = Date.parse(item && item.savedAt);
    return isFinite(t) ? t : 0;
  }

  function keyOf(item) {
    if (item && item.key) return String(item.key);
    return [item && item.caseNo, item && item.court, item && (item.objNo || 1)].join("|");
  }

  function tombstones() {
    var t = parse(read(SAVED_TOMB), {});
    return t && typeof t === "object" ? t : {};
  }
  function saveTombstones(t) {
    write(SAVED_TOMB, JSON.stringify(t));
  }

  /* 이 기기에서 지운 물건을 표시해 둔다 — 다른 기기에서 되살아나지 않게 */
  function noteDeletions(prev, next) {
    if (!prev.length) return;
    var live = {};
    next.forEach(function (x) {
      live[keyOf(x)] = 1;
    });
    var tomb = tombstones();
    var now = Date.now();
    var changed = false;
    prev.forEach(function (x) {
      var k = keyOf(x);
      if (!live[k] && !tomb[k]) {
        tomb[k] = now;
        changed = true;
      }
    });
    if (changed) saveTombstones(tomb);
  }

  function mergeSaved(localList, remoteDoc, remoteAt) {
    var tomb = tombstones();
    var remoteItems = (remoteDoc && isArr(remoteDoc.items)) ? remoteDoc.items : [];
    var remoteTomb = (remoteDoc && remoteDoc.del && typeof remoteDoc.del === "object") ? remoteDoc.del : {};
    Object.keys(remoteTomb).forEach(function (k) {
      var ts = Number(remoteTomb[k]) || 0;
      if (!tomb[k] || tomb[k] < ts) tomb[k] = ts;
    });

    var map = {};
    var order = [];
    function add(item, fromRemote) {
      var k = keyOf(item);
      if (!k || k === "||1") return;
      if (!map[k]) {
        map[k] = item;
        order.push(k);
        return;
      }
      var a = stamp(map[k]);
      var b = stamp(item);
      if (b > a) map[k] = item;
      else if (b === a && fromRemote && !map[k].memo && item.memo) map[k] = item;
    }
    localList.forEach(function (x) {
      add(x, false);
    });
    remoteItems.forEach(function (x) {
      add(x, true);
    });

    var merged = [];
    order.forEach(function (k) {
      var item = map[k];
      var t = tomb[k] || 0;
      if (t && t >= stamp(item)) return; /* 지운 것으로 표시된 물건 */
      merged.push(item);
    });
    return { items: merged, del: tomb };
  }

  function readJson(k, fallback) {
    return parse(read(k), fallback);
  }

  function mergeSheetDoc(remoteDoc) {
    var local = readJson(SHEET_KEY, null);
    var lt = local && Number(local.savedAt) ? Number(local.savedAt) : 0;
    var rt = remoteDoc && Number(remoteDoc.savedAt) ? Number(remoteDoc.savedAt) : 0;
    if (remoteDoc && rt > lt) {
      pullingSheet = true;
      write(SHEET_KEY, JSON.stringify(remoteDoc));
      pullingSheet = false;
      try { window.dispatchEvent(new CustomEvent("zlbu:sheet-synced")); } catch (e) {}
      return false;
    }
    return !!(local && lt > rt);
  }

  function mergeSheetHistory(remoteHist) {
    var localRaw = readJson(SHEET_HIST_KEY, []);
    var local = isArr(localRaw) ? localRaw : [];
    var tomb = readJson(SHEET_HIST_TOMB, {});
    if (!tomb || typeof tomb !== "object" || isArr(tomb)) tomb = {};
    var remoteItems = remoteHist && isArr(remoteHist.items) ? remoteHist.items : (isArr(remoteHist) ? remoteHist : []);
    var remoteDel = remoteHist && remoteHist.del && typeof remoteHist.del === "object" ? remoteHist.del : {};
    Object.keys(remoteDel).forEach(function (k) {
      var rt = Number(remoteDel[k]) || 0;
      if (!tomb[k] || rt > tomb[k]) tomb[k] = rt;
    });
    var map = {};
    function putItem(it) {
      if (!it || !it.id) return;
      var k = String(it.id);
      var st = Number(it.savedAt) || 0;
      if (!map[k] || st >= (Number(map[k].savedAt) || 0)) map[k] = it;
    }
    local.forEach(putItem);
    remoteItems.forEach(putItem);
    var merged = [];
    Object.keys(map).forEach(function (k) {
      var it = map[k];
      var t = tomb[k] || 0;
      if (t && t >= (Number(it.savedAt) || 0)) return;
      merged.push(it);
    });
    merged.sort(function (a, b) { return (Number(b.savedAt) || 0) - (Number(a.savedAt) || 0); });
    if (merged.length > 40) merged = merged.slice(0, 40);
    write(SHEET_HIST_TOMB, JSON.stringify(tomb));
    var prevJson = JSON.stringify(local);
    var nextJson = JSON.stringify(merged);
    if (prevJson !== nextJson) {
      pullingSheet = true;
      write(SHEET_HIST_KEY, nextJson);
      pullingSheet = false;
      try { window.dispatchEvent(new CustomEvent("zlbu:sheet-hist-synced")); } catch (e) {}
    }
    return { items: merged, del: tomb };
  }

  function pushSheetNow() {
    if (!token()) return Promise.resolve(false);
    var local = readJson(SHEET_KEY, null);
    if (!local) return Promise.resolve(false);
    return Z.pushDoc("check_sheet", local);
  }

  function pushSheetHistNow() {
    if (!token()) return Promise.resolve(false);
    var raw = readJson(SHEET_HIST_KEY, []);
    var list = isArr(raw) ? raw : [];
    var tomb = readJson(SHEET_HIST_TOMB, {});
    if (!tomb || typeof tomb !== "object" || isArr(tomb)) tomb = {};
    return Z.pushDoc("check_sheet_history", { items: list, del: tomb });
  }

  function scheduleSheetPush(kind) {
    if (!token() || pullingSheet) return;
    if (kind === "sheet") {
      clearTimeout(sheetTimer);
      sheetTimer = setTimeout(pushSheetNow, PUSH_DELAY);
    } else if (kind === "hist") {
      clearTimeout(histTimer);
      histTimer = setTimeout(pushSheetHistNow, PUSH_DELAY);
    }
  }

  function pullSaved() {
    if (!token()) return Promise.resolve(false);
    return api("/api/auth/sync")
      .then(function (r) {
        if (r.status !== 200 || !r.body || !r.body.ok) return false;
        var docs = r.body.docs || {};
        var doc = docs.saved || null;
        var remoteDoc = doc && doc.v ? doc.v : null;
        if (!remoteDoc) {
          pushSaved(true);
        } else {
          var local = savedList();
          var merged = mergeSaved(local, remoteDoc, doc.t);
          var localJson = JSON.stringify(local);
          var mergedJson = JSON.stringify(merged.items);
          saveTombstones(merged.del);
          write(SAVED_LAST, mergedJson);
          if (mergedJson !== localJson) {
            savedWriteLocal(merged.items);
            var added = merged.items.length - local.length;
            if (added > 0) toast("다른 기기에서 찜한 물건 " + added + "개를 이어받았습니다.");
          }
        }
        var csDoc = docs.check_sheet && docs.check_sheet.v ? docs.check_sheet.v : null;
        if (mergeSheetDoc(csDoc)) pushSheetNow();
        var chDoc = docs.check_sheet_history && docs.check_sheet_history.v ? docs.check_sheet_history.v : null;
        mergeSheetHistory(chDoc);
        if (!chDoc && readJson(SHEET_HIST_KEY, []).length) pushSheetHistNow();
        return true;
      })
      .catch(function () {
        return false;
      });
  }

  function pushSaved(force) {
    if (!token() || state.syncing) return Promise.resolve(false);
    if (!force && Date.now() - lastPushAt < 400) return Promise.resolve(false);
    var list = savedList();
    var now = Date.now();
    state.syncing = true;
    write(SAVED_LAST, JSON.stringify(list));
    return api("/api/auth/sync", {
      method: "POST",
      body: { docs: { saved: { v: { items: list, del: tombstones() }, t: now } } }
    })
      .then(function (r) {
        state.syncing = false;
        if (r.status === 200) {
          lastPushAt = Date.now();
          return true;
        }
        return false;
      })
      .catch(function () {
        state.syncing = false;
        return false;
      });
  }

  function schedulePush() {
    if (!token()) return;
    var list = savedList();
    var prev = parse(read(SAVED_LAST), []);
    if (!isArr(prev)) prev = [];
    noteDeletions(prev, list);
    clearTimeout(pushTimer);
    pushTimer = setTimeout(function () {
      pushSaved();
    }, PUSH_DELAY);
  }

  /* localStorage.setItem 을 감싸서 찜·메모가 바뀌면 서버로 올린다.
     (analyze.js 를 고치지 않아도 되고, 저장 경로가 여러 곳이어도 한 곳에서 잡힌다) */
  function watchSavedWrites() {
    if (window.__zlbuAuthWatch) return;
    window.__zlbuAuthWatch = true;
    var orig = localStorage.setItem;
    localStorage.setItem = function (k, v) {
      var out = orig.apply(localStorage, arguments);
      if (k === SAVED_KEY) schedulePush();
      else if (k === SHEET_KEY) scheduleSheetPush("sheet");
      else if (k === SHEET_HIST_KEY) scheduleSheetPush("hist");
      return out;
    };
    window.addEventListener("storage", function (ev) {
      if (ev.key === SAVED_KEY) schedulePush();
      else if (ev.key === SHEET_KEY) scheduleSheetPush("sheet");
      else if (ev.key === SHEET_HIST_KEY) scheduleSheetPush("hist");
    });
  }

  /* ---------- 돌아온 로그인 결과 처리 ---------- */

  var redirected = false;

  function takeRedirect() {
    var hash = String(location.hash || "");
    var search = String(location.search || "");
    var tok = "";
    var m = /(?:^|[#&])t=([A-Za-z0-9._-]+)/.exec(hash);
    if (m) tok = m[1];
    if (!tok) {
      var m2 = /[?&]t=([A-Za-z0-9._-]+)/.exec(search);
      if (m2) tok = m2[1];
    }
    var login = (/[?&]login=([a-z]+)/.exec(search) || [])[1] || "";
    var reason = (/[?&]reason=([a-z_]+)/.exec(search) || [])[1] || "";
    debug("[return] login=" + (login || "-") + " reason=" + (reason || "-") + " tok=" + (tok ? "yes" : "no"));

    if (tok) {
      write(TOKEN_KEY, tok);
      var clean = location.pathname + search.replace(/([?&])t=[A-Za-z0-9._-]+&?/g, "$1").replace(/[?&]$/, "").replace(/\?&/, "?");
      clean = clean.replace(/[?&]login=[a-z]+/g, "").replace(/[?&]reason=[a-z_]+/g, "").replace(/[?&]$/, "");
      try {
        history.replaceState(null, "", clean + location.hash.replace(/#.*t=[^&]*/, ""));
      } catch (e) {}
      /* 로그인을 누른 페이지가 허브 첫 화면이 아니면 그 페이지로 돌려 보낸다(예: support.html 의 댓글).
         go() 가 sessionStorage 에 적어 둔 주소. 첫 화면("/"·"/index.html")에서 눌렀으면 그대로 둔다. */
      var back = "";
      try {
        back = sessionStorage.getItem("zlbu_auth_back") || "";
        sessionStorage.removeItem("zlbu_auth_back");
      } catch (e) {}
      var backPath = String(back || "").split("?")[0].split("#")[0];
      var herePath = location.pathname;
      var atHubHome = herePath === "/" || herePath === "/index.html";
      if (backPath && /^\//.test(backPath) && !(atHubHome && (backPath === "/" || backPath === "/index.html"))) {
        redirected = true;
        location.replace(back);
        return Promise.resolve(false);
      }
    }
    if (login === "error") {
      var ko = {
        google_off: "구글 로그인이 아직 설정되지 않았습니다.",
        kakao_off: "카카오 로그인이 아직 설정되지 않았습니다.",
        naver_off: "네이버 로그인이 아직 설정되지 않았습니다.",
        google_denied: "구글 로그인이 취소되었습니다.",
        kakao_denied: "카카오 로그인이 취소되었습니다.",
        naver_denied: "네이버 로그인이 취소되었습니다.",
        google_state: "로그인 확인 시간이 지났습니다. 다시 눌러 주세요.",
        kakao_state: "로그인 확인 시간이 지났습니다. 다시 눌러 주세요.",
        naver_state: "로그인 확인 시간이 지났습니다. 다시 눌러 주세요.",
        google_token: "구글 인증을 마치지 못했습니다. 잠시 뒤 다시 눌러 주세요.",
        kakao_token: "카카오 인증을 마치지 못했습니다. 잠시 뒤 다시 눌러 주세요.",
        naver_token: "네이버 인증을 마치지 못했습니다. 잠시 뒤 다시 눌러 주세요.",
        kakao_profile: "카카오 프로필을 받지 못했습니다. 잠시 뒤 다시 눌러 주세요.",
        naver_profile: "네이버 프로필을 받지 못했습니다. 잠시 뒤 다시 눌러 주세요."
      };
      toast(ko[reason] || "로그인을 마치지 못했습니다. 다시 눌러 주세요.", false);
      return Promise.resolve(false);
    }
    if (tok || login === "ok") {
      redirected = true;
      return refreshMe().then(function (u) {
        debug("[me] " + (u ? "ok " + (u.name || "") : "fail (" + (token() ? "토큰 있음" : "토큰 없음") + ")"));
        if (u) {
          toast((u.name || "회원") + "님, 로그인했습니다. 찜·물건분석·검산도표 기록이 계정에 이어집니다.");
          return pullSaved();
        }
        return false;
      });
    }
    return Promise.resolve(false);
  }

  /* ---------- FateLens(fate.zlbu.kr) · TrendLens(trend.zlbu.kr) 자동 로그인 핸드오프 ---------- */

  var FATE_BASE = "https://fate.zlbu.kr/";
  var TREND_BASE = "https://trend.zlbu.kr/";
  var fateBusy = false;
  /* 2026-12-31 — 허브→Fate/Trend 자동 로그인(SSO 핸드오프) 스위치. false 면 fate-handoff 호출 없이 일반 링크로 이동. 다시 켤 때 true. */
  var FATE_SSO_ENABLED = false;

  /* 「운세」(fate.zlbu.kr) · 「트렌드」(trend.zlbu.kr) 링크 — 같은 1회용 코드 핸드오프를 그대로 재사용한다.
     대상 주소가 없으면 빈 문자열(일반 링크로 처리). */
  function handoffBaseFor(a) {
    if (!a || !a.getAttribute) return "";
    var href = a.getAttribute("href") || "";
    if (/^https:\/\/fate\.zlbu\.kr(?:[/?#]|$)/i.test(href)) return FATE_BASE;
    if (/^https:\/\/trend\.zlbu\.kr(?:[/?#]|$)/i.test(href)) return TREND_BASE;
    return "";
  }

  function openFateWithHandoff(newTab, base) {
    if (fateBusy) return;
    fateBusy = true;
    base = base || FATE_BASE;
    var win = null;
    if (newTab) {
      try {
        win = window.open("", "_blank");
      } catch (e) {
        win = null;
      }
      if (win) {
        try {
          win.opener = null;
        } catch (e) {}
      }
    }
    function goTo(url) {
      fateBusy = false;
      if (win && !win.closed) {
        try {
          win.location.href = url;
          return;
        } catch (e) {}
      }
      location.href = url;
    }
    api("/api/auth/fate-handoff", { method: "POST" })
      .then(function (r) {
        if (r.status === 200 && r.body && r.body.ok && r.body.code) {
          goTo(base + "?auth_code=" + encodeURIComponent(r.body.code));
        } else {
          goTo(base);
        }
      })
      .catch(function () {
        goTo(base);
      });
  }

  function bindFateLinks() {
    document.addEventListener(
      "click",
      function (ev) {
        if (ev.defaultPrevented || ev.button || ev.metaKey || ev.ctrlKey || ev.shiftKey || ev.altKey) return;
        var a = ev.target && ev.target.closest ? ev.target.closest("a[href]") : null;
        if (!a) return;
        if (!FATE_SSO_ENABLED) return; /* 자동 로그인 핸드오프 중단 — 일반 링크로 이동 */
        var base = handoffBaseFor(a);
        if (!base) return;
        if (!state.user || !token()) return; /* 비로그인 — 기존처럼 그냥 이동 */
        ev.preventDefault();
        openFateWithHandoff(String(a.getAttribute("target") || "") === "_blank", base);
      },
      true
    );
  }

  /* ---------- 바깥에 내주는 API ---------- */

  function notify() {
    state.listeners.forEach(function (fn) {
      try {
        fn(state.user);
      } catch (e) {}
    });
  }

  var Z = {
    user: function () {
      return state.user
        ? {
            name: state.user.name,
            picture: state.user.picture,
            provider: state.user.provider,
            email: state.user.email,
            isOwner: !!state.user.isOwner
          }
        : null;
    },
    token: token,
    open: openSheet,
    close: closeSheet,
    logout: logout,
    syncNow: function () {
      return pullSaved().then(function () {
        return pushSaved(true);
      });
    },
    pull: pullSaved,
    pushDoc: function (key, value) {
      if (!token()) return Promise.resolve(false);
      var docs = {};
      docs[key] = { v: value, t: Date.now() };
      return api("/api/auth/sync", { method: "POST", body: { docs: docs } })
        .then(function (r) {
          return r.status === 200;
        })
        .catch(function () {
          return false;
        });
    },
    getDoc: function (key) {
      if (!token()) return Promise.resolve(null);
      return api("/api/auth/sync")
        .then(function (r) {
          if (r.status !== 200 || !r.body || !r.body.ok) return null;
          var d = r.body.docs && r.body.docs[key];
          return d ? d.v : null;
        })
        .catch(function () {
          return null;
        });
    },
    onChange: function (fn) {
      if (typeof fn === "function") state.listeners.push(fn);
    },
    isLoggedIn: function () {
      return !!state.user;
    }
  };
  window.ZLBU_AUTH = Z;

  /* ---------- 시작 ---------- */

  function bindSheet() {
    document.addEventListener("click", function (ev) {
      var el = ev.target.closest ? ev.target.closest("[data-auth]") : null;
      if (!el) return;
      var act = el.getAttribute("data-auth");
      if (act === "close") closeSheet();
      else if (act === "kakao") go("kakao");
      else if (act === "naver") {
        if (NAVER_REVIEW) toast(NAVER_SOON_MSG);
        else go("naver");
      }
      else if (act === "google") go("google");
      else if (act === "ext") openExternalBrowser();
      else if (act === "logout") logout();
      else if (act === "sync") {
        state.syncing = true;
        openSheet();
        pullSaved()
          .then(function () {
            return pushSaved(true);
          })
          .then(function (ok) {
            state.syncing = false;
            openSheet();
            toast(ok ? "동기화했습니다." : "동기화하지 못했습니다. 잠시 뒤 다시 눌러 주세요.", ok);
          });
      } else if (act === "renew") {
        state.syncing = true;
        openSheet();
        pullSaved()
          .then(function () {
            state.syncing = false;
            openSheet();
            toast("서버에 있는 찜·메모를 이 기기로 불러왔습니다.");
          });
      }
    });
    document.addEventListener("keydown", function (ev) {
      if (ev.key === "Escape") closeSheet();
    });
  }

  function start() {
    ensureStyle();
    try {
      DEBUG = /[?&]authdebug=1/.test(location.search);
    } catch (e) {}
    state.user = storedUser();
    render();
    watchSavedWrites();
    bindSheet();
    bindFateLinks();
    takeRedirect().then(function () {
      /* 돌아온 로그인이 아니어도 토큰이 있으면 /me 로 최신 프로필(isOwner 포함)을 받아 갱신한다 */
      if (!redirected && token()) return refreshMe();
      return null;
    }).then(function () {
      render();
      if (state.user) pullSaved();
    });
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start);
  else start();
})();
