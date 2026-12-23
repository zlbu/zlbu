/* 즐부 허브 — 글·추천물건 댓글 (후원 글은 익명 허용, 추천물건은 로그인 필수)
 * ------------------------------------------------------------------
 *  · 후원 페이지(support.html)의 글 댓글 : [data-bcm-board="support"] 안에 그린다 (board=support, key=main)
 *      - 로그인하지 않아도 닉네임(선택, 비우면 "익명")으로 남길 수 있다.
 *      - 익명 댓글은 서버가 준 editToken 을 이 브라우저 localStorage(zlbu_bcm_edit)에만 적어 두고,
 *        그 열쇠가 있는 댓글에만 [삭제] 가 보인다(지울 때 editToken 을 함께 보냄).
 *      - 로그인한 상태면 계정 표시 이름으로 남고, 본인(uid) 댓글만 [삭제] 가 보인다.
 *  · 추천경매 카드(index.html)의 물건 댓글 : auction.js 가 카드마다 넣은 .auc-com[data-bcm-key] 안에 그린다
 *    (board=items, key=사건번호 — 공백·대소문자만 다듬은 타경번호. 유찰로 기일·최저가가 바뀌어도 이어진다)
 *      - 기존대로 로그인 필수(비로그인 작성·삭제는 401).
 *  · 대표 계정(isOwner) — 모든 댓글에 [삭제]
 *  · 관리자 열쇠 — 기존 support.html 관리자 모드(localStorage zlbu_cheer_admin, 또는 주소 ?admin=zlbu)의
 *    열쇠를 X-Admin-Token 헤더로 함께 보낸다. 서버가 확인하면 support·items 모든 댓글을 지울 수 있다.
 *  · 답글(replies) — 각 댓글 아래 [답글](또는 [답글 N])을 누르면 그 댓글 바로 아래 인라인 입력칸이 열린다.
 *    답글은 왼쪽 줄은 골드 보더로 들여쓰기하고, 대표/관리자가 단 답글은 `운영자` 골드 배지를 단다.
 *    · 후원 글(support): 로그인 없이도 익명(editToken) 답글 가능
 *    · 추천물건(items): 댓글과 같이 답글도 로그인 필수(비로그인이면 로그인 안내)
 *    · 대표/관리자: 닉네임 기본값 `즐부` · “즐부(관리자) 이름으로 답글이 달립니다” 안내
 *    · 작성된 답글·삭제: 서버 DELETE ?board=…&key=…&id=… (답글 id 를 그대로 보낸다)
 *
 *  API: https://zlbu-auction-api.vercel.app/api/comments
 *     GET    ?board=…&key=…&limit=100   (로그인 없이 목록 조회)
 *     GET    ?board=items&counts=1      (카드 댓글 개수 배지)
 *     POST   { board, key, message, name? }   후원 글: 로그인 없이도 가능(익명) / 추천물건: Authorization 필수
 *     DELETE ?board=…&key=…&id=…  + { editToken? } 또는 Authorization 또는 X-Admin-Token
 *
 *  화면에는 이름·내용을 전부 textContent 로만 넣는다(XSS 방지).
 *  로그인 상태는 auth.js(ZLBU_AUTH)를 그대로 쓴다 — 이 페이지에는 auth.js 가 먼저 실려 있어야 한다.
 */
