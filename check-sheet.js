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
   4) localStorage 저장 · 15건 ↔ 20건 전환 · 도표 2개 실시간 · 결과 카드 PNG.
   ============================================================ */
(function () {
  "use strict";

  var API = String(window.ZLBU_ANALYZE_API || "https://zlbu-auction-api.vercel.app").replace(/\/+$/, "");
  var KEY = "zlbu_check_sheet_v1";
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
      track: null, trackAt: 0
    };
  }

  var state = {
    nick: "", label: monthLabel(), court: "", count: BASE_ROUNDS,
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
      if (typeof d.court === "string") state.court = d.court;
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
          v: 1, nick: state.nick, label: state.label, court: state.court,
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
    var ap = num(r.appraisal), ex = num(r.expected), ac = num(r.actual);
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
      '  <div class="cs-row">' +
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
      if (sel) { sel.innerHTML = courtOptionsHtml("위 검산 정보의 법원 그대로"); setCourtValue(sel, state.rounds[k].court); }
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
  }

  function renderVals(i) {
    var el = cardEl(i);
    if (!el) return;
    var c = calc(state.rounds[i]);
    var box = el.querySelector("[data-vals]");
    var items = [
      { k: "감정가", v: c.ap != null ? manwonText(c.ap) : "—", cls: c.ap != null ? "" : "is-empty" },
      { k: "최저가", v: num(state.rounds[i].minBid) > 0 ? manwonText(num(state.rounds[i].minBid)) : "—", cls: num(state.rounds[i].minBid) > 0 ? "" : "is-empty" },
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
    var court = (r && r.court) || state.court;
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
    var anLink = '<button class="cs-anlink" type="button" data-act="anrun">물건분석 열기 →</button>';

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
    var actual = num(r.actual);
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

  function trackOne(i, opts) {
    opts = opts || {};
    var r = state.rounds[i];
    if (!r || !r.caseNo) return Promise.resolve(false);
    var court = r.court || state.court;
    if (!court) {
      if (!opts.silent) cardMsg(i, "법원을 먼저 골라 주세요 — 물건 추적에 필요합니다.", "is-warn");
      return Promise.resolve(false);
    }
    var cn = parseCaseNo(r.caseNo);
    if (!cn) return Promise.resolve(false);

    var after = r.saleDate || (r.track && r.track.item && r.track.item.saleDate) || "";
    var url = API + "/api/analyze?kind=track&caseNo=" + encodeURIComponent(cn.canonical) +
      "&court=" + encodeURIComponent(court) + "&itemNo=" + (itemNoOf(r) || 1) +
      "&after=" + encodeURIComponent(after) + "&price=" + encodeURIComponent(num(r.actual) || "");

    return fetchJson(url, 40000).then(function (json) {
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
      if (!(r.court || state.court)) continue;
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
    /* 카드에서 고른 법원이 있으면 그 법원 — 다른 법원 사건을 섞어도 된다 */
    var court = r.court || state.court;
    if (!court) {
      cardMsg(i, "법원을 먼저 골라 주세요. (위 검산 정보의 법원)", "is-warn");
      var sel = $("csCourt");
      if (sel) { sel.focus(); sel.style.borderColor = "rgba(255,122,60,.8)"; setTimeout(function () { sel.style.borderColor = ""; }, 1600); }
      return Promise.resolve(false);
    }
    var el = cardEl(i);
    var btn = el && el.querySelector('[data-act="fill"]');
    if (btn) { btn.disabled = true; btn.textContent = "조회 중…"; }
    cardMsg(i, "대법원 경매정보를 조회합니다 · 약 5~10초", "");

    var url = API + "/api/analyze?caseNo=" + encodeURIComponent(cn.canonical) +
      "&court=" + encodeURIComponent(court) + "&itemNo=" + wantItem;

    var job = fetchJson(url, API_TIMEOUT).then(function (json) {
      FILLING[i] = null;
      if (btn) { btn.disabled = false; btn.textContent = "자동채움"; }
      var ce = json && json.meta && json.meta.courtError;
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
        } else if (ce && ce.code === "NOT_FOUND") {
          msg = "선택한 법원(" + court + ")에서 사건 " + cn.canonical + "을(를) 찾지 못했습니다. 다른 법원 사건이면 [세부값 직접 수정]의 법원에서 그 법원을 골라 다시 눌러 주세요.";
        } else if (ce && ce.code === "COURT_NOT_FOUND") {
          msg = "법원 이름을 확인하지 못했습니다 — 위에서 다시 골라 주세요.";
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
      if (item.court) { r.court = item.court; syncCourtSelect(item.court); }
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
        (num(r.actual) > 0 ? "" : " · 실제 낙찰가는 개찰 뒤 직접 입력하세요"), note.length ? "is-ok" : "");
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

  function fillCourtSelect() {
    var sel = $("csCourt");
    if (!sel) return;
    sel.innerHTML = courtOptionsHtml();
    if (state.court) syncCourtSelect(state.court);
  }

  function normalizeCourtName(v) {
    return String(v || "").replace(/\s+/g, "").replace(/지법/g, "지방법원");
  }
  function syncCourtSelect(fullName) {
    var sel = $("csCourt");
    if (!sel || !fullName) return;
    var target = normalizeCourtName(fullName);
    var found = "";
    Array.prototype.forEach.call(sel.options, function (o) {
      if (!o.value) return;
      var v = normalizeCourtName(o.value);
      if (v === target) found = o.value;
      else if (!found && (target.endsWith(v) || v.endsWith(target))) found = o.value;
    });
    if (!found) {
      /* 목록에 없는 표기(예: 인천지법 부천지원) — 그대로 하나 더 넣는다 */
      var opt = document.createElement("option");
      opt.value = fullName;
      opt.textContent = fullName;
      sel.appendChild(opt);
      found = fullName;
    }
    sel.value = found;
    state.court = found;
  }

  /* ------------------------------------------------------------
     결과 카드 PNG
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

  function buildPng() {
    var s = summarize();
    var rows = [];
    for (var i = 0; i < state.count; i++) {
      var r = state.rounds[i];
      if (!r) continue;
      if (!(r.caseNo || r.expected || r.actual || r.appraisal || r.memo)) continue;
      rows.push({ i: i, r: r, c: calc(r) });
    }
    var W = 1080, P = 56, CW = W - P * 2;
    var rowH = 40, headH = 44;
    var tableH = rows.length ? headH + rows.length * rowH : 0;
    var H = P + 116 + 122 + 438 + 92 + (tableH ? tableH + 28 : 0) + 96;

    var cv = document.createElement("canvas");
    cv.width = W;
    cv.height = H;
    var ctx = cv.getContext("2d");

    /* 배경 */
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

    var y = P;
    /* 머리 */
    ctx.textAlign = "left";
    ctx.textBaseline = "alphabetic";
    ctx.fillStyle = "#d9b25f";
    ctx.font = "900 20px " + FONT;
    ctx.fillText("즐부 · 최종 검산도표", P, y + 18);
    ctx.fillStyle = "#eef3fa";
    ctx.font = "900 46px " + FONT;
    ctx.fillText(state.nick || "챌린저", P, y + 74);
    ctx.fillStyle = "#9aa9bf";
    ctx.font = "800 20px " + FONT;
    ctx.textAlign = "right";
    ctx.fillText((state.label || "") + "  ·  " + todayISO().replace(/-/g, "."), W - P, y + 18);
    ctx.fillText("물건 " + state.count + "건 기준", W - P, y + 50);
    ctx.textAlign = "left";
    y += 116;

    /* KPI */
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
      roundRect(ctx, x, y, bw, 104, 16);
      ctx.fill();
      ctx.strokeStyle = "rgba(255,255,255,.08)";
      ctx.lineWidth = 1;
      roundRect(ctx, x, y, bw, 104, 16);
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
    y += 122;

    /* 도표 2개 */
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
    var boxW = (CW - 24) / 2, boxH = 438;
    var charts = [
      { title: "1. 챌린지 결과", sub: "낙·패찰 건수", parts: rParts, donut: true },
      { title: "2. 낙찰가율 차이 분석", sub: "예상가 오차 구간", parts: dParts, donut: false }
    ];
    charts.forEach(function (ch, idx) {
      var x = P + idx * (boxW + 24);
      ctx.fillStyle = "rgba(255,255,255,.035)";
      roundRect(ctx, x, y, boxW, boxH, 18);
      ctx.fill();
      ctx.strokeStyle = "rgba(255,255,255,.07)";
      ctx.stroke();
      ctx.fillStyle = "#eef3fa";
      ctx.font = "900 22px " + FONT;
      ctx.textAlign = "left";
      ctx.fillText(ch.title, x + 22, y + 36);
      ctx.fillStyle = "#7b8aa2";
      ctx.font = "800 14px " + FONT;
      ctx.fillText(ch.sub, x + 22, y + 58);
      var total = ch.parts.reduce(function (a, p) { return a + p.value; }, 0);
      var cy = y + 78 + 132;
      var noErr = !ch.donut && s.b1 + s.b2 + s.b3 === 0;
      drawPieAt(ctx, x + boxW / 2, cy, 132, noErr ? [] : ch.parts, noErr ? 0 : total, { donut: ch.donut, shadow: !ch.donut });
      /* 범례 */
      var ly = y + 78 + 274;
      var colW = (boxW - 44) / 2;
      ch.parts.forEach(function (p, k) {
        var lx = x + 22 + (k % 2) * colW;
        var line = Math.floor(k / 2);
        var yy = ly + line * 26;
        ctx.fillStyle = p.color;
        roundRect(ctx, lx, yy - 11, 12, 12, 3);
        ctx.fill();
        ctx.fillStyle = "#cfd9e8";
        ctx.font = "800 15px " + FONT;
        ctx.textAlign = "left";
        ctx.fillText(p.label, lx + 20, yy);
        var share = total > 0 ? Math.round((p.value / total) * 100) : 0;
        ctx.fillStyle = "#eef3fa";
        ctx.font = "900 15px " + FONT;
        ctx.textAlign = "right";
        ctx.fillText(p.value + "건", lx + colW - 44, yy);
        ctx.fillStyle = "#7b8aa2";
        ctx.font = "700 13px " + FONT;
        ctx.fillText(share + "%", lx + colW - 10, yy);
        ctx.textAlign = "left";
      });
    });
    y += boxH + 4;

    /* 구간 요약 */
    ctx.fillStyle = "#9aa9bf";
    ctx.font = "800 18px " + FONT;
    ctx.textAlign = "left";
    var avgTxt = s.avg != null ? "  ·  평균 오차 " + pctText(s.avg) : "";
    ctx.fillText("낙찰가율 차이 5% 이내 " + s.b1 + " · 5~10% " + s.b2 + " · 10% 초과 " + s.b3 + " · 기타 " + s.other + avgTxt + "   (물건 " + state.count + "건 기준)", P, y + 52);
    y += 92;

    /* 회차 표 */
    if (rows.length) {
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
          num(row.r.minBid) > 0 ? manwonText(num(row.r.minBid)) : "—",
          c.ex != null ? manwonText(c.ex) : "—",
          c.ac != null ? manwonText(c.ac) : "—",
          c.diff != null ? signed(c.diff) : "—",
          c.err != null ? pctText(c.err) : "—",
          c.result || "미입력"
        ];
        vals.forEach(function (v, k) {
          var col = cols[k];
          var isResult = k === 8;
          ctx.fillStyle = isResult
            ? (c.result === "낙찰" ? "#9af0c4" : c.result === "패찰" ? "#ffc0a0" : c.result ? "#cfd9e8" : "#55647c")
            : (k === 6 && c.diff != null ? "#f3dda6" : k === 7 && c.err != null ? "#9af0c4" : "#cfd9e8");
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
      ctx.lineTo(W - P, y - rows.length * rowH - 2);
      ctx.stroke();
      y += 24;
    }

    /* 꼬리 */
    ctx.fillStyle = "#7b8aa2";
    ctx.font = "800 15px " + FONT;
    ctx.textAlign = "left";
    ctx.fillText("감정가·최저가: 대법원 경매정보 · 매매·전월세: 국토부 실거래(같은 단지·평형·층 기준, 동·호수 미공개) · 환산보증금은 월세×100 추정", P, y + 24);
    ctx.fillStyle = "#d9b25f";
    ctx.font = "900 15px " + FONT;
    ctx.fillText("즐부 물건검색 챌린지 · zlbu.github.io/zlbu/check-sheet.html", P, y + 50);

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

  function savePng() {
    var btn = $("savePng");
    if (btn) btn.disabled = true;
    try {
      var cv = buildPng();
      cv.toBlob(function (blob) {
        if (!blob) { say("이미지를 만들지 못했습니다"); if (btn) btn.disabled = false; return; }
        var name = pngName();
        var file = null;
        try { file = new File([blob], name, { type: "image/png" }); } catch (e) { file = null; }
        var fallback = function () {
          var url = URL.createObjectURL(blob);
          var a = document.createElement("a");
          a.href = url;
          a.download = name;
          document.body.appendChild(a);
          a.click();
          setTimeout(function () { URL.revokeObjectURL(url); a.remove(); }, 1500);
          say("결과 카드 이미지를 저장했습니다 · " + name, 3200);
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
    var court = $("csCourt");
    var rounds = $("rounds");

    if (nick) {
      nick.value = state.nick;
      nick.addEventListener("input", function () { state.nick = nick.value; save(); });
    }
    if (label) {
      label.value = state.label;
      label.addEventListener("input", function () { state.label = label.value; save(); });
    }
    if (court) {
      court.addEventListener("change", function () { state.court = court.value; save(); });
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
        if (!state.court && !r.court) return; /* 법원을 고르기 전에는 조용히 둔다 */
        if (r.address || r.appraisal) return; /* 이미 채운 카드는 건드리지 않는다 */
        fillCase(i);
      });

      rounds.addEventListener("click", function (e) {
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
        if (btn.getAttribute("data-act") === "anrun") {
          var rr = state.rounds[idx];
          var pp = parseCaseNo(rr.caseNo);
          anOpenCase((pp && pp.canonical) || rr.caseNo, itemNoOf(rr) || 1, rr.court || state.court);
        }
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

    var copy = $("copySummary");
    if (copy) {
      copy.addEventListener("click", function () {
        copyText(summaryText()).then(function (ok) {
          say(ok ? "요약을 복사했습니다 — 카페·카톡에 붙여넣기" : "복사하지 못했습니다", 3000);
        });
      });
    }

    var refresh = $("refreshAll");
    if (refresh) refresh.addEventListener("click", function () { refreshAll(false); });

    var reset = $("resetAll");
    if (reset) {
      reset.addEventListener("click", function () {
        if (!window.confirm("이 기기에 저장된 검산도표 입력을 모두 지웁니다. 계속할까요?")) return;
        var nickKeep = state.nick, labelKeep = state.label, courtKeep = state.court;
        state.rounds = [];
        for (var i = 0; i < MAX_ROUNDS; i++) state.rounds.push(blankRound());
        state.count = BASE_ROUNDS;
        state.nick = nickKeep;
        state.label = labelKeep;
        state.court = courtKeep;
        save(true);
        renderCards();
        updateSummary();
        say("입력을 지웠습니다");
      });
    }

    window.addEventListener("resize", function () { updateSummary(); });
  }

  /* ------------------------------------------------------------
     인라인 물건분석 — 이 화면 안에서 타경번호/공매를 분석하고
     회차별 기록에 바로 넣는다. (물건분석 페이지로 나가지 않는다)
       · 법원 자동 검색  {API}/api/analyze?kind=court&caseNo=…&itemNo=…
       · 경매 분석       {API}/api/analyze?caseNo=…&court=…&itemNo=…
       · 공매 검색/분석  {API}/api/analyze?kind=gongmae&q=… / &no=…
     ------------------------------------------------------------ */
  var AN = {
    mode: "auction", busy: false, token: 0,
    report: null, meta: null, kind: "auction", court: "",
    matches: [], pick: 0
  };
  var AN_WAIT = 45000;

  function anMsg(text, kind) {
    var p = $("csAnMsg");
    if (!p) return;
    if (!text) { p.hidden = true; p.textContent = ""; p.className = "cs-msg"; return; }
    p.hidden = false;
    p.textContent = text;
    p.className = "cs-msg" + (kind ? " " + kind : "");
  }

  function anBusy(on, label) {
    AN.busy = !!on;
    var b = $("csAnGo");
    if (b) { b.disabled = !!on; b.textContent = on ? (label || "분석 중…") : "분석하기"; }
  }

  function anResultBox() { return $("csAnResult"); }

  function anScroll() {
    var sec = $("csAnSec");
    try { if (sec) sec.scrollIntoView({ block: "start", behavior: "smooth" }); } catch (e) {}
  }

  /* "4억 4,400만" → 44400 (만원) — 검산도표 금액칸과 같은 단위 */
  function anManwon(text) {
    var s = String(text == null ? "" : text).replace(/\s+/g, "");
    var v = 0, hit = false;
    var eok = s.match(/([\d,]+)억/);
    if (eok) { v += Number(eok[1].replace(/,/g, "")) * 10000; hit = true; }
    var man = s.match(/([\d,]+)만/);
    if (man) { v += Number(man[1].replace(/,/g, "")); hit = true; }
    if (!hit) {
      var d = s.replace(/[^0-9]/g, "");
      v = d ? Number(d) : 0;
    }
    return v > 0 ? Math.round(v) : 0;
  }

  /* 진행상태 → 검산도표 기타사항 (없음·유찰·변경·취소·개찰전) */
  function anExtraOf(report) {
    var s = String((report && report.status) || "");
    if (/취소/.test(s)) return "취소";
    if (/변경/.test(s)) return "변경";
    var d = String((report && report.saleDate) || "");
    var m = s.match(/매각기일\s*(\d{4})\.(\d{2})\.(\d{2})/);
    if (!d && m) d = m[1] + "-" + m[2] + "-" + m[3];
    if (/^\d{4}-\d{2}-\d{2}$/.test(d) && d > todayISO()) return "개찰전";
    if (/유찰/.test(s)) return "유찰";
    return "";
  }

  function anHeadHtml(r, kind) {
    var g = r.gongmae || {};
    var p = parseCaseNo(r.caseNo);
    var itemNo = Number(r.objNo) || 0;
    var label = kind === "gongmae" ? r.caseNo : ((p && p.canonical) || r.caseNo) + (itemNo > 1 ? "-" + itemNo : "");
    var extra = anExtraOf(r);
    var statusShort = String(r.status || "").split("·")[0].trim();
    var badgeCls = extra === "개찰전" ? "is-before" : (extra ? "is-etc" : "");
    var meta = [];
    if (r.court) meta.push(esc(r.court));
    if (itemNo > 0 && Number(r.itemCount) > 1) meta.push("물건 " + itemNo + "/" + r.itemCount);
    if (kind === "gongmae") {
      if (g.bidTbd) meta.push("입찰일정 미정");
      else if (g.bidStart || g.bidEnd) meta.push("입찰 " + (g.bidStart || "") + (g.bidEnd ? " ~ " + g.bidEnd : ""));
    } else {
      var dm = String(r.status || "").match(/매각기일\s*(\d{4}\.\d{2}\.\d{2})(?:\s+(\d{1,2}:\d{2}))?/);
      if (dm) meta.push("매각기일 " + dm[1] + (dm[2] ? " " + dm[2] : ""));
    }
    var name = r.name || (r.address && r.address.building) || "";
    var dong = String(r.dong || "").trim();
    if (dong && /^\d+$/.test(dong)) dong += "동";
    return '<div class="cs-anres__tags">' +
        '<span class="cs-anres__case">' + esc(label) + "</span>" +
        (statusShort ? '<span class="cs-anres__st ' + badgeCls + '">' + esc(statusShort) + "</span>" : "") +
        (r.updatedAt ? '<span class="cs-anres__st">' + esc(r.updatedAt) + " 기준</span>" : "") +
      "</div>" +
      '<h3>' + esc(name || "물건명 확인 필요") +
        (dong ? ' <span>' + esc(dong) + "</span>" : "") + "</h3>" +
      '<p class="cs-anres__meta">' + meta.join(" · ") + "</p>";
  }

  function anRow(n, title, value, sub) {
    return '<li><span class="cs-anres__no" aria-hidden="true">' + n + "</span><div>" +
      '<p class="cs-anres__k">' + esc(title) + "</p>" +
      '<p class="cs-anres__v">' + value + "</p>" +
      (sub ? '<p class="cs-anres__sub">' + sub + "</p>" : "") +
      "</div></li>";
  }

  /* 핵심 8항목 — 물건분석 페이지와 같은 순서·같은 출처 */
  function anRowsHtml(r, kind) {
    var g = r.gongmae || {};
    var a = r.address || {};
    var rt = r.rights || {};
    var ap = r.appraisal || {};
    var rows = [];
    var building = a.building || "";
    if (building && a.lot) {
      var lot = String(a.lot);
      var bName = String(r.name || "").trim();
      var firstTok = String(building).split(/\s+/)[0] || "";
      if (lot.indexOf(building) !== -1 || (bName && lot.indexOf(bName) !== -1) ||
        (firstTok.length >= 3 && lot.indexOf(firstTok) !== -1)) building = "";
    }

    if (kind === "gongmae") {
      var areaLine = (g.landSqms ? "토지 " + g.landSqms + "㎡" : "") +
        (g.bldSqms ? (g.landSqms ? " · " : "") + "건물 " + g.bldSqms + "㎡" : "");
      rows.push(anRow(1, "소재지 · 물건",
        esc(a.lot || a.road || "소재지 확인 필요") + (building ? ' <i>' + esc(building) + "</i>" : ""),
        (areaLine ? "면적 " + esc(areaLine) + " · " : "") + (g.usage ? "용도 " + esc(g.usage) : "용도는 공고문 확인")));
      var tags = [];
      if (rt.deposit) tags.push("점유 보증금 " + esc(rt.deposit));
      if (g.delivery) tags.push("인도·인수 " + esc(g.delivery));
      if (g.share === "Y") tags.push("지분 물건");
      rows.push(anRow(2, "권리분석 포인트",
        tags.length ? '<em>' + tags.join("</em> · <em>") + "</em>" : "공매재산명세서 확인",
        (g.allocationDeadline ? "배분요구종기 <b>" + esc(g.allocationDeadline) + "</b> · " : "") +
        (g.occupation ? "점유 " + esc(g.occupation) + " · " : "") +
        (rt.bidDeposit ? "공매보증금 " + esc(rt.bidDeposit) : esc(rt.baseNote || "공매재산명세서 확인"))));
    } else {
      rows.push(anRow(1, "주소",
        esc(a.lot || a.road || "주소 확인 필요") + (building ? ' <i>' + esc(building) + "</i>" : ""),
        (a.area ? "면적 " + esc(a.area) + " · " : "") + "도로명 " + esc(a.road || "확인 필요")));
      rows.push(anRow(2, "최선순위권리 · 보증금",
        rt.deposit ? "<em>매수신청보증금 " + esc(rt.deposit) + "</em>" : "매각물건명세서 확인",
        esc(rt.base || "법원 이해관계인 목록 없음") + (rt.baseNote ? " — " + esc(rt.baseNote) : "")));
    }

    rows.push(anRow(3, kind === "gongmae" ? "감정가 · 최저입찰가" : "감정가 · 최저가 · 최저가율",
      ap.minPrice ? "<em>" + esc(ap.minPrice) + "</em>" + (ap.rate ? " · " + esc(ap.rate) : "") : "감정가 확인 중",
      (ap.value ? "감정가 " + esc(ap.value) : "감정가 미공개 — 공고문·감정평가서 확인") +
      (Number(g.failedCount) > 0 ? " · 유찰 " + g.failedCount + "회" : "")));

    var trades = (r.trades || []).slice(0, 2);
    var nonResi = kind === "gongmae" && /상가|판매시설|업무용|공장|창고|임야|지식산업|근린|숙박|위락|주유소|기타일반/.test(g.usage || "");
    rows.push(anRow(4, "국토부 최근 실거래가",
      trades.length
        ? trades.map(function (t) {
            return '<em>' + esc(t.price) + "</em> <i>" + esc(ym(t.date)) +
              (t.area ? " · " + esc(t.area) : "") + (t.floor ? " · " + t.floor + "층" : "") + "</i>";
          }).join("<br>")
        : "같은 단지 거래 없음",
      "국토교통부 실거래 공개분 · 같은 단지·평형 기준" +
        (nonResi ? " — 이 물건(" + esc(g.usage || "주거용 아님") + ")은 유형이 달라 시세 비교용으로만 보세요" : "")));

    rows.push(anRow(5, "최근 1년 거래량",
      typeof r.volume12m === "number" ? "<em>" + r.volume12m + "건</em>" : "같은 단지 거래 없음",
      "국토부 실거래 · 단지 기준 (지식산업센터·상가는 대상 아님)"));

    var nb = r.nearby || {};
    rows.push(anRow(6, "주변 50km 비슷한 매물 평균",
      nb.avg ? "<em>" + esc(nb.avg) + "</em>" + (nb.count ? " <i>표본 " + Number(nb.count).toLocaleString("ko-KR") + "건</i>" : "") : "표본 없음",
      esc(nb.scope || "같은 시·도 · 유사 면적")));

    var nv = r.nearbyVolume || {};
    rows.push(anRow(7, "주변 거래량 6개월 평균",
      nv.avg ? "<em>월 " + esc(nv.avg) + "건</em>" : "집계 중",
      "국토부 실거래 · 반경 50km 주변 시군구"));

    var reg = (r.registry || []).filter(function (t) { return t && !/인터넷등기소|IROS/.test(t); }).slice(0, 3);
    rows.push(anRow(8, kind === "gongmae" ? "공매 특이사항" : "등기상 특이사항",
      reg.length ? reg.map(function (t) { return esc(String(t).replace(/^법원 이해관계인 목록에 '(.+?)'이\(가\) 있습니다\.$/, "$1 있음")); }).join(" · ") : "표시된 특이사항 없음",
      kind === "gongmae" ? "온비드 공고문·공매재산명세서를 원문으로 확인" : "등기부(갑구·을구)는 인터넷등기소에서 원문 확인"));

    return '<ol class="cs-anres__rows">' + rows.join("") + "</ol>";
  }

  function anBidHtml(r, kind) {
    var g = r.gongmae || {};
    var rt = r.rights || {};
    var kb = r.kbPrice && r.kbPrice.text ? r.kbPrice.text : "";
    var bits = [];
    if (kb) bits.push("KB시세 <b>" + esc(kb) + "</b>");
    if (kind === "gongmae") {
      if (g.onbidUrl) bits.push('온비드 원문 <a href="' + esc(g.onbidUrl) + '" target="_blank" rel="noopener" style="color:#9af0c4">바로 보기</a>');
      if (g.requestOrg) bits.push("처분청 " + esc(g.requestOrg));
    } else {
      var ap = r.appraisal || {};
      if (ap.rate) bits.push("최저가율 <b>" + esc(ap.rate) + "</b>");
      if (rt.deposit) bits.push("매수신청보증금 <b>" + esc(rt.deposit) + "</b> (최저가의 10% · 임차인 보증금 아님)");
    }
    if (!bits.length) return "";
    return '<div class="cs-anres__bid">입찰 참고 · ' + bits.join(" · ") + "</div>";
  }

  function anRender() {
    var box = anResultBox();
    var r = AN.report;
    if (!box || !r) return;
    var kind = AN.kind;
    var acts = "";
    if (kind === "auction") {
      var opts = '<option value="0">빈 첫 회차 자동</option>';
      for (var i = 0; i < state.count; i++) opts += '<option value="' + (i + 1) + '">' + (i + 1) + "회차</option>";
      acts = '<div class="cs-anres__acts">' +
        '<div class="cs-anres__slot">' +
          '<label class="cs-field" for="csAnSlot"><span>넣을 회차</span>' +
            '<select class="cs-select" id="csAnSlot">' + opts + "</select></label>" +
          '<button class="cs-btn is-gold" id="csAnInsert" type="button">검산도표에 넣기</button>' +
        "</div>" +
        '<p class="cs-anres__note">누르면 위 회차별 기록에 타경번호·물건번호·법원·주소·감정가·최저가·진행상태가 들어갑니다. 낙찰예상가·메모만 직접 채우세요.</p>' +
        "</div>";
    } else {
      acts = '<p class="cs-anres__note">공매는 타경번호가 없어 검산도표에 자동으로 넣을 수 없습니다 — 물건관리번호를 메모에 복사해 두세요.</p>';
    }
    var p = parseCaseNo(r.caseNo);
    var itemNo = Number(r.objNo) || 0;
    var full = kind === "gongmae" ? "index.html#analyze" :
      "index.html?caseNo=" + encodeURIComponent((p && p.canonical) || r.caseNo) +
      "&court=" + encodeURIComponent(AN.court || r.court || "") + "&itemNo=" + (itemNo || 1) + "#analyze";
    box.innerHTML = '<article class="cs-anres">' +
        anHeadHtml(r, kind) +
        anRowsHtml(r, kind) +
        anBidHtml(r, kind) +
        acts +
        '<div class="cs-anres__foot">' +
          '<a href="' + esc(full) + '">물건분석 전체 화면으로</a>' +
          '<button type="button" id="csAnCopy">요약 복사</button>' +
        "</div>" +
      "</article>";
    box.hidden = false;
    try { box.scrollIntoView({ block: "nearest", behavior: "smooth" }); } catch (e) {}
  }

  /* 같은 사건번호가 여러 법원에 있을 때 — 주소를 보고 고른다 */
  function anCandsHtml() {
    var box = $("csAnCands");
    if (!box) return;
    if (!AN.matches || AN.matches.length < 2) { box.hidden = true; box.innerHTML = ""; return; }
    var html = '<p>같은 사건번호가 법원 ' + AN.matches.length + "곳에 있습니다 — 주소를 보고 고르세요.</p>";
    AN.matches.forEach(function (m, i) {
      html += '<button type="button" class="cs-an__cand' + (i === AN.pick ? " is-on" : "") + '" data-an-pick="' + i + '">' +
        "<b>" + esc(m.court) + "</b><span>" + esc(m.address || m.road || "") +
        (Number(m.itemCount) > 1 ? " · 물건 " + m.itemCount + "개" : "") + "</span></button>";
    });
    box.innerHTML = html;
    box.hidden = false;
  }

  function anAnalyze(court, itemNo) {
    if (AN.busy) return Promise.resolve(false);
    var token = ++AN.token;
    var caseNo = AN.caseNo;
    anBusy(true);
    anMsg("대법원 경매정보·국토부 실거래를 조회합니다 · 약 5~10초", "");
    var url = API + "/api/analyze?caseNo=" + encodeURIComponent(caseNo) +
      "&court=" + encodeURIComponent(court || "") + "&itemNo=" + (itemNo || 1);
    return fetchJson(url, AN_WAIT).then(function (json) {
      if (token !== AN.token) return false;
      anBusy(false);
      if (!json || json.ok === false || !json.item) {
        var msg = (json && json.message) || "사건을 찾지 못했습니다 — 법원을 직접 골라 다시 시도해 보세요.";
        var ce = json && json.meta && json.meta.courtError;
        if (ce && ce.code === "NOT_FOUND") msg = "선택한 법원에서 이 사건을 찾지 못했습니다 — 법원을 [자동 검색 (전체)]로 두고 다시 눌러 보세요.";
        if (ce && ce.code === "IP_BLOCKED") msg = "대법원 서버가 잠시 조회를 막고 있습니다. 몇 분 뒤 다시 눌러 주세요.";
        anMsg(msg, "is-warn");
        return false;
      }
      AN.report = json.item;
      AN.meta = json.meta || null;
      AN.kind = "auction";
      AN.court = json.item.court || court || "";
      anMsg("");
      anRender();
      track("check_sheet_an_run", { case_no: caseNo, item_no: itemNo, auto_court: !!AN.matches.length });
      return true;
    }).catch(function () {
      if (token !== AN.token) return false;
      anBusy(false);
      anMsg("조회가 지연되고 있습니다 — 잠시 뒤 [분석하기]를 다시 눌러 주세요.", "is-warn");
      return false;
    });
  }

  function anRun() {
    if (AN.busy) return;
    if (AN.mode === "gongmae") return anRunGongmae();
    var input = $("csAnCase");
    var raw = String((input && input.value) || "").trim();
    if (!raw) {
      anMsg("타경번호를 넣어 주세요. 예: 2024타경6934-2", "is-warn");
      if (input) input.focus();
      return;
    }
    var p = parseCaseNo(raw);
    if (!p) {
      anMsg("타경번호를 확인해 주세요. 예: 2025타경57285 · '타경'을 빼고 숫자만 넣어도 됩니다.", "is-warn");
      return;
    }
    var itemRaw = parseInt(String(($("csAnItem") || {}).value || "").replace(/[^0-9]/g, ""), 10) || 0;
    var itemNo = p.itemNo || itemRaw || 1;
    var court = ($("csAnCourt") || {}).value || "";
    AN.caseNo = p.canonical;
    AN.report = null;
    AN.matches = [];
    anCandsHtml();
    var box = anResultBox();
    if (box) { box.hidden = true; box.innerHTML = ""; }

    if (court) {
      AN.court = court;
      anAnalyze(court, itemNo);
      return;
    }

    /* 법원을 모를 때 — 전국 법원에서 사건번호로 찾는다 */
    var token = ++AN.token;
    anBusy(true, "법원 찾는 중…");
    anMsg("법원을 몰라도 됩니다 — 전국 60개 법원에서 " + p.canonical + "을(를) 찾는 중 · 약 3~5초", "");
    fetchJson(API + "/api/analyze?kind=court&caseNo=" + encodeURIComponent(p.canonical) + "&itemNo=" + itemNo, AN_WAIT)
      .then(function (json) {
        if (token !== AN.token) return;
        anBusy(false);
        var list = (json && json.matches) || [];
        if (!list.length) {
          anMsg((json && json.message) || "전국 법원에서 이 사건번호를 찾지 못했습니다 — 법원을 직접 골라 다시 눌러 주세요.", "is-warn");
          var sel = $("csAnCourt");
          if (sel) { sel.focus(); sel.style.borderColor = "rgba(255,122,60,.8)"; setTimeout(function () { sel.style.borderColor = ""; }, 1600); }
          return;
        }
        AN.matches = list;
        AN.pick = 0;
        anMsg("법원 자동 검색 · " + list.length + "곳에서 찾았습니다", "is-ok");
        anCandsHtml();
        anAnalyze(list[0].court, itemNo);
      })
      .catch(function () {
        if (token !== AN.token) return;
        anBusy(false);
        anMsg("법원 검색이 지연되고 있습니다 — 법원을 직접 골라 다시 눌러 주세요.", "is-warn");
      });
  }

  /* 카드·칩에서 타경번호를 이 박스로 가져와 바로 분석 */
  function anOpenCase(caseNo, itemNo, court) {
    var input = $("csAnCase");
    if (input) input.value = caseNo || "";
    var it = $("csAnItem");
    if (it) it.value = Number(itemNo) > 1 ? String(itemNo) : "";
    var sel = $("csAnCourt");
    if (sel) {
      var want = court || state.court || "";
      var found = "";
      Array.prototype.forEach.call(sel.options, function (o) {
        if (!o.value) return;
        if (normalizeCourtName(o.value) === normalizeCourtName(want)) found = o.value;
      });
      sel.value = found;
    }
    anScroll();
    setTimeout(anRun, 260);
  }

  function anRunGongmae() {
    if (AN.busy) return;
    var input = $("csAnCase");
    var q = String((input && input.value) || "").trim();
    if (!q) {
      anMsg("물건관리번호나 지역·물건명을 넣어 주세요. 예: 2024-0100-008372 · 송파구 아파트", "is-warn");
      if (input) input.focus();
      return;
    }
    var box = anResultBox();
    if (box) { box.hidden = true; box.innerHTML = ""; }
    if (/^\d{4}-\d{3,4}-\d{6}$/.test(q)) { anGongmae(q, ""); return; }

    var token = ++AN.token;
    anBusy(true, "찾는 중…");
    anMsg("온비드 공매 물건을 찾는 중입니다…", "");
    fetchJson(API + "/api/analyze?kind=gongmae&q=" + encodeURIComponent(q), AN_WAIT).then(function (json) {
      if (token !== AN.token) return;
      anBusy(false);
      if (!json || json.ok === false) {
        anMsg((json && json.message) || "공매 물건을 찾지 못했습니다.", "is-warn");
        return;
      }
      var items = json.items || [];
      if (!items.length) {
        anMsg("‘" + q + "’로 찾은 공매 물건이 없습니다 — 시·군·구나 동 이름으로 찾아 보세요.", "is-warn");
        return;
      }
      if (items.length === 1) { anMsg(""); anGongmae(items[0].cltrMngNo, items[0].pbctCdtnNo); return; }
      anMsg("‘" + q + "’ 공매 물건 " + items.length + "건 — 누르면 분석합니다", "is-ok");
      var html = '<div class="cs-an__list">';
      items.slice(0, 12).forEach(function (it) {
        var price = [];
        if (it.minPrice) price.push("최저 " + it.minPrice + (it.rate ? " (" + it.rate + ")" : ""));
        if (it.appraisal) price.push("감정 " + it.appraisal);
        var when = it.bidTbd ? "입찰일정 미정" : (it.bidStart || it.bidEnd) ? "입찰 " + [it.bidStart, it.bidEnd].filter(Boolean).join(" ~ ") : "";
        html += '<button type="button" class="cs-an__item" data-gm-no="' + esc(it.cltrMngNo) + '" data-gm-cdtn="' + esc(it.pbctCdtnNo || "") + '">' +
          "<b>" + esc(it.name || it.fullName || "물건명 확인 중") + "</b>" +
          "<span>" + esc(it.lot || "") + (it.area ? " · " + esc(it.area) : "") + "</span>" +
          (price.length ? '<span><i>' + esc(price.join(" · ")) + "</i></span>" : "") +
          (when || it.status ? "<span>" + esc(when) + (it.status ? (when ? " · " : "") + esc(it.status) : "") + "</span>" : "") +
          "</button>";
      });
      html += "</div>";
      if (box) { box.innerHTML = html; box.hidden = false; }
    }).catch(function () {
      if (token !== AN.token) return;
      anBusy(false);
      anMsg("공매 검색이 지연되고 있습니다 — 잠시 뒤 다시 눌러 주세요.", "is-warn");
    });
  }

  function anGongmae(no, cdtn) {
    if (AN.busy) return Promise.resolve(false);
    var token = ++AN.token;
    anBusy(true);
    anMsg("온비드 공매 물건을 분석합니다 · 약 5~10초", "");
    var url = API + "/api/analyze?kind=gongmae&no=" + encodeURIComponent(no) +
      (cdtn ? "&pbctCdtnNo=" + encodeURIComponent(cdtn) : "");
    return fetchJson(url, AN_WAIT).then(function (json) {
      if (token !== AN.token) return false;
      anBusy(false);
      if (!json || json.ok === false || !json.item) {
        anMsg((json && json.message) || "공매 물건을 찾지 못했습니다 — 물건관리번호를 확인해 주세요.", "is-warn");
        return false;
      }
      AN.report = json.item;
      AN.meta = json.meta || null;
      AN.kind = "gongmae";
      AN.court = json.item.court || "온비드 공매";
      anMsg("");
      anRender();
      track("check_sheet_an_run", { kind: "gongmae" });
      return true;
    }).catch(function () {
      if (token !== AN.token) return false;
      anBusy(false);
      anMsg("공매 조회가 지연되고 있습니다 — 잠시 뒤 [분석하기]를 다시 눌러 주세요.", "is-warn");
      return false;
    });
  }

  /* 분석 결과 → 회차별 기록 (페이지 이동 없이) */
  function anFirstEmpty() {
    for (var i = 0; i < state.count; i++) {
      var r = state.rounds[i];
      if (!r || !(r.caseNo || r.expected || r.actual)) return i;
    }
    return state.count - 1;
  }

  function anInsert() {
    var rep = AN.report;
    if (!rep) return;
    if (AN.kind !== "auction") { say("공매는 검산도표에 넣을 수 없습니다"); return; }
    var p = parseCaseNo(rep.caseNo);
    var base = (p && p.canonical) || String(rep.caseNo || "").trim();
    if (!base) { say("타경번호가 없어 넣지 못했습니다"); return; }
    var itemNo = Number(rep.objNo) > 0 ? Number(rep.objNo) : ((p && p.itemNo) || 1);
    var sel = $("csAnSlot");
    var want = sel ? parseInt(sel.value, 10) || 0 : 0;
    var idx = want > 0 ? want - 1 : anFirstEmpty();
    if (idx < 0) idx = 0;
    if (idx >= state.count) {
      state.count = MAX_ROUNDS;
      save(true);
      renderCards();
      updateSummary();
    }
    var t = state.rounds[idx];
    var court = String(AN.court || rep.court || "").trim();
    t.caseNo = base;
    t.itemNo = itemNo > 1 ? String(itemNo) : "";
    if (court) t.court = court;
    var addr = String((rep.address && (rep.address.lot || rep.address.road)) || "").trim();
    if (addr) t.address = addr;
    var ap = anManwon(rep.appraisal && rep.appraisal.value);
    if (ap > 0) t.appraisal = String(ap);
    var mn = anManwon(rep.appraisal && rep.appraisal.minPrice);
    if (mn > 0) t.minBid = String(mn);
    var st = anExtraOf(rep);
    var dm = String(rep.status || "").match(/매각기일\s*(\d{4})\.(\d{2})\.(\d{2})/);
    if (dm) t.saleDate = dm[1] + "-" + dm[2] + "-" + dm[3];
    if (st) {
      t.extra = st;
      t.autoExtra = true;
      if (st !== "없음") t.actual = "";
    } else if (t.extra && t.autoExtra) {
      t.extra = "";
      t.autoExtra = false;
    }
    t.analyzedCaseNo = base;
    t.analyzedItemNo = itemNo;
    t.track = null;
    t.trackAt = 0;
    state.rounds[idx] = t;
    if (court) syncCourtSelect(court);
    save(true);
    renderCards();
    updateSummary();
    var el = cardEl(idx);
    if (el) {
      el.classList.add("is-new");
      try { el.scrollIntoView({ block: "center", behavior: "smooth" }); } catch (e) {}
      setTimeout(function () { el.classList.remove("is-new"); }, 7000);
    }
    say(idx + 1 + "회차에 넣었습니다 — 낙찰예상가·메모만 채우세요", 4200);
    track("check_sheet_an_insert", { slot: idx + 1, case_no: base, item_no: itemNo });
    if (court) trackOne(idx, { silent: true });
  }

  function anCopy() {
    var r = AN.report;
    if (!r) return;
    var p = parseCaseNo(r.caseNo);
    var L = [];
    L.push("[즐부 물건분석] " + ((p && p.canonical) || r.caseNo) + (Number(r.objNo) > 1 ? "-" + r.objNo : ""));
    L.push((r.name || "") + (r.dong ? " " + r.dong : ""));
    if (r.court) L.push(r.court + (r.status ? " · " + String(r.status).split("·")[0].trim() : ""));
    if (r.address && r.address.lot) L.push(r.address.lot);
    var ap = r.appraisal || {};
    if (ap.value || ap.minPrice) L.push("감정가 " + (ap.value || "-") + " · 최저가 " + (ap.minPrice || "-") + (ap.rate ? " (" + ap.rate + ")" : ""));
    if (r.rights && r.rights.deposit) L.push("매수신청보증금 " + r.rights.deposit);
    if (r.kbPrice && r.kbPrice.text) L.push("KB시세 " + r.kbPrice.text);
    var t0 = (r.trades || [])[0];
    if (t0) L.push("최근 실거래 " + t0.price + " (" + ym(t0.date) + ")");
    copyText(L.join("\n")).then(function (ok) { say(ok ? "분석 요약을 복사했습니다" : "복사하지 못했습니다", 2400); });
  }

  function anMode(mode) {
    var m = mode === "gongmae" ? "gongmae" : "auction";
    if (AN.mode === m) return;
    AN.mode = m;
    Array.prototype.forEach.call(document.querySelectorAll("[data-an-mode]"), function (b) {
      var on = b.getAttribute("data-an-mode") === m;
      b.classList.toggle("is-on", on);
      b.setAttribute("aria-selected", on ? "true" : "false");
    });
    var wrap = $("csAnAuctOnly");
    if (wrap) wrap.hidden = m === "gongmae";
    var lab = $("csAnCaseLabel");
    var input = $("csAnCase");
    var hint = $("csAnHint");
    var box = anResultBox();
    var cands = $("csAnCands");
    if (cands) { cands.hidden = true; cands.innerHTML = ""; }
    if (box) { box.hidden = true; box.innerHTML = ""; }
    anMsg("");
    AN.report = null;
    AN.matches = [];
    AN.token += 1;
    if (input) input.value = "";
    if (m === "gongmae") {
      if (lab) lab.textContent = "물건관리번호 또는 지역·물건명";
      if (input) input.placeholder = "예: 2024-0100-008372 · 송파구 아파트";
      if (hint) hint.innerHTML = "물건관리번호를 넣으면 바로 분석하고, <b>지역·물건명</b>은 목록에서 골라 분석합니다.";
      var src = $("csAnSrc");
      if (src) src.textContent = "온비드 공매 · 국토부";
    } else {
      if (lab) lab.textContent = "타경번호";
      if (input) input.placeholder = "예: 2024타경6934-2";
      if (hint) hint.innerHTML = "‘타경’을 빼고 숫자만 넣어도 됩니다 — <b>2024타경6934-2</b>처럼 뒤에 물건번호를 붙여도 됩니다.";
      var src2 = $("csAnSrc");
      if (src2) src2.textContent = "대법원 경매 · 온비드 공매";
    }
  }

  function bindAn() {
    var sel = $("csAnCourt");
    if (sel && !sel.options.length) sel.innerHTML = courtOptionsHtml("자동 검색 (전체)");
    var go = $("csAnGo");
    if (go) go.addEventListener("click", anRun);
    var input = $("csAnCase");
    if (input) {
      input.addEventListener("keydown", function (e) {
        if (e.key === "Enter") { e.preventDefault(); anRun(); }
      });
    }
    var item = $("csAnItem");
    if (item) {
      item.addEventListener("keydown", function (e) { if (e.key === "Enter") { e.preventDefault(); anRun(); } });
    }
    Array.prototype.forEach.call(document.querySelectorAll("[data-an-mode]"), function (b) {
      b.addEventListener("click", function () { anMode(b.getAttribute("data-an-mode")); });
    });
    var cands = $("csAnCands");
    if (cands) {
      cands.addEventListener("click", function (e) {
        var btn = e.target.closest("[data-an-pick]");
        if (!btn) return;
        var i = Number(btn.getAttribute("data-an-pick")) || 0;
        var m = AN.matches[i];
        if (!m) return;
        AN.pick = i;
        anCandsHtml();
        var box = anResultBox();
        if (box) { box.hidden = true; box.innerHTML = ""; }
        var p = parseCaseNo(($("csAnCase") || {}).value || "");
        var itemNo = (p && p.itemNo) || parseInt(String(($("csAnItem") || {}).value || "").replace(/[^0-9]/g, ""), 10) || 1;
        anAnalyze(m.court, itemNo);
      });
    }
    var box = anResultBox();
    if (box) {
      box.addEventListener("click", function (e) {
        if (e.target.closest("#csAnInsert")) { anInsert(); return; }
        if (e.target.closest("#csAnCopy")) { anCopy(); return; }
        var gm = e.target.closest("[data-gm-no]");
        if (gm) { anGongmae(gm.getAttribute("data-gm-no"), gm.getAttribute("data-gm-cdtn") || ""); }
      });
    }
    Array.prototype.forEach.call(document.querySelectorAll("[data-an-jump]"), function (a) {
      a.addEventListener("click", function () {
        setTimeout(function () { var i = $("csAnCase"); if (i) i.focus(); }, 320);
      });
    });
  }

  /* ------------------------------------------------------------
     시작
     ------------------------------------------------------------ */
  function start() {
    loadState();
    fillCourtSelect();
    bind();
    bindAn();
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
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start);
  else start();
})();
