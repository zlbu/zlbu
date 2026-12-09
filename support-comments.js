/* 즐부 응원 페이지 — 응원 댓글(방명록)
 *
 * support.html 의 금액 선택(#amounts)과는 DOM 으로만 연결합니다(결제 로직은 건드리지 않음).
 * 위에서 고른 금액이 있으면 댓글 폼의 금액 칩에 그대로 반영되고, 칩을 바꾸면 그 값으로 등록됩니다.
 *
 * API: https://zlbu-auction-api.vercel.app/api/support-comments
 *   GET    목록   POST   작성   DELETE 관리자(?admin=zlbu 화면에서만 노출)
 */
(function () {
  "use strict";

  var API = "https://zlbu-auction-api.vercel.app/api/support-comments";
  var PAGE_LIMIT = 30;
  var NAME_KEY = "zlbu_cheer_name";
  var NAME_MAX = 20;
  var MSG_MAX = 300;

  var form = document.getElementById("cheerForm");
  if (!form) return;

  var listBox = document.getElementById("cheerList");
  var emptyEl = document.getElementById("cheerEmpty");
  var nameEl = document.getElementById("cheerName");
  var msgEl = document.getElementById("cheerMessage");
  var countEl = document.getElementById("cheerCount");
  var amountBox = document.getElementById("cheerAmounts");
  var customWrap = document.getElementById("cheerCustomWrap");
  var customEl = document.getElementById("cheerCustom");
  var hpEl = document.getElementById("cheerHp");
  var submitBtn = document.getElementById("cheerSubmit");
  var statusEl = document.getElementById("cheerStatus");
  var adminEl = document.getElementById("cheerAdmin");
  var moreBtn = document.getElementById("cheerMore");

  var params = new URLSearchParams(window.location.search);
  var ADMIN = String(params.get("admin") || "").toLowerCase() === "zlbu";
  var ADMIN_KEY = params.get("key") ? String(params.get("key")) : "zlbu";

  var items = [];
  var total = 0;
  var busy = false;

  function digits(s) { return String(s == null ? "" : s).replace(/[^\d]/g, ""); }
  function won(n) { return Number(n).toLocaleString("ko-KR") + "원"; }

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

  /* ---------- 금액 ---------- */
  function chipOf(value) {
    if (!amountBox) return null;
    var best = null;
    Array.prototype.forEach.call(amountBox.querySelectorAll(".chip"), function (b) {
      if (b.getAttribute("data-amount") === String(value)) best = b;
    });
    return best;
  }

  function selectChip(btn) {
    if (!amountBox) return;
    Array.prototype.forEach.call(amountBox.querySelectorAll(".chip"), function (b) {
      b.setAttribute("aria-pressed", b === btn ? "true" : "false");
    });
    if (customWrap) customWrap.hidden = !(btn && btn.getAttribute("data-amount") === "custom");
  }

  function selectedChip() {
    return amountBox ? amountBox.querySelector('.chip[aria-pressed="true"]') : null;
  }

  function amountValue() {
    var btn = selectedChip();
    if (!btn) return 0;
    if (btn.getAttribute("data-amount") === "custom") {
      var d = digits(customEl && customEl.value);
      return d ? Number(d) : 0;
    }
    return Number(btn.getAttribute("data-amount")) || 0;
  }

  function showValue(value) {
    if (!amountBox) return;
    var v = Number(value) || 0;
    if (v <= 0) { selectChip(chipOf(0)); return; }
    var chip = chipOf(v);
    if (chip) { selectChip(chip); return; }
    if (customEl) customEl.value = Number(v).toLocaleString("ko-KR");
    selectChip(chipOf("custom"));
  }

  /* 위쪽 '얼마를 보낼까요' 선택과 연동 — 직접 입력 칸에 숫자가 있으면 그 값을 쓴다. */
  function topAmount() {
    var typed = digits(document.getElementById("customAmount") && document.getElementById("customAmount").value);
    if (typed) return Number(typed) || null;
    var btn = document.querySelector('#amounts .amount[aria-pressed="true"]');
    if (!btn) return null;
    var raw = btn.getAttribute("data-amount");
    if (raw === "custom") return null;
    return Number(raw) || null;
  }

  function syncFromTop() {
    var v = topAmount();
    if (v == null) return;
    if (amountValue() === v) return;
    showValue(v);
  }

  if (amountBox) {
    amountBox.addEventListener("click", function (ev) {
      var btn = ev.target.closest ? ev.target.closest(".chip") : null;
      if (!btn) return;
      selectChip(btn);
      if (btn.getAttribute("data-amount") === "custom" && customEl) {
        setTimeout(function () { customEl.focus(); }, 30);
      }
    });
  }

  if (customEl) {
    customEl.addEventListener("input", function () {
      var d = digits(customEl.value).slice(0, 7);
      customEl.value = d ? Number(d).toLocaleString("ko-KR") : "";
    });
  }

  var amountsTop = document.getElementById("amounts");
  if (amountsTop) {
    amountsTop.addEventListener("click", function () { setTimeout(syncFromTop, 0); });
  }
  var customTop = document.getElementById("customAmount");
  if (customTop) {
    customTop.addEventListener("input", function () { syncFromTop(); });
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

    var amt = Number(c.amount) || 0;
    var badge = document.createElement("span");
    badge.className = "cheer-badge" + (amt > 0 ? "" : " cheer-badge--cheer");
    badge.textContent = amt > 0 ? won(amt) + " 후원" : "응원";
    head.appendChild(badge);

    var when = document.createElement("span");
    when.className = "cheer-item__date";
    when.textContent = fmtDate(c.at);
    if (c.at) when.title = String(c.at);
    head.appendChild(when);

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
    var amount = amountValue();
    if (amount > 1000000) {
      say("후원 금액은 100만 원까지 적을 수 있어요.", "bad");
      return;
    }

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
          paint();
        }
        if (msgEl) msgEl.value = "";
        updateCount();
        if (hpEl) hpEl.value = "";
        try { if (name) window.localStorage.setItem(NAME_KEY, name); } catch (e) {}
        say("응원 댓글을 남겼습니다. 고맙습니다.", "good");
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

  /* ---------- 관리자 삭제 ---------- */
  if (listBox) {
    listBox.addEventListener("click", function (ev) {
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

  /* ---------- 시작 ---------- */
  syncFromTop();
  load(false);
  track("support_cheer_view", { admin: ADMIN });
})();
