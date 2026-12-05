/* 즐부 허브 — 추천경매 화면 렌더러
   data: auctions.js (window.ZLBU_AUCTIONS) 만 바꾸면 화면이 갱신됩니다. */
(function () {
  "use strict";
  var DATA = window.ZLBU_AUCTIONS;
  if (!DATA) return;

  var filtersEl = document.getElementById("aucFilters");
  var bandsEl = document.getElementById("aucBands");
  var updatedEl = document.getElementById("aucUpdated");
  var noteEl = document.getElementById("aucNote");
  if (!filtersEl || !bandsEl) return;

  var BAND_LABEL = {};
  DATA.bands.forEach(function (b) { BAND_LABEL[b.key] = b.label; });

  var WEEK = ["일", "월", "화", "수", "목", "금", "토"];

  function won(txt) { return txt; }

  function dday(dateStr) {
    var d = new Date(dateStr + "T00:00:00");
    var now = new Date();
    var today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    var diff = Math.round((d - today) / 86400000);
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
    var now = new Date();
    var today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    var diff = Math.round((d - today) / 86400000);
    if (diff <= 3) return "is-urgent";
    if (diff <= 7) return "is-soon";
    return "";
  }

  function card(item) {
    var el = document.createElement("article");
    el.className = "auc-card";

    var thumb = item.img
      ? '<img src="' + item.img + '" alt="' + item.name + ' 물건 사진" loading="lazy" width="120" height="90">'
      : '<span class="auc-card__ph"><b>' + item.name.slice(0, 2) + '</b><i>사진 준비</i></span>';

    var trade = item.trade
      ? '<p class="auc-trade"><b>월 실거래</b> ' + item.trade + '</p>'
      : '<p class="auc-trade is-pending"><b>월 실거래</b> 확인 전 · 옥션원 실거래 내역에서 확인</p>';

    el.innerHTML =
      '<div class="auc-card__thumb">' + thumb + '</div>' +
      '<div class="auc-card__body">' +
        '<div class="auc-card__head">' +
          '<span class="auc-case">' + item.caseNo + '</span>' +
          '<span class="auc-dday ' + ddayClass(item.date) + '">' + dday(item.date) + ' · ' + dayLabel(item.date) + '</span>' +
        '</div>' +
        '<h4 class="auc-name">' + item.name + '</h4>' +
        '<p class="auc-loc">' + item.region + ' · ' + item.dong + '</p>' +
        '<div class="auc-price">' +
          '<span class="auc-price__min">' + item.minPrice + '<em>' + item.rate + '</em></span>' +
          '<span class="auc-price__app">감정 ' + item.appraisal + '</span>' +
        '</div>' +
        '<dl class="auc-facts">' +
          '<div><dt>매각기일</dt><dd>' + dayLabel(item.date) + ' ' + item.time + '</dd></div>' +
          '<div><dt>면적</dt><dd>' + item.area + '</dd></div>' +
          '<div><dt>세대수</dt><dd>' + (item.households ? item.households.toLocaleString() + '세대' : '-') + '</dd></div>' +
          '<div><dt>진행</dt><dd>' + (item.status || "-") + '</dd></div>' +
        '</dl>' +
        trade +
        '<p class="auc-memo">' + item.note + '</p>' +
      '</div>';
    return el;
  }

  function render(activeBand) {
    bandsEl.innerHTML = "";
    DATA.bands.forEach(function (band) {
      if (activeBand !== "all" && activeBand !== band.key) return;
      var items = DATA.items.filter(function (it) { return it.band === band.key; })
        .sort(function (a, b) { return (a.minValue || 0) - (b.minValue || 0); });

      var sec = document.createElement("section");
      sec.className = "auc-band";

      if (!items.length) {
        if (activeBand !== "all") return;
        sec.innerHTML =
          '<header class="auc-band__head">' +
            '<h3>' + band.label + ' <span>' + band.desc + '</span></h3>' +
            '<b class="auc-band__count is-empty">0건</b>' +
          '</header>' +
          '<p class="auc-band__empty">이번 주 기준 충족 물건 없음 <em>200세대·최저가율 61%·거래 4개월 조건을 모두 넘는 물건이 없어 비워 두었습니다.</em></p>';
        bandsEl.appendChild(sec);
        return;
      }

      sec.innerHTML =
        '<header class="auc-band__head">' +
          '<h3>' + band.label + ' <span>' + band.desc + '</span></h3>' +
          '<b class="auc-band__count">' + items.length + '건</b>' +
        '</header>';
      var grid = document.createElement("div");
      grid.className = "auc-grid";
      items.forEach(function (it) { grid.appendChild(card(it)); });
      sec.appendChild(grid);
      bandsEl.appendChild(sec);
    });

    if (!bandsEl.children.length) {
      bandsEl.innerHTML = '<p class="auc-empty">이 금액대는 이번 주 조건에 맞는 물건이 없습니다. 다음 갱신(일요일)에 다시 채웁니다.</p>';
    }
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
        render(b.key);
      });
      filtersEl.appendChild(btn);
    });
  }

  if (updatedEl) {
    updatedEl.innerHTML = '<b>' + DATA.meta.updatedLabel + '</b><span>' + DATA.meta.cycle + '</span>';
    updatedEl.title = DATA.meta.source || "";
  }
  if (noteEl) {
    noteEl.innerHTML =
      '<span class="auc-note__rule">' + DATA.meta.rule + '</span>' +
      DATA.meta.guide +
      '<span class="auc-note__src">출처 · ' + (DATA.meta.source || "-") + '</span>';
  }
  var totalEl = document.getElementById("aucTotal");
  if (totalEl) totalEl.textContent = DATA.items.length;

  buildFilters();
  render("all");
})();
