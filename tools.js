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
     1. 낙찰가 · 매매차익 계산기
     ============================================================ */
  var calcRoot = $("#calcApp");
  if (calcRoot) {
    var mx = {
      avg: $("#mAvg"), bidMode: $("#mBidMode"), bid: $("#mBid"), min: $("#mMin"), bidRate: $("#mBidRate"),
      acqKind: $("#mAcqKind"), acqRate: $("#mAcqRate"), farm: $("#mFarm"),
      legal: $("#mLegal"), interior: $("#mInterior"), evict: $("#mEvict"), unpaid: $("#mUnpaid"),
      interest: $("#mInterest"), broker: $("#mBroker"), loan: $("#mLoan"),
      taxMode: $("#mTaxMode"), hold: $("#mHold"), depend: $("#mDepend"),
      out: $("#calcOut"), echo: $("#mBidEcho")
    };
    var moneyFields = [mx.avg, mx.bid, mx.min, mx.legal, mx.interior, mx.evict, mx.unpaid, mx.interest, mx.broker, mx.loan];
    var calcTracked = false;

    /* 종합소득세 누진세율 (소득세법 제55조) */
    var BANDS = [
      { lim: 14000000, rate: 0.06, ded: 0 },
      { lim: 50000000, rate: 0.15, ded: 1260000 },
      { lim: 88000000, rate: 0.24, ded: 5760000 },
      { lim: 150000000, rate: 0.35, ded: 15440000 },
      { lim: 300000000, rate: 0.38, ded: 19940000 },
      { lim: 500000000, rate: 0.40, ded: 25940000 },
      { lim: 1000000000, rate: 0.42, ded: 35940000 },
      { lim: Infinity, rate: 0.45, ded: 65940000 }
    ];

    function pct(r) {
      var n = Math.round((r || 0) * 1000) / 10;
      return String(n).replace(/\.0$/, "") + "%";
    }
    function signedKrw(n) {
      return (n < 0 ? "−" : "") + krw(Math.abs(n || 0));
    }
    function signedWon(n) {
      return (n < 0 ? "−" : "") + comma(Math.abs(n || 0)) + "원";
    }
    function fmtField(input) {
      var d = digits(input.value);
      input.value = d ? Number(d).toLocaleString("ko-KR") : "";
    }

    /* 주택 취득세율(지방교육세 제외) — 6억 이하 1%, 6~9억 누진, 9억 초과 3% */
    function houseRate(p) {
      if (p <= 600000000) return 0.01;
      if (p <= 900000000) return ((p * 2 / 300000000) - 3) / 100;
      return 0.03;
    }

    function bidValue() {
      var mode = mx.bidMode ? mx.bidMode.value : "direct";
      if (mode === "rate") {
        var min = won(mx.min);
        var r = Math.max(0, num(mx.bidRate, 0)) / 100;
        return { mode: mode, min: min, rate: r, bid: Math.round(min * r) };
      }
      return { mode: mode, bid: won(mx.bid) };
    }

    function acqOf(bid, kind) {
      var farm = !!(mx.farm && mx.farm.checked);
      var r, label, farmOn = false;
      if (kind === "manual") {
        r = Math.max(0, num(mx.acqRate, 0)) / 100;
        label = "직접 입력 " + pct(r);
      } else if (kind === "multi2") {
        r = 0.084; label = "2주택 8.4%"; farmOn = true;
      } else if (kind === "multi3") {
        r = 0.124; label = "3주택 12.4%"; farmOn = true;
      } else if (kind === "corp") {
        r = 0.124; label = "법인 12.4%";
      } else if (kind === "commercial") {
        r = 0.044; label = "상가·지산 4.4%";
      } else {
        r = houseRate(bid) * 1.1;
        label = "주택 " + pct(r);
        farmOn = true;
      }
      if (farmOn && farm) { r += 0.002; label += " + 농특 0.2%"; }
      return { rate: r, label: label };
    }

    function bandOf(base) {
      if (!(base > 0)) return { rate: 0, ded: 0, zero: true };
      for (var i = 0; i < BANDS.length; i++) {
        if (base <= BANDS[i].lim) return BANDS[i];
      }
      return BANDS[BANDS.length - 1];
    }

    function bandLabel(b) {
      if (b.zero) return "과세표준 없음";
      if (b.rate === 0.06) return "6% 구간";
      return pct(b.rate) + " 구간 · 누진공제 " + comma(b.ded) + "원";
    }

    /* 산출세액 + 개인지방소득세(10%) */
    function taxOf(base, shortRate) {
      if (!(base > 0)) return { pre: 0, local: 0, total: 0 };
      var b = bandOf(base);
      var pre = shortRate ? base * shortRate : Math.max(0, base * b.rate - b.ded);
      pre = Math.round(pre);
      var local = Math.round(pre * 0.1);
      return { pre: pre, local: local, total: pre + local };
    }

    function readBid() {
      return bidValue();
    }

    function read() {
      var b = readBid();
      var kind = mx.acqKind ? mx.acqKind.value : "house";
      var isHouse = kind === "house" || kind === "multi2" || kind === "multi3";
      var avg = won(mx.avg);
      var bid = b.bid;
      var acq = acqOf(bid, kind);
      var acqTax = Math.round(bid * acq.rate);
      var legal = won(mx.legal), interior = won(mx.interior);
      var evict = won(mx.evict), unpaid = won(mx.unpaid);
      var interest = won(mx.interest), broker = won(mx.broker);
      var other = evict + unpaid + interest + broker;
      var totalCost = bid + acqTax + legal + interior + other;
      var loan = Math.min(won(mx.loan), totalCost);
      var equity = Math.max(0, totalCost - loan);
      var pre = avg > 0 ? avg - totalCost : null;

      var depend = Math.max(0, Math.round(num(mx.depend, 0)));
      var hold = mx.hold ? mx.hold.value : "over2";
      var mode = mx.taxMode ? mx.taxMode.value : "business";

      /* 매매사업자 — 종합소득세 (기본공제 250만 + 부양가족 150만/명) */
      var baseBus = pre == null ? null : Math.max(0, pre - 2500000 - depend * 1500000);
      var tBus = baseBus == null ? null : taxOf(baseBus, 0);
      var bandBus = baseBus == null ? null : bandOf(baseBus);

      /* 개인 — 양도소득세 (기본공제 250만, 대출이자는 필요경비 불인정) */
      var baseCap = pre == null ? null : Math.max(0, avg - (totalCost - interest) - 2500000);
      var shortRate = isHouse ? (hold === "lt1" ? 0.7 : hold === "lt2" ? 0.6 : 0) : 0;
      var tCap = baseCap == null ? null : taxOf(baseCap, shortRate);
      var bandCap = baseCap == null ? null : bandOf(baseCap);

      var compare = mode === "business" && isHouse;
      var applied = "bus";
      if (mode === "personal") applied = "cap";
      else if (pre != null && compare && tBus.total > tCap.total) applied = "cap";
      var tax = pre == null ? null : (applied === "cap" ? tCap.total : tBus.total);
      var post = pre == null ? null : pre - tax;
      var diff = pre == null ? 0 : Math.abs(tBus.total - tCap.total);

      var bandTxt, base, tPre, tLocal;
      if (pre == null) { bandTxt = ""; base = 0; tPre = 0; tLocal = 0; }
      else if (applied === "cap" && shortRate) {
        bandTxt = "단기 양도 " + pct(shortRate) + " · 지방소득세 포함 " + pct(shortRate * 1.1);
        base = baseCap; tPre = tCap.pre; tLocal = tCap.local;
      } else if (applied === "cap") {
        bandTxt = bandLabel(bandCap);
        base = baseCap; tPre = tCap.pre; tLocal = tCap.local;
      } else {
        bandTxt = bandLabel(bandBus);
        base = baseBus; tPre = tBus.pre; tLocal = tBus.local;
      }

      return {
        bidMode: b.mode, min: b.min, bidRate: b.rate, bid: bid, avg: avg,
        kind: kind, isHouse: isHouse, acqRate: acq.rate, acqLabel: acq.label, acqTax: acqTax,
        legal: legal, interior: interior, evict: evict, unpaid: unpaid,
        interest: interest, broker: broker, other: other,
        totalCost: totalCost, loan: loan, equity: equity,
        pre: pre, tax: tax, post: post, mode: mode, applied: applied, compare: compare,
        taxBus: tBus ? tBus.total : null, taxCap: tCap ? tCap.total : null, diff: diff,
        bandTxt: bandTxt, base: base, tPre: tPre, tLocal: tLocal,
        roiE: pre == null || equity <= 0 ? null : (post / equity) * 100,
        roiT: pre == null || totalCost <= 0 ? null : (post / totalCost) * 100,
        eff: pre == null || !pre || tax == null ? null : (tax / pre) * 100
      };
    }

    function roiTxt(v) {
      if (v == null) return "—";
      return (Math.round(v * 10) / 10).toFixed(1);
    }
    function roiCls(v) {
      if (v == null) return "";
      return v > 0 ? "is-good" : (v < 0 ? "is-bad" : "");
    }

    function render() {
      var d = read();
      if (!d.bid) {
        mx.out.innerHTML =
          '<div class="res res--empty">' +
          '<p class="res__empty-t">최근 3개월 평균가와 예상 낙찰가를 넣으면 바로 계산됩니다</p>' +
          '<p class="res__empty-s">낙찰가만 넣어도 취득세·비용과 <b>총 투자원가</b>가 나오고, 평균가까지 넣으면 <b>세후 순수수익</b>과 <b>투자수익률</b>이 나옵니다. 아래 <b>예시값 넣기</b>로 먼저 눌러 봐도 됩니다.</p>' +
          '</div>';
        return;
      }

      if (!calcTracked) {
        calcTracked = true;
        trackEvent("calc_used", { calc: "auction_profit" });
      }

      var html = '<div class="res">';

      /* 히어로 */
      if (d.pre == null) {
        html += '<div class="res__hero">' +
          '<p class="res__label">총 투자원가</p>' +
          '<p class="res__big">' + krw(d.totalCost) + '</p>' +
          '<p class="res__sub">매도 예상가(3개월 실거래 평균가)를 넣으면 매매차익·세금·수익률까지 이어서 나옵니다.</p>' +
          '<p class="res__chip">예상 낙찰가 ' + comma(d.bid) + '원 · 취득세 ' + pct(d.acqRate) + '</p>' +
          '</div>';
      } else {
        var vs = d.avg > 0 ? Math.round((d.bid / d.avg) * 1000) / 10 : null;
        html += '<div class="res__hero">' +
          '<p class="res__label">세후 순수수익</p>' +
          '<p class="res__big' + (d.post < 0 ? ' is-bad' : '') + '">' + signedKrw(d.post) + '</p>' +
          '<p class="res__sub">세전 매매차익 ' + signedWon(d.pre) + '에서 세금 ' + comma(d.tax) + '원을 뺀 금액입니다.' +
          (d.applied === "cap" && d.mode === "business" ? ' <b>양도세와 비교해 유리한 쪽으로 계산했습니다.</b>' : '') +
          (d.post < 0 ? ' <b class="res__warn">차익이 마이너스입니다. 낙찰가나 비용을 다시 보세요.</b>' : '') +
          '</p>' +
          (vs != null ? '<p class="res__chip">평균가의 ' + vs + '%로 낙찰 · 매도가 ' + comma(d.avg) + '원</p>' : '') +
          '</div>';
      }

      /* 투자원가 명세 */
      html += '<ul class="res__rows">' +
        (d.avg > 0 ? '<li><span>매도 예상가 <i>3개월 평균</i></span><b>' + comma(d.avg) + '원</b></li>' : '') +
        '<li><span>예상 낙찰가' + (d.bidMode === "rate" ? ' <i>최저가 ' + comma(d.min) + '원 × ' + pct(d.bidRate) + '</i>' : '') + '</span><b class="res__minus">−' + comma(d.bid) + '원</b></li>' +
        '<li><span>취득세 <i>' + esc(d.acqLabel) + '</i></span><b class="res__minus">−' + comma(d.acqTax) + '원</b></li>' +
        (d.legal ? '<li><span>법무사·등기</span><b class="res__minus">−' + comma(d.legal) + '원</b></li>' : '') +
        (d.interior ? '<li><span>인테리어</span><b class="res__minus">−' + comma(d.interior) + '원</b></li>' : '') +
        (d.other ? '<li><span>명도·기타 <i>명도 ' + comma(d.evict) + ' · 관리비 ' + comma(d.unpaid) + ' · 이자 ' + comma(d.interest) + ' · 중개 ' + comma(d.broker) + '</i></span><b class="res__minus">−' + comma(d.other) + '원</b></li>' : '') +
        '<li class="res__total"><span>총 투자원가</span><b>' + comma(d.totalCost) + '원</b></li>' +
        (d.loan ? '<li><span>대출금</span><b class="res__minus">−' + comma(d.loan) + '원</b></li>' +
          '<li><span>실투자금 <i>자기자본</i></span><b>' + comma(d.equity) + '원</b></li>' : '') +
        '</ul>';

      if (d.pre != null) {
        /* 세전차익 · 세금 */
        html += '<div class="res__two">' +
          '<div><p class="res__label">세전 매매차익</p><p class="res__mid ' + (d.pre < 0 ? 'is-bad' : 'is-good') + '">' + signedWon(d.pre) + '</p><p class="res__hint">평균가 − 총 투자원가</p></div>' +
          '<div><p class="res__label">예상 세금</p><p class="res__mid">' + comma(d.tax) + '원</p><p class="res__hint">' + (d.applied === "bus" ? "매매사업자 종합소득세" : "개인 양도소득세") + ' · 실효 ' + roiTxt(d.eff) + '%</p></div>' +
          '</div>';

        /* 적용 세율 구간 */
        html += '<div class="res__target">' +
          '<p class="res__label">적용 세율 구간</p>' +
          '<p class="res__mid">' + esc(d.bandTxt) + '</p>' +
          (d.tax > 0
            ? '<p class="res__hint">과세표준 ' + comma(d.base) + '원 · 산출세액 ' + comma(d.tPre) + '원 + 지방소득세 ' + comma(d.tLocal) + '원 = <b>' + comma(d.tax) + '원</b> ' +
              '<span class="res__ref">' + (d.applied === "bus" ? "종합소득세 6~45% + 지방소득세 10%" : "양도소득세 + 지방소득세 10%") + '</span></p>'
            : '<p class="res__hint">과세표준이 기본공제 이하라 세금이 없습니다. <span class="res__ref">' + (d.applied === "bus" ? "기본공제 250만 원 + 부양가족 150만 원/명" : "양도소득 기본공제 250만 원") + '</span></p>') +
          '</div>';

        /* 투자수익률 */
        html += '<div class="res__two">' +
          '<div><p class="res__label">투자수익률 · 실투자금 대비</p>' +
          '<p class="res__mid ' + roiCls(d.roiE) + '">' + roiTxt(d.roiE) + '<small>%</small></p>' +
          '<p class="res__hint">' + (d.roiE == null ? '실투자금이 없습니다' : '세후 순수익 ÷ 실투자금 ' + comma(d.equity) + '원') + '</p></div>' +
          '<div><p class="res__label">투자수익률 · 총 투자원가 대비</p>' +
          '<p class="res__mid ' + roiCls(d.roiT) + '">' + roiTxt(d.roiT) + '<small>%</small></p>' +
          '<p class="res__hint">세후 순수익 ÷ 총 투자원가 ' + comma(d.totalCost) + '원</p></div>' +
          '</div>';

        /* 비교과세 */
        html += '<div class="res__two">' +
          '<div><p class="res__label">매매사업자 · 종합소득세</p><p class="res__mid' + (d.applied === "bus" ? ' is-good' : '') + '">' + comma(d.taxBus) + '원</p></div>' +
          '<div><p class="res__label">개인 · 양도소득세</p><p class="res__mid' + (d.applied === "cap" ? ' is-good' : '') + '">' + comma(d.taxCap) + '원</p></div>' +
          '</div>' +
          '<p class="res__note">' + (d.compare
            ? '주택 매매는 매매사업자여도 양도소득세와 비교해 유리한 쪽으로 과세됩니다(소득세법 제64조의2). 이 계산은 <b>' +
              (d.applied === "bus" ? "종합소득세" : "양도소득세") + '</b> 쪽으로 ' + comma(d.diff) + '원 유리합니다.'
            : (d.isHouse
              ? '주택을 매매사업자로 등록하면 두 세금 중 유리한 쪽이 적용됩니다. 지금은 개인 양도세로 계산했습니다.'
              : '상가·오피스텔·지식산업센터는 비교과세 대상이 아니어서 매매사업자는 종합소득세로만 과세됩니다.')) +
          '</p>';
      }

      html += '<div class="res__acts">' +
        '<a class="res__act" href="book.html">이 숫자의 원리 — 『경매근육 · 임대근육』 2부작 <svg><use href="#i-arrow"/></svg></a>' +
        '<a class="res__act" href="https://docs.google.com/forms/d/e/1FAIpQLSfJ6wxm55cJX0zQkpUvkW0kQweoBFYHekkm5fqNrBP9eZocig/viewform" target="_blank" rel="noopener">내 물건 1:1 검토받기 (60분) <svg><use href="#i-arrow"/></svg></a>' +
        '</div>';

      html += '</div>';
      mx.out.innerHTML = html;
    }

    function sync() {
      var bmode = mx.bidMode ? mx.bidMode.value : "direct";
      $$("[data-bid]", calcRoot).forEach(function (n) {
        n.hidden = n.getAttribute("data-bid") !== bmode;
      });
      var kind = mx.acqKind ? mx.acqKind.value : "house";
      $$("[data-acq]", calcRoot).forEach(function (n) {
        n.hidden = n.getAttribute("data-acq") !== kind;
      });
      var farmWrap = $("[data-farm]", calcRoot);
      if (farmWrap) farmWrap.hidden = !(kind === "house" || kind === "multi2" || kind === "multi3");

      if (mx.echo) {
        if (bmode === "rate") {
          var b = bidValue();
          mx.echo.hidden = false;
          mx.echo.innerHTML = b.bid
            ? '예상 낙찰가 <b>' + comma(b.bid) + '원</b> · 최저가의 ' + pct(b.rate)
            : '최저가와 입찰가율을 넣으면 예상 낙찰가가 계산됩니다.';
        } else {
          mx.echo.hidden = true;
          mx.echo.innerHTML = "";
        }
      }
    }

    function refresh() { sync(); render(); }

    moneyFields.forEach(function (input) {
      if (!input) return;
      input.addEventListener("input", function () { fmtField(input); refresh(); });
      input.addEventListener("blur", function () { fmtField(input); refresh(); });
    });
    [mx.bidMode, mx.acqKind, mx.taxMode, mx.hold].forEach(function (s) {
      if (s) s.addEventListener("change", refresh);
    });
    [mx.bidRate, mx.acqRate, mx.depend].forEach(function (i) {
      if (i) i.addEventListener("input", refresh);
    });
    if (mx.farm) mx.farm.addEventListener("change", refresh);

    var sampleIdx = -1;
    function parseKoreanWon(str) {
      if (!str) return 0;
      var s = String(str).replace(/,/g, "").trim();
      var total = 0;
      var mEok = s.match(/([\d.]+)\s*억/);
      if (mEok) total += parseFloat(mEok[1]) * 100000000;
      var rest = s.replace(/[\d.]+\s*억/, "");
      var mMan = rest.match(/([\d.]+)\s*만/);
      if (mMan) total += parseFloat(mMan[1]) * 10000;
      else if (mEok) {
        var mNum = rest.match(/([\d.]+)/);
        if (mNum) total += parseFloat(mNum[1]) * 10000;
      }
      return Math.round(total);
    }
    function fmtWon(n) {
      return n ? Math.round(n).toLocaleString("ko-KR") : "0";
    }
    var sample = $("#calcSample");
    if (sample) sample.addEventListener("click", function () {
      var list = (window.ZLBU_AUCTIONS && window.ZLBU_AUCTIONS.items) ? window.ZLBU_AUCTIONS.items : [];
      if (list.length) {
        sampleIdx = (sampleIdx + 1) % list.length;
        var it = list[sampleIdx];
        var minWon = (Number(it.minValue) || 0) * 10000;
        var appWon = parseKoreanWon(it.appraisal) || minWon;
        // 최근 실거래가: note/trade의 마지막 억/만 금액 또는 감정가 활용
        var tradeMatches = (it.trade || "").match(/[\d.]+\s*억(?:\s*[\d,]+\s*만)?|[\d,]+\s*만/g);
        var avgWon = tradeMatches ? parseKoreanWon(tradeMatches[tradeMatches.length - 1]) : appWon;
        if (!avgWon || avgWon < minWon * 0.5) avgWon = appWon;
        var bidWon = Math.round(minWon * 1.03 / 10000) * 10000;
        var mArea = (it.area || "").match(/([\d.]+)\s*㎡/);
        var areaNum = mArea ? parseFloat(mArea[1]) : 59.9;
        var unpaidMatch = (it.note || "").match(/미납관리비\s*([\d,]+\s*만)/);
        var unpaidWon = unpaidMatch ? parseKoreanWon(unpaidMatch[1]) : 0;

        mx.avg.value = fmtWon(avgWon);
        mx.bidMode.value = "direct";
        mx.bid.value = fmtWon(bidWon);
        mx.min.value = fmtWon(minWon);
        mx.bidRate.value = minWon ? String(Math.round((bidWon / minWon) * 100)) : "103";
        mx.acqKind.value = "house";
        mx.acqRate.value = areaNum > 85 ? "1.3" : "1.1";
        mx.farm.checked = areaNum > 85;
        mx.legal.value = fmtWon(Math.max(900000, Math.round(bidWon * 0.006 / 10000) * 10000));
        mx.interior.value = fmtWon(Math.round(areaNum * 150000 / 100000) * 100000);
        mx.evict.value = "2,500,000";
        mx.unpaid.value = fmtWon(unpaidWon);
        mx.interest.value = fmtWon(Math.round(bidWon * 0.7 * 0.045 * 0.5 / 10000) * 10000);
        mx.broker.value = fmtWon(Math.round(avgWon * 0.004 / 10000) * 10000);
        mx.loan.value = fmtWon(Math.round(bidWon * 0.7 / 100000) * 100000);
        mx.taxMode.value = "business";
        mx.hold.value = "over2";
        mx.depend.value = "1";
        sample.textContent = "예시값 넣기 (" + (it.name || it.caseNo) + ")";
        refresh();
        return;
      }
      mx.avg.value = "320,000,000";
      mx.bidMode.value = "direct";
      mx.bid.value = "244,800,000";
      mx.min.value = "288,000,000";
      mx.bidRate.value = "85";
      mx.acqKind.value = "house";
      mx.acqRate.value = "4.6";
      mx.farm.checked = false;
      mx.legal.value = "1,800,000";
      mx.interior.value = "12,000,000";
      mx.evict.value = "3,000,000";
      mx.unpaid.value = "500,000";
      mx.interest.value = "4,000,000";
      mx.broker.value = "1,280,000";
      mx.loan.value = "150,000,000";
      mx.taxMode.value = "business";
      mx.hold.value = "over2";
      mx.depend.value = "1";
      refresh();
    });
    var clearBtn = $("#calcClear");
    if (clearBtn) clearBtn.addEventListener("click", function () {
      moneyFields.forEach(function (i) { if (i) i.value = ""; });
      mx.bidMode.value = "direct";
      mx.acqKind.value = "house";
      mx.acqRate.value = "4.6";
      mx.farm.checked = false;
      mx.bidRate.value = "85";
      mx.taxMode.value = "business";
      mx.hold.value = "over2";
      mx.depend.value = "0";
      refresh();
    });

    refresh();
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
