/* ============================================================
   즐부 허브 — 최종 검산도표 (물건검색 챌린지)
   ------------------------------------------------------------
   원본: (도구)15일 · 20일 챌린지 결과 분석 검산도표(2512).xlsx
     · 낙찰예상가 백분율 = 낙찰예상가 ÷ 감정가
     · 실제 낙찰가 백분율 = 실제 낙찰가 ÷ 감정가
     · 차이 금액 = 실제 낙찰가 − 낙찰예상가
     · 낙찰(1등) 예상가 오차 = ABS((실제 − 예상) ÷ 실제)
     · 결과 = IF(예상/실제 중 빈칸, "", 기타사항 텍스트, IF(예상 >= 실제, "낙찰", "패찰"))
     · 도표 1 챌린지 결과(도넛) = 낙찰 / 패찰 / 유찰·취소·변경 / 개찰전 건수
     · 도표 2 낙찰가율 차이 분석(파이) = 5% 이내 / 5%초과~10% / 10% 초과 / 기타(오차 미계산)
   1) 입력은 회차마다 타경번호 · 낙찰예상가 · 메모 세 칸만 보이게 두고,
      감정가·최저가·실제 낙찰가·입찰 인원·기타사항은 [세부값 직접 수정] 안에 둡니다.
   2) 타경번호 [자동채움] → /api/analyze (대법원 경매정보) 로 주소·감정가·최저가·진행상태.
      만원 단위로 바꿔 넣고, 채운 값은 사용자가 언제든 고칠 수 있습니다.
   3) [전체 추적 새로고침] / 카드 [다시 확인] → /api/analyze?kind=track (국토부 매매·전월세)
      낙찰(매각)일 이후 같은 단지·평형·층 계약을 다시 받아 옵니다.
   4) localStorage 저장 · 15건 ↔ 20건 전환 · 도표 2개 실시간 · 그래프 저장 PNG · 전체회차 저장 PNG · 공유하기 통합 PNG.
   ============================================================ */
