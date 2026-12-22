/* 즐부 허브 — 추천경매 화면 렌더러
   data: auctions.js (window.ZLBU_AUCTIONS) 만 바꾸면 화면이 갱신됩니다.
   view: "items"(이번 주 추천 · 진행 중) / "history"(지난 추천 결과 · 실제 낙찰 결과) */
(function () {
  "use strict";
  var DATA = window.ZLBU_AUCTIONS;
  if (!DATA) return;

  var ITEMS = DATA.items || [];
  var HISTORY = DATA.history || [];

  var tabsEl = document.getElementById("aucTabs");
  var summaryEl = document.getElementById("aucSummary");
  var filtersEl = document.getElementById("aucFilters");
  var bandsEl = document.getElementById("aucBands");
  var updatedEl = document.getElementById("aucUpdated");
  var noteEl = document.getElementById("aucNote");
  if (!filtersEl || !bandsEl) return;

  var BAND_LABEL = {};
  DATA.bands.forEach(function (b) { BAND_LABEL[b.key] = b.label; });

  var WEEK = ["일", "월", "화", "수", "목", "금", "토"];
  var state = { view: "items", band: "all" };

  function today() {
    var now = new Date();
    return new Date(now.getFullYear(), now.getMonth(), now.getDate());
  }

  function isoToday() {
    var n = new Date();
    var p = function (v) { return ("0" + v).slice(-2); };
    return n.getFullYear() + "-" + p(n.getMonth() + 1) + "-" + p(n.getDate());
  }

  function dday(dateStr) {
    var d = new Date(dateStr + "T00:00:00");
    var diff = Math.round((d - today()) / 86400000);
    if (isNaN(diff)) return "";
    if (diff === 0) return "오늘";
    if (diff > 0) return "D-" + diff;
    return "종료";
  }

  function dayLabel(dateStr) {
    var d = new Date(dateStr + "T00:00:00");
    if (isNaN(d.getTime())) return "";
    var md = (d.getMonth() + 1) + "." + ("0" + d.getDate()).slice(-2);
    return md + " (" + WEEK[d.getDay()] + ")";
  }

  function ddayClass(dateStr) {
    var d = new Date(dateStr + "T00:00:00");
    var diff = Math.round((d - today()) / 86400000);
    if (diff <= 3) return "is-urgent";
    if (diff <= 7) return "is-soon";
    return "";
  }

  function dotDate(str) {
    return String(str || "").replace(/-/g, ".");
  }

  function resultClass(rs) {
    if (rs === "낙찰") return "is-won";
    if (rs === "유찰") return "is-lost";
    return "is-hold";
  }

  function isWon(item) {
    return item.resultStatus === "낙찰" || !!item.winningPrice;
  }

  var SAVED_KEY = "zlbu_saved_properties_v1";

  function esc(s) {
    return String(s == null ? "" : s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  }

  function savedRead() {
    try {
      var raw = localStorage.getItem(SAVED_KEY);
      if (!raw) return [];
      var o = JSON.parse(raw);
      var list = Array.isArray(o) ? o : (o && o.items) || [];
      return Array.isArray(list) ? list.filter(function (x) { return x && x.caseNo; }) : [];
    } catch (e) { return []; }
  }

  function savedKeyForItem(item) {
    return [String(item.caseNo || ""), String(item.court || ""), 1].join("|");
  }

  function isSavedItem(item) {
    var k = savedKeyForItem(item);
    return savedRead().some(function (x) { return x.key === k || (x.caseNo === item.caseNo && (!item.court || x.court === item.court)); });
  }

  function toggleSaveItem(item, btn) {
    var list = savedRead();
    var k = savedKeyForItem(item);
    var idx = list.findIndex(function (x) { return x.key === k || (x.caseNo === item.caseNo && (!item.court || x.court === item.court)); });
    var on = false;
    if (idx >= 0) {
      list.splice(idx, 1);
      on = false;
    } else {
      list.unshift({
        key: k,
        caseNo: item.caseNo || "",
        court: item.court || "",
        objNo: 1,
        title: item.title || item.name || item.caseNo || "",
        address: item.address || "",
        appraisal: item.appraisal || "",
        minPrice: item.minPrice || item.minValue || "",
        minRatio: item.minRatio || "",
        bidDate: item.bidDate || "",
        note: item.note || "",
        source: "추천경매",
        savedAt: Date.now()
      });
      on = true;
    }
    try { localStorage.setItem(SAVED_KEY, JSON.stringify({ v: 1, items: list })); } catch (e) {}
    if (btn) {
      btn.classList.toggle("is-on", on);
      btn.textContent = on ? "📌 담김" : "📌 담기";
    }
    var logged = window.ZLBU_AUTH && window.ZLBU_AUTH.isLoggedIn && window.ZLBU_AUTH.isLoggedIn();
    if (on && !logged && window.ZLBU_AUTH && window.ZLBU_AUTH.open) {
      /* 비로그인 시에도 이 기기에 담기되, 토스트로 로그인 안내 */
      var t = document.getElementById("toast");
      if (t) {
        t.textContent = "내 물건함에 담았습니다 · 로그인하면 계정에 저장됩니다";
        t.classList.add("is-on");
        setTimeout(function () { t.classList.remove("is-on"); }, 2800);
      }
    }
  }

  /* 댓글 글 키 — 사건번호(타경번호)에서 공백만 지운 값. 유찰로 기일·최저가가 바뀌어도 이어진다.
     board-comments.js 의 itemKeyOf 와 같은 규칙. */
  function commentKey(item) {
    var base = String(item.caseNo || "").replace(/\s+/g, "").toUpperCase();
    if (base) return base;
    return [item.court || "", item.name || "", item.dong || ""].join("|").replace(/\s+/g, "").slice(0, 60);
  }

  function card(item) {
    var el = document.createElement("article");
    var hist = !!item.recommendedAt || !!item.resultStatus;
    var rs = item.resultStatus || "";
    var won = isWon(item);
    var failedStatus = /유찰/.test(String(item.status || ""));
    var isPastFailed = !won && !rs && failedStatus && !!item.date && String(item.date) < isoToday();
    el.className = "auc-card" + (won ? " auc-card--won" : (hist ? " auc-card--history" : ""));

    var thumb = item.img
      ? '<img src="' + item.img + '" alt="' + item.name + ' 물건 사진" loading="lazy" width="120" height="90">'
      : '<span class="auc-card__ph"><b>' + item.name.slice(0, 2) + '</b><i>사진 준비</i></span>';

    var trade = item.trade
      ? '<p class="auc-trade"><b>월 실거래</b> ' + item.trade + '</p>'
      : '<p class="auc-trade is-pending"><b>월 실거래</b> 확인 전</p>';

    var badge;
    if (won) {
      badge = '<span class="auc-dday is-won">낙찰 완료</span>';
    } else if (rs) {
      badge = '<span class="auc-dday ' + resultClass(rs) + '">' + rs + '</span>';
    } else if (isPastFailed) {
      /* 유찰된 물건은 기일이 지났다고 "종료"로 보이지 않는다 — 다음 기일이 잡히면 일요일 갱신에 날짜가 바뀐다 */
      badge = '<span class="auc-dday is-hold">다음 기일 확인 중</span>';
    } else {
      badge = '<span class="auc-dday ' + ddayClass(item.date) + '">' + dday(item.date) + ' · ' + dayLabel(item.date) + '</span>';
    }

    var price;
    if (won) {
      price =
        '<div class="auc-price auc-price--won">' +
          '<span class="auc-price__win"><b>낙찰</b>' + item.winningPrice +
            (item.winningRate ? '<em>' + item.winningRate + '</em>' : '') + '</span>' +
          '<span class="auc-price__min is-sub">최저 ' + item.minPrice + ' (' + item.rate + ')</span>' +
          '<span class="auc-price__app">감정 ' + item.appraisal + '</span>' +
        '</div>';
    } else if (hist) {
      var nextMin = item.nextMinPrice || item.minPrice;
      var nextRate = item.nextRate || item.rate;
      price =
        '<div class="auc-price">' +
          '<span class="auc-price__min">' + nextMin + '<em>' + nextRate + '</em></span>' +
          '<span class="auc-price__app">감정 ' + item.appraisal + '</span>' +
          (item.nextMinPrice ? '<span class="auc-price__sub">유찰 후 다음 최저</span>' : '') +
        '</div>';
    } else {
      price =
        '<div class="auc-price">' +
          '<span class="auc-price__min">' + item.minPrice + '<em>' + item.rate + '</em></span>' +
          '<span class="auc-price__app">감정 ' + item.appraisal + '</span>' +
        '</div>';
    }

    var progress = item.resultStatus
      ? (item.resultStatus === "낙찰" ? "낙찰" : (item.status || item.resultStatus))
      : (item.status || "-");

    el.innerHTML =
      '<div class="auc-card__thumb">' + thumb + '</div>' +
      '<div class="auc-card__body">' +
        '<div class="auc-card__head">' +
          '<span class="auc-case">' + item.caseNo + '</span>' +
          (item.recommendedAt ? '<span class="auc-rec">' + dotDate(item.recommendedAt) + ' 추천</span>' : '') +
          badge +
        '</div>' +
        '<h4 class="auc-name">' + item.name + '</h4>' +
        '<p class="auc-loc">' + item.region + ' · ' + item.dong + '</p>' +
        price +
        '<dl class="auc-facts">' +
          '<div><dt>매각기일</dt><dd>' + (isPastFailed
            ? '다음 기일 확인 중 <span class="auc-price__sub">최근 ' + dayLabel(item.date) + ' ' + (item.time || '') + '</span>'
            : dayLabel(item.date) + ' ' + item.time) + '</dd></div>' +
          '<div><dt>면적</dt><dd>' + item.area + '</dd></div>' +
          '<div><dt>세대수</dt><dd>' + (item.households ? item.households.toLocaleString() + '세대' : '-') + '</dd></div>' +
          '<div><dt>진행</dt><dd>' + progress + '</dd></div>' +
        '</dl>' +
        trade +
        '<p class="auc-memo">' + item.note + '</p>' +
        '<div class="auc-acts">' +
          '<button type="button" class="auc-save' + (isSavedItem(item) ? ' is-on' : '') + '" data-auc-save="' + esc(item.caseNo || '') + '">' + (isSavedItem(item) ? '📌 담김' : '📌 담기') + '</button>' +
          '<a class="auc-analyze" href="#analyze" data-auc-case="' + esc(item.caseNo || '') + '">🔍 물건분석</a>' +
        '</div>' +
      '</div>' +
      /* 로그인한 계정으로 다는 물건 댓글 칸 — board-comments.js 가 이 칸을 찾아 그린다 */
      '<div class="auc-com" data-bcm-key="' + esc(commentKey(item)) + '"></div>';
    var saveBtn = el.querySelector("[data-auc-save]");
    if (saveBtn) {
      saveBtn.addEventListener("click", function () {
        toggleSaveItem(item, saveBtn);
      });
    }
    var anLink = el.querySelector("[data-auc-case]");
    if (anLink) {
      anLink.addEventListener("click", function () {
        try { sessionStorage.setItem("zlbu_prefill_case", String(item.caseNo || "")); } catch (e) {}
      });
    }
    return el;
  }

  function buildSection(band, rows, view) {
    var sec = document.createElement("section");
    sec.className = "auc-band";

    if (!rows.length) {
      sec.innerHTML =
        '<header class="auc-band__head">' +
          '<h3>' + band.label + ' <span>' + band.desc + '</span></h3>' +
          '<b class="auc-band__count is-empty">0건</b>' +
        '</header>' +
        '<p class="auc-band__empty">' +
          (view === "history" ? "지난 추천 결과가 없습니다." : "이번 주 추천 물건이 없습니다.") +
        '</p>';
      return sec;
    }

    sec.innerHTML =
      '<header class="auc-band__head">' +
        '<h3>' + band.label + ' <span>' + band.desc + '</span></h3>' +
        '<b class="auc-band__count">' + rows.length + '건</b>' +
      '</header>';
    var grid = document.createElement("div");
    grid.className = "auc-grid";
    rows.forEach(function (it) { grid.appendChild(card(it)); });
    sec.appendChild(grid);
    return sec;
  }

  function updateSummary() {
    if (!summaryEl) return;
    if (state.view !== "history") {
      summaryEl.hidden = true;
      summaryEl.innerHTML = "";
      return;
    }
    var total = HISTORY.length;
    var won = HISTORY.filter(isWon).length;
    var other = total - won;
    var checked = DATA.meta && DATA.meta.resultCheckedAt
      ? '<span class="auc-summary__checked">' + dotDate(DATA.meta.resultCheckedAt) + ' 결과 확인</span>'
      : '';
    summaryEl.hidden = false;
    summaryEl.innerHTML =
      '<span class="auc-summary__item">누적 <b>' + total + '</b>건</span>' +
      '<span class="auc-summary__item">낙찰 <b class="is-win">' + won + '</b>건</span>' +
      (other > 0 ? '<span class="auc-summary__item">취하/기타 <b>' + other + '</b>건</span>' : '') +
      checked;
  }

  function render() {
    var view = state.view;
    var list = view === "history" ? HISTORY : ITEMS;
    var activeBand = state.band;
    bandsEl.innerHTML = "";

    if (!list.length) {
      bandsEl.innerHTML = '<p class="auc-empty">' +
        (view === "history" ? "지난 추천 결과가 아직 없습니다." : "이번 주 추천 물건이 없습니다.") + '</p>';
      updateSummary();
      return;
    }

    DATA.bands.forEach(function (band) {
      if (activeBand !== "all" && activeBand !== band.key) return;
      var rows = list.filter(function (it) { return it.band === band.key; })
        .sort(function (a, b) { return (a.minValue || 0) - (b.minValue || 0); });
      if (!rows.length && activeBand !== "all") return;
      bandsEl.appendChild(buildSection(band, rows, view));
    });

    if (!bandsEl.children.length) {
      bandsEl.innerHTML = '<p class="auc-empty">' + (view === "history"
        ? "이 금액대에는 지난 추천 결과가 없습니다."
        : "이 금액대는 이번 주 조건에 맞는 물건이 없습니다. 다음 갱신(일요일)에 다시 채웁니다.") + '</p>';
    }
    if (window.ZLBU_COMMENTS && typeof window.ZLBU_COMMENTS.scan === "function") window.ZLBU_COMMENTS.scan();
    updateSummary();
  }

  function buildFilters() {
    var all = [{ key: "all", label: "전체" }].concat(DATA.bands);
    filtersEl.innerHTML = "";
    all.forEach(function (b, i) {
      var btn = document.createElement("button");
      btn.type = "button";
      btn.className = "auc-chip" + (i === 0 ? " is-active" : "");
      btn.setAttribute("data-band", b.key);
      btn.textContent = b.label;
      btn.addEventListener("click", function () {
        Array.prototype.forEach.call(filtersEl.children, function (c) {
          c.classList.toggle("is-active", c === btn);
        });
        state.band = b.key;
        render();
      });
      filtersEl.appendChild(btn);
    });
  }

  function syncTabs() {
    if (!tabsEl) return;
    Array.prototype.forEach.call(tabsEl.querySelectorAll(".auc-tab"), function (btn) {
      var on = btn.getAttribute("data-auc-view") === state.view;
      btn.classList.toggle("is-active", on);
      btn.setAttribute("aria-selected", on ? "true" : "false");
    });
  }

  function setView(view) {
    state.view = view === "history" ? "history" : "items";
    syncTabs();
    render();
  }

  if (updatedEl) {
    updatedEl.innerHTML = '<b>' + DATA.meta.updatedLabel + '</b><span>' + DATA.meta.cycle + '</span>';
    updatedEl.title = "";
  }
  if (noteEl) {
    noteEl.innerHTML =
      (DATA.meta.rule ? '<span class="auc-note__rule">' + DATA.meta.rule + '</span>' : '') +
      DATA.meta.guide +
      (DATA.meta.source ? '<span class="auc-note__src">출처 · ' + DATA.meta.source + '</span>' : '');
  }
  var totalEl = document.getElementById("aucTotal");
  if (totalEl) totalEl.textContent = ITEMS.length;

  var tabItemsN = document.getElementById("aucTabItemsN");
  var tabHistoryN = document.getElementById("aucTabHistoryN");
  if (tabItemsN) tabItemsN.textContent = ITEMS.length;
  if (tabHistoryN) tabHistoryN.textContent = HISTORY.length;

  if (tabsEl) {
    Array.prototype.forEach.call(tabsEl.querySelectorAll(".auc-tab"), function (btn) {
      btn.addEventListener("click", function () {
        setView(btn.getAttribute("data-auc-view"));
      });
    });
  }
  if (summaryEl) summaryEl.hidden = true;

  buildFilters();
  render();
})();
