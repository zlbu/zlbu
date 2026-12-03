/* 즐부 허브 — 계산기 · 등기부 위험신호 · 유튜브 무료강의
   입력값은 어디로도 보내지 않고 이 브라우저 안에서만 계산합니다. */
(function () {
  "use strict";

  var $ = function (s, c) { return (c || document).querySelector(s); };
  var $$ = function (s, c) { return Array.prototype.slice.call((c || document).querySelectorAll(s)); };

  /* GA4 이벤트 — gtag가 없으면 조용히 지나갑니다 */
  function trackEvent(name, params) {
    try {
      if (typeof window.gtag === "function") window.gtag("event", name, params || {});
    } catch (e) {}
  }

  function digits(v) { return String(v == null ? "" : v).replace(/[^\d]/g, ""); }
  function won(el) { var d = digits(el && el.value); return d ? parseInt(d, 10) : 0; }
  function num(el, dflt) {
    if (!el) return dflt || 0;
    var n = parseFloat(String(el.value || "").replace(/[^\d.]/g, ""));
    return isFinite(n) ? n : (dflt || 0);
  }
  function comma(n) { return Math.round(n || 0).toLocaleString("ko-KR"); }
  function krw(n) {
    n = Math.round(n || 0);
    var sign = n < 0 ? "-" : "";
    n = Math.abs(n);
    if (n >= 100000000) {
      var eok = Math.floor(n / 100000000);
      var man = Math.round((n % 100000000) / 10000);
      return sign + eok + "억" + (man ? " " + comma(man) + "만" : "") + " 원";
    }
    if (n >= 10000) return sign + comma(Math.round(n / 10000)) + "만 원";
    return sign + comma(n) + "원";
  }
  function esc(s) {
    return String(s == null ? "" : s).replace(/&/g, "&amp;").replace(/</g, "&lt;")
      .replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  }

  /* ============================================================
     1. 낙찰가 · 월세 수익률 계산기
     ============================================================ */
  var calcRoot = $("#calcApp");
  if (calcRoot) {
    var el = {
      appraisal: $("#cAppraisal"), price: $("#cPrice"), deposit: $("#cDeposit"),
      rent: $("#cRent"), ltv: $("#cLtv"), rate: $("#cRate"), evict: $("#cEvict"),
      repair: $("#cRepair"), etc: $("#cEtc"), kind: $("#cKind"), farm: $("#cFarm"),
      out: $("#calcOut")
    };
    var moneyFields = [el.appraisal, el.price, el.deposit, el.rent, el.evict, el.repair, el.etc];
    var calcTracked = false;
    var lastKind = el.kind ? el.kind.value : "house";

    function fmtField(input) {
      var d = digits(input.value);
      input.value = d ? Number(d).toLocaleString("ko-KR") : "";
    }

    function houseRate(p) {
      if (p <= 0) return 0.01;
      if (p <= 600000000) return 0.01;
      if (p <= 900000000) return 0.01 + ((p - 600000000) / 300000000) * 0.02;
      return 0.03;
    }

    function read() {
      var kind = el.kind ? el.kind.value : "house";
      var price = won(el.price);
      var deposit = won(el.deposit);
      var rent = won(el.rent);
      var ltv = Math.min(100, Math.max(0, num(el.ltv, 70))) / 100;
      var rate = Math.max(0, num(el.rate, 4.5)) / 100;
      var fixed = won(el.evict) + won(el.repair) + won(el.etc);
      var farm = !!(el.farm && el.farm.checked);

      var taxRate, eduRate, farmRate;
      if (kind === "other") {
        taxRate = 0.04; eduRate = 0.004; farmRate = 0;
      } else if (kind === "multi") {
        taxRate = 0.08; eduRate = 0.008; farmRate = farm ? 0.004 : 0;
      } else {
        taxRate = houseRate(price); eduRate = taxRate * 0.1; farmRate = farm ? 0.002 : 0;
      }
      var tax = price * taxRate;
      var edu = price * eduRate;
      var farmTax = price * farmRate;

      var loan = price * ltv;
      var costTotal = tax + edu + farmTax + fixed;
      var cashAtClose = price + costTotal - loan;
      var equity = cashAtClose - deposit;
      var interest = loan * rate / 12;
      var net = rent - interest;
      var annual = net * 12;
      var yieldPct = equity > 0 ? (annual / equity) * 100 : null;

      // 10% 기준 적정 매입가 역산
      var k = (taxRate + eduRate + farmRate);
      var target = null;
      if (rent > 0) {
        var numr = 12 * rent + 0.10 * deposit - 0.10 * fixed;
        var den = ltv * rate + 0.10 * (1 - ltv) + 0.10 * k;
        if (den > 0.0001) {
          target = numr / den;
          if (target <= 0) target = null;
        }
      }

      return {
        kind: kind, price: price, deposit: deposit, rent: rent, ltv: ltv, rate: rate,
        fixed: fixed, tax: tax, edu: edu, farmTax: farmTax, taxTotal: tax + edu + farmTax,
        taxRateEff: price > 0 ? (tax + edu + farmTax) / price : 0,
        loan: loan, costTotal: costTotal, cashAtClose: cashAtClose, equity: equity,
        interest: interest, net: net, annual: annual, yieldPct: yieldPct,
        target: target, appraisal: won(el.appraisal)
      };
    }

    function grade(y) {
      if (y == null) return { cls: "is-na", txt: "계산 불가" };
      if (y >= 10) return { cls: "is-good", txt: "10% 이상 · 목표 달성" };
      if (y >= 7) return { cls: "is-ok", txt: "7~10% · 무난" };
      if (y >= 4) return { cls: "is-warn", txt: "4~7% · 이자 수준" };
      if (y > 0) return { cls: "is-warn", txt: "4% 미만 · 재검토" };
      return { cls: "is-bad", txt: "마이너스 · 구조 재검토" };
    }

    function render() {
      var d = read();
      if (!d.price) {
        el.out.innerHTML =
          '<div class="res res--empty">' +
          '<p class="res__empty-t">예상 매입가를 넣으면 바로 계산됩니다</p>' +
          '<p class="res__empty-s">감정가·보증금·월세를 함께 넣으면 실투자금과 10% 기준 적정 매입가까지 나옵니다. 아래 <b>예시값 넣기</b>로 먼저 눌러 봐도 됩니다.</p>' +
          '</div>';
        return;
      }

      var g = grade(d.yieldPct);
      if (!calcTracked) {
        calcTracked = true;
        trackEvent("calc_used", { calc: "auction_return" });
      }
      var rateTxt = (d.taxRateEff * 100).toFixed(2).replace(/\.?0+$/, "");
      var bidRate = d.appraisal > 0 ? Math.round((d.price / d.appraisal) * 1000) / 10 : null;

      var html = "";
      html += '<div class="res">';

      html += '<div class="res__hero">' +
        '<p class="res__label">총 필요 현금 · 실투자금</p>' +
        '<p class="res__big">' + krw(d.equity) + '</p>' +
        '<p class="res__sub">' + (d.equity === d.cashAtClose
          ? '매입 직후 ' + comma(d.cashAtClose) + '원이 필요합니다.'
          : '매입 직후 ' + comma(d.cashAtClose) + '원 → 보증금 ' + comma(d.deposit) + '원이 들어오면 ' + comma(d.equity) + '원.') +
        (d.equity <= 0 ? ' <b class="res__warn">자기자본이 0 이하입니다. 이자·공실 위험은 그대로 남습니다.</b>' : '') +
        '</p>' +
        (bidRate != null ? '<p class="res__chip">낙찰가율 ' + bidRate + '% · 감정가 ' + comma(d.appraisal) + '원</p>' : '') +
        '</div>';

      html += '<ul class="res__rows">' +
        '<li><span>매입가</span><b>' + comma(d.price) + '원</b></li>' +
        '<li><span>취득세 등 <i>' + rateTxt + '%</i></span><b>' + comma(d.taxTotal) + '원</b></li>' +
        '<li><span>명도·수리·기타</span><b>' + comma(d.fixed) + '원</b></li>' +
        '<li><span>대출 <i>LTV ' + Math.round(d.ltv * 100) + '%</i></span><b class="res__minus">−' + comma(d.loan) + '원</b></li>' +
        '<li><span>보증금</span><b class="res__minus">−' + comma(d.deposit) + '원</b></li>' +
        '</ul>';

      html += '<div class="res__two">' +
        '<div><p class="res__label">월 대출이자</p><p class="res__mid">' + comma(d.interest) + '원</p><p class="res__hint">연 ' + (d.rate * 100).toFixed(2).replace(/\.?0+$/, "") + '% · 이자만</p></div>' +
        '<div><p class="res__label">월 순수익</p><p class="res__mid ' + (d.net < 0 ? 'is-bad' : 'is-good') + '">' + (d.net < 0 ? '−' : '') + comma(Math.abs(d.net)) + '원</p><p class="res__hint">월세 ' + comma(d.rent) + '원 − 이자</p></div>' +
        '</div>';

      html += '<div class="res__yield ' + g.cls + '">' +
        '<div><p class="res__label">연 수익률</p>' +
        '<p class="res__yieldbig">' + (d.yieldPct == null ? '—' : (Math.round(d.yieldPct * 10) / 10)) + '<span>%</span></p></div>' +
        '<p class="res__badge">' + g.txt + '</p>' +
        '<p class="res__hint">연 순수익 ' + (d.annual < 0 ? '−' : '') + comma(Math.abs(d.annual)) + '원 ÷ 실투자금 ' + comma(Math.max(0, d.equity)) + '원</p>' +
        '</div>';

      html += '<div class="res__target">' +
        '<p class="res__label">10% 기준 적정 매입가</p>' +
        (d.target == null
          ? '<p class="res__mid">계산 불가</p><p class="res__hint">월세가 이자를 넘지 못하면 10% 수익률이 나오지 않습니다.</p>'
          : '<p class="res__mid">' + krw(d.target) + '</p>' +
            '<p class="res__hint">' + (d.target >= d.price
              ? '지금 매입가보다 <b>' + comma(d.target - d.price) + '원 높아도</b> 10%가 나옵니다.'
              : '지금 매입가보다 <b>' + comma(d.price - d.target) + '원 낮춰야</b> 10%가 됩니다.') +
            ' <span class="res__ref">취득세율 ' + rateTxt + '%, LTV ' + Math.round(d.ltv * 100) + '%, 이자율 ' + (d.rate * 100).toFixed(1).replace(/\.0$/, "") + '% 기준</span></p>') +
        '</div>';

      html += '<div class="res__acts">' +
        '<a class="res__act" href="book.html">이 숫자의 원리 — 『경매근육 · 임대근육』 2부작 <svg><use href="#i-arrow"/></svg></a>' +
        '<a class="res__act" href="https://docs.google.com/forms/d/e/1FAIpQLSfJ6wxm55cJX0zQkpUvkW0kQweoBFYHekkm5fqNrBP9eZocig/viewform" target="_blank" rel="noopener">내 물건 1:1 검토받기 (60분) <svg><use href="#i-arrow"/></svg></a>' +
        '</div>';

      html += '</div>';
      el.out.innerHTML = html;
    }

    moneyFields.forEach(function (input) {
      if (!input) return;
      input.addEventListener("input", function () { fmtField(input); render(); });
      input.addEventListener("blur", function () { fmtField(input); render(); });
    });
    [el.ltv, el.rate].forEach(function (i) { if (i) i.addEventListener("input", render); });
    if (el.kind) el.kind.addEventListener("change", function () { lastKind = el.kind.value; render(); });
    if (el.farm) el.farm.addEventListener("change", render);

    var sample = $("#calcSample");
    if (sample) sample.addEventListener("click", function () {
      el.appraisal.value = "350,000,000";
      el.price.value = "250,000,000";
      el.deposit.value = "30,000,000";
      el.rent.value = "1,100,000";
      el.ltv.value = "70";
      el.rate.value = "4.5";
      el.evict.value = "2,000,000";
      el.repair.value = "";
      el.etc.value = "";
      if (el.kind) el.kind.value = "house";
      render();
    });
    var clearBtn = $("#calcClear");
    if (clearBtn) clearBtn.addEventListener("click", function () {
      moneyFields.forEach(function (i) { if (i) i.value = ""; });
      if (el.ltv) el.ltv.value = "70";
      if (el.rate) el.rate.value = "4.5";
      if (el.kind) el.kind.value = "house";
      if (el.farm) el.farm.checked = false;
      render();
    });

    render();
  }

  /* ============================================================
     2. 등기부 위험신호 5초 체크
     ============================================================ */
  var riskRoot = $("#riskApp");
  if (riskRoot) {
    var RISK = {
      mortgage: {
        t: "근저당 채권최고액 > 예상 낙찰가",
        p: "채권최고액은 실제 채무보다 10~20% 큰 경우가 많습니다. 을구 순위번호와 접수일자를 보고, 내 순위보다 앞선 말소기준권리(근저당·압류)가 매각으로 소멸하는지 확인하세요."
      },
      seizure: {
        t: "가압류·압류가 남아 있다",
        p: "가압류는 말소기준권리가 되고 배당에 참여합니다. 낙찰 후에도 말소되지 않는 압류가 남는지, 배당요구 내역이 있는지 갑구 순위로 확인하세요."
      },
      tenant: {
        t: "대항력 있는 임차인이 있다",
        p: "전입일이 근저당·압류 접수일보다 앞서면 보증금 반환 의무가 낙찰자에게 남습니다. 전입세대 열람·확정일자·배당요구 내역을 대조하고, 보증금을 실투자금에 더해 위 계산기로 다시 돌려 보세요."
      },
      injunction: {
        t: "가처분 등기가 있다",
        p: "처분금지가처분은 소유권 이전에 장애가 될 수 있습니다. 본안 소송 결과와 말소 여부가 확인되기 전에는 입찰을 보류하는 편이 안전합니다."
      },
      lien: {
        t: "유치권 신고·점유자가 있다",
        p: "유치권이 인정되면 명도 기간과 비용이 크게 늘어납니다. 현황조사서의 점유 관계, 공사대금 채권, 점유 시작 시점을 확인하고 명도비를 보수적으로 잡으세요."
      },
      provisional: {
        t: "가등기가 있다",
        p: "가등기는 본등기 청구로 소유권이 넘어갈 수 있습니다. 말소되었는지, 가등기권자가 배당요구했는지, 낙찰 후 말소되는 순위인지 확인하세요."
      },
      separate: {
        t: "토지·건물 소유자가 다르다",
        p: "대지권이 없거나 법정지상권 문제가 생깁니다. 토지대장·건축물대장·등기부를 함께 보고, 토지분 매입 비용과 지료를 계산에 넣으세요."
      },
      late: {
        t: "배당요구 종기 이후 전입 임차인",
        p: "배당요구를 하지 못한 임차인은 보증금 전액을 낙찰자가 떠안습니다. 전입세대 열람으로 전입일과 임대차 관계를 확인하고 명도 협상 비용을 잡으세요."
      }
    };

    var checked = function () {
      return $$(".risk__item input:checked", riskRoot).map(function (i) {
        return i.closest(".risk__item").getAttribute("data-risk");
      });
    };

    function renderRisk() {
      var keys = checked();
      var hasStop = keys.some(function (k) { return RISK[k] && $('.risk__item[data-risk="' + k + '"]', riskRoot).getAttribute("data-level") === "stop"; });
      var box = $("#riskVerdict");
      var cls = keys.length === 0 ? "is-safe" : (hasStop ? "is-stop" : "is-caution");
      var head, tag;
      if (keys.length === 0) {
        tag = "체크 전";
        head = "등기부에서 해당되는 항목을 눌러 보세요.";
      } else if (hasStop) {
        tag = "입찰 보류 권장";
        head = "소유권·명도에 직접 영향을 주는 위험이 " + keys.filter(function (k) {
          return $('.risk__item[data-risk="' + k + '"]', riskRoot).getAttribute("data-level") === "stop";
        }).length + "개 있습니다.";
      } else {
        tag = "주의 — 추가 확인";
        head = "입찰가를 정하기 전에 확인할 것이 " + keys.length + "개 남아 있습니다.";
      }

      var html = '<div class="verdict ' + cls + '">' +
        '<p class="verdict__tag">' + tag + '</p>' +
        '<p class="verdict__head">' + head + '</p>';
      if (keys.length) {
        html += '<ul class="verdict__list">';
        keys.forEach(function (k) {
          var it = RISK[k];
          if (!it) return;
          html += '<li><b>' + esc(it.t) + '</b><span>' + esc(it.p) + '</span></li>';
        });
        html += '</ul>';
        html += '<p class="verdict__next">확인 순서: 등기부등본 말소사항 → 전입세대 열람 → 배당요구 내역 → 현황조사서 → 현장 점유 확인</p>';
      } else {
        html += '<ul class="verdict__list verdict__list--base">' +
          '<li><b>등기부등본</b><span>갑구·을구의 말소되지 않은 등기와 접수일자를 확인하세요.</span></li>' +
          '<li><b>전입세대 열람</b><span>임차인·전입일·확정일자를 확인하세요.</span></li>' +
          '<li><b>현황조사서</b><span>점유자와 점유 형태를 확인하세요.</span></li>' +
          '</ul>';
      }
      html += '</div>';
      box.innerHTML = html;
    }

    $$(".risk__item input", riskRoot).forEach(function (input) {
      input.addEventListener("change", function () {
        input.closest(".risk__item").classList.toggle("is-on", input.checked);
        renderRisk();
      });
    });
    renderRisk();
  }

  /* ============================================================
     3. 유튜브 무료강의 라이브러리
     ============================================================ */
  var grid = $("#vGrid");
  if (grid && window.ZLBU_VIDEOS) {
    var ALL = window.ZLBU_VIDEOS.slice();
    var PAGE = 18;
    var state = { cat: "all", q: "", shown: PAGE };

    $$("[data-videos-count]").forEach(function (n) { n.textContent = ALL.length; });
    $$("[data-cat-count]").forEach(function (n) {
      var c = n.getAttribute("data-cat-count");
      n.textContent = c === "all" ? ALL.length : ALL.filter(function (v) { return v.c === c; }).length;
    });

    function matches(v) {
      if (state.cat !== "all" && v.c !== state.cat) return false;
      if (!state.q) return true;
      return v.t.toLowerCase().indexOf(state.q) !== -1;
    }

    function durText(sec) {
      sec = Math.max(0, parseInt(sec, 10) || 0);
      var h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60), s = sec % 60;
      var mm = (m < 10 ? "0" : "") + m, ss = (s < 10 ? "0" : "") + s;
      return h ? h + ":" + mm + ":" + ss : m + ":" + ss;
    }

    function card(v) {
      return '<a class="vcard" href="https://www.youtube.com/watch?v=' + v.id + '" target="_blank" rel="noopener">' +
        '<span class="vcard__thumb"><img src="https://i.ytimg.com/vi/' + v.id + '/mqdefault.jpg" alt="" loading="lazy" width="320" height="180" decoding="async">' +
        '<span class="vcard__dur">' + durText(v.d) + '</span></span>' +
        '<span class="vcard__title">' + esc(v.t) + '</span>' +
        '</a>';
    }

    function renderList() {
      var list = ALL.filter(matches);
      var slice = list.slice(0, state.shown);
      grid.innerHTML = slice.map(card).join("");
      var count = $("#vCount");
      if (count) {
        var label = list.length + "편";
        if (state.q) label += ' · ‘' + state.q + '’ 검색 결과';
        else if (state.cat !== "all") label += " · " + $('.vchip.is-on').textContent.trim().split(" ")[0];
        count.textContent = label;
      }
      var more = $("#vMore");
      if (more) more.hidden = list.length <= state.shown;
      var empty = $("#vEmpty");
      if (empty) empty.hidden = list.length !== 0;
      $$("img", grid).forEach(function (img) {
        img.addEventListener("error", function () {
          img.style.display = "none";
          var t = img.parentNode;
          if (t) t.classList.add("is-noimg");
        });
      });
    }

    $$(".vchip").forEach(function (chip) {
      chip.addEventListener("click", function () {
        $$(".vchip").forEach(function (c) {
          c.classList.toggle("is-on", c === chip);
          c.setAttribute("aria-pressed", c === chip ? "true" : "false");
        });
        state.cat = chip.getAttribute("data-cat");
        state.shown = PAGE;
        renderList();
      });
    });

    var q = $("#vQuery");
    var qTimer = null;
    if (q) {
      q.addEventListener("input", function () {
        clearTimeout(qTimer);
        qTimer = setTimeout(function () {
          state.q = q.value.trim().toLowerCase();
          state.shown = PAGE;
          var x = $("#vQueryClear");
          if (x) x.hidden = !state.q;
          renderList();
        }, 140);
      });
    }
    var qClear = $("#vQueryClear");
    if (qClear) qClear.addEventListener("click", function () {
      if (q) q.value = "";
      state.q = "";
      this.hidden = true;
      renderList();
    });
    var moreBtn = $("#vMore");
    if (moreBtn) moreBtn.addEventListener("click", function () {
      state.shown += PAGE * 2;
      renderList();
    });

    renderList();
  }
})();