(function () {
  "use strict";

  var API = String(window.ZLBU_ANALYZE_API || "https://zlbu-auction-api.vercel.app").replace(/\/+$/, "");
  var KEY = "zlbu_check_sheet_v1";
  var HIST_KEY = "zlbu_check_sheet_history_v1";
  var HIST_TOMB = "zlbu_check_sheet_hist_tomb_v1";
  var MAX_ROUNDS = 20;
  var BASE_ROUNDS = 15;
  var STALE_MS = 1000 * 60 * 60 * 6; /* 6시간 지나면 페이지를 열 때 추적을 다시 받아 옵니다 */
  var API_TIMEOUT = 35000;

  var EXTRAS = ["없음", "유찰", "변경", "취소", "개찰전"];

  var COLORS = {
    nak: "#6fce9e",
    pae: "#ff7a3c",
    etc: "#9aa9bf",
    before: "#d9b25f",
    o1: "#6fce9e",
    o2: "#d9b25f",
    o3: "#ff7a3c",
    o4: "#46566e"
  };

  var COURT_GROUPS = [
    { group: "서울", list: ["서울중앙지법", "서울동부지법", "서울서부지법", "서울남부지법", "서울북부지법"] },
    { group: "수도권", list: ["인천지법", "인천지법 부천지원", "수원지법", "수원지법 성남지원", "수원지법 안산지원", "수원지법 안양지원", "수원지법 여주지원", "수원지법 평택지원", "의정부지법", "의정부지법 고양지원", "의정부지법 남양주지원"] },
    { group: "강원", list: ["춘천지법", "춘천지법 강릉지원", "춘천지법 원주지원", "춘천지법 속초지원", "춘천지법 영월지원"] },
    { group: "충북", list: ["청주지법", "청주지법 충주지원", "청주지법 제천지원", "청주지법 영동지원"] },
    { group: "대전·충남", list: ["대전지법", "대전지법 논산지원", "대전지법 서산지원", "대전지법 천안지원", "대전지법 홍성지원"] },
    { group: "광주·전남", list: ["광주지법", "광주지법 목포지원", "광주지법 장흥지원", "광주지법 순천지원", "광주지법 해남지원"] },
    { group: "전북", list: ["전주지법", "전주지법 군산지원", "전주지법 정읍지원", "전주지법 남원지원"] },
    { group: "대구·경북", list: ["대구지법", "대구지법 서부지원", "대구지법 안동지원", "대구지법 경주지원", "대구지법 포항지원", "대구지법 김천지원", "대구지법 상주지원", "대구지법 영덕지원"] },
    { group: "부산·울산·경남", list: ["부산지법", "부산지법 동부지원", "부산지법 서부지원", "울산지법", "창원지법", "창원지법 마산지원", "창원지법 진주지원", "창원지법 통영지원", "창원지법 밀양지원", "창원지법 거창지원"] },
    { group: "제주", list: ["제주지법", "제주지법 서귀포시지원"] }
  ];

  /* ------------------------------------------------------------
     작은 도구들
     ------------------------------------------------------------ */
  function $(id) { return document.getElementById(id); }
  function esc(v) {
    return String(v == null ? "" : v).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }
  function num(v) {
    var s = String(v == null ? "" : v).replace(/[^0-9.]/g, "");
    if (!s) return 0;
    var n = Number(s);
    return Number.isFinite(n) ? n : 0;
  }
  /* 금액 입력을 만원 단위로 통일 — "128,999,900원"·"1억 2,900만"·원 단위 큰 숫자 모두 만원으로 환산 */
  function priceManwon(v, refAp) {
    var raw = String(v == null ? "" : v).trim();
    if (!raw) return 0;
    var s = raw.replace(/[\s,]/g, "");
    if (/억|만/.test(s)) {
      var total = 0;
      var mEok = s.match(/([0-9]+(?:\.[0-9]+)?)억/);
      if (mEok) {
        total += Number(mEok[1]) * 10000;
        s = s.slice(mEok.index + mEok[0].length);
      }
      var mMan = s.match(/([0-9]+(?:\.[0-9]+)?)만(?:원)?/);
      if (mMan) {
        total += Number(mMan[1]);
        s = s.slice(mMan.index + mMan[0].length);
      }
      var tail = num(s);
      if (tail > 0) {
        if (mMan || /원/.test(s)) total += tail / 10000;
        else total += tail;
      }
      return Number.isFinite(total) ? total : 0;
    }
    var n = num(s);
    if (!n) return 0;
    if (/원/.test(s)) return n / 10000;
    if (n >= 10000000 || (refAp > 0 && n >= 1000000 && n / refAp > 20)) return n / 10000;
    return n;
  }
  function round1(n) { return Math.round(n * 10) / 10; }
  function manwonText(n) {
    var v = Math.round(Number(n));
    if (!Number.isFinite(v) || v === 0) return "0만";
    var sign = v < 0 ? "-" : "";
    v = Math.abs(v);
    var eok = Math.floor(v / 10000);
    var man = v % 10000;
    if (eok > 0 && man > 0) return sign + eok + "억 " + man.toLocaleString("ko-KR") + "만";
    if (eok > 0) return sign + eok + "억";
    return sign + man.toLocaleString("ko-KR") + "만";
  }
  function signed(n) {
    var v = Math.round(Number(n));
    return (v > 0 ? "+" : v < 0 ? "-" : "") + manwonText(Math.abs(v));
  }
  function pctText(r) { return (r * 100).toFixed(1) + "%"; }
  function ym(dateStr) {
    var m = String(dateStr || "").match(/^(\d{4})-(\d{2})/);
    return m ? m[1] + "." + m[2] : "";
  }
  function todayISO() {
    var d = new Date(Date.now() + 9 * 3600 * 1000);
    return d.toISOString().slice(0, 10);
  }
  function monthLabel() {
    var d = new Date(Date.now() + 9 * 3600 * 1000);
    var y = d.getUTCFullYear();
    var m = d.getUTCMonth() + 1;
    var round = (y - 2024) * 12 + m - 6 + 1;
    return String(y).slice(2) + "년 " + m + "월 " + round + "회";
  }
  function clockText(at) {
    var t = at ? new Date(at) : new Date();
    var d = new Date(t.getTime() + 9 * 3600 * 1000);
    var h = String(d.getUTCHours()).padStart(2, "0");
    var mi = String(d.getUTCMinutes()).padStart(2, "0");
    return h + ":" + mi;
  }
  function track(msg, params) {
    try { if (typeof window.gtag === "function") window.gtag("event", msg, params || {}); } catch (e) {}
  }

  var statusTimer = 0;
  function say(msg, ms) {
    var el = $("csStatus");
    if (!el) return;
    el.textContent = msg;
    el.classList.add("is-on");
    clearTimeout(statusTimer);
    statusTimer = setTimeout(function () { el.classList.remove("is-on"); }, ms || 2600);
  }

  /* ------------------------------------------------------------
     상태 · 저장
     ------------------------------------------------------------ */
  function blankRound() {
    return {
      caseNo: "", itemNo: "", expected: "", memo: "",
      address: "", appraisal: "", minBid: "", actual: "", bidders: "",
      extra: "", autoExtra: false, court: "", saleDate: "",
      analyzedCaseNo: "", analyzedItemNo: 0,
      altCourts: null, altPick: 0,
      track: null, trackAt: 0
    };
  }

  var state = {
    nick: "", label: monthLabel(), count: BASE_ROUNDS,
    rounds: [], savedAt: 0
  };

  function loadState() {
    var raw = null;
    try { raw = localStorage.getItem(KEY); } catch (e) {}
    var d = null;
    try { d = raw ? JSON.parse(raw) : null; } catch (e) { d = null; }
    if (d && typeof d === "object") {
      if (typeof d.nick === "string") state.nick = d.nick;
      if (typeof d.label === "string" && d.label) state.label = d.label;
      if (Number(d.count) === MAX_ROUNDS) state.count = MAX_ROUNDS;
      if (Array.isArray(d.rounds)) {
        for (var i = 0; i < Math.min(d.rounds.length, MAX_ROUNDS); i++) {
          var r = d.rounds[i] || {};
          var base = blankRound();
          Object.keys(base).forEach(function (k) {
            if (r[k] !== undefined && r[k] !== null) base[k] = r[k];
          });
          state.rounds[i] = base;
        }
      }
      if (Number(d.savedAt)) state.savedAt = Number(d.savedAt);
    }
    for (var j = state.rounds.length; j < MAX_ROUNDS; j++) state.rounds[j] = blankRound();
  }

  var saveTimer = 0;
  function save(now) {
    state.savedAt = Date.now();
    clearTimeout(saveTimer);
    var run = function () {
      try {
        localStorage.setItem(KEY, JSON.stringify({
          v: 1, nick: state.nick, label: state.label,
          count: state.count, rounds: state.rounds, savedAt: state.savedAt
        }));
        var el = $("saveState");
        if (el) { el.textContent = "저장됨 · " + clockText(); el.classList.add("is-on"); }
      } catch (e) {
        var el2 = $("saveState");
        if (el2) { el2.textContent = "저장 공간이 부족합니다"; el2.classList.remove("is-on"); }
      }
    };
    if (now) run(); else saveTimer = setTimeout(run, 250);
  }

  /* ------------------------------------------------------------
     계산 — 엑셀 수식 그대로
     ------------------------------------------------------------ */
  function calc(r) {
    var ap = priceManwon(r.appraisal), ex = priceManwon(r.expected, ap), ac = priceManwon(r.actual, ap);
    var hasAp = ap > 0, hasEx = ex > 0, hasAc = ac > 0;
    var statusRound = !!(r.extra && r.extra !== "없음");
    var result = "";
    if (statusRound) result = r.extra;
    else if (hasEx && hasAc) result = ex >= ac ? "낙찰" : "패찰";
    /* 유찰·취소·개찰전에는 실제 낙찰가가 없다 — 엑셀처럼 차이·오차를 내지 않는다 */
    var hasPrice = hasEx && hasAc && !statusRound;
    var diff = hasPrice ? ac - ex : null;
    var err = hasPrice && ac !== 0 ? Math.abs((ac - ex) / ac) : null;
    return {
      ap: hasAp ? ap : null,
      ex: hasEx ? ex : null,
      ac: hasAc ? ac : null,
      expectedRate: hasAp && hasEx ? ex / ap : null,
      actualRate: hasAp && hasAc ? ac / ap : null,
      diff: diff,
      err: err,
      result: result
    };
  }

  function summarize() {
    var s = { nak: 0, pae: 0, etc: 0, before: 0, b1: 0, b2: 0, b3: 0, other: 0, errSum: 0, errN: 0, filled: 0 };
    for (var i = 0; i < state.count; i++) {
      var r = state.rounds[i];
      if (!r) continue;
      var c = calc(r);
      if (r.caseNo || r.expected || r.actual) s.filled += 1;
      if (c.result === "낙찰") s.nak += 1;
      else if (c.result === "패찰") s.pae += 1;
      else if (c.result === "유찰" || c.result === "취소" || c.result === "변경") s.etc += 1;
      else if (c.result === "개찰전") s.before += 1;
      if (c.err != null) {
        if (c.err <= 0.05) s.b1 += 1;
        else if (c.err <= 0.1) s.b2 += 1;
        else s.b3 += 1;
        s.errSum += c.err;
        s.errN += 1;
      }
    }
    s.other = Math.max(0, state.count - (s.b1 + s.b2 + s.b3));
    s.avg = s.errN ? s.errSum / s.errN : null;
    return s;
  }

  function resultBadgeClass(result) {
    if (result === "낙찰") return "is-nak";
    if (result === "패찰") return "is-pae";
    if (result === "개찰전") return "is-before";
    if (result) return "is-etc";
    return "";
  }

  /* ------------------------------------------------------------
     회차 카드
     ------------------------------------------------------------ */
  function cardHtml(i) {
    var r = state.rounds[i];
    var id = "cs-r" + i;
    return '' +
      '<article class="cs-round" data-i="' + i + '" aria-labelledby="' + id + '-no">' +
      '  <header class="cs-round__head">' +
      '    <span class="cs-round__no" id="' + id + '-no">' + (i + 1) + '회차</span>' +
      '    <span class="cs-round__item" data-item hidden></span>' +
      '    <span class="cs-badge" data-badge>미입력</span>' +
      '  </header>' +
      '  <div class="cs-row cs-row--case">' +
      '    <label class="cs-field" for="' + id + '-case">' +
      '      <span>타경번호</span>' +
      '      <input class="cs-input" id="' + id + '-case" data-f="caseNo" type="text" inputmode="text" autocomplete="off" enterkeyhint="go" placeholder="예: 2026타경219-2">' +
      '    </label>' +
      '    <label class="cs-field cs-field--item" for="' + id + '-item">' +
      '      <span>물건</span>' +
      '      <input class="cs-input" id="' + id + '-item" data-f="itemNo" type="text" inputmode="numeric" maxlength="2" autocomplete="off" aria-label="물건번호" placeholder="1">' +
      '    </label>' +
      '    <button class="cs-fill" type="button" data-act="fill">자동채움</button>' +
      '  </div>' +
      '  <div class="cs-row cs-row--3">' +
      '    <label class="cs-field" for="' + id + '-exp">' +
      '      <span>낙찰예상가 <em>만원</em></span>' +
      '      <input class="cs-input" id="' + id + '-exp" data-f="expected" type="text" inputmode="numeric" autocomplete="off" placeholder="예: 930">' +
      '    </label>' +
      '    <label class="cs-field" for="' + id + '-memo">' +
      '      <span>메모 <em>선택</em></span>' +
      '      <input class="cs-input" id="' + id + '-memo" data-f="memo" type="text" maxlength="120" autocomplete="off" placeholder="물건 추적 메모">' +
      '    </label>' +
      '  </div>' +
      '  <ul class="cs-vals" data-vals></ul>' +
      '  <p class="cs-msg" data-msg hidden></p>' +
      '  <div class="cs-track" data-track></div>' +
      '  <div class="cs-altbox" data-alt hidden></div>' +
      '  <details class="cs-more">' +
      '    <summary>세부값 직접 수정</summary>' +
      '    <div class="cs-more__body">' +
      '      <label class="cs-field" for="' + id + '-addr">' +
      '        <span>주소</span>' +
      '        <input class="cs-input" id="' + id + '-addr" data-f="address" type="text" autocomplete="off" placeholder="자동채움 또는 직접 입력">' +
      '      </label>' +
      '      <label class="cs-field" for="' + id + '-court">' +
      '        <span>법원 <em>이 사건을 다른 법원에서 찾을 때만</em></span>' +
      '        <select class="cs-select" id="' + id + '-court" data-court></select>' +
      '      </label>' +
      '      <div class="cs-row cs-row--3">' +
      '        <label class="cs-field" for="' + id + '-ap">' +
      '          <span>감정가 <em>만원</em></span>' +
      '          <input class="cs-input" id="' + id + '-ap" data-f="appraisal" type="text" inputmode="numeric" autocomplete="off" placeholder="예: 1000">' +
      '        </label>' +
      '        <label class="cs-field" for="' + id + '-min">' +
      '          <span>최저가 <em>만원</em></span>' +
      '          <input class="cs-input" id="' + id + '-min" data-f="minBid" type="text" inputmode="numeric" autocomplete="off" placeholder="예: 800">' +
      '        </label>' +
      '      </div>' +
      '      <div class="cs-row cs-row--3">' +
      '        <label class="cs-field" for="' + id + '-act">' +
      '          <span>실제 낙찰가 <em>만원</em></span>' +
      '          <input class="cs-input" id="' + id + '-act" data-f="actual" type="text" inputmode="numeric" autocomplete="off" placeholder="기타일 때 비움">' +
      '        </label>' +
      '        <label class="cs-field" for="' + id + '-bid">' +
      '          <span>입찰 인원 <em>숫자만</em></span>' +
      '          <input class="cs-input" id="' + id + '-bid" data-f="bidders" type="text" inputmode="numeric" autocomplete="off" placeholder="예: 12">' +
      '        </label>' +
      '      </div>' +
      '      <div class="cs-field">' +
      '        <span>기타사항 <em>유찰·취소·개찰 전은 여기서 고르고 낙찰가는 비웁니다</em></span>' +
      '        <div class="cs-chips" data-chips>' + EXTRAS.map(function (v) {
        return '<button class="cs-chip" type="button" data-extra="' + v + '">' + v + '</button>';
      }).join("") + '</div>' +
      '      </div>' +
      '    </div>' +
      '  </details>' +
      '</article>';
  }

  function renderCards() {
    var box = $("rounds");
    if (!box) return;
    var html = "";
    for (var i = 0; i < state.count; i++) html += cardHtml(i);
    box.innerHTML = html;
    /* 카드마다 법원 셀렉트를 채우고, 저장값을 다시 앉힌다 (새로고침·20건 전환 뒤) */
    for (var k = 0; k < state.count; k++) {
      var sel = box.querySelector('.cs-round[data-i="' + k + '"] [data-court]');
      if (sel) { sel.innerHTML = courtOptionsHtml("자동 검색 (전체)"); setCourtValue(sel, state.rounds[k].court); }
    }
    for (var j = 0; j < state.count; j++) syncInputs(j);
    updateCountLabels();
  }

  function cardEl(i) {
    return document.querySelector('.cs-round[data-i="' + i + '"]');
  }

  function setInput(el, value) {
    if (!el) return;
    if (document.activeElement === el) return; /* 입력 중인 칸은 건드리지 않는다 */
    el.value = value == null ? "" : String(value);
  }

  /* 카드 머리의 '물건 N' 꼬리표 — 2번 이상일 때만 */
  function paintItemBadge(el, r) {
    if (!el) return;
    var tag = el.querySelector("[data-item]");
    if (!tag) return;
    var n = itemNoOf(r);
    if (n > 1) { tag.hidden = false; tag.textContent = "물건 " + n; }
    else { tag.hidden = true; tag.textContent = ""; }
  }

  /* 저장값 → 입력칸 (자동채움·불러오기 뒤) */
  function syncInputs(i) {
    var r = state.rounds[i];
    var el = cardEl(i);
    if (!el || !r) return;
    ["caseNo", "itemNo", "expected", "memo", "address", "appraisal", "minBid", "actual", "bidders"].forEach(function (f) {
      setInput(el.querySelector('[data-f="' + f + '"]'), r[f]);
    });
    Array.prototype.forEach.call(el.querySelectorAll("[data-extra]"), function (b) {
      b.classList.toggle("is-on", (r.extra || "없음") === b.getAttribute("data-extra"));
    });
    setCourtValue(el.querySelector("[data-court]"), r.court);
    el.classList.toggle("is-filled", !!(r.caseNo || r.expected || r.actual));
    el.querySelector("[data-badge]").className = "cs-badge " + resultBadgeClass(calc(r).result);
    el.querySelector("[data-badge]").textContent = calc(r).result || "미입력";
    paintItemBadge(el, r);
    renderVals(i);
    renderTrack(i);
    renderAlt(i);
  }

  function syncCard(i) {
    var r = state.rounds[i];
    var el = cardEl(i);
    if (!el || !r) return;
    el.classList.toggle("is-filled", !!(r.caseNo || r.expected || r.actual));
    var b = el.querySelector("[data-badge]");
    var res = calc(r).result;
    b.className = "cs-badge " + resultBadgeClass(res);
    b.textContent = res || "미입력";
    paintItemBadge(el, r);
    Array.prototype.forEach.call(el.querySelectorAll("[data-extra]"), function (btn) {
      btn.classList.toggle("is-on", (r.extra || "없음") === btn.getAttribute("data-extra"));
    });
    renderVals(i);
    renderTrack(i);
    renderAlt(i);
  }

  function renderVals(i) {
    var el = cardEl(i);
    if (!el) return;
    var c = calc(state.rounds[i]);
    var box = el.querySelector("[data-vals]");
    var minBid = priceManwon(state.rounds[i].minBid, c.ap);
    var items = [
      { k: "감정가", v: c.ap != null ? manwonText(c.ap) : "—", cls: c.ap != null ? "" : "is-empty" },
      { k: "최저가", v: minBid > 0 ? manwonText(minBid) : "—", cls: minBid > 0 ? "" : "is-empty" },
      { k: "실낙찰", v: c.ac != null ? manwonText(c.ac) : "—", cls: c.ac != null ? "" : "is-empty" },
      { k: "차이", v: c.diff != null ? signed(c.diff) : "—", cls: c.diff != null ? "is-diff" : "is-empty" },
      { k: "오차", v: c.err != null ? pctText(c.err) : "—", cls: c.err != null ? "is-err" : "is-empty" },
      { k: "예상가율", v: c.expectedRate != null ? pctText(c.expectedRate) : "—", cls: c.expectedRate != null ? "" : "is-empty" }
    ];
    box.innerHTML = items.map(function (it) {
      return '<li class="' + it.cls + '"><span>' + it.k + '</span><b>' + esc(it.v) + '</b></li>';
    }).join("");
  }

  function cardMsg(i, text, kind) {
    var el = cardEl(i);
    if (!el) return;
    var p = el.querySelector("[data-msg]");
    if (!p) return;
    if (!text) { p.hidden = true; p.textContent = ""; p.className = "cs-msg"; return; }
    p.hidden = false;
    p.textContent = text;
    p.className = "cs-msg" + (kind ? " " + kind : "");
  }

  /* ------------------------------------------------------------
     물건 추적 (국토부 매매·전월세)
     ------------------------------------------------------------ */
  /* 이 회차 물건을 물건분석 탭에서 이어서 보기 — 같은 값으로 바로 조회되게 넘깁니다 */
  function analyzeHref(r, i) {
    var cn = parseCaseNo(r && r.caseNo);
    var q = ["caseNo=" + encodeURIComponent(cn ? cn.canonical : String((r && r.caseNo) || "").trim())];
    var court = (r && r.court) || "";
    if (court) q.push("court=" + encodeURIComponent(court));
    var n = itemNoOf(r);
    if (n > 1) q.push("itemNo=" + n);
    if (i >= 0) q.push("slot=" + (i + 1));
    return "analyze.html?" + q.join("&");
  }

  function floorPhrase(t) {
    var known = t && t.item && t.item.floor != null;
    return known ? "동일 단지·평형·층 기준" : "동일 단지·평형 기준";
  }

  function rentText(rent) {
    var s = "";
    if (rent.monthlyManwon > 0) {
      s = "월세 " + manwonText(rent.depositManwon) + "/" + Math.round(rent.monthlyManwon).toLocaleString("ko-KR");
      s += " (환산 " + manwonText(rent.convertManwon);
      if (rent.ratio != null) s += " · " + rent.ratio + "%";
      s += ")";
    } else {
      s = "전세 " + manwonText(rent.depositManwon);
      if (rent.ratio != null) s += " (전세가율 " + rent.ratio + "% 추정)";
    }
    return s;
  }

  function renderTrack(i) {
    var el = cardEl(i);
    if (!el) return;
    var r = state.rounds[i];
    var box = el.querySelector("[data-track]");
    if (!box) return;
    var anLink = '<a class="cs-anlink" href="' + esc(analyzeHref(r, i)) + '">물건분석 열기 →</a>';

    if (!r.caseNo) {
      box.innerHTML = '<p class="cs-track__t">물건 추적 <em>국토부 실거래</em></p>' +
        '<p class="cs-track__empty">타경번호를 넣으면 낙찰 뒤 매매·전월세를 따라갑니다.</p>';
      return;
    }

    var t = r.track;
    if (!t) {
      box.innerHTML = '<p class="cs-track__t">물건 추적 <em>국토부 실거래</em></p>' +
        '<p class="cs-track__empty">아직 조회 전입니다.</p>' +
        '<button class="cs-refresh" type="button" data-act="refresh">다시 확인</button>' +
        anLink;
      return;
    }
    if (t.ok === false) {
      box.innerHTML = '<p class="cs-track__t">물건 추적 <em>국토부 실거래</em></p>' +
        '<p class="cs-track__empty">' + esc(t.message || "추적하지 못했습니다.") + '</p>' +
        '<button class="cs-refresh" type="button" data-act="refresh">다시 확인</button>' +
        anLink;
      return;
    }

    var item = t.item || {};
    var meta = t.meta || {};
    var actual = priceManwon(r.actual, priceManwon(r.appraisal));
    var future = item.saleDate && item.saleDate > todayISO();
    var lines = [];

    /* 매각기일이 앞이면 '낙찰 후 추적'이 아니다 — 개찰 전 계약을 추적으로 부르지 않는다 */
    var sale = future ? null : (t.sales || [])[0];
    if (sale) {
      var diff = actual > 0 ? sale.manwon - actual : null;
      lines.push('<li>매매 추적 · ' + esc(ym(sale.date)) + ' · ' + esc(manwonText(sale.manwon)) +
        (diff != null ? ' <b>(낙찰가 대비 ' + esc(signed(diff)) + ')</b>' : '') +
        ' <span>' + esc(floorPhrase(t)) + (sale.exactFloor ? "" : " · 층 미확인") + '</span></li>');
    } else {
      lines.push('<li class="cs-track__empty">' + (future ? "개찰 전입니다 — " : "낙찰 후 ") +
        '같은 단지·평형' + (item.floor != null ? "·층" : "") + ' 매매 실거래 아직 없음</li>');
    }

    if (meta.rentKeyRejected) {
      lines.push('<li class="cs-track__empty">임대 추적 · 전월세 실거래 활용신청이 승인되면 채워집니다</li>');
    } else {
      var rent = future ? null : (t.rents || [])[0];
      if (rent) {
        lines.push('<li>임대 추적 · ' + esc(ym(rent.date)) + ' · ' + esc(rentText(rent)) +
          ' <span>' + esc(floorPhrase(t)) + (rent.exactFloor ? "" : " · 층 미확인") + ' · 환산은 추정</span></li>');
      } else {
        lines.push('<li class="cs-track__empty">' + (future ? "개찰 전입니다 — " : "낙찰 후 ") +
          '같은 단지·평형' + (item.floor != null ? "·층" : "") + ' 전월세 실거래 아직 없음</li>');
      }
    }

    /* 같은 층 계약이 아직 없을 때 — 참고로 같은 단지·평형 최근 매매를 보여 준다 */
    var refs = (t.recent || []).filter(function (x) { return !sale || x.date !== sale.date || x.manwon !== sale.manwon; }).slice(0, 2);
    if (!sale && refs.length) {
      lines.push('<li class="cs-track__empty">참고 · 같은 단지·평형 최근 매매 ' + refs.map(function (x) {
        return esc(ym(x.date)) + " " + esc(manwonText(x.manwon)) + (x.floor ? "(" + x.floor + "층)" : "");
      }).join(" · ") + '</li>');
    }

    var when = r.trackAt ? " · " + clockText(new Date(r.trackAt)) : "";
    box.innerHTML =
      '<p class="cs-track__t">물건 추적 <em>' + esc(item.name || "국토부 실거래") + when + '</em></p>' +
      '<ul>' + lines.join("") + '</ul>' +
      '<p class="cs-track__note">국토부 실거래는 동·호수를 공개하지 않습니다 — ' + esc(floorPhrase(t)) + '으로 맞춘 값이고, 전월세 환산은 월세×100 추정입니다.</p>' +
      '<button class="cs-refresh" type="button" data-act="refresh">다시 확인</button>' +
      anLink;
  }

  /* 진행상태·매각기일 → 검산도표 기타사항 (없음·유찰·변경·취소·개찰전) */
  function extraFromMatch(m) {
    var s = String((m && m.status) || "");
    if (/취소/.test(s)) return "취소";
    if (/변경/.test(s)) return "변경";
    var d = String((m && m.saleDate) || "");
    if (/^\d{4}-\d{2}-\d{2}$/.test(d) && d > todayISO()) return "개찰전";
    if (/유찰/.test(s)) return "유찰";
    return "";
  }

  /* 같은 타경번호가 여러 법원에 있을 때 고를 수 있게 — 전환은 회차 카드 안에서 */
  function renderAlt(i) {
    var el = cardEl(i);
    if (!el) return;
    var r = state.rounds[i];
    var box = el.querySelector("[data-alt]");
    if (!box) return;
    var list = (r && r.altCourts) || [];
    if (list.length < 2) { box.hidden = true; box.innerHTML = ""; return; }
    var cur = Number(r.altPick) || 0;
    var html = '<p class="cs-alt__t">같은 타경번호가 법원 ' + list.length + "곳에 있습니다 — 주소를 보고 고르세요. 지금은 <b>" +
      esc(list[cur].court || "") + '</b></p><div class="cs-alt">';
    list.forEach(function (m, k) {
      html += '<button type="button" class="cs-alt__btn' + (k === cur ? " is-on" : "") + '" data-alt-pick="' + k + '">' +
        esc(m.court || "") +
        (m.address ? '<em>' + esc(m.address) + "</em>" : "") + "</button>";
    });
    html += "</div>";
    box.innerHTML = html;
    box.hidden = false;
  }

  function applyMatch(i, m) {
    var r = state.rounds[i];
    var cn = parseCaseNo(r.caseNo);
    var it = Number(m.itemNo) || Number(m.objNo) || itemNoOf(r) || 1;
    /* 타경번호는 정규형으로, 물건번호는 따로 — 뒤에 붙인 "-2"도 같이 정리한다 */
    if (cn) {
      r.caseNo = cn.canonical;
      r.itemNo = it > 1 ? String(it) : "";
    }
    r.court = m.court || "";
    r.address = m.address || m.road || "";
    if (Number(m.appraisal) > 0) r.appraisal = Math.round(Number(m.appraisal) / 10000);
    if (Number(m.minPrice) > 0) r.minBid = Math.round(Number(m.minPrice) / 10000);
    if (m.saleDate) r.saleDate = m.saleDate;
    var ex = extraFromMatch(m);
    /* 자동으로 넣은 기타사항은 법원을 바꾸면 다시 맞춘다 — 직접 고른 값은 건드리지 않는다 */
    if (r.autoExtra || !r.extra) {
      r.extra = ex;
      r.autoExtra = !!ex;
    }
    r.analyzedCaseNo = cn ? cn.canonical : "";
    r.analyzedItemNo = it;
    r.track = null;
    r.trackAt = 0;
  }

  /* 카드에 채운 값 요약 (메시지용) */
  function amwonMsg(r) {
    var note = [];
    if (r.address) note.push("주소");
    var ap = priceManwon(r.appraisal);
    if (r.appraisal) note.push("감정가 " + manwonText(ap));
    if (r.minBid) note.push("최저가 " + manwonText(priceManwon(r.minBid, ap)));
    if (r.extra) note.push("기타사항 " + r.extra);
    return (note.length ? note.join(" · ") + " 자동 입력" : "채울 값이 없습니다") +
      (r.court ? " · " + r.court : "");
  }

  function fillFromMatches(i, matches) {
    var r = state.rounds[i];
    var cur = Number(r.altPick) || 0;
    var pick = cur >= 0 && cur < matches.length ? cur : 0;
    r.altCourts = matches.map(function (m) {
      return {
        court: m.court || "",
        address: m.address || m.road || "",
        appraisal: Number(m.appraisal) || 0,
        minPrice: Number(m.minPrice) || 0,
        saleDate: m.saleDate || "",
        status: m.status || "",
        itemNo: Number(m.itemNo) || 0,
        itemCount: Number(m.itemCount) || 0
      };
    });
    r.altPick = pick;
    applyMatch(i, matches[pick]);
    save(true);
    syncInputs(i);
    updateSummary();
    cardMsg(i, "같은 타경번호가 법원 " + matches.length + "곳 — " + amwonMsg(r) + " · 카드 안에서 바꿀 수 있습니다", "is-ok");
    trackOne(i, { silent: true });
  }

  function trackOne(i, opts) {
    opts = opts || {};
    var r = state.rounds[i];
    if (!r || !r.caseNo) return Promise.resolve(false);
    /* 카드에 법원이 저장돼 있으면 그 법원, 없으면 전국 자동(court=auto) */
    var court = r.court || "";
    var cn = parseCaseNo(r.caseNo);
    if (!cn) return Promise.resolve(false);

    var after = r.saleDate || (r.track && r.track.item && r.track.item.saleDate) || "";
    var url = API + "/api/analyze?kind=track&caseNo=" + encodeURIComponent(cn.canonical) +
      "&court=" + (court ? encodeURIComponent(court) : "auto") + "&itemNo=" + (itemNoOf(r) || 1) +
      "&after=" + encodeURIComponent(after) + "&price=" + encodeURIComponent(priceManwon(r.actual, priceManwon(r.appraisal)) || "");

    return fetchJson(url, 60000).then(function (json) {
      if (!json || json.ok === false) {
        r.track = { ok: false, message: (json && json.message) || "추적 결과를 받지 못했습니다." };
      } else {
        r.track = json;
        if (json.item && json.item.court && !r.court) r.court = json.item.court;
        if (json.item && json.item.saleDate && !r.saleDate) r.saleDate = json.item.saleDate;
      }
      r.trackAt = Date.now();
      save();
      renderTrack(i);
      return true;
    }).catch(function () {
      r.track = { ok: false, message: "추적 조회가 지연되고 있습니다 — 잠시 뒤 [다시 확인]을 눌러 주세요." };
      r.trackAt = Date.now();
      save();
      renderTrack(i);
      return false;
    });
  }

  var refreshing = false;
  function refreshAll(silent) {
    if (refreshing) return Promise.resolve();
    var list = [];
    for (var i = 0; i < state.count; i++) {
      var r = state.rounds[i];
      if (!r || !r.caseNo) continue;
      if (!silent || !r.track || !r.trackAt || Date.now() - r.trackAt > STALE_MS) list.push(i);
    }
    if (!list.length) {
      if (!silent) say("새로 확인할 타경번호가 없습니다");
      return Promise.resolve();
    }
    refreshing = true;
    var btn = $("refreshAll");
    if (btn) btn.disabled = true;
    var done = 0;
    var label = $("trackState");
    var setProgress = function () {
      if (label) label.textContent = "물건 추적 새로고침 중… " + done + "/" + list.length;
    };
    setProgress();

    var cursor = 0;
    var worker = function () {
      if (cursor >= list.length) return Promise.resolve();
      var idx = list[cursor++];
      return trackOne(idx, { silent: true }).then(function () {
        done += 1;
        setProgress();
        return worker();
      });
    };
    var workers = [];
    for (var w = 0; w < Math.min(3, list.length); w++) workers.push(worker());
    return Promise.all(workers).then(function () {
      refreshing = false;
      if (btn) btn.disabled = false;
      if (label) {
        var okN = list.filter(function (idx) { return state.rounds[idx].track && state.rounds[idx].track.ok !== false; }).length;
        label.textContent = "물건 추적 " + okN + "/" + list.length + "건 확인 · " + clockText() + " 기준 (국토부 실거래)";
      }
      if (!silent) say("물건 추적 " + list.length + "건을 새로 확인했습니다");
    });
  }

  /* ------------------------------------------------------------
     도표 — Canvas
     ------------------------------------------------------------ */
  function fitCanvas(cv) {
    var dpr = Math.min(2, window.devicePixelRatio || 1);
    var w = cv.clientWidth || 300;
    var h = cv.clientHeight || 168;
    if (cv.width !== Math.round(w * dpr) || cv.height !== Math.round(h * dpr)) {
      cv.width = Math.round(w * dpr);
      cv.height = Math.round(h * dpr);
    }
    var ctx = cv.getContext("2d");
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    return { ctx: ctx, w: w, h: h };
  }

  function drawEmptyRing(ctx, cx, cy, R, r) {
    ctx.beginPath();
    ctx.arc(cx, cy, R, 0, Math.PI * 2);
    ctx.arc(cx, cy, r, 0, Math.PI * 2, true);
    ctx.closePath();
    ctx.fillStyle = "rgba(255,255,255,.05)";
    ctx.fill();
  }

  function drawSegments(ctx, cx, cy, R, r, parts, total, labelInside) {
    var start = -Math.PI / 2;
    var gap = total > 0 ? 0.012 : 0;
    parts.forEach(function (p) {
      if (!p.value) return;
      var ang = (p.value / total) * Math.PI * 2;
      var a0 = start + gap / 2;
      var a1 = start + ang - gap / 2;
      if (a1 <= a0) a1 = a0 + 0.001;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a0) * R, cy + Math.sin(a0) * R);
      ctx.arc(cx, cy, R, a0, a1);
      if (r > 0) {
        ctx.lineTo(cx + Math.cos(a1) * r, cy + Math.sin(a1) * r);
        ctx.arc(cx, cy, r, a1, a0, true);
      } else {
        ctx.lineTo(cx, cy);
      }
      ctx.closePath();
      ctx.fillStyle = p.color;
      ctx.fill();
      if (labelInside && p.value / total >= 0.07) {
        var mid = (a0 + a1) / 2;
        var rr = r > 0 ? (R + r) / 2 : R * 0.62;
        var tx = cx + Math.cos(mid) * rr;
        var ty = cy + Math.sin(mid) * rr;
        /* 어두운 조각(#46566e 같은)에는 밝은 글씨 */
        ctx.fillStyle = p.color === COLORS.o4 || p.color === COLORS.etc ? "#f2f6fc" : "rgba(8,16,28,.92)";
        ctx.font = "900 12px " + FONT;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(Math.round((p.value / total) * 100) + "%", tx, ty);
      }
      start += ang;
    });
  }

  var FONT = '"Pretendard","Apple SD Gothic Neo","Noto Sans KR","Noto Sans CJK KR",sans-serif';

  function drawChart(cv, parts, opts) {
    opts = opts || {};
    var f = fitCanvas(cv);
    var ctx = f.ctx, w = f.w, h = f.h;
    ctx.clearRect(0, 0, w, h);
    var total = parts.reduce(function (a, p) { return a + (p.value || 0); }, 0);
    var cx = w / 2, cy = h / 2;
    var R = Math.min(w, h) / 2 - 8;
    if (opts.shadow && total > 0) {
      ctx.beginPath();
      ctx.ellipse(cx, cy + R * 0.62, R * 0.86, R * 0.2, 0, 0, Math.PI * 2);
      ctx.fillStyle = "rgba(0,0,0,.28)";
      ctx.fill();
    }
    if (!total) {
      drawEmptyRing(ctx, cx, cy, R, R * 0.6);
      ctx.fillStyle = "#7b8aa2";
      ctx.font = "800 12px " + FONT;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(opts.emptyText || "아직 없음", cx, cy);
      return;
    }
    var r = opts.donut ? R * 0.6 : 0;
    drawSegments(ctx, cx, cy, R, r, parts, total, true);
    if (opts.donut) {
      ctx.fillStyle = "#eef3fa";
      ctx.font = "900 20px " + FONT;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(String(opts.centerValue != null ? opts.centerValue : total), cx, cy - 6);
      ctx.fillStyle = "#7b8aa2";
      ctx.font = "800 10px " + FONT;
      ctx.fillText(opts.centerLabel || "건", cx, cy + 13);
    }
  }

  function legendHtml(parts, total) {
    return parts.map(function (p) {
      var share = total > 0 ? Math.round((p.value / total) * 100) : 0;
      return '<li><i style="background:' + p.color + '"></i>' + esc(p.label) +
        '<b>' + p.value + '</b><small>' + share + '%</small></li>';
    }).join("");
  }

  function updateSummary() {
    var s = summarize();
    $("kpiNak").textContent = s.nak;
    $("kpiPae").textContent = s.pae;
    $("kpiEtc").textContent = s.etc;
    $("kpiBefore").textContent = s.before;

    var rParts = [
      { label: "낙찰", value: s.nak, color: COLORS.nak },
      { label: "패찰", value: s.pae, color: COLORS.pae },
      { label: "유찰·취소·변경", value: s.etc, color: COLORS.etc },
      { label: "개찰전", value: s.before, color: COLORS.before }
    ];
    var dParts = [
      { label: "5% 이내", value: s.b1, color: COLORS.o1 },
      { label: "5%초과~10%", value: s.b2, color: COLORS.o2 },
      { label: "10% 초과", value: s.b3, color: COLORS.o3 },
      { label: "기타(미계산)", value: s.other, color: COLORS.o4 }
    ];
    drawChart($("chartResult"), rParts, { donut: true, centerValue: s.nak + s.pae + s.etc + s.before, centerLabel: "건" });
    /* 오차를 낼 물건이 아직 없으면 조각 대신 안내 — 회색 100% 한 조각은 읽을 것이 없다 */
    if (s.b1 + s.b2 + s.b3 === 0) {
      drawChart($("chartDiff"), [], { shadow: true, emptyText: "실제 낙찰가를 넣으면 나옵니다" });
    } else {
      drawChart($("chartDiff"), dParts, { shadow: true });
    }
    $("legendResult").innerHTML = legendHtml(rParts, rParts.reduce(function (a, p) { return a + p.value; }, 0));
    $("legendDiff").innerHTML = legendHtml(dParts, Math.max(1, dParts.reduce(function (a, p) { return a + p.value; }, 0)));
    updateCountLabels();
  }

  function updateCountLabels() {
    var s = summarize();
    var rc = $("roundState");
    if (rc) rc.textContent = state.count + "건";
    var lc = $("listCount");
    if (lc) {
      var hidden = 0;
      for (var i = state.count; i < MAX_ROUNDS; i++) {
        var r = state.rounds[i];
        if (r && (r.caseNo || r.expected || r.actual)) hidden += 1;
      }
      lc.textContent = state.count + "건" + (hidden ? " · 숨은 " + hidden + "건" : "");
    }
    var tb = $("toggleCount");
    if (tb) tb.textContent = state.count === MAX_ROUNDS ? "15건으로 줄이기" : "20건으로 늘리기";
    void s;
  }

  /* ------------------------------------------------------------
     타경번호 → 자동채움
     ------------------------------------------------------------ */
  /* 타경번호 + 물건번호
     "2026타경219-2" · "2026타경219(2)" · "2026타경219 물건번호 2" · "2026타경219 물건 2번" 를 모두 읽는다.
     앞부분이 사건번호로 확실할 때만 뒷숫자를 물건번호로 본다("2025-57285"의 -57285를 물건번호로 오해하지 않게). */
  function splitItemSuffix(raw) {
    var s = String(raw == null ? "" : raw)
      .replace(/[０-９]/g, function (d) { return String.fromCharCode(d.charCodeAt(0) - 0xFEE0); })
      .trim();
    if (!s) return { caseNo: s, itemNo: 0 };
    var sure = function (base) {
      return /타\s*경/.test(base) || /^(19|20)\d{2}\D+\d+/.test(base.replace(/\s+/g, "")) ||
        base.replace(/\D/g, "").length >= 7;
    };
    var m;
    m = s.match(/^(.*?)\s*물건\s*번?호?\s*[-–_#·]?\s*(\d{1,3})\s*번?$/);
    if (m && m[1] && sure(m[1])) return { caseNo: m[1].trim(), itemNo: parseInt(m[2], 10) || 0 };
    m = s.match(/^(.*?[\d타경\)\]])\s*[\(\[]\s*(\d{1,3})\s*[\)\]]\s*$/);
    if (m && sure(m[1])) return { caseNo: m[1].trim(), itemNo: parseInt(m[2], 10) || 0 };
    m = s.match(/^(.*?[\d타경])\s*[-–_#·]\s*(\d{1,3})\s*번?$/);
    if (m && sure(m[1])) return { caseNo: m[1].trim(), itemNo: parseInt(m[2], 10) || 0 };
    return { caseNo: s, itemNo: 0 };
  }

  function parseCaseNo(raw) {
    var split = splitItemSuffix(raw);
    var s = String(split.caseNo || "")
      .replace(/[０-９]/g, function (d) { return String.fromCharCode(d.charCodeAt(0) - 0xFEE0); })
      .replace(/[\s\-_,./\\()]/g, "")
      .replace(/타경|타|경/g, "타경");
    if (!s) return null;
    var m = s.match(/^(\d{2,4})?타경(\d{1,8})$/);
    var year = "", numStr = "";
    if (m) {
      year = m[1] || "";
      numStr = m[2];
    } else if (/^\d+$/.test(s)) {
      if (/^(19|20)\d{2}/.test(s) && s.length >= 7) {
        year = s.slice(0, 4);
        numStr = s.slice(4);
      } else {
        numStr = s;
      }
    } else {
      return null;
    }
    numStr = numStr.replace(/^0+(?=\d)/, "");
    if (!numStr) return null;
    if (year.length === 2) year = (parseInt(year, 10) > 50 ? "19" : "20") + year;
    if (year && year.length !== 4) return null;
    return { year: year, num: numStr, canonical: (year || "") + "타경" + numStr, itemNo: split.itemNo || 0 };
  }

  /* 물건번호 — 타경번호에 붙인 것이 먼저, 없으면 물건 칸, 그것도 없으면 0(1번으로 봄) */
  function chipItemNo(r) {
    var n = parseInt(String(r && r.itemNo != null ? r.itemNo : "").replace(/[^0-9]/g, ""), 10);
    return n > 0 ? Math.min(n, 99) : 0;
  }
  function itemNoOf(r) {
    var p = parseCaseNo(r && r.caseNo);
    return (p && p.itemNo) || chipItemNo(r) || 0;
  }
  /* 도표·요약에 쓰는 표기 — 물건번호가 있으면 "2026타경219-2" */
  function caseNoText(r) {
    if (!r || !r.caseNo) return "";
    var p = parseCaseNo(r.caseNo);
    var base = (p && p.canonical) || String(r.caseNo).trim();
    var n = itemNoOf(r);
    return n ? base + "-" + n : base;
  }

  function fetchJson(url, timeout) {
    var ctrl = null, timer = 0;
    var opts = { headers: { Accept: "application/json" }, cache: "no-store" };
    if (typeof AbortController === "function") {
      ctrl = new AbortController();
      opts.signal = ctrl.signal;
      timer = setTimeout(function () { try { ctrl.abort(); } catch (e) {} }, timeout || API_TIMEOUT);
    }
    return fetch(url, opts).then(function (res) {
      return res.json();
    }).then(function (json) {
      clearTimeout(timer);
      return json;
    }).catch(function (err) {
      clearTimeout(timer);
      throw err;
    });
  }

  function manwonFromAppraisal(item) {
    var items = (item && item.items) || [];
    for (var i = 0; i < items.length; i++) {
      if (items[i] && Number(items[i].appraisal) > 0) return Math.round(Number(items[i].appraisal) / 10000);
    }
    var v = item && item.appraisal && item.appraisal.value;
    var digits = String(v || "").replace(/[^0-9]/g, "");
    return digits ? Number(digits) : 0;
  }
  function manwonFromMin(item) {
    var items = (item && item.items) || [];
    for (var i = 0; i < items.length; i++) {
      if (items[i] && Number(items[i].minPrice) > 0) return Math.round(Number(items[i].minPrice) / 10000);
    }
    var v = item && item.appraisal && item.appraisal.minPrice;
    var digits = String(v || "").replace(/[^0-9]/g, "");
    return digits ? Number(digits) : 0;
  }

  /* 법원 경매정보 status → 기타사항 */
  function extraFromItem(item) {
    var status = String((item && item.status) || "");
    var saleDate = "";
    var m = status.match(/매각기일\s*(\d{4})\.(\d{2})\.(\d{2})/);
    if (m) saleDate = m[1] + "-" + m[2] + "-" + m[3];
    var items = (item && item.items) || [];
    if (!saleDate && items[0] && items[0].saleDate) saleDate = items[0].saleDate;
    var extra = "";
    if (/취소/.test(status)) extra = "취소";
    else if (/변경/.test(status)) extra = "변경";
    else if (saleDate && saleDate > todayISO()) extra = "개찰전";
    else if (/유찰/.test(status)) extra = "유찰";
    return { extra: extra, saleDate: saleDate };
  }

  var FILLING = {};

  /* 타경번호·물건번호가 자동채움 때와 달라지면, 채운 값은 다른 물건의 것 — 버리고 다시 채우게 둔다 */
  function dropFilledIfChanged(i) {
    var r = state.rounds[i];
    if (!r || !r.analyzedCaseNo) return false;
    var p = parseCaseNo(r.caseNo);
    var nowCase = p ? p.canonical : "";
    var nowItem = itemNoOf(r) || 1;
    var wasItem = Number(r.analyzedItemNo) || 1;
    if (nowCase === r.analyzedCaseNo && nowItem === wasItem) return false;
    var caseChanged = nowCase !== r.analyzedCaseNo;
    r.analyzedCaseNo = "";
    r.analyzedItemNo = 0;
    r.altCourts = null;
    r.altPick = 0;
    r.address = "";
    r.appraisal = "";
    r.minBid = "";
    r.saleDate = "";
    r.track = null;
    r.trackAt = 0;
    if (r.autoExtra) { r.extra = ""; r.autoExtra = false; }
    syncInputs(i);
    cardMsg(
      i,
      caseChanged
        ? "타경번호·물건번호가 바뀌어 앞서 채운 값을 비웠습니다. [자동채움]을 눌러 주세요."
        : "물건번호가 바뀌어 앞서 채운 값을 비웠습니다. [자동채움]을 눌러 주세요.",
      ""
    );
    return true;
  }

  function fillCase(i) {
    var r = state.rounds[i];
    if (!r) return Promise.resolve(false);
    /* 타경번호 칸을 벗어나며 한 번, 버튼으로 또 한 번 부르지 않게 */
    if (FILLING[i]) return FILLING[i];
    var cn = parseCaseNo(r.caseNo);
    if (!cn) {
      cardMsg(i, "타경번호를 확인해 주세요. 예: 2025-57285 · 2026타경219-2", "is-warn");
      track("check_sheet_fill", { ok: false, reason: "case_no" });
      return Promise.resolve(false);
    }
    /* 물건번호 — 타경번호에 붙인 것("-2")이 먼저, 없으면 옆 물건 칸, 그것도 없으면 1번 */
    var wantItem = cn.itemNo || chipItemNo(r) || 1;
    /* 카드에 저장된 법원이 있으면 그 법원, 없으면 전국 자동 검색(court=auto) */
    var court = r.court || "";
    var el = cardEl(i);
    var btn = el && el.querySelector('[data-act="fill"]');
    if (btn) { btn.disabled = true; btn.textContent = "조회 중…"; }
    cardMsg(i, court ? "대법원 경매정보를 조회합니다 · 약 5~10초"
      : "법원을 몰라도 됩니다 — 전국 법원에서 사건을 찾는 중 · 약 5~10초", "");

    var url = API + "/api/analyze?caseNo=" + encodeURIComponent(cn.canonical) +
      "&court=" + (court ? encodeURIComponent(court) : "auto") + "&itemNo=" + wantItem;

    var job = fetchJson(url, 60000).then(function (json) {
      FILLING[i] = null;
      if (btn) { btn.disabled = false; btn.textContent = "자동채움"; }
      var ce = json && json.meta && json.meta.courtError;
      /* 같은 타경번호가 여러 법원 — 첫 법원으로 채우고 카드 안에서 바꿀 수 있게 */
      if (json && ((json.code === "AMBIGUOUS") || (json.ok === false && (json.matches || []).length > 1))) {
        fillFromMatches(i, json.matches || []);
        track("check_sheet_fill", { ok: true, reason: "multi_court", n: (json.matches || []).length });
        return true;
      }
      if (!json || json.ok === false || !json.item || (ce && (ce.code === "NOT_FOUND" || ce.code === "COURT_NOT_FOUND"))) {
        var msg = (json && json.message) || "이 사건을 찾지 못했습니다.";
        if (json && json.code === "ITEM_NOT_FOUND") {
          /* 없는 물건번호 — 고를 수 있게 물건 목록을 짧게 붙인다 */
          var shorts = (json.items || []).slice(0, 6).map(function (x) {
            var t = String(x.building || x.address || x.listType || "").replace(/\s+/g, " ").trim();
            if (t.length > 26) t = t.slice(0, 26) + "…";
            return x.objNo + ") " + t;
          });
          if (shorts.length) msg += " · " + shorts.join(" / ");
        } else if (json && json.code === "CASE_NOT_FOUND") {
          msg = "전국 법원에서 " + cn.canonical + " 사건을 찾지 못했습니다 — [세부값 직접 수정]에서 법원을 골라 다시 눌러 보세요.";
        } else if (ce && ce.code === "NOT_FOUND") {
          msg = "카드에 적힌 법원(" + court + ")에서 사건 " + cn.canonical + "을(를) 찾지 못했습니다. 세부값의 법원을 [자동]으로 비우고 다시 눌러 보세요.";
        } else if (ce && ce.code === "COURT_NOT_FOUND") {
          msg = "법원 이름을 확인하지 못했습니다 — 세부값의 법원을 비우고 다시 눌러 주세요.";
        } else if (ce && ce.code === "IP_BLOCKED") {
          msg = "대법원 서버가 잠시 조회를 막고 있습니다. 몇 분 뒤 다시 눌러 주세요.";
        }
        cardMsg(i, msg, "is-warn");
        track("check_sheet_fill", { ok: false, reason: (ce && ce.code) || "api" });
        return false;
      }

      var item = json.item;
      var ap = manwonFromAppraisal(item);
      var min = manwonFromMin(item);
      if (ap > 0) r.appraisal = ap;
      if (min > 0) r.minBid = min;
      var addr = (item.address && (item.address.road || item.address.lot)) || "";
      if (addr) r.address = addr;
      if (item.court) r.court = item.court;
      r.analyzedCaseNo = cn.canonical;
      r.analyzedItemNo = wantItem;
      var st = extraFromItem(item);
      if (st.saleDate) r.saleDate = st.saleDate;
      var autoExtraSet = false;
      if (!r.extra && st.extra) { r.extra = st.extra; r.autoExtra = true; autoExtraSet = true; }
      var note = [];
      /* 물건이 여러 개인 사건 — 지금 몇 번째 물건을 채웠는지 알린다 */
      if (Number(item.itemCount) > 1) note.push("물건 " + (item.objNo || wantItem) + "/" + item.itemCount);
      if (ap > 0) note.push("감정가 " + manwonText(ap));
      if (min > 0) note.push("최저가 " + manwonText(min));
      if (addr) note.push("주소");
      if (autoExtraSet) note.push("기타사항 " + st.extra);
      if (item.status) note.push("상태 " + String(item.status).split("·")[0].trim());
      save(true);
      syncInputs(i);
      updateSummary();
      cardMsg(i, (note.length ? note.join(" · ") + " 자동 입력" : "사건은 찾았지만 채울 값이 없습니다") +
        (priceManwon(r.actual, priceManwon(r.appraisal)) > 0 ? "" : " · 실제 낙찰가는 개찰 뒤 직접 입력하세요"), note.length ? "is-ok" : "");
      track("check_sheet_fill", { ok: true, filled: note.length });
      /* 채운 김에 물건 추적까지 */
      trackOne(i, { silent: true });
      return true;
    }).catch(function () {
      FILLING[i] = null;
      if (btn) { btn.disabled = false; btn.textContent = "자동채움"; }
      cardMsg(i, "조회가 지연되고 있습니다. 잠시 뒤 [자동채움]을 다시 눌러 주세요.", "is-warn");
      track("check_sheet_fill", { ok: false, reason: "network" });
      return false;
    });
    FILLING[i] = job;
    return job;
  }

  /* ------------------------------------------------------------
     법원 셀렉트
     ------------------------------------------------------------ */
  function courtOptionsHtml(placeholder) {
    var html = '<option value="">' + esc(placeholder || "법원을 고르세요") + '</option>';
    COURT_GROUPS.forEach(function (g) {
      html += '<optgroup label="' + esc(g.group) + '">';
      g.list.forEach(function (c) { html += '<option value="' + esc(c) + '">' + esc(c) + '</option>'; });
      html += "</optgroup>";
    });
    return html;
  }

  /* 법원 이름(전체 이름 포함)을 셀렉트에 앉힌다 — 목록에 없으면 하나 더 만든다 */
  function setCourtValue(sel, name) {
    if (!sel) return;
    var want = String(name || "");
    if (!want) { sel.value = ""; return; }
    var target = normalizeCourtName(want);
    var found = "";
    Array.prototype.forEach.call(sel.options, function (o) {
      if (!o.value) return;
      var v = normalizeCourtName(o.value);
      if (v === target) found = o.value;
      else if (!found && (target.endsWith(v) || v.endsWith(target))) found = o.value;
    });
    if (!found) {
      var opt = document.createElement("option");
      opt.value = want;
      opt.textContent = want;
      sel.appendChild(opt);
      found = want;
    }
    sel.value = found;
  }

  function normalizeCourtName(v) {
    return String(v || "").replace(/\s+/g, "").replace(/지법/g, "지방법원");
  }

  /* ------------------------------------------------------------
     전체회차 요약 PNG · 낙찰가율 그래프 PNG
     ------------------------------------------------------------ */
  function pngName() {
    var nick = (state.nick || "챌린저").replace(/[\\/:*?"<>|]/g, "").slice(0, 14);
    var label = (state.label || "").replace(/[\\/:*?"<>|]/g, "").replace(/\s+/g, "");
    return "검산도표_" + nick + (label ? "_" + label : "") + ".png";
  }

  function drawPieAt(ctx, cx, cy, R, parts, total, opt) {
    opt = opt || {};
    if (opt.shadow) {
      ctx.beginPath();
      ctx.ellipse(cx, cy + R * 0.62, R * 0.86, R * 0.2, 0, 0, Math.PI * 2);
      ctx.fillStyle = "rgba(0,0,0,.25)";
      ctx.fill();
    }
    if (!total) {
      drawEmptyRing(ctx, cx, cy, R, R * 0.6);
      ctx.fillStyle = "#7b8aa2";
      ctx.font = "800 18px " + FONT;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText("아직 없음", cx, cy);
      return;
    }
    var r = opt.donut ? R * 0.58 : 0;
    drawSegments(ctx, cx, cy, R, r, parts, total, true);
    if (opt.donut) {
      ctx.fillStyle = "#eef3fa";
      ctx.font = "900 30px " + FONT;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(String(total), cx, cy - 8);
      ctx.fillStyle = "#7b8aa2";
      ctx.font = "800 14px " + FONT;
      ctx.fillText("건", cx, cy + 18);
    }
  }

  /* PNG 머리 — 챌린저 닉네임 · 월회차 · 날짜 · 건수 (두 저장 이미지가 같은 머리를 쓴다) */
  function drawPngHeader(ctx, W, P, CW, subtitle) {
    var nick = String(state.nick || "").trim();
    ctx.textBaseline = "alphabetic";
    ctx.textAlign = "left";
    ctx.fillStyle = "#d9b25f";
    ctx.font = "900 20px " + FONT;
    ctx.fillText("즐부 · 물건검색 챌린지", P, P + 20);

    /* 오른쪽 — 월·회차 · 날짜 · 건수 */
    ctx.textAlign = "right";
    ctx.fillStyle = "#f3dda6";
    ctx.font = "900 20px " + FONT;
    var rightLabel = state.label || monthLabel();
    ctx.fillText(rightLabel, W - P, P + 20);
    var rightW = ctx.measureText(rightLabel).width;
    ctx.fillStyle = "#9aa9bf";
    ctx.font = "800 18px " + FONT;
    var dateStr = todayISO().replace(/-/g, ".");
    var countStr = "물건 " + state.count + "건 기준";
    ctx.fillText(dateStr, W - P, P + 50);
    ctx.fillText(countStr, W - P, P + 80);
    rightW = Math.max(rightW, ctx.measureText(dateStr).width, ctx.measureText(countStr).width);

    /* 제목 — 닉네임이 있으면 "닉네임 · 최종 검산도표", 오른쪽 글자와 겹치지 않게 폭에 맞춰 줄인다 */
    var title = nick ? nick + " · 최종 검산도표" : "최종 검산도표";
    var maxW = CW - rightW - 28;
    var size = 46;
    ctx.textAlign = "left";
    ctx.font = "900 " + size + "px " + FONT;
    while (size > 22 && ctx.measureText(title).width > maxW) {
      size -= 2;
      ctx.font = "900 " + size + "px " + FONT;
    }
    ctx.fillStyle = "#eef3fa";
    ctx.fillText(title, P, P + 76);
    ctx.fillStyle = "#9aa9bf";
    ctx.font = "800 20px " + FONT;
    ctx.fillText(subtitle, P, P + 108);
    return P + 132;
  }

  /* 배경 — 허브 화면과 같은 남색 + 금빛 */
  function drawPngBackdrop(ctx, W, H) {
    var g = ctx.createLinearGradient(0, 0, W * 0.4, H);
    g.addColorStop(0, "#0a1220");
    g.addColorStop(0.55, "#0b1626");
    g.addColorStop(1, "#070d17");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
    var glow = ctx.createRadialGradient(W * 0.88, -60, 40, W * 0.88, -60, 620);
    glow.addColorStop(0, "rgba(217,178,106,.22)");
    glow.addColorStop(1, "rgba(217,178,106,0)");
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, W, H);
  }

  /* 요약 수치 4칸 — 낙찰 · 패찰 · 유찰·취소 · 개찰전 */
  function drawPngKpis(ctx, s, P, CW, y, kpiH) {
    var kpis = [
      { label: "낙찰", value: s.nak, color: COLORS.nak },
      { label: "패찰", value: s.pae, color: COLORS.pae },
      { label: "유찰·취소", value: s.etc, color: COLORS.etc },
      { label: "개찰전", value: s.before, color: COLORS.before }
    ];
    var bw = (CW - 18 * 3) / 4;
    kpis.forEach(function (k, idx) {
      var x = P + idx * (bw + 18);
      ctx.fillStyle = "rgba(255,255,255,.045)";
      roundRect(ctx, x, y, bw, kpiH, 16);
      ctx.fill();
      ctx.strokeStyle = "rgba(255,255,255,.08)";
      ctx.lineWidth = 1;
      roundRect(ctx, x, y, bw, kpiH, 16);
      ctx.stroke();
      ctx.fillStyle = k.color;
      ctx.font = "900 40px " + FONT;
      ctx.textAlign = "center";
      ctx.fillText(String(k.value), x + bw / 2, y + 58);
      ctx.fillStyle = "#9aa9bf";
      ctx.font = "800 16px " + FONT;
      ctx.fillText(k.label, x + bw / 2, y + 84);
    });
    ctx.textAlign = "left";
  }

  /* 회차별 요약 표 — 1회차부터 15(20)회차까지. buildSummaryPng · buildFullSharePng 공용.
     표 위 headH 짜리 머리줄과 rows.length 개 rgba 행을 그린다. 표 아래 24px 띄운 y를 돌려준다. */
  function drawPngTable(ctx, rows, P, CW, y, headH, rowH) {
    if (!rows.length) return y;
    ctx.textBaseline = "alphabetic";
    var cols = [
      { k: "회차", w: 66, align: "left" },
      { k: "타경번호", w: 158, align: "left" },
      { k: "감정가", w: 112, align: "right" },
      { k: "최저가", w: 108, align: "right" },
      { k: "낙찰예상가", w: 118, align: "right" },
      { k: "실제 낙찰가", w: 120, align: "right" },
      { k: "차이", w: 104, align: "right" },
      { k: "오차", w: 82, align: "right" },
      { k: "결과", w: 100, align: "right" }
    ];
    var sumW = cols.reduce(function (a, c) { return a + c.w; }, 0);
    var scale = CW / sumW;
    var xs = [];
    var acc = P;
    cols.forEach(function (c) { xs.push(acc); acc += c.w * scale; });

    /* 표 머리 */
    ctx.fillStyle = "rgba(217,178,106,.16)";
    roundRect(ctx, P, y, CW, headH, 10);
    ctx.fill();
    ctx.fillStyle = "#f3dda6";
    ctx.font = "900 15px " + FONT;
    cols.forEach(function (c, k) {
      ctx.textAlign = c.align;
      var tx = c.align === "right" ? xs[k] + c.w * scale - 8 : xs[k] + 8;
      ctx.fillText(c.k, tx, y + 28);
    });
    y += headH;

    rows.forEach(function (row, idx) {
      var c = row.c;
      if (idx % 2 === 1) {
        ctx.fillStyle = "rgba(255,255,255,.022)";
        roundRect(ctx, P, y, CW, rowH, 0);
        ctx.fill();
      }
      var vals = [
        row.i + 1 + "회차",
        caseNoText(row.r) || "—",
        c.ap != null ? manwonText(c.ap) : "—",
        priceManwon(row.r.minBid, c.ap) > 0 ? manwonText(priceManwon(row.r.minBid, c.ap)) : "—",
        c.ex != null ? manwonText(c.ex) : "—",
        c.ac != null ? manwonText(c.ac) : "—",
        c.diff != null ? signed(c.diff) : "—",
        c.err != null ? pctText(c.err) : "—",
        c.result || "미입력"
      ];
      vals.forEach(function (v, k) {
        var col = cols[k];
        var isResult = k === 8;
        ctx.fillStyle = row.empty ? "#55647c" : (isResult
          ? (c.result === "낙찰" ? "#9af0c4" : c.result === "패찰" ? "#ffc0a0" : c.result ? "#cfd9e8" : "#55647c")
          : (k === 6 && c.diff != null ? "#f3dda6" : k === 7 && c.err != null ? "#9af0c4" : "#cfd9e8"));
        ctx.font = (isResult || k === 1 ? "900 15px " : "700 15px ") + FONT;
        ctx.textAlign = col.align;
        var tx = col.align === "right" ? xs[k] + col.w * scale - 8 : xs[k] + 8;
        var text = String(v);
        if (k === 1 && text.length > 14) text = text.slice(0, 14) + "…";
        ctx.fillText(text, tx, y + 26);
      });
      y += rowH;
    });
    y += 4;
    ctx.strokeStyle = "rgba(255,255,255,.09)";
    ctx.beginPath();
    ctx.moveTo(P, y - rows.length * rowH - 2);
    ctx.lineTo(P + CW, y - rows.length * rowH - 2);
    ctx.stroke();
    y += 24;
    ctx.textAlign = "left";
    return y;
  }

  /* 원형 그래프 2개 상자 — 1. 챌린지 결과(도넛) / 2. 낙찰가율 차이 분석(파이), 범례 포함.
     buildGraphPng · buildFullSharePng 공용. 상자 아래 y를 돌려준다. */
  function drawPngCharts(ctx, s, P, CW, y, boxH) {
    var rParts = [
      { label: "낙찰", value: s.nak, color: COLORS.nak },
      { label: "패찰", value: s.pae, color: COLORS.pae },
      { label: "유찰·취소·변경", value: s.etc, color: COLORS.etc },
      { label: "개찰전", value: s.before, color: COLORS.before }
    ];
    var dParts = [
      { label: "5% 이내", value: s.b1, color: COLORS.o1 },
      { label: "5%초과~10%", value: s.b2, color: COLORS.o2 },
      { label: "10% 초과", value: s.b3, color: COLORS.o3 },
      { label: "기타(미계산)", value: s.other, color: COLORS.o4 }
    ];
    var boxW = (CW - 26) / 2;
    var charts = [
      { title: "1. 챌린지 결과", sub: "낙·패찰 건수", parts: rParts, donut: true },
      { title: "2. 낙찰가율 차이 분석", sub: "예상가 오차 구간", parts: dParts, donut: false }
    ];
    charts.forEach(function (ch, idx) {
      var x = P + idx * (boxW + 26);
      ctx.fillStyle = "rgba(255,255,255,.035)";
      roundRect(ctx, x, y, boxW, boxH, 18);
      ctx.fill();
      ctx.strokeStyle = "rgba(255,255,255,.07)";
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.fillStyle = "#eef3fa";
      ctx.font = "900 22px " + FONT;
      ctx.textAlign = "left";
      ctx.textBaseline = "alphabetic";
      ctx.fillText(ch.title, x + 22, y + 38);
      ctx.fillStyle = "#7b8aa2";
      ctx.font = "800 14px " + FONT;
      ctx.fillText(ch.sub, x + 22, y + 62);
      var total = ch.parts.reduce(function (a, p) { return a + p.value; }, 0);
      var noErr = !ch.donut && s.b1 + s.b2 + s.b3 === 0;
      drawPieAt(ctx, x + boxW / 2, y + 218, 138, noErr ? [] : ch.parts, noErr ? 0 : total, { donut: ch.donut, shadow: !ch.donut });

      /* 범례 — 글자 폭을 재어 "15건"과 "100%"가 붙지 않게 간격을 둔다 */
      var ly = y + 376;
      var colW = (boxW - 36) / 2;
      ch.parts.forEach(function (p, k) {
        var lx = x + 18 + (k % 2) * colW;
        var line = Math.floor(k / 2);
        var yy = ly + line * 30;
        ctx.fillStyle = p.color;
        roundRect(ctx, lx, yy - 12, 13, 13, 3);
        ctx.fill();
        var share = total > 0 ? Math.round((p.value / total) * 100) : 0;
        var pctTxt = share + "%";
        var cntTxt = p.value + "건";
        ctx.font = "700 12.5px " + FONT;
        var pctW = ctx.measureText(pctTxt).width;
        ctx.font = "700 13px " + FONT;
        var dotW = ctx.measureText("·").width;
        ctx.font = "900 14.5px " + FONT;
        var cntW = ctx.measureText(cntTxt).width;
        /* 오른쪽 끝에서부터 퍼센트 — 점(·) — 건수 순서로 8px씩 띄운다 */
        var pctRight = lx + colW;
        var dotRight = pctRight - pctW - 8;
        var cntRight = dotRight - dotW - 8;
        var labelMax = cntRight - cntW - 8 - (lx + 21);
        ctx.fillStyle = "#cfd9e8";
        ctx.font = "800 14px " + FONT;
        ctx.textAlign = "left";
        var label = String(p.label);
        if (ctx.measureText(label).width > labelMax) {
          while (label.length > 1 && ctx.measureText(label + "…").width > labelMax) label = label.slice(0, -1);
          label += "…";
        }
        ctx.fillText(label, lx + 21, yy);
        ctx.textAlign = "right";
        ctx.fillStyle = "#7b8aa2";
        ctx.font = "700 12.5px " + FONT;
        ctx.fillText(pctTxt, pctRight, yy);
        ctx.font = "700 13px " + FONT;
        ctx.fillText("·", dotRight, yy);
        ctx.fillStyle = "#eef3fa";
        ctx.font = "900 14.5px " + FONT;
        ctx.fillText(cntTxt, cntRight, yy);
        ctx.textAlign = "left";
      });
    });
    ctx.textAlign = "left";
    ctx.textBaseline = "alphabetic";
    return y + boxH;
  }

  /* ------------------------------------------------------------
     전체회차 요약 PNG — 닉네임 · 월회차 · 요약 수치 · 전체 회차별 표
     그래프(원형 도표)는 넣지 않는다. 1회차부터 15(20)회차까지 전부 담는다.
     ------------------------------------------------------------ */
  function buildSummaryPng() {
    var s = summarize();
    var rows = [];
    for (var i = 0; i < state.count; i++) {
      var r = state.rounds[i] || blankRound();
      rows.push({ i: i, r: r, c: calc(r), empty: !(r.caseNo || r.expected || r.actual || r.appraisal || r.memo || r.extra) });
    }
    var W = 1080, P = 56, CW = W - P * 2;
    var rowH = 40, headH = 44;
    var tableH = rows.length ? headH + rows.length * rowH : 0;
    var H = P + 132 + 122 + 62 + (tableH ? tableH + 20 : 0) + 96;

    var cv = document.createElement("canvas");
    cv.width = W;
    cv.height = H;
    var ctx = cv.getContext("2d");

    drawPngBackdrop(ctx, W, H);
    var y = drawPngHeader(ctx, W, P, CW, "전체 회차별 요약");

    /* 요약 수치 */
    drawPngKpis(ctx, s, P, CW, y, 104);
    y += 122;

    /* 낙찰가율 차이 요약 — 그래프 없이 글줄로만 */
    ctx.textBaseline = "alphabetic";
    ctx.textAlign = "left";
    ctx.fillStyle = "#9aa9bf";
    var avgTxt = s.avg != null ? "  ·  평균 오차 " + pctText(s.avg) : "";
    var sumLine = "낙찰가율 차이 5% 이내 " + s.b1 + " · 5~10% " + s.b2 + " · 10% 초과 " + s.b3 + " · 기타 " + s.other + avgTxt + "   (물건 " + state.count + "건 기준)";
    var sumSize = 18;
    ctx.font = "800 " + sumSize + "px " + FONT;
    while (sumSize > 12 && ctx.measureText(sumLine).width > CW) {
      sumSize -= 1;
      ctx.font = "800 " + sumSize + "px " + FONT;
    }
    ctx.fillText(sumLine, P, y + 36);
    y += 62;

    /* 회차 표 — 1회차부터 전체 */
    y = drawPngTable(ctx, rows, P, CW, y, headH, rowH);

    /* 꼬리 */
    ctx.fillStyle = "#7b8aa2";
    ctx.font = "800 15px " + FONT;
    ctx.textAlign = "left";
    ctx.fillText("감정가·최저가: 대법원 경매정보 · 매매·전월세: 국토부 실거래(같은 단지·평형·층 기준, 동·호수 미공개) · 환산보증금은 월세×100 추정", P, y + 24);
    ctx.fillStyle = "#d9b25f";
    ctx.font = "900 15px " + FONT;
    ctx.fillText("즐부 물건검색 챌린지 · zlbu.kr/check-sheet.html", P, y + 50);

    return cv;
  }

  function roundRect(ctx, x, y, w, h, r) {
    if (!r) { ctx.beginPath(); ctx.rect(x, y, w, h); return; }
    var rr = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + rr, y);
    ctx.arcTo(x + w, y, x + w, y + h, rr);
    ctx.arcTo(x + w, y + h, x, y + h, rr);
    ctx.arcTo(x, y + h, x, y, rr);
    ctx.arcTo(x, y, x + w, y, rr);
    ctx.closePath();
  }

  function downloadBlob(blob, name) {
    var url = URL.createObjectURL(blob);
    var a = document.createElement("a");
    a.href = url;
    a.download = name;
    document.body.appendChild(a);
    a.click();
    setTimeout(function () { URL.revokeObjectURL(url); a.remove(); }, 1500);
  }

  function savePng() {
    var btn = $("savePng");
    if (btn) btn.disabled = true;
    try {
      var cv = buildSummaryPng();
      cv.toBlob(function (blob) {
        if (!blob) { say("이미지를 만들지 못했습니다"); if (btn) btn.disabled = false; return; }
        var name = pngName();
        var file = null;
        try { file = new File([blob], name, { type: "image/png" }); } catch (e) { file = null; }
        var fallback = function () {
          downloadBlob(blob, name);
          say("전체회차 저장 이미지를 저장했습니다 · " + name, 3200);
          if (btn) btn.disabled = false;
        };
        if (file && navigator.canShare && navigator.canShare({ files: [file] })) {
          navigator.share({ files: [file], title: name, text: (state.nick || "") + " " + (state.label || "") + " 검산도표" })
            .then(function () { if (btn) btn.disabled = false; })
            .catch(function () { fallback(); });
        } else {
          fallback();
        }
        track("check_sheet_png", { rows: state.count });
      }, "image/png");
    } catch (e) {
      if (btn) btn.disabled = false;
      say("이미지를 만들지 못했습니다");
    }
  }

  /* ------------------------------------------------------------
     낙찰가율 그래프 PNG — 챌린저 닉네임 · 월회차 · 요약 수치 · 원형 그래프 2개 (1080px PNG)
     전체회차 표는 넣지 않는다 — 표는 [전체회차 요약 저장]에만 담는다.
     ------------------------------------------------------------ */
  function graphName() {
    return "검산도표-그래프-" + todayISO().replace(/-/g, "") + ".png";
  }

  function buildGraphPng() {
    var s = summarize();
    if (!s.filled) return null;

    var W = 1080, P = 56, CW = W - P * 2;
    var headH = 132, kpiH = 106, boxH = 452, sumH = 62, tailH = 62;
    var H = P + headH + kpiH + 26 + boxH + sumH + tailH + P;

    var cv = document.createElement("canvas");
    cv.width = W;
    cv.height = H;
    var ctx = cv.getContext("2d");

    /* 배경 — 허브 화면과 같은 남색 + 금빛 */
    drawPngBackdrop(ctx, W, H);

    /* 머리 — 챌린저 닉네임 · 월회차 · 날짜 · 건수 */
    var y = drawPngHeader(ctx, W, P, CW, "챌린지 결과 · 낙찰가율 차이 분석");

    /* 요약 수치 */
    drawPngKpis(ctx, s, P, CW, y, kpiH);
    y += kpiH + 26;

    /* 원형 그래프 2개 */
    y = drawPngCharts(ctx, s, P, CW, y, boxH);


    /* 구간 요약 */
    ctx.textBaseline = "alphabetic";
    ctx.fillStyle = "#9aa9bf";
    ctx.font = "800 18px " + FONT;
    ctx.textAlign = "left";
    var avgTxt = s.avg != null ? "  ·  평균 오차 " + pctText(s.avg) : "";
    var sumLine = "낙찰가율 차이 5% 이내 " + s.b1 + " · 5~10% " + s.b2 + " · 10% 초과 " + s.b3 + " · 기타 " + s.other + avgTxt;
    var sumSize = 18;
    while (sumSize > 12 && ctx.measureText(sumLine).width > CW) {
      sumSize -= 1;
      ctx.font = "800 " + sumSize + "px " + FONT;
    }
    ctx.fillText(sumLine, P, y + 42);
    y += sumH;

    /* 꼬리 */
    ctx.fillStyle = "#7b8aa2";
    ctx.font = "800 14px " + FONT;
    ctx.fillText("감정가·최저가: 대법원 경매정보 · 예상가 오차 = |실제 낙찰가 − 낙찰예상가| ÷ 실제 낙찰가", P, y + 24);
    ctx.fillStyle = "#d9b25f";
    ctx.font = "900 15px " + FONT;
    ctx.fillText("즐부 물건검색 챌린지 · zlbu.kr/check-sheet.html", P, y + 52);

    return cv;
  }

  /* 캔버스를 클립보드 이미지로 — 지원하지 않는 브라우저는 조용히 건너뜀 */
  function copyCanvasPng(cv) {
    return new Promise(function (resolve) {
      try {
        if (!(window.ClipboardItem && navigator.clipboard && navigator.clipboard.write) || !window.isSecureContext) {
          resolve(false);
          return;
        }
        var blobPromise = new Promise(function (res, rej) {
          cv.toBlob(function (b) { b ? res(b) : rej(new Error("no blob")); }, "image/png");
        });
        navigator.clipboard.write([new ClipboardItem({ "image/png": blobPromise })])
          .then(function () { resolve(true); })
          .catch(function () { resolve(false); });
      } catch (e) { resolve(false); }
    });
  }

  /* 낙찰가율 그래프 저장만 — 닉네임 · 원형 그래프 2개 */
  function saveGraphFile(btn) {
    var cv;
    try { cv = buildGraphPng(); } catch (e) { cv = null; }
    if (!cv) {
      say("먼저 회차를 입력하세요 — 타경번호·낙찰예상가를 넣으면 그래프가 만들어집니다", 3600);
      return;
    }
    if (btn) btn.disabled = true;
    var name = graphName();
    cv.toBlob(function (blob) {
      if (btn) btn.disabled = false;
      if (!blob) { say("낙찰가율 그래프를 만들지 못했습니다"); return; }
      downloadBlob(blob, name);
      say("그래프 저장 이미지를 저장했습니다 · " + name, 3400);
      track("check_sheet_graph", { mode: "file", rows: state.count });
    }, "image/png");
  }

  /* ------------------------------------------------------------
     공유하기용 통합 PNG — 제목글 + 요약 수치 + 원형 그래프 2개 + 전체회차 표 (1080px 세로 한 장)
     닉네임 20자·20회차에서도 글자 겹침·잘림이 없도록 폭과 높이를 동적으로 잡는다.
     ------------------------------------------------------------ */
  function shareName() {
    var nick = (state.nick || "챌린저").replace(/[\\/:*?"<>|]/g, "").slice(0, 14);
    var label = (state.label || "").replace(/[\\/:*?"<>|]/g, "").replace(/\s+/g, "");
    return "검산도표-공유-" + nick + (label ? "-" + label : "") + "-" + todayISO().replace(/-/g, "") + ".png";
  }

  /* 통합 이미지 제목 — "[즐부 최종 검산도표] 닉네임 · 월/회차" 한 줄(길면 최대 2줄).
     글자 크기를 44→24px로 줄여가며 재고, 한 줄을 넘으면 토큰(긴 닉네임은 글자) 단위로 줄바꿈한다. */
  function layoutShareTitle(ctx, CW) {
    var nick = String(state.nick || "").trim() || "챌린저";
    var label = String(state.label || monthLabel());
    var segs = [
      { t: "[즐부 최종 검산도표]", color: "#d9b25f" },
      { t: " ", color: "#eef3fa" },
      { t: nick, color: "#eef3fa" },
      { t: " · " + label, color: "#f3dda6" }
    ];
    var sizes = [44, 40, 36, 32, 28, 26, 24];
    var best = null;
    for (var si = 0; si < sizes.length; si++) {
      var size = sizes[si];
      ctx.font = "900 " + size + "px " + FONT;
      var tokens = [];
      segs.forEach(function (seg) {
        var t = String(seg.t || "");
        if (!t) return;
        if (ctx.measureText(t).width <= CW) { tokens.push({ t: t, color: seg.color }); return; }
        for (var k = 0; k < t.length; k++) tokens.push({ t: t.charAt(k), color: seg.color });
      });
      var lines = [{ items: [], w: 0 }];
      tokens.forEach(function (tk) {
        var w = ctx.measureText(tk.t).width;
        var cur = lines[lines.length - 1];
        if (cur.w > 0 && cur.w + w > CW) lines.push({ items: [tk], w: w });
        else { cur.items.push(tk); cur.w += w; }
      });
      best = { size: size, lineH: Math.round(size * 1.18), lines: lines };
      if (lines.length <= 2) break;
    }
    best.height = 40 + best.lines.length * best.lineH + 38;
    return best;
  }

  function drawShareHead(ctx, W, P, CW, tl) {
    ctx.textBaseline = "alphabetic";
    ctx.textAlign = "left";
    ctx.fillStyle = "#d9b25f";
    ctx.font = "900 20px " + FONT;
    ctx.fillText("즐부 · 물건검색 챌린지", P, P + 20);

    ctx.textAlign = "right";
    ctx.fillStyle = "#9aa9bf";
    ctx.font = "800 18px " + FONT;
    ctx.fillText(todayISO().replace(/-/g, ".") + " · 물건 " + state.count + "건 기준", W - P, P + 20);

    /* 제목글 — "[즐부 최종 검산도표] 닉네임 · 월/회차" */
    ctx.textAlign = "left";
    var ty = P + 40;
    tl.lines.forEach(function (ln) {
      var x = P;
      ctx.font = "900 " + tl.size + "px " + FONT;
      ln.items.forEach(function (it) {
        ctx.fillStyle = it.color;
        ctx.fillText(it.t, x, ty + tl.size);
        x += ctx.measureText(it.t).width;
      });
      ty += tl.lineH;
    });

    /* 부제 */
    ctx.fillStyle = "#9aa9bf";
    ctx.font = "800 20px " + FONT;
    ctx.fillText("챌린지 결과 · 낙찰가율 차이 분석 · 전체 회차별 요약", P, ty + 26);
    return P + tl.height;
  }

  function buildFullSharePng() {
    var s = summarize();
    var rows = [];
    for (var i = 0; i < state.count; i++) {
      var r = state.rounds[i] || blankRound();
      rows.push({ i: i, r: r, c: calc(r), empty: !(r.caseNo || r.expected || r.actual || r.appraisal || r.memo || r.extra) });
    }
    var W = 1080, P = 56, CW = W - P * 2;
    var kpiH = 104, boxH = 452, rowH = 40, tblHeadH = 44;
    var tableH = rows.length ? tblHeadH + rows.length * rowH + 28 : 0;

    /* 제목 줄 수·글자 크기를 먼저 재어 전체 높이를 정한다 */
    var probe = document.createElement("canvas").getContext("2d");
    var tl = layoutShareTitle(probe, CW);
    var H = P + tl.height + kpiH + 22 + 56 + 24 + boxH + 26 + 38 + (tableH ? tableH + 18 : 0) + 84 + P;

    var cv = document.createElement("canvas");
    cv.width = W;
    cv.height = H;
    var ctx = cv.getContext("2d");

    drawPngBackdrop(ctx, W, H);
    var y = drawShareHead(ctx, W, P, CW, tl);

    /* 요약 수치 4칸 — 낙찰 / 패찰 / 유찰·취소 / 개찰전 */
    drawPngKpis(ctx, s, P, CW, y, kpiH);
    y += kpiH + 22;

    /* 한 줄 낙찰가율 차이 요약 */
    ctx.textBaseline = "alphabetic";
    ctx.textAlign = "left";
    ctx.fillStyle = "#9aa9bf";
    var avgTxt = s.avg != null ? "  ·  평균 오차 " + pctText(s.avg) : "";
    var sumLine = "낙찰가율 차이 5% 이내 " + s.b1 + " · 5~10% " + s.b2 + " · 10% 초과 " + s.b3 + " · 기타 " + s.other + avgTxt + "   (물건 " + state.count + "건 기준)";
    var sumSize = 18;
    ctx.font = "800 " + sumSize + "px " + FONT;
    while (sumSize > 12 && ctx.measureText(sumLine).width > CW) {
      sumSize -= 1;
      ctx.font = "800 " + sumSize + "px " + FONT;
    }
    ctx.fillText(sumLine, P, y + 32);
    y += 56;

    /* 원형 그래프 2개 */
    y = drawPngCharts(ctx, s, P, CW, y, boxH);
    y += 26;

    /* 전체 회차별 요약 표 */
    ctx.textAlign = "left";
    ctx.fillStyle = "#d9b25f";
    roundRect(ctx, P, y + 5, 6, 22, 3);
    ctx.fill();
    ctx.fillStyle = "#eef3fa";
    ctx.font = "900 22px " + FONT;
    ctx.fillText("전체 회차별 요약", P + 18, y + 26);
    ctx.textAlign = "right";
    ctx.fillStyle = "#9aa9bf";
    ctx.font = "800 16px " + FONT;
    ctx.fillText("1회차 ~ " + rows.length + "회차", P + CW, y + 26);
    ctx.textAlign = "left";
    y += 38;
    if (rows.length) y = drawPngTable(ctx, rows, P, CW, y, tblHeadH, rowH);
    y += 18;

    /* 출처 푸터 */
    ctx.textBaseline = "alphabetic";
    ctx.textAlign = "left";
    ctx.fillStyle = "#7b8aa2";
    var fine = "감정가·최저가: 대법원 경매정보 · 매매·전월세: 국토부 실거래(같은 단지·평형·층 기준, 동·호수 미공개) · 환산보증금은 월세×100 추정 · 예상가 오차 = |실제 낙찰가 − 낙찰예상가| ÷ 실제 낙찰가";
    var fineSize = 15;
    ctx.font = "800 " + fineSize + "px " + FONT;
    while (fineSize > 10 && ctx.measureText(fine).width > CW) {
      fineSize -= 1;
      ctx.font = "800 " + fineSize + "px " + FONT;
    }
    ctx.fillText(fine, P, y + 22);
    ctx.fillStyle = "#d9b25f";
    ctx.font = "900 15px " + FONT;
    ctx.fillText("즐부 물건검색 챌린지 · zlbu.kr/check-sheet.html", P, y + 50);

    return cv;
  }

  /* 공유하기 — 제목글 + 그래프 2개 + 전체회차 표를 한 장으로 합친 PNG를 공유/저장 */
  function shareAll(btn) {
    var s = summarize();
    if (!s.filled) {
      say("먼저 회차를 입력하세요 — 타경번호·낙찰예상가를 넣으면 공유 이미지가 만들어집니다", 3600);
      return;
    }
    var cv;
    try { cv = buildFullSharePng(); } catch (e) { cv = null; }
    if (!cv) { say("공유용 이미지를 만들지 못했습니다", 3200); return; }
    if (btn) btn.disabled = true;
    var name = shareName();
    var done = function () { if (btn) btn.disabled = false; };
    cv.toBlob(function (blob) {
      if (!blob) { say("공유용 이미지를 만들지 못했습니다"); done(); return; }
      var file = null;
      try { file = new File([blob], name, { type: "image/png" }); } catch (e) { file = null; }
      var fallback = function () {
        downloadBlob(blob, name);
        copyCanvasPng(cv).then(function (ok) {
          say(ok
            ? "공유용 통합 이미지를 저장하고 클립보드에 복사했습니다 — 바로 붙여넣기(Ctrl+V)"
            : "공유용 통합 이미지를 저장했습니다 · " + name, 4400);
          done();
        });
      };
      var canShare = !!(file && navigator.share && navigator.canShare && navigator.canShare({ files: [file] }));
      if (canShare) {
        navigator.share({
          files: [file],
          title: "[즐부 최종 검산도표] " + (state.nick || "챌린저") + " · " + (state.label || ""),
          text: "즐부 최종 검산도표 · 챌린지 결과와 낙찰가율 차이 · 전체 회차별 요약"
        })
          .then(function () { done(); })
          .catch(function (err) {
            if (err && err.name === "AbortError") { say("공유를 취소했습니다"); done(); }
            else fallback();
          });
      } else {
        fallback();
      }
      track("check_sheet_share_all", { mode: canShare ? "share" : "download", rows: state.count });
    }, "image/png");
  }

  function summaryText() {
    var s = summarize();
    var lines = [];
    lines.push("[즐부 최종 검산도표] " + (state.nick || "챌린저") + " · " + (state.label || ""));
    lines.push("낙찰 " + s.nak + " · 패찰 " + s.pae + " · 유찰·취소 " + s.etc + " · 개찰전 " + s.before + " (물건 " + state.count + "건)");
    lines.push("낙찰가율 차이 5% 이내 " + s.b1 + " · 5~10% " + s.b2 + " · 10% 초과 " + s.b3 + " · 기타 " + s.other +
      (s.avg != null ? " · 평균 오차 " + pctText(s.avg) : ""));
    var rows = [];
    for (var i = 0; i < state.count; i++) {
      var r = state.rounds[i];
      if (!r) continue;
      var c = calc(r);
      if (!(r.caseNo || r.expected || r.actual)) continue;
      var one = (i + 1) + "회차 " + (caseNoText(r) || "-") + " 예상 " + (c.ex != null ? manwonText(c.ex) : "-") +
        " / 실제 " + (c.ac != null ? manwonText(c.ac) : "-") +
        (c.diff != null ? " / 차이 " + signed(c.diff) : "") +
        (c.err != null ? " / 오차 " + pctText(c.err) : "") +
        " → " + (c.result || "미입력");
      if (r.memo) one += " · " + r.memo;
      rows.push(one);
    }
    if (rows.length) { lines.push(""); lines = lines.concat(rows); }
    return lines.join("\n");
  }

  function copyText(text) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      return navigator.clipboard.writeText(text).then(function () { return true; }).catch(function () { return legacyCopy(text); });
    }
    return Promise.resolve(legacyCopy(text));
  }
  function legacyCopy(text) {
    try {
      var ta = document.createElement("textarea");
      ta.value = text;
      ta.setAttribute("readonly", "");
      ta.style.cssText = "position:fixed;top:-1000px;left:-1000px;opacity:0";
      document.body.appendChild(ta);
      ta.select();
      var ok = document.execCommand("copy");
      ta.remove();
      return ok;
    } catch (e) { return false; }
  }

  /* ------------------------------------------------------------
     이벤트
     ------------------------------------------------------------ */
  function bind() {
    var nick = $("csNick");
    var label = $("csLabel");
    var rounds = $("rounds");

    if (nick) {
      nick.value = state.nick;
      nick.addEventListener("input", function () { state.nick = nick.value; save(); });
    }
    if (label) {
      label.value = state.label;
      label.addEventListener("input", function () { state.label = label.value; save(); });
    }

    if (rounds) {
      rounds.addEventListener("input", function (e) {
        var input = e.target.closest("input[data-f]");
        if (!input) return;
        var card = input.closest(".cs-round");
        if (!card) return;
        var i = Number(card.getAttribute("data-i"));
        var f = input.getAttribute("data-f");
        state.rounds[i][f] = input.value;
        if (f === "actual") {
          /* 실제 낙찰가를 넣으면 기타사항은 비운다 — 엑셀도 둘을 같이 쓰지 않는다 */
          if (num(input.value) > 0 && state.rounds[i].extra) {
            state.rounds[i].extra = "";
            state.rounds[i].autoExtra = false;
          }
          renderTrack(i);
        }
        if (f === "caseNo" || f === "itemNo") {
          /* 타경번호·물건번호를 바꾸면 앞서 채운 값은 다른 물건의 값 */
          dropFilledIfChanged(i);
        }
        syncCard(i);
        updateSummary();
        save();
      });

      rounds.addEventListener("keydown", function (e) {
        if (e.key !== "Enter") return;
        var input = e.target.closest('input[data-f="caseNo"]');
        if (!input) return;
        e.preventDefault();
        var card = input.closest(".cs-round");
        fillCase(Number(card.getAttribute("data-i")));
      });

      rounds.addEventListener("change", function (e) {
        var csel = e.target.closest("select[data-court]");
        if (csel) {
          var card0 = csel.closest(".cs-round");
          var i0 = Number(card0.getAttribute("data-i"));
          state.rounds[i0].court = csel.value;
          save();
          return;
        }
        var input = e.target.closest('input[data-f="caseNo"]');
        if (!input) return;
        var card = input.closest(".cs-round");
        var i = Number(card.getAttribute("data-i"));
        var r = state.rounds[i];
        if (!r.caseNo) return;
        if (r.track && r.track.item && r.track.item.caseNo === (parseCaseNo(r.caseNo) || {}).canonical &&
          (Number(r.track.item.objNo) || 1) === (itemNoOf(r) || 1)) return;
        /* 카드에 법원이 이미 정해진 경우에만 불러나가며 자동채움 — 처음 찾을 때는 [자동채움] */
        if (!r.court) return;
        if (r.address || r.appraisal) return; /* 이미 채운 카드는 건드리지 않는다 */
        fillCase(i);
      });

      rounds.addEventListener("click", function (e) {
        var alt = e.target.closest("[data-alt-pick]");
        if (alt) {
          var acard = alt.closest(".cs-round");
          var ai = Number(acard.getAttribute("data-i"));
          var ar = state.rounds[ai];
          var k = Number(alt.getAttribute("data-alt-pick")) || 0;
          if (!ar.altCourts || !ar.altCourts[k]) return;
          ar.altPick = k;
          applyMatch(ai, ar.altCourts[k]);
          save(true);
          syncInputs(ai);
          updateSummary();
          cardMsg(ai, amwonMsg(ar), "is-ok");
          trackOne(ai, { silent: true });
          return;
        }
        var chip = e.target.closest("[data-extra]");
        if (chip) {
          var card = chip.closest(".cs-round");
          var i = Number(card.getAttribute("data-i"));
          var v = chip.getAttribute("data-extra");
          var r = state.rounds[i];
          var nextExtra = v === "없음" ? "" : v;
          /* 유찰·취소·개찰전은 낙찰가가 없는 회차 — 엑셀 안내처럼 실제 낙찰가를 비운다 */
          if (nextExtra && r.actual) {
            r.actual = "";
            say("실제 낙찰가를 비웠습니다 — 기타사항 " + nextExtra + " 회차", 2400);
          }
          r.extra = nextExtra;
          r.autoExtra = false;
          syncInputs(i);
          syncCard(i);
          updateSummary();
          save();
          return;
        }
        var btn = e.target.closest("[data-act]");
        if (!btn) return;
        var c2 = btn.closest(".cs-round");
        var idx = Number(c2.getAttribute("data-i"));
        if (btn.getAttribute("data-act") === "fill") fillCase(idx);
        if (btn.getAttribute("data-act") === "refresh") {
          btn.disabled = true;
          btn.textContent = "확인 중…";
          trackOne(idx, { silent: false }).then(function () {
            btn.disabled = false;
            btn.textContent = "다시 확인";
            say("물건 추적을 다시 확인했습니다");
          });
        }
      });
    }

    var toggle = $("toggleCount");
    if (toggle) {
      toggle.addEventListener("click", function () {
        state.count = state.count === MAX_ROUNDS ? BASE_ROUNDS : MAX_ROUNDS;
        save(true);
        renderCards();
        updateSummary();
        if (state.count === MAX_ROUNDS) say("20건으로 늘렸습니다 — 15건까지 입력한 값은 그대로입니다");
        else say("15건으로 줄였습니다 — 16~20회차 입력은 저장돼 있습니다");
      });
    }

    var png = $("savePng");
    if (png) png.addEventListener("click", savePng);

    var graphFile = $("saveGraphFile");
    if (graphFile) graphFile.addEventListener("click", function () { saveGraphFile(graphFile); });

    var shareAllBtn = $("shareAllBtn");
    if (shareAllBtn) shareAllBtn.addEventListener("click", function () { shareAll(shareAllBtn); });

    var copy = $("copySummary");
    if (copy) {
      copy.addEventListener("click", function () {
        copyText(summaryText()).then(function (ok) {
          say(ok ? "요약제목을 복사했습니다 — 카페·카톡에 붙여넣기" : "복사하지 못했습니다", 3000);
        });
      });
    }

    var refresh = $("refreshAll");
    if (refresh) refresh.addEventListener("click", function () { refreshAll(false); });

    var reset = $("resetAll");
    if (reset) {
      reset.addEventListener("click", function () {
        if (!window.confirm("이 기기에 저장된 검산도표 입력을 모두 지웁니다. 계속할까요?")) return;
        var nickKeep = state.nick, labelKeep = state.label;
        state.rounds = [];
        for (var i = 0; i < MAX_ROUNDS; i++) state.rounds.push(blankRound());
        state.count = BASE_ROUNDS;
        state.nick = nickKeep;
        state.label = labelKeep;
        save(true);
        renderCards();
        updateSummary();
        say("입력을 지웠습니다");
      });
    }

    window.addEventListener("resize", function () { updateSummary(); });
  }

  /* ------------------------------------------------------------
     시작
     ------------------------------------------------------------ */
  function start() {
    loadState();
    bind();
    renderCards();
    updateSummary();
    var sd = $("saveState");
    if (sd && state.savedAt) sd.textContent = "저장본 불러옴 · " + clockText(new Date(state.savedAt));

    /* 물건분석에서 [검산도표에 넣기]로 들어왔을 때 — 그 회차를 짚어 준다 */
    var filled = 0;
    try { filled = parseInt(new URLSearchParams(window.location.search || "").get("filled"), 10) || 0; } catch (e) {}
    if (filled > 0 && filled <= MAX_ROUNDS) {
      if (filled > state.count) {
        state.count = MAX_ROUNDS;
        save(true);
        renderCards();
        updateSummary();
      }
      setTimeout(function () {
        var el = cardEl(filled - 1);
        if (el) {
          el.classList.add("is-new");
          el.scrollIntoView({ block: "center" });
          setTimeout(function () { el.classList.remove("is-new"); }, 7000);
        }
        say(filled + "회차에 물건분석 결과를 넣었습니다 — 낙찰예상가·메모만 채우세요", 4600);
      }, 350);
      try { window.history.replaceState(null, "", window.location.pathname); } catch (e) {}
    }

    /* 페이지를 열면 저장된 타경번호의 추적을 최신으로 — 오래된 것만, 조용히 */
    var hasCase = state.rounds.slice(0, state.count).some(function (r) { return r && r.caseNo; });
    if (hasCase) {
      var newest = 0;
      state.rounds.slice(0, state.count).forEach(function (r) {
        if (r && r.trackAt > newest) newest = r.trackAt;
      });
      var ts = $("trackState");
      if (ts) ts.textContent = (newest ? "저장된 물건 추적 · " + clockText(newest) + " 기준" : "저장된 타경번호의 물건 추적을 확인합니다") +
        " — 오래된 것은 열 때·[전체 추적 새로고침]으로 최신 실거래를 다시 받습니다.";
      setTimeout(function () { refreshAll(true); }, 700);
    }

    initHistory();
  }

  /* ------------------------------------------------------------
     검산도표 누적 기록 (로그인 시 서버 동기화)
     ------------------------------------------------------------ */
  function readHistory() {
    try {
      var raw = localStorage.getItem(HIST_KEY);
      var list = raw ? JSON.parse(raw) : [];
      return Array.isArray(list) ? list : [];
    } catch (e) { return []; }
  }

  function writeHistory(list) {
    try {
      localStorage.setItem(HIST_KEY, JSON.stringify(list.slice(0, 40)));
      return true;
    } catch (e) { return false; }
  }

  function escHist(s) {
    return String(s == null ? "" : s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  }

  function renderHistory() {
    var box = $("csHistoryList");
    var cnt = $("csHistoryCount");
    if (!box) return;
    var list = readHistory();
    if (cnt) cnt.textContent = list.length + "건";
    if (!list.length) {
      box.innerHTML = '<p class="cs-hist__empty">아직 누적 저장된 검산도표가 없습니다. 위 버튼을 누르면 로그인 계정에 차곡차곡 쌓입니다.</p>';
      return;
    }
    var html = "";
    list.forEach(function (h) {
      var dt = h.savedAt ? new Date(h.savedAt) : null;
      var ds = dt && !isNaN(dt.getTime())
        ? (dt.getMonth() + 1) + "." + dt.getDate() + " " + String(dt.getHours()).padStart(2, "0") + ":" + String(dt.getMinutes()).padStart(2, "0")
        : "";
      var title = (h.label || "검산도표") + (h.nick ? " · " + h.nick : "");
      var sub = "입력 " + (h.filled || 0) + "/" + (h.count || 15) + "건 · 낙찰 " + (h.nak || 0) + " · 패찰 " + (h.pae || 0) + (ds ? " · " + ds : "");
      html += '<div class="cs-hist__row">' +
        '<div class="cs-hist__info"><b>' + escHist(title) + '</b><small>' + escHist(sub) + '</small></div>' +
        '<div class="cs-hist__acts">' +
          '<button type="button" class="cs-hist__btn" data-hist-load="' + escHist(h.id) + '">불러오기</button>' +
          '<button type="button" class="cs-hist__btn is-del" data-hist-del="' + escHist(h.id) + '">삭제</button>' +
        '</div>' +
      '</div>';
    });
    box.innerHTML = html;
  }

  function saveToHistory() {
    var filled = 0, nak = 0, pae = 0;
    state.rounds.slice(0, state.count).forEach(function (r) {
      if (!r) return;
      if (r.caseNo || r.addr || r.appraisal || r.expected || r.actual) filled += 1;
      var c = calc(r);
      if (c && c.result === "낙찰") nak += 1;
      else if (c && c.result === "패찰") pae += 1;
    });
    if (!filled) {
      say("먼저 타경번호나 물건 내용을 1건 이상 입력해 주세요", 3200);
      return;
    }
    var list = readHistory();
    var now = Date.now();
    var item = {
      id: "cs_" + now + "_" + Math.random().toString(36).slice(2, 6),
      nick: state.nick || "",
      label: state.label || "",
      count: state.count,
      filled: filled,
      nak: nak,
      pae: pae,
      rounds: JSON.parse(JSON.stringify(state.rounds)),
      savedAt: now
    };
    list.unshift(item);
    writeHistory(list);
    renderHistory();
    var loggedIn = window.ZLBU_AUTH && window.ZLBU_AUTH.isLoggedIn && window.ZLBU_AUTH.isLoggedIn();
    say(loggedIn ? "내 계정 누적 기록에 저장했습니다 (" + filled + "건)" : "이 기기에 누적 저장했습니다 · 로그인하면 계정에 이어집니다", 3600);
  }

  function initHistory() {
    renderHistory();
    var saveBtn = $("saveHistoryBtn");
    if (saveBtn) saveBtn.addEventListener("click", saveToHistory);
    var box = $("csHistoryList");
    if (box) {
      box.addEventListener("click", function (ev) {
        var btn = ev.target && ev.target.closest ? ev.target.closest("button") : null;
        if (!btn) return;
        var loadId = btn.getAttribute("data-hist-load");
        if (loadId) {
          var list = readHistory();
          var hit = list.find(function (x) { return x && x.id === loadId; });
          if (!hit) return;
          state.nick = hit.nick || "";
          state.label = hit.label || state.label;
          state.count = Number(hit.count) === MAX_ROUNDS ? MAX_ROUNDS : 15;
          state.rounds = [];
          for (var i = 0; i < MAX_ROUNDS; i++) {
            var src = (hit.rounds && hit.rounds[i]) || {};
            var base = blankRound();
            Object.keys(base).forEach(function (k) {
              if (src[k] !== undefined && src[k] !== null) base[k] = src[k];
            });
            state.rounds.push(base);
          }
          if ($("csNick")) $("csNick").value = state.nick;
          if ($("csLabel")) $("csLabel").value = state.label;
          save(true);
          renderCards();
          updateSummary();
          say("저장된 검산도표를 불러왔습니다", 3000);
          return;
        }
        var delId = btn.getAttribute("data-hist-del");
        if (delId) {
          try {
            var tombRaw = localStorage.getItem(HIST_TOMB);
            var tomb = tombRaw ? JSON.parse(tombRaw) : {};
            if (!tomb || typeof tomb !== "object") tomb = {};
            tomb[delId] = Date.now();
            localStorage.setItem(HIST_TOMB, JSON.stringify(tomb));
          } catch (e) {}
          writeHistory(readHistory().filter(function (x) { return x && x.id !== delId; }));
          renderHistory();
          say("저장된 기록을 지웠습니다", 2400);
        }
      });
    }
    window.addEventListener("zlbu:sheet-synced", function () {
      loadState();
      if ($("csNick")) $("csNick").value = state.nick;
      if ($("csLabel")) $("csLabel").value = state.label;
      renderCards();
      updateSummary();
    });
    window.addEventListener("zlbu:sheet-hist-synced", renderHistory);
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start);
  else start();
})();
