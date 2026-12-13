/* ============================================================
   즐부 허브 — 대출상담 서식 만들기 (독립 페이지 loan.html · 물건분석에서 이어짐)
   ------------------------------------------------------------
   1) 신청인
      · 이름 / 생년월일 / 결혼 연차 — 직접 입력, 이 기기에만 저장(localStorage)
        저장된 입력값은 24시간이 지나면 자동으로 삭제됩니다.
   2) 대상 물건
      · 타경번호 또는 주소를 넣고 [공공데이터 불러오기]
        → /api/property (국토부 실거래 + KB부동산 KB시세 + 대법원 경매정보)
      · 면적 / 기본 부동산 표시 / 최근 3개월 실거래 / KB시세 는 자동으로 채우되 수정 가능
      · 물건분석 탭에서 타경번호를 분석하면 그 결과(zlbu:analyze)도 자동으로 들어옵니다
   3) 대출 조건 6가지 (가구 주택수 · 소득금액증명 · 원천징수 · 신용대출 · 담보대출 · 주택 외 자산)
   4) 미리보기 / 공유 / 복사
   ============================================================ */
(function () {
  "use strict";

  var root = document.getElementById("loanCard");
  if (!root) return;

  var API_BASE = String(window.ZLBU_ANALYZE_API || "").replace(/\/+$/, "");
  var STORE_KEY = "zlbu_loan_consult_v1";
  var LOAN_TTL_MS = 24 * 60 * 60 * 1000; /* 24시간 뒤 자동 삭제 */
  var MONEY = ["income", "withholding", "credit", "mortgage", "asset"];
  var TEXT_FIELDS = ["name", "birth", "marriage", "area", "basic", "trades3m", "kb"];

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
    name: document.getElementById("loanName"),
    birth: document.getElementById("loanBirth"),
    birthEcho: document.getElementById("loanBirthEcho"),
    marriage: document.getElementById("loanMarriage"),
    area: document.getElementById("loanArea"),
    areaEcho: document.getElementById("loanAreaEcho"),
    basic: document.getElementById("loanBasic"),
    trades3m: document.getElementById("loanTrades3m"),
    kb: document.getElementById("loanKb"),
    propQuery: document.getElementById("loanPropQuery"),
    propLoad: document.getElementById("loanPropLoad"),
    propMsg: document.getElementById("loanPropMsg"),
    homes: document.getElementById("loanHomes"),
    homesChips: document.getElementById("loanHomesChips"),
    homesEcho: document.getElementById("loanHomesEcho"),
    memo: document.getElementById("loanMemo"),
    unitBtns: root.querySelectorAll("[data-unit]"),
    unitHint: document.getElementById("loanUnitHint"),
    preview: document.getElementById("loanPreview"),
    progress: document.getElementById("loanProgress"),
    sms: document.getElementById("loanSms"),
    share: document.getElementById("loanShare"),
    copy: document.getElementById("loanCopy"),
    agent: document.getElementById("loanAgent"),
    agentRegion: document.getElementById("loanAgentRegion"),
    agentWhy: document.getElementById("loanAgentWhy"),
    agentCard: document.getElementById("loanAgentCard"),
    agentToggle: document.getElementById("loanAgentToggle"),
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
    name: "",
    birth: "",
    marriage: "",
    area: "",
    basic: "",
    trades3m: "",
    kb: "",
    propQuery: "",
    propItemNo: 0,
    propItemCount: 0,
    propCaseNo: "",
    propSeed: null,
    homes: "",
    vals: { income: null, withholding: null, credit: null, mortgage: null, asset: null },
    memo: "",
    unit: "won",
    useProp: true,
    report: null,
    prop: null,
    propInfo: null,
    areaNote: "",
    propState: "idle",
    propNote: ""
  };

  /* 물건분석에서 [대출상담사 연결]로 넘어올 때 주소창으로 함께 받는 법원 */
  var urlCourt = "";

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
      .replace(/"/g, "&quot;").replace(/'/g, "&#39;");
  }

  function toast(msg, ok) {
    var t = el.toast;
    if (!t) return;
    t.textContent = msg;
    t.style.borderColor = ok === false ? "rgba(255, 122, 60, 0.55)" : "rgba(111, 206, 158, 0.5)";
    t.style.color = ok === false ? "#ffd9c6" : "#dcf7e8";
    t.classList.add("is-on");
    clearTimeout(toast.__t);
    toast.__t = setTimeout(function () { t.classList.remove("is-on"); }, 2800);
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

  function pyeong(m2) {
    var n = Number(m2);
    return Number.isFinite(n) && n > 0 ? (n / 3.305785).toFixed(2) : "";
  }

  function oneLine(v) {
    return String(v == null ? "" : v).replace(/\s*\n+\s*/g, " · ").replace(/\s{2,}/g, " ").trim();
  }

  /* 세대수는 추천경매 내부 선별 기준과 맞물리는 값이라 서식·요약 어디에도 남기지 않는다 */
  function stripHouseholds(s) {
    return String(s == null ? "" : s)
      .replace(/\s*[·,]?\s*[\d,]+\s*세대/g, " ")
      .replace(/\s{2,}/g, " ")
      .replace(/^\s*·\s*|\s*·\s*$/g, "")
      .trim();
  }

  /* ------------------------------------------------------------
     금액 — 원/만원 단위, 콤마 자동
     ------------------------------------------------------------ */
  function unitLabel() { return state.unit === "man" ? "만원" : "원"; }
  function maxDigits() { return state.unit === "man" ? 11 : 15; }

  function parseMoney(str) {
    var d = digitsOnly(str);
    if (!d) return null;
    var n = parseInt(d, 10);
    if (!isFinite(n)) return null;
    return state.unit === "man" ? n * 10000 : n;
  }

  function moneyInput(won) {
    if (won == null) return "";
    var v = state.unit === "man" ? Math.round(won / 10000) : won;
    return v ? v.toLocaleString("ko-KR") : "0";
  }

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
     생년월일 — 810228 / 1981.2.28 / 1981-02-28 → 1981-02-28
     ------------------------------------------------------------ */
  function normalizeBirth(raw) {
    var d = digitsOnly(raw);
    if (!d) return "";
    if (d.length === 6) {
      var yy = parseInt(d.slice(0, 2), 10);
      return (yy > 30 ? 1900 + yy : 2000 + yy) + "-" + d.slice(2, 4) + "-" + d.slice(4, 6);
    }
    if (d.length === 8) return d.slice(0, 4) + "-" + d.slice(4, 6) + "-" + d.slice(6, 8);
    return String(raw).trim();
  }

  function ageText(birth) {
    var m = String(birth || "").match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (!m) return "";
    var now = new Date();
    var age = now.getFullYear() - Number(m[1]);
    var md = now.getMonth() + 1;
    if (md < Number(m[2]) || (md === Number(m[2]) && now.getDate() < Number(m[3]))) age--;
    return age > 0 && age < 120 ? "만 " + age + "세" : "";
  }

  /* ------------------------------------------------------------
     저장
     ------------------------------------------------------------ */
  function save() {
    try {
      localStorage.setItem(STORE_KEY, JSON.stringify({
        savedAt: Date.now(),
        name: state.name,
        birth: state.birth,
        marriage: state.marriage,
        area: state.area,
        basic: state.basic,
        trades3m: state.trades3m,
        kb: state.kb,
        propQuery: state.propQuery,
        propItemNo: state.propItemNo,
        propItemCount: state.propItemCount,
        propCaseNo: state.propCaseNo,
        propSeed: state.propSeed,
        homes: state.homes,
        vals: state.vals,
        memo: state.memo,
        unit: state.unit,
        useProp: state.useProp,
        areaNote: state.areaNote,
        propInfo: propertyInfo()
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

    /* 24시간 자동 삭제: 저장 시각이 없거나(구버전 데이터) 24시간이 지났으면 삭제하고 불러오지 않는다 */
    if (typeof d.savedAt !== "number" || Date.now() - d.savedAt > LOAN_TTL_MS) {
      try { localStorage.removeItem(STORE_KEY); } catch (e) {}
      return;
    }
    /* 페이지가 24시간 넘게 열려 있는 경우에도 저장 시각이 되면 저장본을 지운다 */
    try {
      clearTimeout(load.__expiryTimer);
      load.__expiryTimer = setTimeout(function () {
        try { localStorage.removeItem(STORE_KEY); } catch (e) {}
      }, LOAN_TTL_MS - (Date.now() - d.savedAt));
    } catch (e) {}

    TEXT_FIELDS.concat(["propQuery"]).forEach(function (k) {
      if (typeof d[k] === "string") state[k] = d[k].slice(0, 300);
    });
    if (typeof d.homes === "string" && /^\d{0,2}$/.test(d.homes)) state.homes = d.homes;
    if (d.unit === "man" || d.unit === "won") state.unit = d.unit;
    if (typeof d.areaNote === "string") state.areaNote = d.areaNote.slice(0, 200);
    if (typeof d.propCaseNo === "string") state.propCaseNo = d.propCaseNo.slice(0, 40);
    var nItem = parseInt(d.propItemNo, 10);
    var nCount = parseInt(d.propItemCount, 10);
    state.propItemNo = nItem > 0 ? Math.floor(nItem) : 0;
    state.propItemCount = nCount > 0 ? Math.floor(nCount) : 0;
    /* 추천경매에서 채운 기본 물건 — 저장된 사건번호와 같을 때만 되살린다 */
    if (d.propSeed && typeof d.propSeed === "object" && d.propSeed.caseNo &&
        String(d.propSeed.caseNo) === state.propQuery) {
      state.propSeed = {
        caseNo: String(d.propSeed.caseNo),
        court: String(d.propSeed.court || ""),
        name: String(d.propSeed.name || ""),
        dong: String(d.propSeed.dong || "")
      };
    }
    if (d.propInfo && typeof d.propInfo === "object") state.propInfo = d.propInfo;
    if (typeof d.memo === "string") state.memo = d.memo.slice(0, 80);
    state.basic = stripHouseholds(state.basic);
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

  /* 물건 요약 — /api/property 응답(state.prop) 또는 물건분석 결과(state.report) */
  function normKey(v) {
    return String(v || "").replace(/\s+/g, "");
  }

  function propertyInfo() {
    var p = state.prop;
    var r = p && p.ok ? null : state.report; /* 공공데이터로 불러온 물건이 있으면 그게 우선 */
    var out = { caseNo: "", name: "", addr: "", price: "", objNo: 0, itemCount: 0, has: false };

    if (p && p.ok) {
      if (p.case) {
        out.caseNo = p.case.caseNo || "";
        out.objNo = Number(p.case.objNo) > 0 ? Number(p.case.objNo) : 0;
        out.itemCount = Number(p.case.itemCount) > 0 ? Number(p.case.itemCount) : 0;
        out.name = p.case.name || "";
        out.addr = (p.case.address && (p.case.address.lot || p.case.address.road)) || "";
        var ap = p.case.appraisal || {};
        var price = [];
        if (ap.value) price.push("감정가 " + withWon(ap.value));
        if (ap.minPrice) price.push("최저가 " + withWon(ap.minPrice));
        out.price = price.join(" / ");
      } else if (p.property) {
        out.name = p.property.name || "";
        out.addr = (p.property.address && (p.property.address.lot || p.property.address.road)) || "";
        if (!out.addr) out.addr = p.query || "";
      }
    } else if (r && (r.caseNo || r.name)) {
      out.caseNo = r.caseNo || "";
      out.objNo = Number(r.objNo) > 0 ? Number(r.objNo) : 0;
      out.itemCount = Number(r.itemCount) > 0 ? Number(r.itemCount) : 0;
      out.name = ((r.name || "") + (r.dong ? " " + r.dong : "")).trim();
      out.addr = String((r.address && (r.address.lot || r.address.road)) || "").trim();
      var rap = r.appraisal || {};
      var rprice = [];
      if (rap.value) rprice.push("감정가 " + withWon(rap.value));
      if (rap.minPrice) rprice.push("최저가 " + withWon(rap.minPrice));
      out.price = rprice.join(" / ");
    } else if (state.propSeed && state.propQuery) {
      /* 추천경매에서 채운 기본 물건 — 조회 전에도 실제 사건번호·단지명을 보여 준다 */
      out.caseNo = state.propSeed.caseNo || "";
      out.name = ((state.propSeed.name || "") + (state.propSeed.dong ? " " + state.propSeed.dong : "")).trim();
    }
    out.has = !!(out.caseNo || out.name || out.addr);
    if (!out.has && state.propInfo && state.propInfo.has) return state.propInfo;
    return out;
  }

  function propertyLines() {
    var p = propertyInfo();
    var hasInfo = !!(state.area || state.basic || state.trades3m || state.kb);
    if (!p.has && !hasInfo) return ["■ 대상 물건: 미지정"];

    var L = [];
    if (!state.useProp) {
      /* 물건 연동을 해제하면 물건 블록 전체를 서식에서 뺀다 */
      return ["■ 대상 물건: 미지정 (물건 연동 해제)"];
    }

    var name = p.name;
    var addr = p.addr;
    var samePlace = !!(
      name && addr &&
      (normKey(addr).indexOf(normKey(name)) >= 0 || normKey(name).indexOf(normKey(addr)) >= 0)
    );

    var head = "";
    var sub = "";
    if (p.caseNo) {
      /* 경매 물건 — 제목은 사건번호(·물건번호·단지명), 주소는 다음 줄 */
      var itemNote = p.itemCount > 1 && p.objNo ? " 물건 " + p.objNo + "/" + p.itemCount : "";
      head = "■ 대상 물건: " + p.caseNo + itemNote + (name && !samePlace ? " · " + name : "");
      sub = addr;
    } else if (samePlace) {
      /* 주소에 단지명이 이미 들어 있으면 한 줄로 */
      head = "■ 대상 물건: " + (addr.length >= name.length ? addr : name);
    } else {
      head = "■ 대상 물건: " + (name || addr);
      if (name && addr) sub = addr;
    }
    L.push(head);

    if (sub) L.push("   " + sub + (p.price ? " · " + p.price : ""));
    else if (p.price) L.push("   " + p.price);

    var area = oneLine(state.area);
    var basic = oneLine(state.basic);
    var t3 = oneLine(state.trades3m);
    var kb = oneLine(state.kb);

    if (area) L.push("■ 면적: " + area);
    if (basic) L.push("■ 기본 부동산 표시: " + basic);
    L.push("■ 최근 3개월 실거래: " + (t3 || "미확인"));
    L.push("■ KB시세: " + (kb || "미확인"));
    return L;
  }
  function formText() {
    var who = state.name ? " — " + state.name : "";
    var L = ["[대출상담 조건 문의" + who + "]"];
    L.push("");
    L.push("■ 신청인: " + (oneLine(state.name) || "미입력"));
    var birth = oneLine(state.birth);
    L.push("■ 생년월일: " + (birth ? birth + (ageText(birth) ? " (" + ageText(birth) + ")" : "") : "미입력"));
    L.push("■ 결혼 연차: " + (oneLine(state.marriage) || "미입력"));
    L.push("");
    L = L.concat(propertyLines());
    L.push("");
    L.push("■ 가구당 주택 보유수: " + homesLabel());
    MONEY.forEach(function (k) {
      L.push("■ " + LABEL[k] + ": " + moneyLabel(k));
    });
    var memo = String(state.memo || "").trim();
    if (memo) L.push("■ 메모: " + memo);
    L.push("");
    L.push("※ 위 금액은 신청인이 적어 준 값입니다. 실제 한도·금리는 확인이 필요합니다.");
    return L.join("\n");
  }

  function filledCount() {
    var n = 0;
    ["name", "birth", "marriage"].forEach(function (k) { if (oneLine(state[k])) n++; });
    if (state.homes !== "") n++;
    MONEY.forEach(function (k) { if (state.vals[k] != null) n++; });
    return n;
  }

  var TOTAL_FIELDS = 9;

  function isBlank() {
    return filledCount() === 0 && !String(state.memo || "").trim() &&
      !state.area && !state.basic && !state.propQuery;
  }

  /* ------------------------------------------------------------
     물건 요약 카드
     ------------------------------------------------------------ */
  function paintProp() {
    if (!el.prop) return;
    var p = state.prop;
    var report = propertyInfo();
    var tag = "물건 미지정";
    var body = "타경번호나 주소를 넣고 [공공데이터 불러오기]를 누르면 면적·실거래·KB시세가 채워집니다.";
    var linked = false;

    if (state.propState === "loading") {
      tag = "공공데이터 조회 중";
      body = "국토부 실거래·KB시세를 불러오고 있습니다. 잠시만 기다려 주세요.";
      linked = true;
    } else if (p && p.ok) {
      linked = true;
      var pItem = Number(p.case && p.case.itemCount) > 1
        ? (Number(p.case.objNo) || 1) + "/" + p.case.itemCount
        : "";
      tag = p.source === "case"
        ? "경매 물건" + (pItem ? " " + pItem : "") + " · 공공데이터 불러옴"
        : "주소로 · 공공데이터 불러옴";
      var head = p.case
        ? (p.case.caseNo || "") + (p.case.name ? " · " + p.case.name : "")
        : (p.property && p.property.name) || state.propQuery;
      var sub = [];
      if (p.display && p.display.basic) sub.push(stripHouseholds(p.display.basic));
      if (p.display && p.display.kb) sub.push("KB " + p.display.kb);
      body = head + (sub.length ? "\n" + sub.join("\n") : "");
    } else if (state.report && (state.report.caseNo || state.report.name)) {
      linked = true;
      var r = state.report;
      tag = "물건분석 연동됨" +
        (Number(r.itemCount) > 1 ? " · 물건 " + (Number(r.objNo) || 1) + "/" + r.itemCount : "");
      body = (r.caseNo || "") + (r.name ? " · " + r.name : "") +
        (r.address && (r.address.lot || r.address.road) ? "\n" + (r.address.lot || r.address.road) : "");
    } else if (state.propState === "fail") {
      tag = "불러오지 못했습니다";
      body = state.propNote || "타경번호·주소를 확인해 주세요.";
    } else if (state.propSeed && state.propQuery) {
      linked = true;
      tag = "추천경매 물건 · 조회 전";
      body = state.propSeed.caseNo +
        (state.propSeed.name ? " · " + state.propSeed.name + (state.propSeed.dong ? " " + state.propSeed.dong : "") : "") +
        (state.propSeed.court ? "\n" + state.propSeed.court : "") +
        "\n[공공데이터 불러오기]를 누르면 주소·감정가·KB시세로 채웁니다.";
    } else if (state.propInfo && state.propInfo.has) {
      linked = true;
      tag = "저장된 물건";
      body = (state.propInfo.caseNo ? state.propInfo.caseNo + " · " : "") +
        (state.propInfo.name || state.propInfo.addr || "") +
        (state.propInfo.addr && state.propInfo.addr !== state.propInfo.name ? "\n" + state.propInfo.addr : "");
    }

    el.prop.classList.toggle("is-linked", linked);
    el.prop.classList.toggle("is-off", !state.useProp && linked);
    if (el.propTag) el.propTag.textContent = tag;
    if (el.propBody) {
      el.propBody.innerHTML = body
        .split("\n")
        .map(function (line, i) { return i === 0 ? "<b>" + esc(line) + "</b>" : esc(line); })
        .join("<br>");
    }
    if (el.usePropWrap) el.usePropWrap.hidden = !linked;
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

    if (el.birthEcho) {
      var birth = oneLine(state.birth);
      var age = ageText(birth);
      el.birthEcho.textContent = age ? age + " · " + birth : "6자리만 넣어도 됩니다 (900115)";
      el.birthEcho.classList.toggle("is-filled", !!age);
    }

    if (el.areaEcho) {
      var note = (state.prop && state.prop.display && state.prop.display.areaNote) || state.areaNote || "";
      if (state.area) {
        el.areaEcho.textContent = note || "필요하면 직접 고쳐 주세요.";
        el.areaEcho.classList.add("is-filled");
      } else {
        el.areaEcho.textContent = "불러오면 전용·공급 면적이 자동으로 들어갑니다.";
        el.areaEcho.classList.remove("is-filled");
      }
    }
  }

  function paintPreview() {
    if (el.preview) el.preview.textContent = formText();
    if (el.progress) el.progress.textContent = filledCount() + "/" + TOTAL_FIELDS + " 입력";
  }

  function render() {
    paintProp();
    paintEchoes();
    paintPreview();
    paintAgent();
    growAll();
  }

  /* ------------------------------------------------------------
     입력 필드 동기화
     ------------------------------------------------------------ */
  function setText(key, value) {
    state[key] = value;
    if (el[key] && el[key].value !== value) el[key].value = value;
    autoGrow(el[key]);
  }

  function autoGrow(node) {
    if (!node || node.tagName !== "TEXTAREA") return;
    node.style.height = "auto";
    var h = node.scrollHeight;
    if (!h) {
      node.style.height = ""; /* 숨겨진 탭에서 재었을 때(0)는 CSS 기본 높이로 */
      return;
    }
    node.style.height = Math.min(h + 2, 240) + "px";
  }

  function growAll() {
    ["basic", "trades3m", "kb"].forEach(function (k) { autoGrow(el[k]); });
  }

  function bindText(key, max) {
    var node = el[key];
    if (!node) return;
    node.addEventListener("input", function () {
      state[key] = String(node.value || "").slice(0, max || 300);
      autoGrow(node);
      save();
      paintEchoes();
      paintPreview();
      paintAgent();
    });
  }

  /* ------------------------------------------------------------
     공공데이터 불러오기 — /api/property
     ------------------------------------------------------------ */
  function courtValue() {
    /* 추천경매에 있는 사건이면 그 물건의 법원을 쓴다 — 화면에 다른 법원이 골라져 있어도 엉뚱한 법원으로 조회하지 않게 */
    var listed = listedCourt(state.propQuery);
    if (listed) return listed;
    /* 물건분석 → 대출상담사 연결(?caseNo=…&court=…)로 넘어오면 법원도 함께 받는다 */
    if (urlCourt) return urlCourt;
    var sel = document.querySelector("#anCourt");
    var v = sel && sel.value ? String(sel.value).trim() : "";
    if (v) return v;
    var items = (window.ZLBU_AUCTIONS && window.ZLBU_AUCTIONS.items) || [];
    var q = String(state.propQuery || "");
    var digits = digitsOnly(q);
    if (!digits) return "";
    for (var i = 0; i < items.length; i++) {
      if (digitsOnly(items[i].caseNo) === digits) return items[i].court || "";
    }
    return "";
  }

  /* 추천경매 목록에 있는 사건의 법원 */
  function listedCourt(q) {
    var digits = digitsOnly(q);
    if (!digits || !/타\s*경/.test(String(q || ""))) return "";
    var items = (window.ZLBU_AUCTIONS && window.ZLBU_AUCTIONS.items) || [];
    for (var i = 0; i < items.length; i++) {
      if (digitsOnly(items[i].caseNo) === digits && items[i].court) return String(items[i].court);
    }
    return "";
  }

  /* ------------------------------------------------------------
     기본 물건 — 저장된 값이 없거나 옛 테스트 값이면
     추천경매(ZLBU_AUCTIONS)의 실제 물건으로 채운다
     ------------------------------------------------------------ */
  var STALE_RE = /원베일리/; /* 예전 테스트로 저장했던 값 */

  function isStaleTarget(v) {
    return STALE_RE.test(String(v || ""));
  }

  /* 테스트 값이 저장되어 있으면 물건 관련 상태에서만 지운다(이름·조건은 그대로) */
  function cleanStaleProperty() {
    var info = state.propInfo || null;
    var stale = isStaleTarget(state.propQuery) || isStaleTarget(state.basic) ||
      isStaleTarget(info && (info.addr || info.name || info.caseNo));
    if (!stale) return false;
    state.propQuery = "";
    state.propInfo = null;
    state.prop = null;
    state.report = null;
    state.propSeed = null;
    state.propItemNo = 0;
    state.propItemCount = 0;
    state.propCaseNo = "";
    state.propState = "idle";
    state.propNote = "";
    /* 그 테스트 물건으로 채워 둔 면적·기본 표시·실거래·KB 줄도 같이 지운다 */
    state.area = "";
    state.basic = "";
    state.trades3m = "";
    state.kb = "";
    state.areaNote = "";
    if (el.propQuery) el.propQuery.value = "";
    if (el.area) el.area.value = "";
    if (el.basic) el.basic.value = "";
    if (el.trades3m) el.trades3m.value = "";
    if (el.kb) el.kb.value = "";
    return true;
  }

  /* 추천경매 물건 하나를 기본값으로 — 비어 있을 때만, 실제로 조회되는 사건번호로 */
  function seedDefaultProperty() {
    if (state.propQuery || (state.propInfo && state.propInfo.has)) return false;
    var list = (window.ZLBU_AUCTIONS && window.ZLBU_AUCTIONS.items) || [];
    for (var i = 0; i < list.length; i++) {
      var it = list[i] || {};
      if (!it.caseNo || !it.court || !/타\s*경/.test(String(it.caseNo))) continue;
      state.propSeed = {
        caseNo: String(it.caseNo),
        court: String(it.court),
        name: String(it.name || ""),
        dong: String(it.dong || "")
      };
      state.propQuery = state.propSeed.caseNo;
      if (el.propQuery) el.propQuery.value = state.propQuery;
      return true;
    }
    return false;
  }

  /* "2024타경6934" · "2024타경6934-2" → "2024타경6934" (사건번호만) */
  function caseKey(raw) {
    var s = String(raw == null ? "" : raw).replace(/[０-９]/g, function (d) {
      return String.fromCharCode(d.charCodeAt(0) - 0xFEE0);
    });
    var m = s.match(/(\d{2,4})?타경(\d{1,8})/);
    if (!m) return "";
    var y = m[1] || "";
    if (y.length === 2) y = (parseInt(y, 10) > 50 ? "19" : "20") + y;
    return (y || "") + "타경" + String(Number(m[2]));
  }

  /* 이 사건·물건이 지금 서식에 실린 물건인지 — 물건번호를 쓸지 판단합니다 */
  function currentItemNo(q) {
    var qKey = caseKey(q);
    if (!qKey || !(state.propItemNo > 0)) return 0;
    if (!state.propCaseNo || caseKey(state.propCaseNo) !== qKey) return 0;
    return state.propItemNo;
  }

  function setPropMsg(text, isError) {
    if (!el.propMsg) return;
    el.propMsg.textContent = text;
    el.propMsg.classList.toggle("is-filled", !isError && !!text);
    el.propMsg.style.color = isError ? "#ffd9c6" : "";
  }

  function applyProperty(json) {
    var c = json.case || null;
    state.prop = json;
    state.report = null; /* 공공데이터로 새로 불러왔으니 예전 물건분석 결과는 버린다 */
    state.propSeed = null; /* 추천경매 기본값은 실제 조회값으로 바뀐다 */
    state.propState = "ok";
    state.propNote = "";
    /* 어느 사건의 몇 번 물건을 불러왔는지 같이 보관 — 다시 누를 때 그 물건으로 조회한다 */
    state.propCaseNo = (c && c.caseNo) || "";
    state.propItemNo = c && Number(c.objNo) > 0 ? Math.floor(Number(c.objNo)) : 0;
    state.propItemCount = c && Number(c.itemCount) > 0 ? Math.floor(Number(c.itemCount)) : 0;
    if (json.case && json.case.caseNo) setText("propQuery", json.case.caseNo);
    else setText("propQuery", json.query || state.propQuery);

    if (json.display) {
      if (json.display.area) setText("area", json.display.area);
      if (json.display.basic) setText("basic", stripHouseholds(json.display.basic));
      if (json.display.trades3m) setText("trades3m", json.display.trades3m);
      setText("kb", json.display.kb || (json.property && json.property.kbNote) || "");
      state.areaNote = json.display.areaNote || "";
    }
    state.propInfo = propertyInfo();
    state.useProp = true;
    if (el.useProp) el.useProp.checked = true;
    save();
    render();
  }

  function loadProperty() {
    var q = String(state.propQuery || "").trim();
    if (!q) {
      setPropMsg("타경번호나 주소를 먼저 넣어 주세요.", true);
      if (el.propQuery) el.propQuery.focus();
      return;
    }
    if (!API_BASE) {
      setPropMsg("공공데이터 서버 주소가 설정되지 않았습니다.", true);
      return;
    }

    var court = courtValue();
    /* 같은 사건을 조회할 때만 물건번호를 실어 보냅니다 — 새 사건번호를 적었으면 1번부터 */
    var itemNo = currentItemNo(q);
    var url = API_BASE + "/api/property?q=" + encodeURIComponent(q) + (court ? "&court=" + encodeURIComponent(court) : "") +
      (itemNo ? "&itemNo=" + itemNo : "");

    state.propState = "loading";
    setPropMsg("국토부 실거래·KB시세 조회 중… (5~10초 걸립니다)");
    if (el.propLoad) {
      el.propLoad.disabled = true;
      el.propLoad.textContent = "조회 중…";
    }
    paintProp();
    track("loan_property_load", { kind: /타\s*경/.test(q) || /^\d{4}\D*\d+$/.test(q) ? "case" : "address" });

    var ctrl = null;
    var timer = 0;
    var opts = { headers: { Accept: "application/json" }, cache: "no-store" };
    if (typeof AbortController === "function") {
      ctrl = new AbortController();
      opts.signal = ctrl.signal;
      timer = setTimeout(function () { try { ctrl.abort(); } catch (e) {} }, 45000);
    }

    fetch(url, opts)
      .then(function (res) {
        if (!res.ok) throw new Error("HTTP " + res.status);
        return res.json();
      })
      .then(function (json) {
        clearTimeout(timer);
        if (json && json.ok) {
          applyProperty(json);
          var warn = (json.meta && json.meta.warnings) || [];
          var itemTag = state.propItemCount > 1 && state.propItemNo
            ? "물건 " + state.propItemNo + "/" + state.propItemCount + " · "
            : "";
          if (json.property && !json.property.kb) {
            setPropMsg(itemTag + "불러왔습니다. KB시세는 " + (json.property.kbNote || "제공되지 않습니다") + " (직접 적을 수 있습니다)");
          } else {
            setPropMsg(itemTag + "불러왔습니다. 면적·기본 표시·3개월 실거래·KB시세를 채웠습니다 — 틀린 값은 고쳐 주세요.");
          }
          toast(state.propItemCount > 1
            ? "공공데이터로 물건 " + state.propItemNo + "/" + state.propItemCount + " 정보를 채웠습니다"
            : "공공데이터로 물건 정보를 채웠습니다");
          if (warn.length) track("loan_property_warn", { n: warn.length });
        } else {
          var code = (json && json.code) || "";
          var msg = (json && json.message) || "물건 정보를 찾지 못했습니다.";
          if (code === "COURT_REQUIRED") {
            msg = document.getElementById("anCourt")
              ? "타경번호는 법원을 함께 골라야 조회됩니다. 위 물건분석 탭에서 법원을 고르거나, 주소로 불러와 주세요."
              : "타경번호는 법원을 함께 골라야 조회됩니다. 물건분석에서 [대출상담사 연결]로 넘어오면 법원이 함께 들어오고, 처음 조회할 때는 주소로 불러와 주세요.";
          }
          if (code === "ITEM_NOT_FOUND") {
            /* 물건번호가 틀림 — 물건 선택지를 읽어 주고, 다시 1번부터 잡게 비운다 */
            state.propItemNo = 0;
            var list = (json.items || []).map(function (it) {
              return "물건 " + it.objNo + " " + (it.building || it.address || "");
            }).filter(Boolean).join(" / ");
            if (list) msg += " (" + list + ")";
            msg += " — 다른 물건은 사건번호 뒤에 -2 처럼 번호를 붙여 주세요.";
          }
          state.propState = "fail";
          state.propNote = msg;
          setPropMsg(msg, true);
          paintProp();
          toast(msg, false);
        }
      })
      .catch(function () {
        clearTimeout(timer);
        state.propState = "fail";
        state.propNote = "응답이 지연되고 있습니다. 잠시 뒤 다시 눌러 주세요.";
        setPropMsg(state.propNote, true);
        paintProp();
        toast("공공데이터 응답이 지연됩니다 — 잠시 뒤 다시 시도해 주세요", false);
      })
      .then(function () {
        if (el.propLoad) {
          el.propLoad.disabled = false;
          el.propLoad.textContent = "공공데이터 불러오기";
        }
      });
  }

  /* ------------------------------------------------------------
     물건분석(zlbu:analyze) 결과 반영
     ------------------------------------------------------------ */
  function applyReport(r) {
    if (!r) return;
    var known = !!(r.caseNo || r.name || (r.address && (r.address.lot || r.address.road)));
    if (!known) return;
    state.report = r;
    state.prop = null; /* 새로 분석한 사건이 현재 물건 */
    state.propSeed = null;
    state.propState = "ok";
    /* 물건분석에서 고른 물건번호를 서식에도 보관 — 공공데이터 불러오기가 이 물건을 조회한다 */
    state.propCaseNo = r.caseNo || "";
    state.propItemNo = Number(r.objNo) > 0 ? Math.floor(Number(r.objNo)) : 0;
    state.propItemCount = Number(r.itemCount) > 0 ? Math.floor(Number(r.itemCount)) : 0;
    if (r.caseNo) setText("propQuery", r.caseNo);

    var kb = r.kbPrice || null;

    var area = "";
    if (kb && kb.areaM2) {
      area = "전용 " + Number(kb.areaM2).toFixed(2) + "㎡ (" + pyeong(kb.areaM2) + "평)";
      if (kb.supplyM2) area += " · 공급 " + Number(kb.supplyM2).toFixed(2) + "㎡ (" + pyeong(kb.supplyM2) + "평)";
    } else if (r.address && r.address.area) {
      area = r.address.area;
    }
    if (area) setText("area", area);
    state.areaNote = "";

    var basic = [];
    var lot = String((r.address && (r.address.lot || r.address.road)) || "").trim();
    if (lot) basic.push(lot);
    var nm = String(r.name || "").trim();
    if (nm && lot.replace(/\s/g, "").indexOf(nm.replace(/\s/g, "")) === -1) {
      basic.push(nm + (r.dong ? " " + r.dong : ""));
    }
    if (kb && kb.buildYear) basic.push(kb.buildYear + "년 준공");
    /* 세대수는 추천경매 내부 선별 기준과 맞물리는 값이라 서식에는 넣지 않는다 */
    if (r.appraisal && r.appraisal.value) basic.push("감정가 " + withWon(r.appraisal.value));
    if (r.appraisal && r.appraisal.minPrice) basic.push("최저가 " + withWon(r.appraisal.minPrice));
    if (basic.length) setText("basic", basic.join(" · "));

    var t3 = r.trades3m;
    if (t3) {
      setText(
        "trades3m",
        t3.count
          ? t3.count + "건 · " + t3.min + " ~ " + t3.max + " (평균 " + t3.avg + ") · " + t3.from + "~" + t3.to
          : "최근 3개월(" + t3.from + "~" + t3.to + ") 국토부 실거래 없음"
      );
    }

    setText("kb", (kb && kb.text) || r.kbNote || "");
    state.propInfo = propertyInfo();
    save();
    render();
  }

  /* ------------------------------------------------------------
     담당 대출상담사 — 서버(/api/loan-agent)가 물건지 지역의 상담사 1명만 내려 준다.
     명단은 서버에만 있고, 브라우저에는 지금 고른 한 명만 남는다.
     '상담사 바꾸기'는 같은 지역 안에서 다음 순번으로 한 명씩 넘긴다.
     ------------------------------------------------------------ */
  var AGENT_API = (window.ZLBU_LOAN_API || "https://zlbu-auction-api.vercel.app") + "/api/loan-agent";
  var FALLBACK_REGION = "서울/수도권";

  var REGION_HINT = {
    "서울/수도권": "서울 · 경기(성남·부천·의정부·여주·이천·광주 제외)",
    "부천/인천": "인천 · 부천",
    "성남": "경기 성남",
    "의정부": "경기 의정부",
    "여주/이천/광주": "경기 여주·이천·광주",
    "대전": "대전",
    "충청도": "세종 · 충북 · 충남",
    "강원도(춘천)": "강원",
    "부산/경남": "부산 · 울산 · 경남",
    "경북": "대구 · 경북",
    "전라도": "광주 · 전북 · 전남"
  };

  /* 지역 판독 — 좁은 지역(시·군)을 먼저 보고, 마지막에 광역(서울·경기)을 본다 */
  var REGION_RULES = [
    { r: "부천/인천", re: /(인천|부천)/ },
    { r: "성남", re: /성남/ },
    { r: "의정부", re: /의정부/ },
    { r: "여주/이천/광주", re: /(여주|이천|경기[^\n]{0,14}광주)/ },
    { r: "대전", re: /대전/ },
    { r: "충청도", re: /(세종(?:특별자치시|시)|충청|충북|충남|청주|천안|아산|공주시|논산|보령|서산|당진|제천|충주|음성|진천|옥천|영동|괴산|단양|증평|홍성|예산|태안|금산|부여|서천|청양)/ },
    { r: "강원도(춘천)", re: /(강원|춘천|원주|강릉|속초|동해|태백|삼척|홍천|횡성|영월|평창|정선|철원|화천|양구|인제|양양)/ },
    { r: "경북", re: /((?:^|[\s(])대구(?:광역시)?|경북|포항|구미|안동|경주|김천|영주|영천|상주|문경|칠곡|성주|고령|군위|의성|청송|영양|영덕|봉화|울진|울릉|예천)/ },
    { r: "부산/경남", re: /(부산|울산|경남|창원|진주|통영|사천|김해|밀양|거제|양산|의령|함안|창녕|남해|하동|산청|함양|거창|합천)/ },
    { r: "전라도", re: /(광주|전라|전북|전남|전주|군산|익산|정읍|남원|김제|완주|진안|무주|장수|임실|순창|고창|부안|목포|여수|순천|나주|광양|담양|곡성|구례|고흥|보성|화순|장흥|강진|해남|영암|무안|함평|영광|장성|완도|진도|신안)/ },
    { r: "서울/수도권", re: /(서울|경기|수원|용인|고양|화성|평택|안산|안양|김포|광명|군포|오산|시흥|하남|파주|구리|남양주|양주|동두천|과천|포천|연천|가평|양평)/ }
  ];

  function findRegion(text) {
    var s = String(text || "").replace(/[\s,·ㆍ]+/g, " ").trim();
    if (!s) return null;
    for (var i = 0; i < REGION_RULES.length; i++) {
      var m = s.match(REGION_RULES[i].re);
      if (m) return { region: REGION_RULES[i].r, hit: m[0] };
    }
    return null;
  }

  /* 물건지 — 공공데이터/물건분석으로 채워진 주소를 먼저, 그다음 입력한 물건지 */
  function autoRegion() {
    var p = propertyInfo();
    var tries = [
      { t: state.propQuery, from: "입력한 물건지" },
      { t: p.addr, from: "물건지" },
      { t: state.basic, from: "기본 부동산 표시" }
    ];
    for (var i = 0; i < tries.length; i++) {
      if (!String(tries[i].t || "").trim()) continue;
      var f = findRegion(tries[i].t);
      if (f) return { region: f.region, hit: f.hit, from: tries[i].from };
    }
    return null;
  }

  /* 화면에 걸린 상담사 1명 — 서버 응답만 들고 있는다 */
  var agent = { region: "", total: 0, index: 0, one: null, loading: false, error: "", seq: 0 };

  function agentWhyText(auto) {
    var region = agent.region || FALLBACK_REGION;
    if (agent.error) return agent.error;
    if (agent.loading && !agent.one) return "담당 상담사를 불러오는 중…";
    var head = auto
      ? auto.from + " \u2018" + auto.hit + "\u2019 \u2192 " + region
      : "물건지(주소)를 넣으면 그 지역 담당으로 바뀝니다 \u2014 지금은 " + region;
    if (agent.total > 1) return head + " 담당 " + agent.total + "명 중 " + (agent.index + 1) + "번째";
    if (agent.total === 1) return head + " 담당 1명";
    return head;
  }

  function paintAgentCard() {
    if (!el.agentCard) return;
    var auto = autoRegion();
    var region = agent.region || (auto && auto.region) || FALLBACK_REGION;

    if (el.agentRegion) {
      var hint = REGION_HINT[region] || "";
      el.agentRegion.innerHTML = esc(region) +
        (hint ? '<span class="loan__agent-region-hint"> \u00b7 ' + esc(hint) + '</span>' : "");
    }
    if (el.agentWhy) el.agentWhy.textContent = agentWhyText(auto);

    var a = agent.one;
    if (a) {
      el.agentCard.innerHTML =
        '<div class="loan__agent-name">' + esc(a.name) +
          (agent.total > 1
            ? '<span class="loan__agent-badge">' + (agent.index === 0 ? "추천 1순위" : (agent.index + 1) + "번째") + '</span>'
            : '') +
          (a.note ? '<span class="loan__agent-note">' + esc(a.note) + '</span>' : '') +
        '</div>' +
        '<div class="loan__agent-row">' +
          '<a class="loan__agent-tel" href="tel:' + esc(a.phone) + '">' + esc(a.display) + '</a>' +
          '<button type="button" class="loan__agent-copy" data-copy-phone="' + esc(a.display) + '">번호 복사</button>' +
        '</div>';
    } else if (agent.error) {
      el.agentCard.innerHTML = '<p class="loan__agent-empty">' + esc(agent.error) +
        ' <button type="button" class="loan__agent-retry" data-agent-retry>다시 불러오기</button></p>';
    } else {
      el.agentCard.innerHTML = '<p class="loan__agent-empty">담당 상담사를 불러오는 중…</p>';
    }

    if (el.agentToggle) {
      var many = agent.total > 1;
      el.agentToggle.hidden = !many;
      el.agentToggle.style.display = many ? "" : "none";
      el.agentToggle.disabled = agent.loading;
      el.agentToggle.textContent = agent.loading ? "바꾸는 중…" : "상담사 바꾸기";
    }
  }

  function loadAgent(region, index) {
    var seq = ++agent.seq;
    agent.region = region;
    agent.loading = true;
    agent.error = "";
    agent.one = null;
    agent.total = 0;
    paintAgentCard();

    var url = AGENT_API + "?region=" + encodeURIComponent(region) + "&index=" + encodeURIComponent(index || 0);
    fetch(url, { cache: "no-store", headers: { Accept: "application/json" } })
      .then(function (res) {
        return res.json().catch(function () { return null; })
          .then(function (body) { return { ok: res.ok, body: body }; });
      })
      .then(function (r) {
        if (seq !== agent.seq) return;
        var j = r.body;
        if (!r.ok || !j || !j.ok) {
          agent.loading = false;
          agent.error = (j && j.message) || "담당 상담사를 불러오지 못했습니다.";
          paintAgentCard();
          return;
        }
        agent.loading = false;
        agent.total = Number(j.total) || 0;
        agent.index = Number(j.index) || 0;
        agent.region = j.region || region;
        agent.one = j.agent || null;
        paintAgentCard();
      })
      .catch(function () {
        if (seq !== agent.seq) return;
        agent.loading = false;
        agent.error = "네트워크 때문에 담당 상담사를 불러오지 못했습니다.";
        paintAgentCard();
      });
  }

  /* 물건지 지역이 바뀌면 그 지역 1순위를 다시 받아 온다 */
  function paintAgent() {
    if (!el.agentCard) return;
    var auto = autoRegion();
    var want = (auto && auto.region) || FALLBACK_REGION;
    if (want !== agent.region) loadAgent(want, 0);
    else paintAgentCard();
  }

  /* ------------------------------------------------------------
     문자 보내기 — sms:{전화번호}?body=... (iOS는 &body=)
     ------------------------------------------------------------ */
  function isIOS() {
    var ua = navigator.userAgent || "";
    return /iPad|iPhone|iPod/.test(ua) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  }

  function smsLink(phone, body) {
    var num = digitsOnly(phone);
    return "sms:" + num + (isIOS() ? "&body=" : "?body=") + encodeURIComponent(String(body || ""));
  }

  /* 문자 앱 열기 — 앵커 클릭이 iOS·Android 모두에서 가장 잘 열린다 */
  function openSms(href) {
    try {
      var a = document.createElement("a");
      a.href = href;
      a.setAttribute("aria-hidden", "true");
      a.style.position = "fixed";
      a.style.left = "-9999px";
      document.body.appendChild(a);
      a.click();
      setTimeout(function () { if (a.parentNode) a.parentNode.removeChild(a); }, 1500);
    } catch (e) {
      try { window.location.href = href; } catch (e2) {}
    }
  }

  /* ------------------------------------------------------------
     이벤트
     ------------------------------------------------------------ */
  bindText("name", 20);
  bindText("marriage", 20);
  bindText("area", 80);
  bindText("basic", 300);
  bindText("trades3m", 300);
  bindText("kb", 300);

  if (el.birth) {
    el.birth.addEventListener("input", function () {
      var v = String(el.birth.value || "").slice(0, 10);
      if (el.birth.value !== v) el.birth.value = v;
      state.birth = v;
      save();
      paintEchoes();
      paintPreview();
    });
    el.birth.addEventListener("blur", function () {
      var norm = normalizeBirth(el.birth.value);
      if (norm && norm !== el.birth.value) {
        el.birth.value = norm;
        state.birth = norm;
        save();
        paintEchoes();
        paintPreview();
      }
    });
  }

  if (el.propQuery) {
    el.propQuery.addEventListener("input", function () {
      var typed = String(el.propQuery.value || "");
      /* 직접 고쳐 적었으면 다른 물건을 찾는 것 — 엉뚱한 물건번호를 따라가지 않게 비운다 */
      if (typed !== state.propQuery) {
        state.propItemNo = 0;
        state.propItemCount = 0;
        state.propCaseNo = "";
        state.propSeed = null;
      }
      state.propQuery = typed.slice(0, 120);
      save();
      paintPreview();
      paintAgent();
    });
    el.propQuery.addEventListener("keydown", function (ev) {
      if (ev.key === "Enter") {
        ev.preventDefault();
        loadProperty();
      }
    });
  }

  if (el.propLoad) el.propLoad.addEventListener("click", loadProperty);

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

  function readyToSend() {
    if (isBlank()) {
      toast("이름이나 조건을 입력하면 서식이 완성됩니다.", false);
      if (el.name) el.name.focus();
      return false;
    }
    return true;
  }

  /* 메인 — 담당 상담사에게 문자로 보내기 (sms:) */
  if (el.sms) {
    el.sms.addEventListener("click", function () {
      if (!readyToSend()) return;
      var a = agent.one;
      if (!a) {
        toast(agent.loading
          ? "담당 상담사를 불러오는 중입니다. 잠시 뒤 다시 눌러 주세요."
          : "담당 상담사를 불러와야 보낼 수 있습니다. [다시 불러오기]를 눌러 주세요.", false);
        return;
      }
      var text = formText();
      copyText(text); /* 문자 앱이 안 열릴 때 바로 붙여넣을 수 있게 복사해 둔다 */
      track("loan_sms", { region: agent.region, order: agent.index + 1 });
      openSms(smsLink(a.phone, text));
      toast(a.name + " 상담사(" + a.display + ")에게 문자를 엽니다. 앱이 안 열리면 [문자 내용 복사]를 눌러 주세요.");
    });
  }

  /* 보조 — 공유 (복사 후 공유 시트: 카카오톡 등) */
  if (el.share) {
    el.share.addEventListener("click", function () {
      if (!readyToSend()) return;
      var text = formText();
      var title = state.name ? "대출상담 조건 문의 — " + state.name : "대출상담 조건 문의";
      if (navigator.share) {
        copyText(text); /* 공유를 취소해도 붙여넣을 수 있게 함께 복사 */
        navigator.share({ title: title, text: text }).then(function () {
          track("loan_share", { method: "sheet" });
        }, function (err) {
          if (err && err.name === "AbortError") return;
          toast("공유 창을 열지 못했습니다. 내용은 복사해 뒀습니다 — 카카오톡에 붙여넣어 주세요.");
        });
        return;
      }
      copyText(text).then(function (ok) {
        toast(ok
          ? "자료를 복사했습니다. 카카오톡 대화창에 붙여넣어 주세요."
          : "복사가 막혔어요. 미리보기를 길게 눌러 복사해 주세요.", ok);
        track("loan_share", { method: "copy", ok: !!ok });
      });
    });
  }

  /* 상담사 — 바꾸기(같은 지역 다음 순번) · 번호 복사 · 다시 불러오기 */
  if (el.agentToggle) {
    el.agentToggle.addEventListener("click", function () {
      if (agent.loading || agent.total < 2) return;
      var next = (agent.index + 1) % agent.total;
      track("loan_agent_next", { region: agent.region, index: next });
      loadAgent(agent.region, next);
    });
  }

  if (el.agentCard) {
    el.agentCard.addEventListener("click", function (ev) {
      var t = ev.target;
      while (t && t !== el.agentCard && !(t.getAttribute && (t.getAttribute("data-copy-phone") || t.hasAttribute("data-agent-retry")))) t = t.parentNode;
      if (!t || t === el.agentCard) return;
      if (t.hasAttribute && t.hasAttribute("data-agent-retry")) {
        loadAgent(agent.region || FALLBACK_REGION, agent.index);
        return;
      }
      var v = t.getAttribute("data-copy-phone") || "";
      copyText(v).then(function (ok) {
        toast(ok ? "상담사 번호 " + v + "를 복사했습니다." : "번호 복사가 막혔어요.", ok);
      });
    });
  }

  if (el.copy) {
    el.copy.addEventListener("click", function () {
      if (isBlank()) {
        toast("이름이나 조건을 입력하면 서식이 완성됩니다.", false);
        if (el.name) el.name.focus();
        return;
      }
      copyText(formText()).then(function (ok) {
        if (ok) {
          toast("문자로 보낼 내용을 복사했습니다");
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
      try { ok = window.confirm("입력한 신청인·물건·조건을 모두 지울까요?"); } catch (e) { ok = true; }
      if (!ok) return;

      ["name", "birth", "marriage", "area", "basic", "trades3m", "kb", "propQuery"].forEach(function (k) {
        state[k] = "";
        if (el[k]) el[k].value = "";
      });
      state.homes = "";
      state.memo = "";
      state.prop = null;
      state.report = null;
      state.propInfo = null;
      state.propItemNo = 0;
      state.propItemCount = 0;
      state.propCaseNo = "";
      state.propSeed = null;
      state.areaNote = "";
      state.propState = "idle";
      agent.seq++;
      agent.region = "";
      agent.one = null;
      agent.total = 0;
      agent.error = "";
      MONEY.forEach(function (k) { state.vals[k] = null; });
      if (el.homes) el.homes.value = "";
      if (el.memo) el.memo.value = "";
      MONEY.forEach(function (k) { if (inputs[k]) inputs[k].value = ""; });
      urlCourt = "";
      setPropMsg("물건분석에서 분석한 물건이 있으면 자동으로 들어옵니다. 타경번호나 주소를 넣고 [공공데이터 불러오기]를 눌러도 됩니다.");
      try { localStorage.removeItem(STORE_KEY); } catch (e) {}
      render();
      toast("입력값을 지웠습니다");
      track("loan_reset", {});
    });
  }

  /* 물건분석 결과 — analyze.js 가 paint() 마다 보냅니다 */
  document.addEventListener("zlbu:analyze", function (ev) {
    var d = (ev && ev.detail) || {};
    if (d.loading) return;
    var r = d.report || null;
    if (!r || d.unknown) return;
    applyReport(r);
  });

  /* ------------------------------------------------------------
     주소창 인자 — 물건분석에서 [대출상담사 연결]로 이어질 때
     loan.html?caseNo=2025타경6271&court=서울동부지법&itemNo=2
     · 같은 물건을 이미 채워 두었으면 다시 조회하지 않는다
     ------------------------------------------------------------ */
  function urlParam(name) {
    try {
      var s = new URLSearchParams(window.location.search);
      return s.get(name) || "";
    } catch (e) {
      return "";
    }
  }

  function applyUrlParams() {
    var q = String(urlParam("caseNo") || urlParam("case") || "").trim();
    var court = String(urlParam("court") || "").trim();
    var addr = String(urlParam("addr") || urlParam("address") || "").trim();
    var nItem = parseInt(urlParam("itemNo"), 10);
    var itemNo = nItem > 0 ? Math.floor(nItem) : 0;

    if (court) urlCourt = court;
    if (!q && !addr) return false;

    var same = false;
    if (q) {
      var key = caseKey(q) || q;
      same = !!state.propQuery && caseKey(state.propQuery) === key &&
        (!itemNo || state.propItemNo === itemNo) &&
        !!(state.propInfo && state.propInfo.has) && !!(state.area || state.basic);
      if (!same) {
        state.propQuery = q;
        state.propCaseNo = q;
        state.propItemNo = itemNo;
        state.propItemCount = 0;
        state.propSeed = null;
        state.prop = null;
        state.report = null;
        state.propState = "idle";
      }
    } else {
      same = state.propQuery === addr && !!(state.propInfo && state.propInfo.has) &&
        !!(state.area || state.basic);
      if (!same) {
        state.propQuery = addr;
        state.propCaseNo = "";
        state.propItemNo = 0;
        state.propItemCount = 0;
        state.propSeed = null;
        state.prop = null;
        state.report = null;
        state.propState = "idle";
      }
    }
    if (el.propQuery) el.propQuery.value = state.propQuery;
    if (same) return false; /* 이미 채워 둔 물건 — 그대로 보여 주고 조회는 하지 않는다 */
    save();
    return true;
  }

  /* ------------------------------------------------------------
     시작
     ------------------------------------------------------------ */
  load();
  cleanStaleProperty();
  var urlLoad = applyUrlParams(); /* 물건분석에서 넘어온 물건은 바로 채운다 */

  if (el.name) el.name.value = state.name;
  if (el.birth) el.birth.value = state.birth;
  if (el.marriage) el.marriage.value = state.marriage;
  if (el.area) el.area.value = state.area;
  if (el.basic) el.basic.value = state.basic;
  if (el.trades3m) el.trades3m.value = state.trades3m;
  if (el.kb) el.kb.value = state.kb;
  if (el.propQuery) el.propQuery.value = state.propQuery;
  if (el.homes) el.homes.value = state.homes;
  if (el.memo) el.memo.value = state.memo;
  MONEY.forEach(function (k) {
    if (inputs[k]) inputs[k].value = moneyInput(state.vals[k]);
  });
  if (el.useProp) el.useProp.checked = state.useProp;

  ["basic", "trades3m", "kb"].forEach(function (k) { autoGrow(el[k]); });
  render();

  /* 기본 물건: 저장된 값이 없거나 옛 테스트 값이었으면 추천경매의 실제 물건으로 채운다.
     (auctions.js 가 loan.js 뒤에 실려서 목록이 준비된 뒤에 한 번 시도합니다) */
  var seeded = false;
  function trySeed() {
    if (seeded) return;
    if (!seedDefaultProperty()) return;
    seeded = true;
    save();
    render();
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", trySeed);
  else trySeed();
  window.addEventListener("load", trySeed);

  if (urlLoad) setTimeout(loadProperty, 80);

  /* 숨겨진 탭에서 로딩되면 높이를 못 재므로 탭이 보일 때·창 크기가 바뀔 때 다시 맞춤다 */
  var anView = document.getElementById("view-analyze");
  if (anView && typeof MutationObserver === "function") {
    new MutationObserver(function () {
      if (!anView.hidden) growAll();
    }).observe(anView, { attributes: true, attributeFilter: ["hidden"] });
  }
  window.addEventListener("resize", growAll);
  setTimeout(growAll, 300);

  /* 앱 곳곳에서 확인할 수 있게 */
  window.ZLBU_LOAN = {
    getText: function () { return formText(); },
    getState: function () { return state; },
    getProperty: function () { return propertyInfo(); },
    load: loadProperty,
    getAgent: function () {
      return {
        region: agent.region,
        name: agent.one ? agent.one.name : "",
        phone: agent.one ? agent.one.phone : "",
        order: agent.total ? agent.index + 1 : 0,
        pool: agent.total,
        loading: agent.loading,
        error: agent.error,
        why: el.agentWhy ? el.agentWhy.textContent : ""
      };
    },
    smsHref: function () {
      return agent.one ? smsLink(agent.one.phone, formText()) : "";
    }
  };
})();
