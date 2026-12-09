/* 즐부 응원 페이지 — 응원 댓글(방명록)
 *
 * 금액 선택은 support.html 의 '응원하기' 카드 안(#amounts·#customAmount)에서 한다.
 * 응원 댓글만 남기면 금액 없이 이름·한 마디만 저장되고,
 * 카드결제를 마치고 돌아온 경우(?paid=1)에만 결제한 금액이 함께 붙는다(zlbu_pay_cheer).
 *
 * API: https://zlbu-auction-api.vercel.app/api/support-comments
 *   GET    목록   POST   작성   PATCH 수정(본인)   DELETE 관리자(?admin=zlbu 화면에서만 노출)
 *
 * 수정: 댓글을 남길 때 서버가 editToken 을 내려주면 이 브라우저 localStorage 에만 적어 두고,
 *   그 토큰이 있는 댓글 옆에만 [수정] 이 보인다(금액 배지는 위조 방지를 위해 그대로 둔다).
 *
 * 관리자: 푸터의 [관리자] 버튼에 열쇠를 넣으면 서버가 확인한 뒤 관리자 모드가 켜진다
 *   (예전처럼 주소에 ?admin=zlbu 를 붙여도 된다). 켜진 열쇠는 이 브라우저 localStorage
 *   (zlbu_cheer_admin)에만 남기고, [관리자 해제] 로 언제든 일반 화면으로 돌아간다.
 */
