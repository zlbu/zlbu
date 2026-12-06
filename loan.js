/* ============================================================
   즐부 허브 — 대출상담 조건 입력 (물건분석 탭 아래)
   ------------------------------------------------------------
   1) 입력 6가지
      · 가구당 주택 보유수 / 소득금액증명원 금액 / 원천징수 영수 금액
      · 신용대출 금액 / 담보대출 실행 금액 / 주택 외 자산 보유금
      · 금액은 원·만원 단위를 골라 입력하고 콤마를 자동으로 넣습니다.
      · 입력값은 localStorage 에만 저장하고 서버로 보내지 않습니다.
   2) 물건 연동
      · analyze.js 가 paint() 때 보내는 'zlbu:analyze' 이벤트로 대상 물건을 받아
        타경번호·물건명·주소·감정가/최저가를 서식에 넣습니다(체크로 뺄 수 있음).
      · 물건분석을 하지 않아도 조건만 단독으로 내보낼 수 있습니다.
   3) 공유
      · navigator.share 지원 → 시스템 공유 시트
      · WebView·미지원 → 클립보드 복사 + 토스트
   ============================================================ */
(function () {
  "use strict";

  var root = document.getElementById("loanCard");
  if (!root) return;

  var STORE_KEY = "zlbu_loan_consult_v1";
  var SHARE_TITLE = "대출상담 조건 문의 — 즐부";
  var MONEY = ["income", "withholding", "credit", "mortgage", "asset"];

  var LABEL = {
    income: "소득금액증명원 금액",
    withholding: "근로소득 원천징수영수증 금액",
    credit: "신용대출 금액",
    mortgage: "기존 담보대출 실행 금액",
    asset: "주택 외 자산 보유금"
  };
  var HINT = {
    income: "소득금액증명원에 찍힌 연 소득",
    withholding: "근로소득 원천징수영수증의 총급여",
    credit: "지금 쓰고 있는 신용대출 잔액",
    mortgage: "기존 주택담보대출 실행액(잔액)",
    asset: "예금·주식·보증금 등 주택 외 자산"
  };

  var el = {
    homes: document.getElementById("loanHomes"),
    homesChips: document.getElementById("loanHomesChips"),
    homesEcho: document.getElementById("loanHomesEcho"),
    memo: document.getElementById("loanMemo"),
    unitBtns: root.querySelectorAll("[data-unit]"),
    unitHint: document.getElementById("loanUnitHint"),
    preview: document.getElementById("loanPreview"),
    progress: document.getElementById("loanProgress"),
    share: document.getElementById("loanShare"),
    copy: document.getElementById("loanCopy"),
    reset: document.getElementById("loanReset"),
    prop: document.getElementById("loanProp"),
    propTag: document.getElementById("loanPropTag"),
    propBody: document.getElementById("loanPropBody"),
    usePropWrap: document.getElementById("loanUsePropWrap"),
    useProp: document.getElementById("loanUseProp"),
    toast: document.getElementById("toast")
  };
  var inputs = {};
  var echoes = {};
  MONEY.forEach(function (k) {
    inputs[k] = document.getElementById("loan" + k.charAt(0).toUpperCase() + k.slice(1));
    echoes[k] = document.getElementById("loan" + k.charAt(0).toUpperCase() + k.slice(1) + "Echo");
  });

  var state = {
    homes: "",
    vals: { income: null, withholding: null, credit: null, mortgage: null, asset: null },
    memo: "",
    unit: "won",
    useProp: true,
    report: null
  };

  /* ------------------------------------------------------------
     공통 유틸
     ------------------------------------------------------------ */
  function track(name, params) {
    try {
      if (typeof window.gtag === "function") window.gtag("event", name, params || {});
    } catch (e) {}
  }

  function esc(s) {
    return String(s == null ? "" : s)
      .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function toast(msg, ok) {
    var t = el.toast;
    if (!t) return;
    t.textContent = msg;
    t.style.borderColor = ok === false ? "rgba(255, 122, 60, 0.55)" : "rgba(111, 206, 158, 0.5)";
    t.style.color = ok === false ? "#ffd9c6" : "#dcf7e8";
    t.classList.add("is-on");
    clearTimeout(toast.__t);
    toast.__t = setTimeout(function () { t.classList.remove("is-on"); }, 2600);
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

  function digitsOnly(s) {
    return String(s == null ? "" : s).replace(/[^\d]/g, "");
  }

  /* ------------------------------------------------------------
     금액 — 원/만원 단위, 콤마 자동
     ------------------------------------------------------------ */
  function unitLabel() { return state.unit === "man" ? "만원" : "원"; }
  function maxDigits() { return state.unit === "man" ? 11 : 15; }

  /* 입력칸 글자 → 원 단위 정수 (빈칸은 null) */
  function parseMoney(str) {
    var d = digitsOnly(str);
    if (!d) return null;
    var n = parseInt(d, 10);
    if (!isFinite(n)) return null;
    return state.unit === "man" ? n * 10000 : n;
  }

  /* 원 단위 정수 → 입력칸 글자 */
  function moneyInput(won) {
    if (won == null) return "";
    var v = state.unit === "man" ? Math.round(won / 10000) : won;
    return v ? v.toLocaleString("ko-KR") : "0";
  }

  /* 원 단위 정수 → 읽는 말 (4,200만 원 / 1억 5,000만 원) */
  function krwKo(n) {
    n = Math.round(n || 0);
    if (!n) return "0원";
    var eok = Math.floor(n / 100000000);
    var man = Math.floor((n % 100000000) / 10000);
    var rest = n % 10000;
    var parts = [];
    if (eok) parts.push(eok + "억");
    if (man) parts.push(man.toLocaleString("ko-KR") + "만");
    if (rest) parts.push(rest.toLocaleString("ko-KR") + "원");
    var s = parts.join(" ");
    return /원$/.test(s) ? s : s + " 원";
  }

  function withWon(s) {
    var v = String(s == null ? "" : s).trim();
    if (!v) return "";
    return /원$/.test(v) ? v : v + " 원";
  }

  /* 콤마 넣기 — 커서 위치를 숫자 개수로 기억해 되돌립니다 */
  function formatMoneyInput(input) {
    var raw = input.value;
    var caret = input.selectionStart == null ? raw.length : input.selectionStart;
    var digitsBefore = digitsOnly(raw.slice(0, caret)).length;
    var d = digitsOnly(raw).replace(/^0+(?=\d)/, "");
    var max = maxDigits();
    if (d.length > max) d = d.slice(0, max);
    var out = d ? Number(d).toLocaleString("ko-KR") : "";
    input.value = out;
    if (document.activeElement === input && input.setSelectionRange) {
      var pos = 0;
      var seen = 0;
      while (pos < out.length && seen < digitsBefore) {
        if (/\d/.test(out.charAt(pos))) seen++;
        pos++;
      }
      try { input.setSelectionRange(pos, pos); } catch (e) {}
    }
  }

  /* ------------------------------------------------------------
     저장
     ------------------------------------------------------------ */
  function save() {
    try {
      localStorage.setItem(STORE_KEY, JSON.stringify({
        homes: state.homes,
        vals: state.vals,
        memo: state.memo,
        unit: state.unit,
        useProp: state.useProp
      }));
    } catch (e) {}
  }

  function load() {
    var raw = null;
    try { raw = localStorage.getItem(STORE_KEY); } catch (e) { return; }
    if (!raw) return;
    var d = null;
    try { d = JSON.parse(raw); } catch (e) { return; }
    if (!d || typeof d !== "object") return;

    if (typeof d.homes === "string" && /^\d{0,2}$/.test(d.homes)) state.homes = d.homes;
    if (d.unit === "man" || d.unit === "won") state.unit = d.unit;
    if (typeof d.memo === "string") state.memo = d.memo.slice(0, 80);
    if (typeof d.useProp === "boolean") state.useProp = d.useProp;
    if (d.vals && typeof d.vals === "object") {
      MONEY.forEach(function (k) {
        var v = d.vals[k];
        if (typeof v === "number" && isFinite(v) && v >= 0) state.vals[k] = Math.round(v);
        else state.vals[k] = null;
      });
    }
  }

  /* ------------------------------------------------------------
     서식 문장
     ------------------------------------------------------------ */
  function homesLabel() {
    if (state.homes === "") return "미입력";
    var n = parseInt(state.homes, 10);
    if (!isFinite(n)) return "미입력";
    if (n === 0) return "무주택";
    if (n === 1) return "1주택";
    if (n === 2) return "2주택";
    return n === 3 ? "3주택 이상" : n + "주택";
  }

  function moneyLabel(k) {
    var v = state.vals[k];
    return v == null ? "미입력" : krwKo(v);
  }

  function propertyInfo() {
    var r = state.report;
    if (!r) return { caseNo: "", name: "", addr: "", price: "" };
    var name = (r.name || "") + (r.dong ? " " + r.dong : "");
    var addr = String((r.address && (r.address.lot || r.address.road)) || "").trim();
    /* API 주소에 단지명·동호수가 이미 들어 있으면 제목과 겹치므로 그 앞까지만 */
    var nm = String(r.name || "").trim();
    if (nm && addr.indexOf(nm) > 0) {
      var cut = addr.slice(0, addr.indexOf(nm)).replace(/[\s,]+$/, "");
      if (cut) addr = cut;
    }
    var ap = r.appraisal || {};
    var price = [];
    if (ap.value) price.push("감정가 " + withWon(ap.value));
    if (ap.minPrice) price.push("최저가 " + withWon(ap.minPrice));
    return {
      caseNo: r.caseNo || "",
      name: name.trim(),
      addr: String(addr).trim(),
      price: price.join(" / ")
    };
  }

  function propertyLines() {
    var p = propertyInfo();
    var has = !!(p.name || p.addr);
    if (!p.caseNo && !has) return ["■ 대상 물건: 미지정"];
    if (!state.useProp) return ["■ 대상 물건: 미지정 (물건분석 연동 해제)"];

    var head = "■ 대상 물건: " + (p.caseNo || "타경번호 미확인");
    if (p.name) head += " · " + p.name;
    var out = [head];

    if (has) {
      var sub = [p.addr, p.price].filter(Boolean).join(" · ");
      if (sub) out.push("   " + sub);
    } else {
      out[0] += " · 물건명·주소 미확인";
    }
    return out;
  }

  function formText() {
    var L = ["[대출상담 조건 문의 — 즐부]"];
    L = L.concat(propertyLines());
    L.push("■ 가구당 주택 보유수: " + homesLabel());
    MONEY.forEach(function (k) {
      L.push("■ " + LABEL[k] + ": " + moneyLabel(k));
    });
    var memo = String(state.memo || "").trim();
    if (memo) L.push("■ 메모: " + memo);
    return L.join("\n");
  }

  function filledCount() {
    var n = state.homes === "" ? 0 : 1;
    MONEY.forEach(function (k) { if (state.vals[k] != null) n++; });
    return n;
  }

  function isBlank() {
    return filledCount() === 0 && !String(state.memo || "").trim();
  }

  /* ------------------------------------------------------------
     화면
     ------------------------------------------------------------ */
  function paintProp() {
    if (!el.prop) return;
    var p = propertyInfo();
    var has = !!(p.name || p.addr);

    if (!p.caseNo) {
      el.prop.classList.remove("is-linked", "is-off");
      if (el.propTag) el.propTag.textContent = "물건 미지정";
      if (el.propBody) el.propBody.textContent = "위에서 타경번호를 분석하면 대상 물건·감정가가 서식에 자동으로 들어갑니다.";
      if (el.usePropWrap) el.usePropWrap.hidden = true;
      return;
    }

    el.prop.classList.add("is-linked");
    el.prop.classList.toggle("is-off", !state.useProp);
    if (el.propTag) {
      el.propTag.textContent = has
        ? (state.useProp ? "분석한 물건 연동됨" : "물건 연동 해제")
        : "타경번호만 확인됨";
    }
    if (el.propBody) {
      var head = p.caseNo + (p.name ? " · " + p.name : " · 물건명·주소 미확인");
      var sub = [p.addr, p.price].filter(Boolean).join(" · ");
      el.propBody.innerHTML = "<b>" + esc(head) + "</b>" + (sub ? "<br>" + esc(sub) : "");
    }
    if (el.usePropWrap) el.usePropWrap.hidden = false;
    if (el.useProp) el.useProp.checked = state.useProp;
  }

  function paintEchoes() {
    MONEY.forEach(function (k) {
      var p = echoes[k];
      if (!p) return;
      var v = state.vals[k];
      if (v == null) {
        p.textContent = HINT[k];
        p.classList.remove("is-filled");
      } else {
        p.textContent = krwKo(v);
        p.classList.add("is-filled");
      }
    });

    if (el.homesEcho) {
      if (state.homes === "") {
        el.homesEcho.textContent = "부부 합산 가구 기준 주택 수";
        el.homesEcho.classList.remove("is-filled");
      } else {
        el.homesEcho.textContent = homesLabel();
        el.homesEcho.classList.add("is-filled");
      }
    }

    if (el.homesChips) {
      Array.prototype.forEach.call(el.homesChips.children, function (c) {
        var v = c.getAttribute("data-homes");
        var on = state.homes !== "" && parseInt(state.homes, 10) === parseInt(v, 10);
        c.classList.toggle("is-on", on && (v !== "3" || parseInt(state.homes, 10) === 3));
        c.setAttribute("aria-pressed", c.classList.contains("is-on") ? "true" : "false");
      });
    }

    Array.prototype.forEach.call(el.unitBtns, function (b) {
      var on = b.getAttribute("data-unit") === state.unit;
      b.classList.toggle("is-on", on);
      b.setAttribute("aria-pressed", on ? "true" : "false");
    });
    if (el.unitHint) el.unitHint.textContent = state.unit === "man" ? "예: 4,200" : "예: 42,000,000";
    Array.prototype.forEach.call(root.querySelectorAll("[data-unit-suffix]"), function (s) {
      s.textContent = unitLabel();
    });
  }

  function paintPreview() {
    if (el.preview) el.preview.textContent = formText();
    if (el.progress) el.progress.textContent = filledCount() + "/6 입력";
  }

  function render() {
    paintProp();
    paintEchoes();
    paintPreview();
  }

  /* ------------------------------------------------------------
     이벤트
     ------------------------------------------------------------ */
  if (el.homes) {
    el.homes.addEventListener("input", function () {
      var d = digitsOnly(el.homes.value).slice(0, 2);
      if (el.homes.value !== d) el.homes.value = d;
      state.homes = d ? String(parseInt(d, 10)) : "";
      save();
      render();
    });
  }

  if (el.homesChips) {
    el.homesChips.addEventListener("click", function (ev) {
      var t = ev.target;
      while (t && t !== el.homesChips && !(t.getAttribute && t.getAttribute("data-homes") !== null)) {
        t = t.parentNode;
      }
      if (!t || t === el.homesChips) return;
      var v = t.getAttribute("data-homes");
      if (v === null) return;
      state.homes = String(parseInt(v, 10));
      if (el.homes) el.homes.value = state.homes;
      save();
      render();
    });
  }

  MONEY.forEach(function (k) {
    var input = inputs[k];
    if (!input) return;
    input.addEventListener("input", function () {
      formatMoneyInput(input);
      state.vals[k] = parseMoney(input.value);
      save();
      paintEchoes();
      paintPreview();
    });
    input.addEventListener("blur", function () {
      if (state.vals[k] == null) input.value = "";
    });
  });

  Array.prototype.forEach.call(el.unitBtns, function (b) {
    b.addEventListener("click", function () {
      var u = b.getAttribute("data-unit");
      if (!u || u === state.unit) return;
      /* 지금까지 적은 금액은 원 단위로 남기고 보이는 단위만 바꿉니다 */
      state.unit = u;
      MONEY.forEach(function (k) {
        if (inputs[k]) inputs[k].value = moneyInput(state.vals[k]);
      });
      save();
      paintEchoes();
      paintPreview();
      track("loan_unit", { unit: u });
    });
  });

  if (el.memo) {
    el.memo.addEventListener("input", function () {
      state.memo = el.memo.value.slice(0, 80);
      save();
      paintPreview();
    });
  }

  if (el.useProp) {
    el.useProp.addEventListener("change", function () {
      state.useProp = !!el.useProp.checked;
      save();
      render();
      track("loan_property", { on: state.useProp });
    });
  }

  function copyForm(text) {
    copyText(text).then(function (ok) {
      if (ok) {
        toast("대출상담 서식이 복사되었습니다. 붙여넣기 해 주세요.");
        track("loan_share", { method: "copy", ok: true });
      } else {
        toast("복사가 막혔어요. 미리보기를 길게 눌러 복사해 주세요.", false);
        track("loan_share", { method: "copy", ok: false });
      }
    });
  }

  if (el.share) {
    el.share.addEventListener("click", function () {
      if (isBlank()) {
        toast("조건을 입력하면 서식이 완성됩니다.", false);
        if (el.homes) el.homes.focus();
        return;
      }
      var text = formText();
      if (navigator.share) {
        navigator.share({ title: SHARE_TITLE, text: text }).then(function () {
          track("loan_share", { method: "sheet" });
        }, function (err) {
          if (err && err.name === "AbortError") return;
          copyForm(text);
        });
        return;
      }
      copyForm(text);
    });
  }

  if (el.copy) {
    el.copy.addEventListener("click", function () {
      if (isBlank()) {
        toast("조건을 입력하면 서식이 완성됩니다.", false);
        if (el.homes) el.homes.focus();
        return;
      }
      copyText(formText()).then(function (ok) {
        if (ok) {
          toast("서식 텍스트가 복사되었습니다");
          track("loan_copy", { ok: true });
        } else {
          toast("복사가 막혔어요. 미리보기를 길게 눌러 복사해 주세요.", false);
        }
      });
    });
  }

  if (el.reset) {
    el.reset.addEventListener("click", function () {
      if (isBlank() && !state.homes && !state.memo) {
        toast("지울 입력값이 없습니다.");
        return;
      }
      var ok = true;
      try { ok = window.confirm("입력한 대출상담 조건을 모두 지울까요?"); } catch (e) { ok = true; }
      if (!ok) return;

      state.homes = "";
      state.memo = "";
      MONEY.forEach(function (k) { state.vals[k] = null; });
      if (el.homes) el.homes.value = "";
      if (el.memo) el.memo.value = "";
      MONEY.forEach(function (k) { if (inputs[k]) inputs[k].value = ""; });
      try { localStorage.removeItem(STORE_KEY); } catch (e) {}
      render();
      toast("입력값을 지웠습니다");
      track("loan_reset", {});
    });
  }

  /* 물건분석 결과 — analyze.js 가 paint() 마다 보냅니다 */
  document.addEventListener("zlbu:analyze", function (ev) {
    var d = (ev && ev.detail) || {};
    var r = d.report || null;
    var known = !!(r && (r.name || (r.address && (r.address.lot || r.address.road)) || r.caseNo));
    state.report = known ? r : null;
    paintProp();
    paintPreview();
  });

  /* ------------------------------------------------------------
     시작
     ------------------------------------------------------------ */
  load();

  if (el.homes) el.homes.value = state.homes;
  if (el.memo) el.memo.value = state.memo;
  MONEY.forEach(function (k) {
    if (inputs[k]) inputs[k].value = moneyInput(state.vals[k]);
  });
  if (el.useProp) el.useProp.checked = state.useProp;

  render();

  /* 앱 곳곳에서 확인할 수 있게 */
  window.ZLBU_LOAN = {
    getText: function () { return formText(); },
    getState: function () { return state; }
  };
})();