(function () {
  "use strict";

  var API = "https://zlbu-auction-api.vercel.app/api/comments";
  var MAX_MSG = 500;
  var NAME_MAX = 20;
  var ANON_NAME = "익명";
  var EDIT_KEY = "zlbu_bcm_edit";      /* 이 브라우저가 남긴 익명 댓글의 editToken — 이 브라우저에만 */
  var EDIT_KEEP = 50;
  var ADMIN_STORE = "zlbu_cheer_admin"; /* 응원 댓글 관리자 모드와 같은 열쇠 보관소 */
  var counts = {};            /* items 보드 { 사건번호: 댓글 수 } */
  var countsLoaded = false;
  var itemWidgets = [];
  var fullWidget = null;
  var authWired = false;

  /* ---------- 로그인 상태 ---------- */

  function authUser() {
    try {
      return window.ZLBU_AUTH && typeof window.ZLBU_AUTH.user === "function" ? window.ZLBU_AUTH.user() : null;
    } catch (e) {
      return null;
    }
  }
  function authToken() {
    try {
      return window.ZLBU_AUTH && typeof window.ZLBU_AUTH.token === "function" ? (window.ZLBU_AUTH.token() || "") : "";
    } catch (e) {
      return "";
    }
  }
  function openLogin() {
    try {
      if (window.ZLBU_AUTH && typeof window.ZLBU_AUTH.open === "function") {
        window.ZLBU_AUTH.open();
        return;
      }
    } catch (e) {}
  }

  /* ---------- 서버 호출 ---------- */

  function req(path, opt) {
    opt = opt || {};
    var headers = { "Content-Type": "application/json" };
    var t = authToken();
    if (t) headers["Authorization"] = "Bearer " + t;
    var ak = adminKey();
    if (ak) headers["X-Admin-Token"] = ak;
    return fetch(API + path, {
      method: opt.method || "GET",
      headers: headers,
      body: opt.body ? JSON.stringify(opt.body) : undefined,
      cache: "no-store"
    }).then(function (res) {
      return res
        .json()
        .catch(function () {
          return null;
        })
        .then(function (data) {
          return { status: res.status, data: data || {} };
        });
    });
  }

  /* ---------- 익명 댓글 열쇠(editToken) — 이 브라우저에만 ---------- */

  function readTokens() {
    try {
      var raw = window.localStorage.getItem(EDIT_KEY);
      var o = raw ? JSON.parse(raw) : null;
      return o && typeof o === "object" ? o : {};
    } catch (e) {
      return {};
    }
  }
  var editTokens = readTokens();
  function writeTokens() {
    try {
      var ids = Object.keys(editTokens);
      if (ids.length > EDIT_KEEP) {
        ids.slice(0, ids.length - EDIT_KEEP).forEach(function (k) { delete editTokens[k]; });
      }
      window.localStorage.setItem(EDIT_KEY, JSON.stringify(editTokens));
    } catch (e) {}
  }
  function rememberToken(id, token) {
    if (!id || !token) return;
    editTokens[id] = String(token);
    writeTokens();
  }
  function forgetToken(id) {
    if (!id || !editTokens[id]) return;
    delete editTokens[id];
    writeTokens();
  }
  function localToken(id) {
    return (id && editTokens[id]) || "";
  }

  /* ---------- 관리자 열쇠 — 기존 응원 댓글 관리자 모드와 같은 보관소 ----------
     support.html 푸터의 [관리자] 로 확인해 둔 열쇠(localStorage zlbu_cheer_admin), 또는 주소의 ?admin=zlbu.
     맞는 열쇠인지는 서버가 판단한다 — 여기서는 싣어 보내기만 한다. */
  function adminKey() {
    try {
      var stored = String(window.localStorage.getItem(ADMIN_STORE) || "").trim();
      if (stored) return stored;
    } catch (e) {}
    try {
      var params = new URLSearchParams(window.location.search);
      if (String(params.get("admin") || "").toLowerCase() === "zlbu") {
        return params.get("key") ? String(params.get("key")).trim() : "zlbu";
      }
    } catch (e) {}
    return "";
  }

  /* ---------- 작은 도구 ---------- */

  function el(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = String(text);
    return n;
  }
  function clear(n) {
    while (n && n.firstChild) n.removeChild(n.firstChild);
  }

  function fmtDate(iso) {
    var d = new Date(iso);
    if (isNaN(d.getTime())) return "";
    try {
      var parts = new Intl.DateTimeFormat("ko-KR", {
        timeZone: "Asia/Seoul",
        year: "numeric", month: "2-digit", day: "2-digit",
        hour: "2-digit", minute: "2-digit", hour12: false
      }).formatToParts(d);
      var got = {};
      parts.forEach(function (p) { got[p.type] = p.value; });
      var thisYear = String(new Intl.DateTimeFormat("ko-KR", { timeZone: "Asia/Seoul", year: "numeric" }).format(new Date())).replace(/[^\d]/g, "");
      var head = String(got.year || "") === thisYear ? "" : String(got.year || "") + ".";
      return head + got.month + "." + got.day + " " + got.hour + ":" + got.minute;
    } catch (e) {
      return "";
    }
  }

  /* 사건번호(타경번호) → 글 키. 서버 normalizeKey 와 같은 규칙(공백 제거·대문자). */
  function itemKeyOf(item) {
    if (!item) return "";
    var base = String(item.caseNo || "").replace(/\s+/g, "").toUpperCase();
    if (base) return base;
    var fb = [item.court || "", item.name || "", item.dong || ""].join("|").replace(/\s+/g, "");
    return fb.slice(0, 60);
  }

  /* ---------- 위젯 공통 ---------- */

  function newWidget(board, key) {
    return {
      board: board,
      key: key,
      comments: [],
      count: null,         /* 서버가 준 총 개수 — 모르면 counts[key] 를 본다 */
      loaded: false,
      loading: false,
      busy: false,
      error: "",
      authStale: false,    /* 토큰이 만료돼 서버가 401 을 준 경우 */
      countEls: [],
      listEls: [],
      statusEl: null,
      formHost: null,
      toggleBtn: null,
      panelEl: null,
      inputEl: null,
      nameEl: null,
      hpEl: null,
      submitBtn: null,
      counterEl: null
    };
  }

  function setStatus(w, text, kind) {
    if (!w.statusEl) return;
    w.statusEl.textContent = text || "";
    if (kind === "bad") w.statusEl.setAttribute("data-bad", "1");
    else w.statusEl.removeAttribute("data-bad");
    if (kind === "good") w.statusEl.setAttribute("data-good", "1");
    else w.statusEl.removeAttribute("data-good");
  }

  function paintCounts(w) {
    var n = w.count != null ? w.count : (counts[w.key] != null ? counts[w.key] : 0);
    w.countEls.forEach(function (c) {
      c.textContent = String(n);
      c.classList.toggle("is-zero", n === 0);
    });
  }

  function syncCounts() {
    itemWidgets.forEach(paintCounts);
  }

  function commentEl(c, w) {
    var box = el("article", "bcm-item");
    box.setAttribute("data-id", c.id);
    /* 익명 댓글: 이 브라우저가 editToken 을 들고 있으면 내 댓글 — [삭제] 가 보인다.
       로그인 댓글: 서버가 mine·canDelete 를 채워 준다(본인 uid · 대표 isOwner · 관리자 열쇠). */
    var local = !!localToken(c.id);
    var mine = !!(c.mine || local);
    var canDelete = !!(c.canDelete || local);
    var head = el("div", "bcm-item__head");
    head.appendChild(el("b", "bcm-item__name", c.name || (c.anon ? ANON_NAME : "회원")));
    if (c.isAdmin) head.appendChild(el("span", "bcm-badge bcm-badge--admin", "운영자"));
    if (mine) head.appendChild(el("span", "bcm-item__badge", "내 댓글"));
    var when = el("time", "bcm-item__date", fmtDate(c.at));
    if (c.at) {
      when.setAttribute("datetime", String(c.at));
      when.title = String(c.at);
    }
    head.appendChild(when);
    if (canDelete) {
      var del = el("button", "bcm-item__del", "삭제");
      del.type = "button";
      del.setAttribute("data-bcm-del", c.id);
      del.setAttribute("aria-label", (mine ? "내 댓글" : "댓글") + " 삭제");
      head.appendChild(del);
    }
    box.appendChild(head);
    box.appendChild(el("p", "bcm-item__msg", c.message || ""));

    /* 카드 하단: [답글] (또는 [답글 N]) — 누르면 바로 아래에 인라인 입력칸이 열린다 */
    var replies = Array.isArray(c.replies) ? c.replies : [];
    var foot = el("div", "bcm-item__foot");
    var rbtn = el("button", "bcm-replyBtn", replies.length ? "답글 " + replies.length : "답글");
    rbtn.type = "button";
    rbtn.setAttribute("data-bcm-reply-toggle", c.id);
    rbtn.setAttribute("aria-expanded", "false");
    rbtn.setAttribute("aria-label", (c.name || "댓글") + " 에 답글 달기");
    foot.appendChild(rbtn);
    box.appendChild(foot);

    if (replies.length) {
      var rbox = el("div", "bcm-replies");
      rbox.setAttribute("aria-label", "답글");
      replies.forEach(function (r) { rbox.appendChild(replyEl(r)); });
      box.appendChild(rbox);
    }

    var host = el("div", "bcm-replyHost");
    box.appendChild(host);
    return box;
  }

  /* 답글 한 건 — 왼쪽 얇은 골드 보더 안에 들여쓰기. 대표/관리자 답글은 `운영자` 골드 배지 */
  function replyEl(r) {
    var box = el("article", "bcm-reply");
    box.setAttribute("data-id", r.id);
    var local = !!localToken(r.id);
    var mine = !!(r.mine || local);
    var canDelete = !!(r.canDelete || local);
    var head = el("div", "bcm-reply__head");
    head.appendChild(el("b", "bcm-reply__name", r.name || (r.anon ? ANON_NAME : "회원")));
    if (r.isAdmin) head.appendChild(el("span", "bcm-badge bcm-badge--admin", "운영자"));
    if (mine) head.appendChild(el("span", "bcm-reply__mine", "내 답글"));
    var when = el("time", "bcm-reply__date", fmtDate(r.at));
    if (r.at) {
      when.setAttribute("datetime", String(r.at));
      when.title = String(r.at);
    }
    head.appendChild(when);
    if (canDelete) {
      var del = el("button", "bcm-reply__del", "삭제");
      del.type = "button";
      del.setAttribute("data-bcm-del", r.id);
      del.setAttribute("aria-label", "답글 삭제");
      head.appendChild(del);
    }
    box.appendChild(head);
    box.appendChild(el("p", "bcm-reply__msg", r.message || ""));
    return box;
  }

  /* 대표 로그인 또는 관리자 열쇠 — 답글 닉네임 기본값 `즐부` 로 보여 준다. */
  function adminMode() {
    var u = authUser();
    return !!adminKey() || !!(u && u.isOwner && authToken());
  }

  function paintList(w) {
    w.listEls.forEach(function (list) {
      clear(list);
      if (!w.loaded && w.loading) {
        list.appendChild(el("p", "bcm-empty", "댓글을 불러오는 중…"));
        return;
      }
      if (w.error) {
        list.appendChild(el("p", "bcm-empty is-bad", w.error));
        return;
      }
      if (!w.loaded) return;
      if (!w.comments.length) {
        list.appendChild(el("p", "bcm-empty", w.board === "support" || (authUser() && !w.authStale) ? "아직 댓글이 없습니다. 첫 댓글을 남겨 보세요." : "아직 댓글이 없습니다."));
        return;
      }
      w.comments.forEach(function (c) {
        list.appendChild(commentEl(c, w));
      });
    });
  }

  function loadThread(w) {
    if (w.loading) return Promise.resolve();
    w.loading = true;
    w.error = "";
    paintList(w);
    var q = "?board=" + encodeURIComponent(w.board) + "&key=" + encodeURIComponent(w.key) + "&limit=100";
    return req(q)
      .then(function (res) {
        if (res.status !== 200 || !res.data.ok) throw new Error((res.data && res.data.message) || "댓글을 불러오지 못했습니다.");
        w.comments = Array.isArray(res.data.comments) ? res.data.comments : [];
        w.count = Number(res.data.count) || 0;
        w.loaded = true;
        w.loading = false;
        if (w.board === "items") {
          counts[w.key] = w.count;
          syncCounts();
        }
        paintCounts(w);
        paintList(w);
      })
      .catch(function (err) {
        w.loading = false;
        w.error = (err && err.message) || "댓글을 불러오지 못했습니다.";
        paintList(w);
        try {
          console.warn("[comments] load failed:", err && err.message);
        } catch (e) {}
      });
  }

  /* 쓰기 칸 공통 만들기 — textarea + 글자 수 + 등록 버튼 */
  function buildComposer(w, placeholder) {
    var ta = el("textarea", "bcm-form__input");
    ta.maxLength = MAX_MSG;
    ta.rows = 2;
    ta.placeholder = placeholder;
    ta.setAttribute("aria-label", "댓글 내용");
    var foot = el("div", "bcm-form__foot");
    var cnt = el("span", "bcm-form__cnt", "0 / " + MAX_MSG);
    var btn = el("button", "bcm-form__submit", "댓글 남기기");
    btn.type = "button";
    ta.addEventListener("input", function () {
      cnt.textContent = (ta.value.length || 0) + " / " + MAX_MSG;
    });
    btn.addEventListener("click", function () {
      submitComment(w, ta, btn, cnt);
    });
    ta.addEventListener("keydown", function (ev) {
      if ((ev.metaKey || ev.ctrlKey) && ev.key === "Enter") {
        ev.preventDefault();
        submitComment(w, ta, btn, cnt);
      }
    });
    foot.appendChild(cnt);
    foot.appendChild(btn);
    return { ta: ta, cnt: cnt, btn: btn, foot: foot };
  }

  /* 쓰기 칸
     · 로그인 상태 : 계정 이름으로 남기는 입력칸(mine·삭제 가능)
     · 비로그인 + 후원 글 : 익명 입력칸(선택 닉네임 + 입력칸 + 등록) 바로 노출, 로그인은 보조 버튼
     · 비로그인 + 추천물건 : 기존대로 '로그인하고 댓글 남기기' 안내(로그인 필수) */
  function paintForm(w) {
    if (!w.formHost) return;
    clear(w.formHost);
    w.inputEl = null;
    w.nameEl = null;
    w.hpEl = null;
    w.submitBtn = null;
    w.counterEl = null;
    var u = authUser();
    var stale = !!w.authStale;
    var loggedIn = !!u && !stale;
    var isSupport = w.board === "support";

    if (loggedIn) {
      var form = el("div", "bcm-form");
      var box = buildComposer(
        w,
        isSupport ? "이 글에 대한 생각이나 궁금한 점을 남겨 주세요." : "이 물건에 대한 질문이나 의견을 남겨 주세요."
      );
      form.appendChild(box.ta);
      form.appendChild(box.foot);
      form.appendChild(el("p", "bcm-form__who", (u.name || "회원") + " 님으로 남깁니다 · 공개 댓글로 표시됩니다."));
      w.formHost.appendChild(form);
      w.inputEl = box.ta;
      w.submitBtn = box.btn;
      w.counterEl = box.cnt;
      return;
    }

    if (isSupport) {
      /* 후원 글 — 로그인 없이도 익명(선택 닉네임)으로 남길 수 있다. */
      var anon = el("div", "bcm-form bcm-form--anon");
      var nameRow = el("div", "bcm-form__namerow");
      var nick = el("input", "bcm-form__name");
      nick.type = "text";
      nick.maxLength = NAME_MAX;
      nick.autocomplete = "off";
      nick.placeholder = "닉네임 (선택) — 비우면 " + ANON_NAME;
      nick.setAttribute("aria-label", "닉네임 (선택). 비우면 " + ANON_NAME);
      nameRow.appendChild(nick);
      anon.appendChild(nameRow);
      var cbox = buildComposer(w, "이 글에 대한 생각이나 궁금한 점을 남겨 주세요. 로그인하지 않아도 남길 수 있어요.");
      anon.appendChild(cbox.ta);
      anon.appendChild(cbox.foot);
      anon.appendChild(el("p", "bcm-form__who", "익명으로 남깁니다 · 입력한 닉네임과 댓글 내용만 공개됩니다."));
      var hint = el("div", "bcm-login bcm-login--hint");
      hint.appendChild(el("span", "bcm-login__text", stale ? "로그인이 만료돼 지금은 익명으로 남아요." : "로그인하면 계정 이름으로 남길 수 있어요."));
      var lb = el("button", "bcm-login__btn", stale ? "다시 로그인" : "로그인");
      lb.type = "button";
      lb.addEventListener("click", openLogin);
      hint.appendChild(lb);
      anon.appendChild(hint);
      /* 허니팟 — 사람에게는 보이지 않는 칸. 봇이 채우면 서버가 저장하지 않는다. */
      var hp = el("input", "bcm-form__hp");
      hp.type = "text";
      hp.name = "hp";
      hp.tabIndex = -1;
      hp.autocomplete = "off";
      hp.setAttribute("aria-hidden", "true");
      anon.appendChild(hp);
      w.formHost.appendChild(anon);
      w.inputEl = cbox.ta;
      w.nameEl = nick;
      w.hpEl = hp;
      w.submitBtn = cbox.btn;
      w.counterEl = cbox.cnt;
      return;
    }

    var prompt = el("div", "bcm-login");
    prompt.appendChild(el("p", "bcm-login__text", stale ? "로그인이 만료됐어요. 다시 로그인한 뒤 댓글을 남겨 주세요." : "로그인한 계정 이름으로 댓글을 남길 수 있어요."));
    var lbtn = el("button", "bcm-login__btn", "로그인하고 댓글 남기기");
    lbtn.type = "button";
    lbtn.addEventListener("click", openLogin);
    prompt.appendChild(lbtn);
    w.formHost.appendChild(prompt);
  }

  function submitComment(w, ta, btn, cnt) {
    if (w.busy) return;
    var message = ta ? String(ta.value || "").trim() : "";
    if (!message) {
      setStatus(w, "댓글 내용을 적어 주세요.", "bad");
      try { ta.focus(); } catch (e) {}
      return;
    }
    if (message.length > MAX_MSG) {
      setStatus(w, "댓글은 " + MAX_MSG + "자까지 적을 수 있어요.", "bad");
      return;
    }
    var u = authUser();
    var isSupport = w.board === "support";
    var loggedIn = !!u && !w.authStale && !!authToken();
    if (!isSupport && !authToken()) {
      /* 추천물건 댓글은 로그인 필수 */
      w.authStale = true;
      paintForm(w);
      return;
    }
    var asAnon = isSupport && !loggedIn;
    var payload = { board: w.board, key: w.key, message: message };
    if (asAnon) {
      var nick = w.nameEl ? String(w.nameEl.value || "").trim().slice(0, NAME_MAX) : "";
      if (nick) payload.name = nick;
      if (w.hpEl && w.hpEl.value) payload.hp = w.hpEl.value;
    }
    w.busy = true;
    btn.disabled = true;
    btn.textContent = "남기는 중…";
    setStatus(w, "");
    req("", { method: "POST", body: payload })
      .then(function (res) {
        if (res.status === 401) {
          w.authStale = true;
          setStatus(w, (res.data && res.data.message) || "로그인 후 댓글을 남길 수 있어요.", "bad");
          paintForm(w);
          return;
        }
        if (!res.data.ok) throw new Error((res.data && res.data.message) || "등록하지 못했습니다.");
        if (res.data.spam) {
          /* 허니팟에 걸린 요청 — 저장되지 않았지만 화면에는 성공한 것처럼 둔다 */
          setStatus(w, "댓글을 남겼습니다.", "good");
          if (ta) ta.value = "";
          if (cnt) cnt.textContent = "0 / " + MAX_MSG;
          return;
        }
        /* 익명 댓글로 받은 editToken 은 이 브라우저에만 적어 두고, 그 댓글을 [삭제] 할 수 있게 한다 */
        if (res.data.editToken && res.data.comment) rememberToken(res.data.comment.id, res.data.editToken);
        if (res.data.comment) {
          w.comments = [res.data.comment].concat(
            w.comments.filter(function (c) { return c.id !== res.data.comment.id; })
          );
        }
        w.count = Number(res.data.count) || w.comments.length;
        w.loaded = true;
        if (w.board === "items") {
          counts[w.key] = w.count;
          syncCounts();
        }
        paintCounts(w);
        paintList(w);
        ta.value = "";
        if (cnt) cnt.textContent = "0 / " + MAX_MSG;
        setStatus(w, "댓글을 남겼습니다.", "good");
      })
      .catch(function (err) {
        setStatus(w, (err && err.message) || "등록하지 못했습니다. 잠시 뒤 다시 시도해 주세요.", "bad");
      })
      .then(function () {
        w.busy = false;
        if (btn) {
          btn.disabled = false;
          btn.textContent = "댓글 남기기";
        }
      });
  }

  /* ---------- 답글(replies) — 인라인 입력칸 · 등록 ---------- */
  var replySubmitting = false;

  function closeReplyForms(w, exceptId) {
    w.listEls.forEach(function (list) {
      var hosts = list.querySelectorAll(".bcm-replyHost");
      Array.prototype.forEach.call(hosts, function (h) {
        var box = h.closest ? h.closest(".bcm-item") : null;
        var rb = box ? box.querySelector("[data-bcm-reply-toggle]") : null;
        if (exceptId && rb && rb.getAttribute("data-bcm-reply-toggle") === exceptId) return;
        clear(h);
        if (rb) rb.setAttribute("aria-expanded", "false");
      });
    });
  }

  function toggleReplyForm(w, rbtn) {
    var id = rbtn.getAttribute("data-bcm-reply-toggle");
    if (!id) return;
    var box = rbtn.closest ? rbtn.closest(".bcm-item") : null;
    var host = box ? box.querySelector(".bcm-replyHost") : null;
    if (!host) return;
    if (host.firstChild) {
      clear(host);
      rbtn.setAttribute("aria-expanded", "false");
      return;
    }
    closeReplyForms(w, id);
    var comment = null;
    for (var i = 0; i < w.comments.length; i++) {
      if (w.comments[i].id === id) { comment = w.comments[i]; break; }
    }
    if (!comment) return;
    host.appendChild(buildReplyForm(w, comment));
    rbtn.setAttribute("aria-expanded", "true");
  }

  function buildReplyForm(w, comment) {
    var wrap = el("div", "bcm-replyForm");
    wrap.setAttribute("data-bcm-reply-form", comment.id);

    var u = authUser();
    var loggedIn = !!(u && authToken() && !w.authStale);
    var isSupport = w.board === "support";
    var admin = adminMode();

    if (!isSupport && !loggedIn) {
      /* 추천물건 답글은 댓글과 같이 로그인 필수 */
      var prompt = el("div", "bcm-login");
      prompt.appendChild(el("p", "bcm-login__text", w.authStale ? "로그인이 만료됐어요. 다시 로그인한 뒤 답글을 남겨 주세요." : "로그인한 계정 이름으로 답글을 남길 수 있어요."));
      var lbtn = el("button", "bcm-login__btn", w.authStale ? "다시 로그인" : "로그인하고 답글 남기기");
      lbtn.type = "button";
      lbtn.addEventListener("click", openLogin);
      prompt.appendChild(lbtn);
      wrap.appendChild(prompt);
      return wrap;
    }

    var nameIn = null;
    if (admin) {
      /* 대표 로그인·관리자 모드 — 닉네임 기본값 `즐부` · 안내 문구 */
      wrap.appendChild(el("p", "bcm-replyForm__note bcm-replyForm__note--admin", "즐부(관리자) 이름으로 답글이 달립니다."));
      var aRow = el("label", "bcm-replyForm__row");
      aRow.appendChild(el("span", "bcm-replyForm__cap", "닉네임"));
      nameIn = el("input", "bcm-replyForm__name");
      nameIn.type = "text";
      nameIn.maxLength = NAME_MAX;
      nameIn.value = "즐부";
      nameIn.placeholder = "즐부";
      nameIn.setAttribute("aria-label", "답글 닉네임");
      aRow.appendChild(nameIn);
      wrap.appendChild(aRow);
    } else if (loggedIn) {
      wrap.appendChild(el("p", "bcm-replyForm__note", (u.name || "회원") + " 님 이름으로 답글이 달립니다."));
    } else {
      /* 후원 글 익명 답글 — 닉네임 선택(비우면 ‘익명’) */
      var nRow = el("label", "bcm-replyForm__row");
      nRow.appendChild(el("span", "bcm-replyForm__cap", "닉네임 (선택)"));
      nameIn = el("input", "bcm-replyForm__name");
      nameIn.type = "text";
      nameIn.maxLength = NAME_MAX;
      nameIn.autocomplete = "off";
      nameIn.placeholder = "비우면 ‘" + ANON_NAME + "’으로 달립니다";
      nameIn.setAttribute("aria-label", "답글 닉네임 (선택)");
      nRow.appendChild(nameIn);
      wrap.appendChild(nRow);
    }

    var ta = el("textarea", "bcm-form__input bcm-replyForm__input");
    ta.maxLength = MAX_MSG;
    ta.rows = 2;
    ta.placeholder = comment && comment.name ? comment.name + " 님께 짧은 답글을 남겨 보세요." : "답글을 남겨 보세요.";
    ta.setAttribute("aria-label", "답글 내용");
    wrap.appendChild(ta);

    var hp = el("input", "bcm-form__hp");
    hp.type = "text";
    hp.name = "hp";
    hp.tabIndex = -1;
    hp.autocomplete = "off";
    hp.setAttribute("aria-hidden", "true");
    wrap.appendChild(hp);

    var foot = el("div", "bcm-form__foot");
    var cnt = el("span", "bcm-form__cnt", "0 / " + MAX_MSG);
    ta.addEventListener("input", function () { cnt.textContent = (ta.value.length || 0) + " / " + MAX_MSG; });
    foot.appendChild(cnt);

    var btnBox = el("div", "bcm-replyForm__btns");
    var cancel = el("button", "bcm-replyForm__cancel", "취소");
    cancel.type = "button";
    cancel.addEventListener("click", function () {
      var host = wrap.parentNode;
      if (host) clear(host);
      var box = host && host.closest ? host.closest(".bcm-item") : null;
      var rb = box ? box.querySelector("[data-bcm-reply-toggle]") : null;
      if (rb) rb.setAttribute("aria-expanded", "false");
    });
    var submit = el("button", "bcm-form__submit bcm-replyForm__submit", "답글 등록");
    submit.type = "button";
    submit.addEventListener("click", function () {
      submitReply(w, comment, ta, submit, cancel, cnt, nameIn, admin);
    });
    ta.addEventListener("keydown", function (ev) {
      if ((ev.metaKey || ev.ctrlKey) && ev.key === "Enter") {
        ev.preventDefault();
        submitReply(w, comment, ta, submit, cancel, cnt, nameIn, admin);
      }
    });
    btnBox.appendChild(cancel);
    btnBox.appendChild(submit);
    foot.appendChild(btnBox);
    wrap.appendChild(foot);

    try { setTimeout(function () { ta.focus(); }, 0); } catch (e) {}
    return wrap;
  }

  function submitReply(w, comment, ta, submit, cancel, cnt, nameIn, admin) {
    if (replySubmitting) return;
    var message = ta ? String(ta.value || "").trim() : "";
    if (!message) {
      setStatus(w, "답글 내용을 적어 주세요.", "bad");
      try { ta.focus(); } catch (e) {}
      return;
    }
    if (message.length > MAX_MSG) {
      setStatus(w, "답글은 " + MAX_MSG + "자까지 적을 수 있어요.", "bad");
      return;
    }
    var payload = { board: w.board, key: w.key, parentId: comment.id, message: message };
    var name = nameIn ? String(nameIn.value || "").trim().slice(0, NAME_MAX) : "";
    if (admin && !name) name = "즐부";
    if (name) payload.name = name;
    var form = ta && ta.closest ? ta.closest(".bcm-replyForm") : null;
    var hp = form ? form.querySelector(".bcm-form__hp") : null;
    if (hp && hp.value) payload.hp = hp.value;

    replySubmitting = true;
    submit.disabled = true;
    cancel.disabled = true;
    submit.textContent = "등록 중…";
    setStatus(w, "");
    req("", { method: "POST", body: payload })
      .then(function (res) {
        if (res.status === 401) {
          w.authStale = true;
          setStatus(w, (res.data && res.data.message) || "로그인 후 답글을 남길 수 있어요.", "bad");
          paintForm(w);
          return;
        }
        if (!res.data.ok) throw new Error((res.data && res.data.message) || "답글을 등록하지 못했습니다.");
        if (res.data.spam) {
          setStatus(w, "답글을 남겼습니다.", "good");
          if (ta) ta.value = "";
          if (cnt) cnt.textContent = "0 / " + MAX_MSG;
          return;
        }
        /* 익명 답글의 editToken 은 이 브라우저에만 적어 두고, 그 답글을 [삭제] 할 수 있게 한다 */
        if (res.data.editToken && res.data.reply && res.data.reply.id) rememberToken(res.data.reply.id, res.data.editToken);
        if (res.data.reply) {
          for (var i = 0; i < w.comments.length; i++) {
            if (w.comments[i].id !== comment.id) continue;
            w.comments[i].replies = (Array.isArray(w.comments[i].replies) ? w.comments[i].replies : []).concat([res.data.reply]);
            break;
          }
        }
        w.count = Number(res.data.count) || w.count;
        w.loaded = true;
        if (w.board === "items") {
          counts[w.key] = w.count;
          syncCounts();
        }
        paintCounts(w);
        paintList(w);
        setStatus(w, "답글을 남겼습니다.", "good");
      })
      .catch(function (err) {
        setStatus(w, (err && err.message) || "답글을 등록하지 못했습니다. 잠시 뒤 다시 시도해 주세요.", "bad");
        submit.disabled = false;
        cancel.disabled = false;
        submit.textContent = "답글 등록";
      })
      .then(function () { replySubmitting = false; });
  }

  function deleteComment(w, btn) {
    var id = btn.getAttribute("data-bcm-del");
    if (!id) return;
    if (!window.confirm("이 댓글을 지울까요? 지우면 되돌릴 수 없습니다.")) return;
    btn.disabled = true;
    btn.textContent = "지우는 중…";
    var q =
      "?board=" + encodeURIComponent(w.board) +
      "&key=" + encodeURIComponent(w.key) +
      "&id=" + encodeURIComponent(id);
    var body = { board: w.board, key: w.key, id: id };
    /* 익명 댓글은 이 브라우저가 들고 있는 editToken 으로 지운다(로그인 댓글·대표·관리자는 토큰/열쇠로 서버가 판단) */
    var token = localToken(id);
    if (token) body.editToken = token;
    req(q, { method: "DELETE", body: body })
      .then(function (res) {
        if (res.status === 401) {
          w.authStale = true;
          paintForm(w);
          throw new Error((res.data && res.data.message) || "로그인 후 댓글을 지울 수 있어요.");
        }
        if (res.status !== 200 || !res.data.ok) throw new Error((res.data && res.data.message) || "삭제하지 못했습니다.");
        forgetToken(id);
        if (res.data.parentId) {
          /* 답글 삭제 — 부모 댓글의 replies 에서 지운다 */
          w.comments.forEach(function (c) {
            if (Array.isArray(c.replies)) c.replies = c.replies.filter(function (r) { return r.id !== id; });
          });
        } else {
          w.comments = w.comments.filter(function (c) { return c.id !== id; });
        }
        w.count = Math.max(0, Number(res.data.count) || 0);
        if (w.board === "items") {
          counts[w.key] = w.count;
          syncCounts();
        }
        paintCounts(w);
        paintList(w);
        setStatus(w, res.data.parentId ? "답글을 지웠습니다." : "댓글을 지웠습니다.", "good");
      })
      .catch(function (err) {
        btn.disabled = false;
        btn.textContent = "삭제";
        setStatus(w, (err && err.message) || "삭제하지 못했습니다.", "bad");
      });
  }

  /* ---------- 후원 페이지 글 댓글 (전체 칸) ---------- */

  function mountFull(root) {
    var w = newWidget("support", "main");
    fullWidget = w;
    clear(root);

    var head = el("div", "bcm__head");
    var title = el("span", "bcm__title");
    title.appendChild(document.createTextNode("댓글 "));
    var countEl = el("b", "bcm__count", "0");
    title.appendChild(countEl);
    head.appendChild(title);
    root.appendChild(head);
    w.countEls.push(countEl);

    var formHost = el("div", "bcm__formHost");
    root.appendChild(formHost);
    w.formHost = formHost;

    var status = el("p", "bcm__status");
    status.setAttribute("role", "status");
    status.setAttribute("aria-live", "polite");
    root.appendChild(status);
    w.statusEl = status;

    var list = el("div", "bcm__list");
    list.setAttribute("aria-live", "polite");
    list.addEventListener("click", function (ev) {
      var rbtn = ev.target.closest ? ev.target.closest("[data-bcm-reply-toggle]") : null;
      if (rbtn) { toggleReplyForm(w, rbtn); return; }
      var btn = ev.target.closest ? ev.target.closest("[data-bcm-del]") : null;
      if (btn) deleteComment(w, btn);
    });
    root.appendChild(list);
    w.listEls.push(list);

    paintForm(w);
    paintCounts(w);
    loadThread(w);
  }

  /* ---------- 추천경매 카드 안 댓글 (접었다 펴는 칸) ---------- */

  function mountItem(container, key) {
    if (!container || !key || container.getAttribute("data-bcm-mounted") === "1") return;
    container.setAttribute("data-bcm-mounted", "1");
    container.setAttribute("data-bcm-key", key);

    var w = newWidget("items", key);
    itemWidgets.push(w);

    var toggle = el("button", "auc-com__toggle");
    toggle.type = "button";
    toggle.setAttribute("aria-expanded", "false");
    toggle.setAttribute("aria-label", "이 물건 댓글 보기");
    toggle.appendChild(document.createTextNode("💬 댓글 "));
    var countEl = el("b", "auc-com__count", "0");
    toggle.appendChild(countEl);
    container.appendChild(toggle);
    w.toggleBtn = toggle;
    w.countEls.push(countEl);

    var panel = el("div", "auc-com__panel");
    panel.hidden = true;
    container.appendChild(panel);
    w.panelEl = panel;

    var status = el("p", "bcm__status");
    status.setAttribute("role", "status");
    status.setAttribute("aria-live", "polite");
    w.statusEl = status;

    var list = el("div", "bcm__list");
    list.setAttribute("aria-live", "polite");
    list.addEventListener("click", function (ev) {
      var rbtn = ev.target.closest ? ev.target.closest("[data-bcm-reply-toggle]") : null;
      if (rbtn) { toggleReplyForm(w, rbtn); return; }
      var btn = ev.target.closest ? ev.target.closest("[data-bcm-del]") : null;
      if (btn) deleteComment(w, btn);
    });
    w.listEls.push(list);

    var formHost = el("div", "bcm__formHost");
    w.formHost = formHost;

    /* 목록 → 상태 → 쓰기 칸 (카드 안에서는 목록을 먼저 본다) */
    panel.appendChild(list);
    panel.appendChild(status);
    panel.appendChild(formHost);

    toggle.addEventListener("click", function () {
      var open = panel.hidden;
      panel.hidden = !open;
      toggle.classList.toggle("is-open", open);
      toggle.setAttribute("aria-expanded", open ? "true" : "false");
      if (open) {
        paintForm(w);
        if (!w.loaded || w.error) loadThread(w);
        else paintList(w);
      }
    });

    paintCounts(w);
  }

  /* ---------- 스캔·초기화 ---------- */

  function scanItems() {
    var nodes = document.querySelectorAll(".auc-com[data-bcm-key]");
    Array.prototype.forEach.call(nodes, function (node) {
      mountItem(node, node.getAttribute("data-bcm-key"));
    });
    if (nodes.length) loadCounts();
  }

  function loadCounts() {
    if (countsLoaded) return Promise.resolve();
    return req("?board=items&counts=1")
      .then(function (res) {
        if (res.status === 200 && res.data && res.data.ok && res.data.counts) {
          counts = res.data.counts || {};
          countsLoaded = true;
          syncCounts();
        }
      })
      .catch(function () {});
  }

  function onAuthChange() {
    if (fullWidget) {
      fullWidget.authStale = false;
      paintForm(fullWidget);
      loadThread(fullWidget);
    }
    itemWidgets.forEach(function (w) {
      w.authStale = false;
      var open = w.panelEl && !w.panelEl.hidden;
      if (open) paintForm(w);
      w.loaded = false;
      if (open) loadThread(w);
    });
  }

  function init() {
    var roots = document.querySelectorAll("[data-bcm-board='support']");
    Array.prototype.forEach.call(roots, function (root) {
      if (root.getAttribute("data-bcm-mounted") === "1") return;
      root.setAttribute("data-bcm-mounted", "1");
      mountFull(root);
    });

    scanItems();

    if (!authWired) {
      authWired = true;
      try {
        if (window.ZLBU_AUTH && typeof window.ZLBU_AUTH.onChange === "function") {
          window.ZLBU_AUTH.onChange(function () {
            onAuthChange();
          });
        }
      } catch (e) {}
    }

    /* 관리자 열쇠가 켜지거나 꺼지면(다른 탭·support.html 관리자 모드·주소) 다시 읽어 [삭제] 버튼을 맞춘다. */
    var lastAdmin = adminKey();
    function refreshIfAdminChanged() {
      var k = adminKey();
      if (k === lastAdmin) return;
      lastAdmin = k;
      if (fullWidget) loadThread(fullWidget);
      itemWidgets.forEach(function (w) {
        w.loaded = false;
        if (w.panelEl && !w.panelEl.hidden) loadThread(w);
      });
    }
    try {
      window.addEventListener("storage", function (ev) {
        if (!ev || ev.key === ADMIN_STORE || ev.key === null) refreshIfAdminChanged();
      });
      window.addEventListener("focus", refreshIfAdminChanged);
      document.addEventListener("visibilitychange", function () {
        if (!document.hidden) refreshIfAdminChanged();
      });
    } catch (e) {}
  }

  window.ZLBU_COMMENTS = {
    scan: scanItems,
    mountItem: mountItem,
    itemKey: itemKeyOf,
    refreshCounts: function () {
      countsLoaded = false;
      return loadCounts();
    }
  };

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();