(function () {
  "use strict";

  var API = "https://zlbu-auction-api.vercel.app/api/support-comments";
  var PAGE_LIMIT = 30;
  var NAME_KEY = "zlbu_cheer_name";
  var EDIT_KEY = "zlbu_cheer_edit";
  var EDIT_KEEP = 50;
  var NAME_MAX = 20;
  var MSG_MAX = 300;
  var ANON = "익명의 응원자";

  var form = document.getElementById("cheerForm");
  if (!form) return;

  var listBox = document.getElementById("cheerList");
  var emptyEl = document.getElementById("cheerEmpty");
  var nameEl = document.getElementById("cheerName");
  var msgEl = document.getElementById("cheerMessage");
  var countEl = document.getElementById("cheerCount");
  var hpEl = document.getElementById("cheerHp");
  var submitBtn = document.getElementById("cheerSubmit");
  var statusEl = document.getElementById("cheerStatus");
  var adminEl = document.getElementById("cheerAdmin");
  var moreBtn = document.getElementById("cheerMore");
  var adminBtn = document.getElementById("cheerAdminBtn");
  var adminBox = document.getElementById("cheerAdminBox");
  var adminKeyEl = document.getElementById("cheerAdminKey");
  var adminMsgEl = document.getElementById("cheerAdminMsg");
  var adminOffBtn = document.getElementById("cheerAdminOff");

  var params = new URLSearchParams(window.location.search);
  /* 관리자 모드 — 푸터 [관리자] 버튼(열쇠 확인) 또는 주소의 ?admin=zlbu 로 켜진다.
     열쇠가 맞는지는 서버가 판단한다(verifyAdmin) — 화면 스크립트에 비밀번호를 두지 않는다. */
  var ADMIN = false;
  var ADMIN_KEY = "";
  var ADMIN_STORE = "zlbu_cheer_admin";
  var adminBusy = false;

  var items = [];
  var total = 0;
  var busy = false;

  function won(n) { return Number(n).toLocaleString("ko-KR") + "원"; }

  /* ---------- 내가 쓴 댓글의 열쇠(editToken) — 이 브라우저에만 ---------- */
  var editTokens = readTokens();

  function readTokens() {
    try {
      var raw = window.localStorage.getItem(EDIT_KEY);
      var o = raw ? JSON.parse(raw) : null;
      return o && typeof o === "object" ? o : {};
    } catch (e) {
      return {};
    }
  }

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

  function track(name, data) {
    try { if (typeof window.gtag === "function") window.gtag("event", name, data || {}); } catch (e) {}
  }

  /* ---------- 상태 문구 ---------- */
  function say(text, kind) {
    if (!statusEl) return;
    statusEl.textContent = text || "";
    if (kind === "bad") statusEl.setAttribute("data-bad", "1");
    else statusEl.removeAttribute("data-bad");
    if (kind === "good") statusEl.setAttribute("data-good", "1");
    else statusEl.removeAttribute("data-good");
  }

  /* ---------- 관리자 모드 켜기·끄기 ---------- */
  function toast(text) {
    if (typeof window.zlbuToast === "function") window.zlbuToast(text, true);
    else say(text, "good");
  }

  function adminMsg(text, bad) {
    if (!adminMsgEl) return;
    adminMsgEl.textContent = text || "";
    if (bad) adminMsgEl.setAttribute("data-bad", "1");
    else adminMsgEl.removeAttribute("data-bad");
  }

  function readAdminKey() {
    try { return String(window.localStorage.getItem(ADMIN_STORE) || ""); } catch (e) { return ""; }
  }

  function saveAdminKey(key) {
    try {
      if (key) window.localStorage.setItem(ADMIN_STORE, String(key));
      else window.localStorage.removeItem(ADMIN_STORE);
    } catch (e) {}
  }

  /* 열쇠 확인은 서버에서 — id 없이 DELETE 를 보내면 아무것도 지우지 않고 열쇠만 검사한다.
     맞으면 400(ID_REQUIRED), 틀리면 403(ADMIN_ONLY). 화면 스크립트에는 열쇠를 두지 않는다. */
  function verifyAdmin(key) {
    var k = String(key || "").trim();
    if (!k) return Promise.resolve(false);
    if (typeof fetch !== "function") {
      return Promise.reject(new Error("이 브라우저에서는 관리자 모드를 켤 수 없습니다."));
    }
    return fetch(API, { method: "DELETE", headers: { "X-Admin-Token": k }, cache: "no-store" })
      .then(function (r) {
        return r.json().catch(function () { return null; }).then(function (d) {
          return { status: r.status, data: d };
        });
      })
      .then(function (res) {
        var code = res.data && res.data.code;
        if (code === "ID_REQUIRED") return true;
        if (res.status === 403 || code === "ADMIN_ONLY") return false;
        throw new Error((res.data && res.data.message) || "관리자 열쇠를 확인하지 못했습니다.");
      });
  }

  function paintAdminUi() {
    if (adminEl) adminEl.hidden = !ADMIN;
    if (adminBtn) {
      adminBtn.textContent = ADMIN ? "관리자 해제" : "관리자";
      adminBtn.setAttribute("aria-pressed", ADMIN ? "true" : "false");
      if (!ADMIN) adminBtn.setAttribute("aria-expanded", adminBox && !adminBox.hidden ? "true" : "false");
    }
    if (adminBox && ADMIN) closeAdminBox();
  }

  function closeAdminBox() {
    if (adminBox) adminBox.hidden = true;
    adminMsg("", false);
    if (adminBtn) adminBtn.setAttribute("aria-expanded", "false");
  }

  function setAdmin(on, key) {
    ADMIN = !!on;
    ADMIN_KEY = ADMIN ? String(key || "") : "";
    paintAdminUi();
    paint();
  }

  function adminOn(key, quiet) {
    saveAdminKey(key);
    setAdmin(true, key);
    if (!quiet) {
      toast("관리자 모드입니다. 댓글마다 [수정]·[삭제 (관리자)] 버튼이 보입니다.");
      try { if (adminEl) adminEl.scrollIntoView({ behavior: "smooth", block: "center" }); } catch (e) {}
      track("support_admin_on", {});
    }
  }

  function adminOff() {
    var wasAdmin = ADMIN;
    saveAdminKey("");
    setAdmin(false, "");
    /* 주소에 붙은 ?admin=zlbu 도 떼어 낸다 — 새로 고쳐도 일반 화면. */
    try {
      var u = new URL(window.location.href);
      if (u.searchParams.has("admin") || u.searchParams.has("key")) {
        u.searchParams.delete("admin");
        u.searchParams.delete("key");
        window.history.replaceState(null, "", u.pathname + (u.search || "") + u.hash);
      }
    } catch (e) {}
    if (wasAdmin) {
      toast("관리자 모드를 해제했습니다. 일반 화면으로 돌아왔습니다.");
      track("support_admin_off", {});
    }
  }

  /* ---------- 금액 (결제를 마치고 돌아왔을 때만 붙는다) ---------- */
  /* 결제 금액이 오는 길은 세 가지다.
     1) 돌아올 주소의 ?paid=1&o=…&amount=…&sig=… — 서버가 서명해 붙인 값이라 새 탭·새 창에서도 산다.
     2) 결제 전에 적어 둔 초안(zlbu_pay_cheer)의 주문번호 → 서버(/api/payapp?check=주문번호)가 결제를 확인해 금액을 준다.
        (매출전표의 [확인]을 누르지 않고 주소 없이 돌아온 경우)
     3) 초안의 금액만 있는 예전 기록 — 서버가 확인하지 못한 금액은 배지로 쓰지 않는다.
     어느 길이든 배지 금액은 서버가 확인한 값이다. */
  var CHEER_DRAFT_KEY = "zlbu_pay_cheer";
  var PAID_API = "https://zlbu-auction-api.vercel.app/api/payapp?check=";
  var paidAmount = 0;
  var paidClaim = "";
  var paidBanner = document.getElementById("cheerPaid");

  function showPaidBanner(amount) {
    if (!paidBanner) return;
    while (paidBanner.firstChild) paidBanner.removeChild(paidBanner.firstChild);
    var strong = document.createElement("b");
    strong.textContent = won(amount) + " 결제가 완료됐습니다.";
    paidBanner.appendChild(strong);
    paidBanner.appendChild(document.createTextNode(" 응원 한 마디를 남기시면 그 금액이 함께 표시됩니다."));
    paidBanner.hidden = false;
  }

  function hidePaidBanner() {
    if (!paidBanner) return;
    paidBanner.hidden = true;
    while (paidBanner.firstChild) paidBanner.removeChild(paidBanner.firstChild);
  }

  function applyPaid(amount, orderId, sig) {
    var v = Number(amount) || 0;
    if (!(v > 0 && v <= 1000000)) return;
    paidAmount = v;
    paidClaim = orderId ? String(orderId) + "." + v + "." + String(sig || "") : "";
    showPaidBanner(v);
  }

  function dropDraft() {
    try { window.localStorage.removeItem(CHEER_DRAFT_KEY); } catch (e) {}
  }

  /* 주소에 서버 서명이 실려 왔으면 그 값을 바로 쓴다(네트워크 없이도 배지). */
  function takePaidFromUrl() {
    if (!/[?&]paid=1(?:&|$)/.test(window.location.search)) return false;
    var amount = Number(String(params.get("amount") || "").replace(/[^\d]/g, ""));
    var oid = String(params.get("o") || "").trim();
    var sig = String(params.get("sig") || "").trim();
    if (!(amount > 0) || !oid || !sig) return false;
    applyPaid(amount, oid, sig);
    return true;
  }

  /* 초안(zlbu_pay_cheer)에서 이름·한 마디를 되살리고, 주문번호가 있으면 서버에 결제를 확인한다. */
  function takeDraft() {
    var raw = null;
    try { raw = window.localStorage.getItem(CHEER_DRAFT_KEY); } catch (e) { return; }
    if (!raw) return;
    var d = null;
    try { d = JSON.parse(raw); } catch (e) { dropDraft(); return; }
    if (!d || !d.at) { dropDraft(); return; }
    /* 오래된 초안(6시간)은 다른 사람용이거나 이미 지난 결제라 붙이지 않는다. */
    if (Date.now() - Number(d.at) > 6 * 60 * 60 * 1000) { dropDraft(); return; }

    if (d.name && nameEl && !nameEl.value) nameEl.value = String(d.name).slice(0, NAME_MAX);
    if (d.message && msgEl && !msgEl.value) {
      msgEl.value = String(d.message).slice(0, MSG_MAX);
      updateCount();
    }
    if (paidAmount > 0) return;              /* 주소에서 이미 확인된 금액이 있으면 그대로 둔다 */
    if (!d.o) return;                        /* 주문번호 없는 예전 초안은 금액을 쓰지 않는다 */

    /* 웹호이 결제 알림이 잡시 늦을 수 있다 — 대기(PENDING)면 6초에 한 번 더 물어본다. */
    function askPaid(triesLeft) {
      fetch(PAID_API + encodeURIComponent(d.o) + "&t=" + Date.now(), { cache: "no-store" })
        .then(function (r) { return r.json().catch(function () { return null; }); })
        .then(function (res) {
          if (!res || !res.ok) return;
          if (res.paid) {
            var v = Number(res.amount) || 0;
            if (v > 0) applyPaid(v, String(res.o || d.o), "");
            return;
          }
          if (res.code === "PENDING" && triesLeft > 0) {
            setTimeout(function () { askPaid(triesLeft - 1); }, 6000);
          }
        })
        .catch(function () {});
    }

    askPaid(2);
  }

  /* ---------- 날짜 ---------- */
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
      var yy = got.year || "";
      var now = new Date();
      var thisYear = new Intl.DateTimeFormat("ko-KR", { timeZone: "Asia/Seoul", year: "numeric" }).format(now);
      thisYear = String(thisYear).replace(/[^\d]/g, "");
      var head = String(yy) === thisYear ? "" : yy + ".";
      return head + got.month + "." + got.day + " " + got.hour + ":" + got.minute;
    } catch (e) {
      return "";
    }
  }

  /* ---------- 그리기 ---------- */
  function itemEl(c, isNew) {
    var box = document.createElement("article");
    box.className = "cheer-item" + (isNew ? " cheer-item--new" : "");
    box.setAttribute("data-id", c.id);

    var head = document.createElement("div");
    head.className = "cheer-item__head";

    var name = document.createElement("b");
    name.className = "cheer-item__name";
    name.textContent = c.name || "익명의 응원자";
    head.appendChild(name);

    /* 금액 없이 남긴 응원은 금액 표시를 달지 않는다 — 이름과 한 마디만 보인다. */
    var amt = Number(c.amount) || 0;
    if (amt > 0) {
      var badge = document.createElement("span");
      badge.className = "cheer-badge";
      badge.textContent = won(amt) + " 후원";
      head.appendChild(badge);
    }

    var when = document.createElement("span");
    when.className = "cheer-item__date";
    when.textContent = fmtDate(c.at);
    if (c.at) when.title = String(c.at);

    if (c.editedAt) {
      var edited = document.createElement("span");
      edited.className = "cheer-item__edited";
      edited.textContent = "수정됨";
      edited.title = "고친 시각 " + fmtDate(c.editedAt);
      head.appendChild(edited);
    }

    head.appendChild(when);

    /* 내가 남긴 댓글(토큰이 이 브라우저에 있는 댓글)에만 [수정] — 관리자는 전부. */
    if (editTokens[c.id] || ADMIN) {
      var edit = document.createElement("button");
      edit.type = "button";
      edit.className = "cheer-item__edit";
      edit.setAttribute("data-edit", c.id);
      edit.textContent = "수정";
      edit.setAttribute("aria-label", "이 응원 댓글 수정");
      head.appendChild(edit);
    }

    box.appendChild(head);

    var msg = document.createElement("p");
    msg.className = "cheer-item__msg";
    msg.textContent = c.message || "";
    box.appendChild(msg);

    if (ADMIN) {
      var del = document.createElement("button");
      del.type = "button";
      del.className = "cheer-item__del";
      del.setAttribute("data-del", c.id);
      del.textContent = "삭제 (관리자)";
      box.appendChild(del);
    }

    return box;
  }

  /* ---------- 카드 안에서 바로 고치기 ---------- */
  var editBusy = false;

  function startEdit(box, id) {
    if (!box || editBusy) return;
    if (box.getAttribute("data-editing") === "1") return;
    var c = null;
    for (var i = 0; i < items.length; i++) if (items[i].id === id) { c = items[i]; break; }
    if (!c) return;
    box.setAttribute("data-editing", "1");

    var msgP = box.querySelector(".cheer-item__msg");
    if (msgP) msgP.hidden = true;
    var delBtn = box.querySelector("[data-del]");
    if (delBtn) delBtn.hidden = true;
    var editBtn = box.querySelector("[data-edit]");
    if (editBtn) editBtn.hidden = true;

    var wrap = document.createElement("div");
    wrap.className = "cheer-edit";

    var nameRow = document.createElement("label");
    nameRow.className = "cheer-edit__row";
    var nameCap = document.createElement("span");
    nameCap.textContent = "닉네임 (선택)";
    var nameIn = document.createElement("input");
    nameIn.type = "text";
    nameIn.maxLength = NAME_MAX;
    nameIn.className = "cheer-edit__name";
    nameIn.placeholder = "비우면 ‘익명의 응원자’로 남습니다";
    nameIn.value = c.name && c.name !== ANON ? c.name : "";
    nameRow.appendChild(nameCap);
    nameRow.appendChild(nameIn);

    var msgRow = document.createElement("label");
    msgRow.className = "cheer-edit__row cheer-edit__row--msg";
    var msgCap = document.createElement("span");
    msgCap.textContent = "응원 한 마디";
    var msgIn = document.createElement("textarea");
    msgIn.maxLength = MSG_MAX;
    msgIn.className = "cheer-edit__msg";
    msgIn.value = c.message || "";
    var msgCount = document.createElement("span");
    msgCount.className = "cheer-edit__count";
    function paintEditCount() { msgCount.textContent = (msgIn.value.length || 0) + " / " + MSG_MAX; }
    msgIn.addEventListener("input", paintEditCount);
    paintEditCount();
    msgRow.appendChild(msgCap);
    msgRow.appendChild(msgIn);
    msgRow.appendChild(msgCount);

    var btns = document.createElement("div");
    btns.className = "cheer-edit__btns";
    var save = document.createElement("button");
    save.type = "button";
    save.className = "cheer-edit__save";
    save.textContent = "저장";
    var cancel = document.createElement("button");
    cancel.type = "button";
    cancel.className = "cheer-edit__cancel";
    cancel.textContent = "취소";
    btns.appendChild(save);
    btns.appendChild(cancel);

    var err = document.createElement("p");
    err.className = "cheer-edit__err";
    err.setAttribute("role", "status");
    err.setAttribute("aria-live", "polite");

    wrap.appendChild(nameRow);
    wrap.appendChild(msgRow);
    wrap.appendChild(btns);
    wrap.appendChild(err);
    box.appendChild(wrap);

    try { msgIn.focus(); msgIn.setSelectionRange(msgIn.value.length, msgIn.value.length); } catch (e) {}

    function fail(text) {
      err.textContent = text || "";
    }

    cancel.addEventListener("click", function () { paint(); });

    save.addEventListener("click", function () {
      if (editBusy) return;
      var message = msgIn.value.trim();
      if (!message) {
        fail("응원 한 마디를 적어 주세요.");
        try { msgIn.focus(); } catch (e) {}
        return;
      }
      if (message.length > MSG_MAX) {
        fail("응원 한 마디는 " + MSG_MAX + "자까지 적을 수 있어요.");
        return;
      }
      var name = nameIn.value.trim().slice(0, NAME_MAX);

      var headers = { "Content-Type": "application/json" };
      var payload = { id: c.id, name: name, message: message };
      var token = editTokens[c.id];
      if (token) payload.editToken = token;
      else if (ADMIN) headers["X-Admin-Token"] = ADMIN_KEY;

      editBusy = true;
      fail("");
      save.disabled = true;
      cancel.disabled = true;
      save.textContent = "저장 중…";

      var ctrl = null;
      var timer = 0;
      if (typeof AbortController === "function") {
        ctrl = new AbortController();
        timer = setTimeout(function () { ctrl.abort(); }, 15000);
      }

      fetch(API, {
        method: "PATCH",
        headers: headers,
        body: JSON.stringify(payload),
        signal: ctrl ? ctrl.signal : undefined
      })
        .then(function (r) { return r.json().catch(function () { return null; }); })
        .then(function (data) {
          if (!data || !data.ok) {
            var e = new Error((data && data.message) || "수정하지 못했습니다.");
            e.code = data && data.code;
            throw e;
          }
          var upd = data.comment || payload;
          items = items.map(function (x) {
            if (x.id !== c.id) return x;
            return {
              id: x.id,
              name: upd.name || x.name,
              amount: x.amount,          /* 금액은 그대로 — 서버도 건드리지 않는다 */
              message: upd.message || x.message,
              at: x.at,
              editedAt: upd.editedAt || new Date().toISOString()
            };
          });
          paint();
          say("응원 댓글을 고쳤습니다.", "good");
          track("support_comment_edit", {});
        })
        .catch(function (e) {
          if (e && (e.code === "NOT_OWNER" || e.code === "EDIT_NOT_AVAILABLE" || e.code === "NOT_FOUND")) {
            forgetToken(c.id);
          }
          if (e && e.name === "AbortError") fail("응답이 늦어 수정 여부가 확실하지 않습니다. 새로 고쳐 확인해 주세요.");
          else fail((e && e.message) || "수정하지 못했습니다. 잠시 뒤 다시 시도해 주세요.");
          save.disabled = false;
          cancel.disabled = false;
          save.textContent = "저장";
        })
        .then(function () {
          clearTimeout(timer);
          editBusy = false;
        });
    });
  }

  function paint() {
    if (!listBox) return;
    while (listBox.firstChild) listBox.removeChild(listBox.firstChild);

    if (!items.length) {
      var p = document.createElement("p");
      p.className = "cheer__empty";
      p.textContent = "아직 남겨진 응원이 없습니다. 첫 한 마디를 남겨 주세요.";
      listBox.appendChild(p);
    } else {
      items.forEach(function (c, i) { listBox.appendChild(itemEl(c, i === 0 && c.__new)); });
    }

    if (moreBtn) moreBtn.hidden = total <= items.length;
    if (adminEl) adminEl.hidden = !ADMIN;
  }

  /* ---------- 목록 불러오기 ---------- */
  function load(more) {
    var limit = more ? Math.min(items.length + PAGE_LIMIT, 100) : PAGE_LIMIT;
    if (!more) {
      if (listBox) {
        while (listBox.firstChild) listBox.removeChild(listBox.firstChild);
        var p = document.createElement("p");
        p.className = "cheer__empty";
        p.textContent = "응원 댓글을 불러오는 중…";
        listBox.appendChild(p);
      }
    }
    return fetch(API + "?limit=" + limit + "&t=" + Date.now(), { cache: "no-store" })
      .then(function (r) { return r.json().catch(function () { return null; }); })
      .then(function (data) {
        if (!data || !data.ok) throw new Error((data && data.message) || "목록을 불러오지 못했습니다.");
        items = Array.isArray(data.comments) ? data.comments : [];
        total = Number(data.count) || items.length;
        paint();
        return data;
      })
      .catch(function (err) {
        if (listBox && !items.length) {
          while (listBox.firstChild) listBox.removeChild(listBox.firstChild);
          var p = document.createElement("p");
          p.className = "cheer__empty";
          p.textContent = "응원 댓글을 불러오지 못했습니다. 잠시 뒤 새로 고쳐 주세요.";
          listBox.appendChild(p);
        }
        try { console.warn("[cheer] load failed:", err && err.message); } catch (e) {}
      });
  }

  /* ---------- 작성 ---------- */
  function updateCount() {
    if (countEl && msgEl) countEl.textContent = (msgEl.value.length || 0) + " / " + MSG_MAX;
  }

  if (msgEl) {
    msgEl.addEventListener("input", updateCount);
    updateCount();
  }

  try {
    var savedName = window.localStorage.getItem(NAME_KEY);
    if (savedName && nameEl && !nameEl.value) nameEl.value = savedName.slice(0, NAME_MAX);
  } catch (e) {}

  form.addEventListener("submit", function (ev) {
    ev.preventDefault();
    if (busy) return;

    var message = msgEl ? msgEl.value.trim() : "";
    if (!message) {
      say("응원 한 마디를 적어 주세요.", "bad");
      if (msgEl) msgEl.focus();
      return;
    }
    if (message.length > MSG_MAX) {
      say("응원 한 마디는 " + MSG_MAX + "자까지 적을 수 있어요.", "bad");
      return;
    }

    var name = nameEl ? nameEl.value.trim().slice(0, NAME_MAX) : "";
    var amount = paidAmount;   /* 결제 없이 남기는 응원은 0 — 금액 표시 없이 저장된다. */

    busy = true;
    if (submitBtn) {
      submitBtn.setAttribute("aria-busy", "true");
      submitBtn.disabled = true;
      submitBtn.textContent = "남기는 중…";
    }
    say("");

    var payload = {
      name: name,
      amount: amount,
      claim: paidClaim || undefined,
      message: message,
      hp: hpEl ? hpEl.value : ""
    };

    var ctrl = null;
    var timer = 0;
    if (typeof AbortController === "function") {
      ctrl = new AbortController();
      timer = setTimeout(function () { ctrl.abort(); }, 15000);
    }

    fetch(API, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
      signal: ctrl ? ctrl.signal : undefined
    })
      .then(function (r) { return r.json().catch(function () { return null; }); })
      .then(function (data) {
        if (!data || !data.ok) throw new Error((data && data.message) || "등록하지 못했습니다.");
        if (data.comment) {
          data.comment.__new = true;
          items.unshift(data.comment);
          total = Number(data.count) || items.length;
          /* 이 브라우저에서 남긴 댓글은 나중에 고칠 수 있게 열쇠를 적어 둔다. */
          if (data.editToken) rememberToken(data.comment.id, data.editToken);
          paint();
        }
        if (msgEl) msgEl.value = "";
        updateCount();
        if (hpEl) hpEl.value = "";
        try { if (name) window.localStorage.setItem(NAME_KEY, name); } catch (e) {}
        var saved = data.comment ? Number(data.comment.amount) || 0 : amount;
        say(saved > 0 ? won(saved) + " 응원과 한 마디를 남겼습니다. 고맙습니다." : "응원 한 마디를 남겼습니다. 고맙습니다.", "good");
        if (amount > 0 && saved === 0) {
          say("응원은 남겼습니다. 다만 결제 확인이 끝나지 않아 금액 표시는 붙지 않았습니다.", "bad");
        }
        paidAmount = 0;
        paidClaim = "";
        hidePaidBanner();
        dropDraft();
        track("support_comment_post", { amount: amount, has_name: !!name });
        if (listBox) {
          try { listBox.scrollIntoView({ behavior: "smooth", block: "center" }); } catch (e) {}
        }
      })
      .catch(function (err) {
        var timedOut = err && (err.name === "AbortError");
        say(timedOut ? "응답이 늦어 등록 여부가 확실하지 않습니다. 아래 목록을 확인해 주세요." : ((err && err.message) || "등록하지 못했습니다. 잠시 뒤 다시 시도해 주세요."), "bad");
      })
      .then(function () {
        clearTimeout(timer);
        busy = false;
        if (submitBtn) {
          submitBtn.removeAttribute("aria-busy");
          submitBtn.disabled = false;
          submitBtn.textContent = "응원 댓글 남기기";
        }
      });
  });

  /* ---------- 카드 안 버튼(수정·관리자 삭제) ---------- */
  if (listBox) {
    listBox.addEventListener("click", function (ev) {
      var editBtn = ev.target.closest ? ev.target.closest("[data-edit]") : null;
      if (editBtn) {
        var box = editBtn.closest ? editBtn.closest(".cheer-item") : null;
        startEdit(box, editBtn.getAttribute("data-edit"));
        return;
      }

      var btn = ev.target.closest ? ev.target.closest("[data-del]") : null;
      if (!btn || !ADMIN) return;
      var id = btn.getAttribute("data-del");
      if (!id) return;
      if (!window.confirm("이 응원 댓글을 지울까요? 지우면 되돌릴 수 없습니다.")) return;

      btn.disabled = true;
      btn.textContent = "지우는 중…";
      fetch(API + "?id=" + encodeURIComponent(id), {
        method: "DELETE",
        headers: { "X-Admin-Token": ADMIN_KEY }
      })
        .then(function (r) { return r.json().catch(function () { return null; }); })
        .then(function (data) {
          if (!data || !data.ok) throw new Error((data && data.message) || "삭제하지 못했습니다.");
          items = items.filter(function (c) { return c.id !== id; });
          total = Math.max(0, Number(data.count) || items.length);
          paint();
          say("댓글을 지웠습니다.", "good");
          track("support_comment_delete", {});
        })
        .catch(function (err) {
          btn.disabled = false;
          btn.textContent = "삭제 (관리자)";
          say((err && err.message) || "삭제하지 못했습니다.", "bad");
        });
    });
  }

  if (moreBtn) {
    moreBtn.addEventListener("click", function () { load(true); });
  }

  /* ---------- 푸터 [관리자] 버튼 ---------- */
  if (adminBtn) {
    adminBtn.addEventListener("click", function () {
      if (ADMIN) { adminOff(); return; }
      if (!adminBox) return;
      adminBox.hidden = false;
      adminBtn.setAttribute("aria-expanded", "true");
      adminMsg("", false);
      try { adminKeyEl.focus(); } catch (e) {}
    });
  }

  if (adminOffBtn) {
    adminOffBtn.addEventListener("click", function () { adminOff(); });
  }

  if (adminBox) {
    adminBox.addEventListener("submit", function (ev) {
      ev.preventDefault();
      if (adminBusy) return;
      var key = adminKeyEl ? adminKeyEl.value.trim() : "";
      if (!key) {
        adminMsg("관리자 열쇠를 입력해 주세요.", true);
        try { adminKeyEl.focus(); } catch (e) {}
        return;
      }
      adminBusy = true;
      var okBtn = adminBox.querySelector(".foot__adminOk");
      if (okBtn) { okBtn.disabled = true; okBtn.textContent = "확인 중…"; }
      adminMsg("", false);

      verifyAdmin(key)
        .then(function (yes) {
          if (!yes) {
            adminMsg("관리자 열쇠가 맞지 않습니다.", true);
            if (adminKeyEl) { try { adminKeyEl.focus(); adminKeyEl.select(); } catch (e) {} }
            return;
          }
          if (adminKeyEl) adminKeyEl.value = "";
          closeAdminBox();
          adminOn(key);
        })
        .catch(function (err) {
          adminMsg((err && err.message) || "지금은 확인하지 못했습니다. 잠시 뒤 다시 시도해 주세요.", true);
        })
        .then(function () {
          adminBusy = false;
          if (okBtn) { okBtn.disabled = false; okBtn.textContent = "확인"; }
        });
    });
  }

  /* 이 브라우저에 남긴 열쇠(또는 주소의 ?admin=zlbu)로 관리자 모드를 되살린다. */
  function bootAdmin() {
    var stored = readAdminKey();
    var urlKey = "";
    if (String(params.get("admin") || "").toLowerCase() === "zlbu") {
      urlKey = params.get("key") ? String(params.get("key")) : "zlbu";
    }
    var key = stored || urlKey;
    if (!key) { paintAdminUi(); return; }
    setAdmin(true, key);
    /* 저장된 열쇠가 아직 통하는지 서버에 한 번 묻는다 — 바뀌었으면 일반 화면으로.
       연결 실패(오프라인)일 때는 열어 둔 채로 둔다. */
    verifyAdmin(key)
      .then(function (yes) {
        if (yes) return;
        saveAdminKey("");
        setAdmin(false, "");
        say("관리자 열쇠가 지금은 통하지 않아 일반 화면으로 열었습니다.", "");
      })
      .catch(function () {});
  }

  /* ---------- 시작 ---------- */
  bootAdmin();
  var paidFromUrl = takePaidFromUrl();
  takeDraft();
  if (paidFromUrl) dropDraft();      /* 주소로 확인된 결제는 초안을 더 들고 있지 않는다 */
  load(false);
  track("support_cheer_view", { admin: ADMIN });
})();
