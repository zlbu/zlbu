/* 즐부 허브 — 등기 생성기
   일반매매 · 경매(법원 촉탁 / 직접 등기) · 공매(온비드·캠코)
   원본 엑셀 3종(경매·공매·일반매매 셀프등기 자동완성)의 입력 항목·준비서류·서식 순서에 맞춤.
   입력값은 브라우저(localStorage)에만 저장하고 서버로 보내지 않는다. */
(function () {
  "use strict";

  var root = document.getElementById("view-deed");
  if (!root) return;

  var $ = function (sel) { return root.querySelector(sel); };
  var $$ = function (sel) { return Array.prototype.slice.call(root.querySelectorAll(sel)); };
  var KEY = "zlbu-deed-v1";
  var TYPE = "sale";
  var MODE = "chuktak";

  /* GA4 이벤트 — gtag가 없으면 조용히 지나갑니다 */
  function trackEvent(name, params) {
    try {
      if (typeof window.gtag === "function") window.gtag("event", name, params || {});
    } catch (e) {}
  }
  var NOTE = "※ 즐부 허브가 입력값으로 만든 초안입니다. 접수 전 관할 등기소·법원의 최신 서식과 기재사항을 대조하세요.";

  /* ============================================================
     유틸
     ============================================================ */
  function esc(s) {
    return String(s == null ? "" : s)
      .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  }
  function num(el) {
    if (!el) return 0;
    var v = String(el.value || "").replace(/[^\d]/g, "");
    var n = parseInt(v, 10);
    return isFinite(n) ? n : 0;
  }
  function numf(el) {
    if (!el) return 0;
    var n = parseFloat(String(el.value || "").replace(/[^\d.]/g, ""));
    return isFinite(n) ? n : 0;
  }
  function won(n) { return Math.round(n || 0).toLocaleString("ko-KR"); }
  function money(n) { return "금 " + won(n) + "원"; }
  function v(x) {
    x = (x == null ? "" : String(x)).trim();
    return x ? esc(x).replace(/\n/g, "<br>") : "&nbsp;";
  }
  function vv(x) { x = (x == null ? "" : String(x)).trim(); return x ? esc(x) : ""; }
  function dateCell(v) {
    var d = kdate(v);
    return d ? esc(d) : "20&nbsp;&nbsp;년&nbsp;&nbsp;월&nbsp;&nbsp;일";
  }
  function fmtInput(el) {
    var d = String(el.value || "").replace(/[^\d]/g, "");
    el.value = d ? Number(d).toLocaleString("ko-KR") : "";
  }
  function kdate(s) {
    if (!s) return "";
    var p = String(s).split("-");
    if (p.length !== 3) return "";
    return p[0] + "년 " + Number(p[1]) + "월 " + Number(p[2]) + "일";
  }
  function kdateDot(s) {
    if (!s) return "";
    var p = String(s).split("-");
    if (p.length !== 3) return "";
    return p[0] + ". " + Number(p[1]) + ". " + Number(p[2]) + ".";
  }
  var DG = ["", "일", "이", "삼", "사", "오", "육", "칠", "팔", "구"];
  var DP = ["천", "백", "십", ""];
  function ko4(n) {
    var s = String(n).padStart(4, "0"), out = "";
    for (var i = 0; i < 4; i++) {
      var k = Number(s.charAt(i));
      if (k) out += DG[k] + DP[i];
    }
    return out;
  }
  function koAmt(n) {
    n = Math.round(n || 0);
    if (!n) return "영";
    var eok = Math.floor(n / 1e8), man = Math.floor((n % 1e8) / 1e4), wonN = n % 1e4, out = "";
    if (eok) out += ko4(eok) + "억";
    if (man) out += ko4(man) + "만";
    if (wonN) out += ko4(wonN);
    return out;
  }
  function illGeum(n) { return "일금 " + koAmt(n) + "원정"; }
  function pct(r) {
    var p = r * 100;
    return (Math.round(p * 100) / 100).toString().replace(/\.0$/, "") + "%";
  }
  function ratio(part, whole) {
    if (!whole) return "—";
    var p = part / whole * 100;
    return (Math.round(p * 10) / 10).toString().replace(/\.0$/, "") + "%";
  }

  /* ============================================================
     요율표 (2026년 현행 기준)
     - 취득세: 지방세법 제11조·제13조의2 / 지방교육세법 제151조 / 농어촌특별세법 제5조
     - 국민주택채권: 주택도시기금법 시행령 제8조 [별표]
     - 등기신청수수료: 등기사항증명서 등 수수료규칙 (2025.8.1. 시행)
     - 인지세: 인지세법 제3조·제6조
     ============================================================ */
  function houseRate(amount) {
    if (amount <= 6e8) return 0.01;
    if (amount <= 9e8) {
      var p = (amount * 2) / 3e8 - 3;                 // %
      p = Math.round(p * 1e4) / 1e4;                   // 소수점 5째자리 반올림
      return p / 100;
    }
    return 0.03;
  }
  function bondRate(kind, std, region) {
    var metro = region === "metro";
    if (kind === "house") {
      if (std < 2e7) return 0;
      if (std < 5e7) return 0.013;
      if (std < 1e8) return metro ? 0.019 : 0.014;
      if (std < 1.6e8) return metro ? 0.021 : 0.016;
      if (std < 2.6e8) return metro ? 0.023 : 0.018;
      if (std < 6e8) return metro ? 0.026 : 0.021;
      return metro ? 0.031 : 0.026;
    }
    if (kind === "land") {
      if (std < 5e6) return 0;
      if (std < 5e7) return metro ? 0.025 : 0.020;
      if (std < 1e8) return metro ? 0.040 : 0.035;
      return metro ? 0.050 : 0.045;
    }
    if (std < 1e7) return 0;
    if (std < 1.3e8) return metro ? 0.010 : 0.008;
    if (std < 2.5e8) return metro ? 0.016 : 0.014;
    return metro ? 0.020 : 0.018;
  }
  function stampTax(amount, kind) {
    if (amount <= 1e7) return 0;
    if (amount <= 3e7) return 20000;
    if (amount <= 5e7) return 40000;
    if (amount <= 1e8) return kind === "house" ? 0 : 70000;  // 주택 1억 이하 비과세
    if (amount <= 1e9) return 150000;
    return 350000;
  }
  function floor10(n) { return Math.floor(n / 10) * 10; }
  function round1man(n) { return Math.round(n / 10000) * 10000; }

  function kindLabel(k) { return k === "house" ? "주택" : k === "land" ? "토지" : "건축물"; }
  function kindDeedName(k) { return k === "house" ? "공동주택" : k === "land" ? "토지·대지" : "건축물"; }
  function kindPurpose(k) { return k === "house" ? "주택" : k === "land" ? "대지" : "근린생활시설"; }
  function kindItem(k) { return k === "house" ? "공동주택" : k === "land" ? "대지" : "건축물"; }

  /* ============================================================
     구청·캠코 주소 (원본 엑셀의 주소 시트, 공개 주소)
     ============================================================ */
  var GU = [
    { gu: "강북구", name: "강북구청", addr: "01071 서울특별시 강북구 도봉로89길 13 (수유동)" },
    { gu: "노원구", name: "노원구청", addr: "01689 서울특별시 노원구 노해로 437 (상계동)" },
    { gu: "중랑구", name: "중랑구청", addr: "02043 서울특별시 중랑구 봉화산로 179 (신내동)" },
    { gu: "도봉구", name: "도봉구청", addr: "01331 서울특별시 도봉구 마들로 656 (방학동)" },
    { gu: "동대문구", name: "동대문구청", addr: "02565 서울특별시 동대문구 천호대로 145 (용두동)" },
    { gu: "성북구", name: "성북구청", addr: "02848 서울특별시 성북구 보문로 168 (삼선동5가)" },
    { gu: "종로구", name: "종로구청", addr: "03057 서울특별시 종로구 자하문로13길 20 (청운동)" },
    { gu: "서대문구", name: "서대문구청", addr: "03718 서울특별시 서대문구 연희로 248 (연희동)" },
    { gu: "광진구", name: "광진구청", addr: "05026 서울특별시 광진구 자양로 117 (자양동)" },
    { gu: "강동구", name: "강동구청", addr: "05397 서울특별시 강동구 성내로 25 (성내동)" },
    { gu: "송파구", name: "송파구청", addr: "05552 서울특별시 송파구 올림픽로 326 (신천동)" },
    { gu: "성동구", name: "성동구청", addr: "04750 서울특별시 성동구 고산자로 270 (행당동)" },
    { gu: "강서구", name: "강서구청", addr: "07658 서울특별시 강서구 화곡로 302 (화곡동)" },
    { gu: "영등포구", name: "영등포구청", addr: "07260 서울특별시 영등포구 당산로 123 (당산동3가)" },
    { gu: "구로구", name: "구로구청", addr: "08284 서울특별시 구로구 가마산로 245 (구로동)" },
    { gu: "양천구", name: "양천구청", addr: "08095 서울특별시 양천구 목동동로 105 (신정동)" },
    { gu: "서초구", name: "서초구청", addr: "06750 서울특별시 서초구 남부순환로 2584 (서초동)" },
    { gu: "강남구", name: "강남구청", addr: "06090 서울특별시 강남구 학동로 426 (삼성동)" },
    { gu: "관악구", name: "관악구청", addr: "08832 서울특별시 관악구 관악로 145 (봉천동)" },
    { gu: "동작구", name: "동작구청", addr: "06963 서울특별시 동작구 장승배기로 70 (노량진동)" },
    { gu: "은평구", name: "은평구청", addr: "03384 서울특별시 은평구 은평로 195 (녹번동)" },
    { gu: "용산구", name: "용산구청", addr: "04390 서울특별시 용산구 녹사평대로 150 (이태원동)" },
    { gu: "마포구", name: "마포구청", addr: "03937 서울특별시 마포구 월드컵로 212 (성산동)" },
    { gu: "중구", name: "중구청", addr: "04546 서울특별시 중구 창경궁로 17 (예관동)" },
    { gu: "만안구", name: "안양만안구청", addr: "14034 경기도 안양시 만안구 안양로 128 (안양동)" },
    { gu: "동안구", name: "안양동안구청", addr: "14047 경기도 안양시 동안구 동안로 158 (비산동)" },
    { gu: "의왕시", name: "의왕시청", addr: "16075 경기도 의왕시 시청로 11 (고천동)" },
    { gu: "팔달구", name: "수원팔달구청", addr: "16255 경기도 수원시 팔달구 창룡대로 23 (매향동)" },
    { gu: "영통구", name: "수원영통구청", addr: "16545 경기도 수원시 영통구 효원로 407 (매탄동)" },
    { gu: "수정구", name: "성남수정구청", addr: "13259 경기도 성남시 수정구 수정로 283 (신흥동)" },
    { gu: "원미구", name: "부천원미구청", addr: "14566 경기도 부천시 원미구 부천로 136번길 27" },
    { gu: "오정구", name: "부천오정구청", addr: "14400 경기도 부천시 오정구 성오로 172 (오정동)" },
    { gu: "소사구", name: "부천소사구청", addr: "14434 경기도 부천시 소사구 경인옛로 73 (소사본동)" },
    { gu: "덕양구", name: "고양덕양구청", addr: "10497 경기도 고양시 덕양구 화중로 104번길 13" },
    { gu: "양주시", name: "양주시청", addr: "11498 경기도 양주시 부흥로 1533 (남방동)" },
    { gu: "부평구", name: "인천부평구청", addr: "21354 인천광역시 부평구 부평대로 168 (부평동)" },
    { gu: "남동구", name: "인천남동구청", addr: "21554 인천광역시 남동구 소래로 633 (만수동)" },
    { gu: "계양구", name: "인천계양구청", addr: "21067 인천광역시 계양구 계산새로 88 (계산동)" },
    { gu: "인천 서구", name: "인천서구청", addr: "22726 인천광역시 서구 서곶로 307 (심곡동)" },
    { gu: "부산 남구", name: "부산남구청", addr: "48452 부산광역시 남구 못골로 19 (대연동)" }
  ];
  var CAMCO_DEFAULT = "서울특별시 강남구 강남대로 262, 캠코양재타워 5층 (서울동부지역본부)";

  function findGu(addr) {
    var a = String(addr || "");
    for (var i = 0; i < GU.length; i++) if (a.indexOf(GU[i].gu) >= 0) return GU[i];
    return null;
  }

  /* ============================================================
     상태 읽기
     ============================================================ */
  var F = {
    addr: "#fAddr", display: "#fDisplay", uniq: "#fUniq", kind: "#fKind", area: "#fArea",
    std: "#fStd", region: "#fRegion", amount: "#fAmount", date1: "#fDate1", date2: "#fDate2",
    dealNo: "#fDealNo", share: "#fShare", acceptNo: "#fAcceptNo",
    pay1Date: "#fPay1Date", pay1Amt: "#fPay1Amt", pay2Date: "#fPay2Date", pay2Amt: "#fPay2Amt",
    pay3Date: "#fPay3Date", pay3Amt: "#fPay3Amt",
    serialNo: "#fSerialNo", passNo: "#fPassNo", regPreNo: "#fRegPreNo", bank: "#fBank",
    account: "#fAccount", special: "#fSpecial",
    court: "#fCourt", courtAddr: "#fCourtAddr", caseNo: "#fCaseNo", creditor: "#fCreditor",
    debtor: "#fDebtor", owner: "#fOwner", applicant: "#fApplicant",
    disposer: "#fDisposer", manageNo: "#fManageNo", gmDebtor: "#fGmDebtor", gmRrn: "#fGmRrn",
    gmAddr: "#fGmAddr", pickupAddr: "#fPickupAddr", camcoAddr: "#fCamcoAddr",
    sellerName: "#fSellerName", sellerRrn: "#fSellerRrn", sellerAddr: "#fSellerAddr", sellerTel: "#fSellerTel",
    buyerName: "#fBuyerName", buyerRrn: "#fBuyerRrn", buyerAddr: "#fBuyerAddr", buyerTel: "#fBuyerTel",
    agentName: "#fAgentName", agentTel: "#fAgentTel", agentAddr: "#fAgentAddr",
    houseCount: "#fHouseCount", adjust: "#fAdjust", temp2: "#fTemp2", first: "#fFirst",
    firstLimit: "#fFirstLimit", erasures: "#fErasures", erasureList: "#fErasureList",
    bondNo: "#fBondNo", discount: "#fDiscount", feeMethod: "#fFeeMethod"
  };
  function val(key) { var el = $(F[key]); return el ? el.value : ""; }
  function chk(key) { var el = $(F[key]); return !!(el && el.checked); }

  function readState() {
    return {
      type: TYPE, mode: MODE,
      addr: val("addr"), display: val("display"), uniq: val("uniq"),
      kind: val("kind"), area: numf($(F.area)), std: num($(F.std)), region: val("region"),
      amount: num($(F.amount)), date1: val("date1"), date2: val("date2"), dealNo: val("dealNo"),
      share: val("share") || "전부", acceptNo: val("acceptNo"),
      pay1Date: val("pay1Date"), pay1Amt: num($(F.pay1Amt)),
      pay2Date: val("pay2Date"), pay2Amt: num($(F.pay2Amt)),
      pay3Date: val("pay3Date"), pay3Amt: num($(F.pay3Amt)),
      serialNo: val("serialNo"), passNo: val("passNo"), regPreNo: val("regPreNo"),
      bank: val("bank"), account: val("account"), special: val("special"),
      court: val("court"), courtAddr: val("courtAddr"), caseNo: val("caseNo"), creditor: val("creditor"),
      debtor: val("debtor"), owner: val("owner"), applicant: val("applicant"),
      disposer: val("disposer"), manageNo: val("manageNo"),
      gmDebtor: val("gmDebtor"), gmRrn: val("gmRrn"), gmAddr: val("gmAddr"),
      pickupAddr: val("pickupAddr"), camcoAddr: val("camcoAddr"),
      sellerName: val("sellerName"), sellerRrn: val("sellerRrn"), sellerAddr: val("sellerAddr"), sellerTel: val("sellerTel"),
      buyerName: val("buyerName"), buyerRrn: val("buyerRrn"), buyerAddr: val("buyerAddr"), buyerTel: val("buyerTel"),
      agentName: val("agentName"), agentTel: val("agentTel"), agentAddr: val("agentAddr"),
      houseCount: Number(val("houseCount") || 1), adjust: chk("adjust"), temp2: chk("temp2"),
      first: chk("first"), firstLimit: Number(val("firstLimit") || 2000000),
      erasures: num($(F.erasures)), erasureList: val("erasureList"),
      bondNo: val("bondNo"),
      discount: Number(String(val("discount")).replace(/[^\d.]/g, "") || 15),
      feeMethod: val("feeMethod")
    };
  }

  /* ============================================================
     계산
     ============================================================ */
  function calc(s) {
    var c = {
      rate: 0, rateText: "", surcharge: 0, acq: 0, edu: 0, farm: 0, reduction: 0, taxTotal: 0,
      bondRate: 0, bondAmount: 0, bondCost: 0, discount: s.discount,
      farmBase: 0, farmReduce: 0,
      stamp: 0, stampLabel: "", fee: 0, feeLabel: "",
      erasureFee: 0, erasureEdu: 0, erasureTotal: 0, post: 0, total: 0, notes: []
    };
    var amt = s.amount;

    /* --- 취득세율 --- */
    var surcharge = 0;
    if (s.kind === "house" && !s.first) {
      var n = s.houseCount, adj = s.adjust;
      if (n >= 4) surcharge = 0.12;
      else if (n === 3) surcharge = adj ? 0.12 : 0.08;
      else if (n === 2) surcharge = (adj && !s.temp2) ? 0.08 : 0;
    }
    c.surcharge = surcharge;

    if (s.kind === "house") {
      var base = houseRate(amt);
      c.rate = surcharge || base;
      if (surcharge) {
        c.acq = floor10(amt * surcharge);
        c.edu = floor10(amt * 0.004);
        c.farmBase = s.area > 85 ? floor10(amt * (surcharge === 0.08 ? 0.006 : 0.01)) : 0;
        c.rateText = "중과 " + pct(surcharge);
      } else {
        c.acq = floor10(amt * base);
        c.edu = floor10(amt * base * 0.1);
        c.farmBase = s.area > 85 ? floor10(amt * 0.002) : 0;
        c.rateText = pct(base) + (amt > 6e8 && amt <= 9e8 ? " (6~9억 구간식)" : "");
      }
      if (s.first && amt > 0 && amt <= 12e8) {
        c.reduction = Math.min(c.acq, s.firstLimit);
        c.acq = Math.max(0, c.acq - c.reduction);
        c.farmReduce = s.area > 85 ? floor10(c.reduction * 0.2) : 0;
        c.rateText = pct(base) + " · 생애최초 감면";
      } else if (s.first && amt > 12e8) {
        c.notes.push("생애최초 감면은 취득당시가액 12억원 이하 주택만 받을 수 있어 적용하지 않았습니다.");
      }
      c.farm = c.farmBase + c.farmReduce;
    } else {
      c.rate = 0.04;
      c.rateText = "4% (주택 외)";
      c.acq = floor10(amt * 0.04);
      c.edu = floor10(amt * 0.004);
      c.farmBase = floor10(amt * 0.002);
      c.farm = c.farmBase;
    }
    c.taxTotal = c.acq + c.edu + c.farm;

    /* --- 국민주택채권 --- */
    c.bondRate = bondRate(s.kind, s.std, s.region);
    c.bondAmount = c.bondRate ? Math.max(10000, round1man(s.std * c.bondRate)) : 0;
    c.bondCost = Math.round(c.bondAmount * (c.discount / 100));

    /* --- 인지세 · 수입인지 --- */
    if (s.type === "sale") {
      c.stamp = stampTax(amt, s.kind);
      c.stampLabel = c.stamp ? "매매계약서 1통 기준" : (s.kind === "house" && amt <= 1e8 ? "주택 1억원 이하 비과세" : "1천만원 이하 비과세");
    } else if (s.type === "auction") {
      c.stamp = 1500;
      c.stampLabel = "완납증명 500 + 매각허가결정 정본 1,000";
    } else {
      c.stamp = 0;
      c.stampLabel = "해당 없음 (캠코 촉탁)";
    }

    /* --- 등기신청수수료 --- */
    var single = s.feeMethod === "paper" ? 18000 : s.feeMethod === "eform" ? 15000 : 10000;
    if (s.type === "sale") {
      c.fee = single;
      c.feeLabel = "소유권이전 (서면 18,000 / 전자표준 15,000 / 전자 10,000)";
    } else {
      c.fee = 18000 + s.erasures * 4000;
      c.feeLabel = "촉탁 18,000 + 말소 건당 4,000";
    }

    /* --- 말소 등록면허세 (경매·공매) --- */
    if (s.type !== "sale" && s.erasures > 0) {
      c.erasureFee = s.erasures * 6000;
      c.erasureEdu = s.erasures * 1200;
      c.erasureTotal = c.erasureFee + c.erasureEdu;
    }

    /* --- 우편료 --- */
    if ((s.type === "auction" && s.mode === "chuktak") || s.type === "gongmae") c.post = 11200;

    c.total = c.taxTotal + c.stamp + c.fee + c.erasureTotal + c.post + c.bondCost;

    /* --- 안내문 --- */
    if (c.surcharge) c.notes.push("다주택 중과(" + pct(c.surcharge) + ")가 적용되었습니다. 일시적 2주택·시가표준액 1억원(수도권) 이하 주택 등 중과 제외 사유는 계약 전에 확인하세요.");
    if (s.first) c.notes.push("생애최초 감면은 취득세 본세에서만 " + won(Math.min(c.reduction, s.firstLimit)) + "원을 뺀 계산입니다. 취득일부터 3년 안에 팔거나 증여·임대하면 추징됩니다.");
    if (s.kind === "house" && s.area > 85 && c.farm > 0) c.notes.push("전용 85㎡ 초과라 농어촌특별세가 붙었습니다. 85㎡ 이하는 비과세입니다.");
    if (s.kind === "house" && s.area > 0 && s.area <= 85) c.notes.push("전용 85㎡ 이하라 농어촌특별세는 부과되지 않습니다.");
    if (!c.bondRate) c.notes.push("시가표준액이 국민주택채권 매입 기준 미만이라 채권 매입 대상이 아닙니다.");
    else c.notes.push("국민주택채권은 즉시매도 기준입니다. 할인율은 매일 바뀌니 등기 당일 은행 고시값으로 다시 계산하세요.");
    if (s.type === "auction") c.notes.push("경매 취득세는 매각대금 완납일부터 60일 안에 신고·납부합니다.");
    if (s.type === "gongmae") c.notes.push("공매 취득세는 잔대금 납부일부터 60일 안에 신고·납부합니다.");
    if (s.erasures > 0) c.notes.push("말소 등록면허세는 건당 6,000원에 지방교육세 20%(1,200원)가 붙어 건당 7,200원입니다. 위택스에서 신고·납부합니다.");

    return c;
  }

  /* ============================================================
     화면: 요약
     ============================================================ */
  function sumRow(label, sub, amount, cls) {
    return '<tr' + (cls ? ' class="' + cls + '"' : '') + '><th>' + label +
      (sub ? '<small>' + sub + '</small>' : '') + '</th><td>' + (amount == null ? "—" : won(amount) + "원") + '</td></tr>';
  }

  function renderSum(s, c) {
    var host = $("#deedSum");
    if (!host) return;
    var badge = s.kind === "house"
      ? (c.surcharge ? '<span class="sum-badge sum-badge--warn">다주택 중과 ' + pct(c.surcharge) + '</span>' : '<span class="sum-badge">취득세율 ' + c.rateText + '</span>')
      : '<span class="sum-badge">주택 외 취득세 4%</span>';
    if (s.first) badge += ' <span class="sum-badge">생애최초 감면 ' + won(c.reduction) + '원</span>';
    var docCount = buildDocs(s, c).length;

    var html = '<div class="sum-card">'
      + '<div class="sum-head">'
      + '<div><span class="sum-kicker">취득세 등</span><strong>' + won(c.taxTotal) + '원</strong></div>'
      + '<div><span class="sum-kicker">총 예상비용</span><strong>' + won(c.total) + '원</strong></div>'
      + '</div>'
      + '<div>' + badge + ' <span class="sum-badge">서류 ' + docCount + '장</span></div>'
      + '<table class="sum-t"><tbody>'
      + sumRow("취득세", c.rateText + " · 과세표준 " + won(s.amount) + "원", c.acq)
      + sumRow("지방교육세", c.surcharge ? "중과 0.4%" : (s.kind === "house" ? "취득세율의 10%" : "0.4%"), c.edu)
      + sumRow("농어촌특별세", s.kind === "house" ? (s.area > 85 ? "85㎡ 초과 " + (c.surcharge === 0.12 ? "1.0%" : c.surcharge === 0.08 ? "0.6%" : "0.2%") : "85㎡ 이하 비과세") : "0.2%", c.farm)
      + (c.reduction ? sumRow("생애최초 감면", "취득세에서 공제", -c.reduction, "is-sub") : "")
      + sumRow("국민주택채권 매입액", c.bondRate ? "시가표준액 × " + (c.bondRate * 100).toFixed(2) + "%" : "매입 대상 아님", c.bondAmount)
      + sumRow("즉시매도 실부담금", "매입액 × " + c.discount + "% (당일 고시)", c.bondCost)
      + sumRow(s.type === "auction" ? "수입인지" : "인지세", c.stampLabel, c.stamp)
      + sumRow("등기신청수수료", c.feeLabel, c.fee)
      + (c.erasureTotal ? sumRow("말소 등록면허세", s.erasures + "건 × 7,200원 (지방교육세 포함)", c.erasureTotal) : "")
      + (c.post ? sumRow("우편료", "선납등기 대봉투 2개 × 5,600원", c.post) : "")
      + sumRow("합계", "채권 실부담금 포함", c.total, "is-total")
      + '</tbody></table>';
    if (c.notes.length) {
      html += '<ul class="sum-notes">' + c.notes.map(function (t) { return '<li>' + esc(t) + '</li>'; }).join("") + '</ul>';
    }
    html += '</div>';
    host.innerHTML = html;
  }

  /* ============================================================
     문서 조각
     ============================================================ */
  function sheet(key, title, sub, body) {
    return '<article class="doc-sheet" data-doc="' + key + '">'
      + '<div class="doc-head"><h3>' + title + '</h3>' + (sub ? '<p>' + sub + '</p>' : '') + '</div>'
      + body
      + '<p class="doc-note">' + NOTE + '</p>'
      + '</article>';
  }
  function r(label, value, cls) {
    return '<tr><th class="doc-l">' + label + '</th><td colspan="3"' + (cls ? ' class="' + cls + '"' : '') + '>' + value + '</td></tr>';
  }
  function r2(l1, v1, l2, v2) {
    return '<tr><th class="doc-l">' + l1 + '</th><td>' + v1 + '</td><th class="doc-l">' + l2 + '</th><td>' + v2 + '</td></tr>';
  }
  function rows(list) { return '<table class="doc-t"><tbody>' + list.join("") + '</tbody></table>'; }
  function list(items, one) {
    return '<ul class="doc-list' + (one ? ' doc-list--one' : '') + '">' + items.map(function (t) {
      if (t.charAt(0) === "#") return '<li class="doc-list__head">' + esc(t.slice(1)) + '</li>';
      return '<li>' + esc(t) + '</li>';
    }).join("") + '</ul>';
  }
  function signBlock(dateText, lines, to) {
    return '<div class="doc-sign">'
      + '<p class="doc-date">' + (dateText || "20&nbsp;&nbsp;년&nbsp;&nbsp;월&nbsp;&nbsp;일") + '</p>'
      + lines.map(function (l) { return '<p>' + l + '</p>'; }).join("")
      + '</div>' + (to ? '<p class="doc-to">' + to + '</p>' : '');
  }
  function line(name) {
    return '<span class="doc-line">' + (vv(name) || "&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;") + '</span> <span class="doc-stamp">(인)</span>';
  }
  function addrBlock(s) {
    var a = vv(s.addr), d = vv(s.display);
    if (!a && !d) return "&nbsp;";
    return (a || "") + (d ? (a ? "<br>" : "") + d.replace(/\n/g, "<br>") : "");
  }
  function addrShort(s) {
    var a = vv(s.addr), d = vv(s.display);
    return (a || "") + (d ? (a ? "<br>" : "") + d.replace(/\n/g, "<br>") : "") || "&nbsp;";
  }
  function buyer(s) {
    return { name: s.buyerName, rrn: s.buyerRrn, addr: s.buyerAddr, tel: s.buyerTel };
  }
  function former(s) {
    if (s.type === "sale") return { name: s.sellerName, rrn: s.sellerRrn, addr: s.sellerAddr, tel: s.sellerTel };
    if (s.type === "auction") return { name: s.owner || s.debtor, rrn: "", addr: "", tel: "" };
    return { name: s.gmDebtor, rrn: s.gmRrn, addr: s.gmAddr, tel: "" };
  }
  function applicant(s) { return s.applicant || s.buyerName; }
  function causeText(s) { return s.type === "sale" ? "일반매매" : s.type === "auction" ? "경락" : "공매"; }
  function pickupAddr(s) { return s.pickupAddr || s.buyerAddr; }

  function payInfo(s) {
    var p1 = s.pay1Amt, p2 = s.pay2Amt, p3 = s.pay3Amt;
    if (!p3 && s.amount) p3 = Math.max(0, s.amount - p1 - p2);
    return [
      { k: "계약금", date: s.pay1Date || s.date1, amt: p1 },
      { k: "중도금", date: s.pay2Date, amt: p2 },
      { k: "잔금", date: s.pay3Date || s.date2, amt: p3 }
    ];
  }

  function partyTable(s) {
    var b = buyer(s), f = former(s);
    var share = vv(s.share) || "전부";
    return '<table class="doc-t doc-t--cols"><colgroup><col style="width:11%"><col style="width:15%"><col style="width:24%"><col style="width:41%"><col style="width:9%"></colgroup><thead><tr>'
      + '<th class="doc-l">구분</th><th>성명<br><span class="doc-mini">(상호·명칭)</span></th>'
      + '<th>주민등록번호<br><span class="doc-mini">(등기용등록번호)</span></th><th>주소</th><th>지분</th>'
      + '</tr></thead><tbody>'
      + '<tr><th class="doc-l">등기의무자</th><td>' + v(f.name) + '</td><td>' + v(f.rrn) + '</td><td>' + v(f.addr) + '</td><td class="doc-c">' + share + '</td></tr>'
      + '<tr><th class="doc-l">등기권리자</th><td>' + v(b.name) + '</td><td>' + v(b.rrn) + '</td><td>' + v(b.addr) + '</td><td class="doc-c">' + share + '</td></tr>'
      + '</tbody></table>';
  }

  function bondTable(s, c) {
    var rateText = c.bondRate ? (c.bondRate * 100).toFixed(2) + "%" : "매입 대상 아님";
    return '<table class="doc-t"><thead><tr>'
      + '<th class="doc-l">부동산 표시</th><th>시가표준액</th><th>국민주택채권 매입금액</th>'
      + '</tr></thead><tbody>'
      + '<tr><td>1. ' + kindDeedName(s.kind) + (vv(s.addr) ? "<br>" + vv(s.addr) : "") + '</td>'
      + '<td class="doc-num">' + money(s.std) + '</td>'
      + '<td class="doc-num">' + money(c.bondAmount) + '</td></tr>'
      + '<tr class="doc-total"><th class="doc-l">국민주택채권 매입 총액</th><td colspan="2">' + money(c.bondAmount) + ' <span class="doc-mini">(매입률 ' + rateText + (c.bondAmount ? ' · 즉시매도 실부담 약 ' + won(c.bondCost) + '원' : '') + ')</span></td></tr>'
      + '<tr><th class="doc-l">국민주택채권 발행번호</th><td colspan="2">' + (vv(s.bondNo) ? vv(s.bondNo) : '<span class="doc-mini">매입 후 은행에서 받은 번호를 적습니다</span>') + '</td></tr>'
      + '</tbody></table>';
  }

  function taxTable(s, c) {
    return '<table class="doc-t"><tbody>'
      + '<tr><th class="doc-l">취득세</th><td class="doc-num">' + money(c.acq) + '</td><th class="doc-l">지방교육세</th><td class="doc-num">' + money(c.edu) + '</td></tr>'
      + '<tr><th class="doc-l">농어촌특별세</th><td class="doc-num">' + money(c.farm) + '</td><th class="doc-l">세액 합계</th><td class="doc-num">' + money(c.taxTotal) + '</td></tr>'
      + '<tr><th class="doc-l">등기신청수수료</th><td class="doc-num">' + money(c.fee) + '</td><th class="doc-l">' + (s.type === "auction" ? "수입인지" : "인지세") + '</th><td class="doc-num">' + money(c.stamp) + '</td></tr>'
      + '</tbody></table>';
  }

  function deedInfoTable(s) {
    var dealt = s.type === "sale";
    return '<table class="doc-t doc-t--cols"><colgroup><col style="width:19%"><col style="width:25%"><col style="width:18%"><col style="width:19%"><col style="width:19%"></colgroup><thead><tr><th class="doc-l">등기의무자의 등기필정보</th><th>부동산고유번호</th><th>성명(명칭)</th><th>일련번호</th><th>비밀번호</th></tr></thead><tbody>'
      + '<tr><th class="doc-l">기재란</th><td>' + v(s.uniq) + '</td><td>' + v(former(s).name) + '</td>'
      + '<td>' + (dealt ? v(s.serialNo) : '&nbsp;') + '</td><td>' + (dealt ? v(s.passNo) : '&nbsp;') + '</td></tr>'
      + '</tbody></table>'
      + (dealt ? '' : '<p class="doc-mini">경매·공매는 등기의무자의 등기필정보가 필요 없고, 등기필증은 등기 완료 뒤 등기소가 발급합니다.</p>');
  }

  function costTable(s, c) {
    return '<h4 class="doc-sub">예상 비용</h4>'
      + '<table class="doc-t"><tbody>'
      + '<tr><th class="doc-l">취득세 등</th><td class="doc-num">' + money(c.taxTotal) + '</td><td class="doc-mini">취득세 ' + won(c.acq) + ' / 지방교육세 ' + won(c.edu) + ' / 농특세 ' + won(c.farm) + '</td></tr>'
      + '<tr><th class="doc-l">국민주택채권 실부담</th><td class="doc-num">' + money(c.bondCost) + '</td><td class="doc-mini">매입액 ' + won(c.bondAmount) + ' × 할인 ' + c.discount + '%</td></tr>'
      + '<tr><th class="doc-l">' + (s.type === "auction" ? "수입인지" : "인지세") + '</th><td class="doc-num">' + money(c.stamp) + '</td><td class="doc-mini">' + esc(c.stampLabel) + '</td></tr>'
      + '<tr><th class="doc-l">등기신청수수료</th><td class="doc-num">' + money(c.fee) + '</td><td class="doc-mini">' + esc(c.feeLabel) + '</td></tr>'
      + (c.erasureTotal ? '<tr><th class="doc-l">말소 등록면허세</th><td class="doc-num">' + money(c.erasureTotal) + '</td><td class="doc-mini">' + s.erasures + '건 × 7,200원</td></tr>' : '')
      + (c.post ? '<tr><th class="doc-l">우편료</th><td class="doc-num">' + money(c.post) + '</td><td class="doc-mini">선납등기 대봉투 2개 × 5,600원</td></tr>' : '')
      + '<tr class="doc-total"><th class="doc-l">합계</th><td class="doc-num">' + money(c.total) + '</td><td class="doc-mini">' + illGeum(c.total) + '</td></tr>'
      + '</tbody></table>';
  }

  /* ---------------- 취득세 신고서 ---------------- */
  function docAcqTax(s, c) {
    var b = buyer(s), f = former(s);
    var cause = causeText(s);
    var acqDate = s.date2 || s.date1;
    var attach = [
      "취득가액을 증명하는 서류 사본 1부" + (s.type === "auction" ? " (매각허가결정문·매각대금완납증명)" : s.type === "gongmae" ? " (매각결정문·잔대금납입영수증)" : " (매매계약서·잔금영수증)"),
      "취득세 감면신청서 1부(생애최초 등 감면을 받는 경우)",
      "위임장 1부(대리인이 신고하는 경우)"
    ];
    if (s.kind === "house") attach.push("주택 취득 상세 명세서 1부, 세대주 등본·주민등록초본·가족관계증명서(2주택 이상은 세대원 주택까지)");
    var body = '<h4 class="doc-sub">신고인(취득자) · 전 소유자</h4>'
      + '<table class="doc-t"><tbody>'
      + r2("취득자(신고인)", v(b.name) + ' <span class="doc-mini">' + vv(b.rrn) + '</span>', "전화번호", v(b.tel))
      + r("신고인 주소", v(b.addr))
      + r2("전 소유자", v(f.name) + ' <span class="doc-mini">' + vv(f.rrn) + '</span>', "전화번호", v(f.tel))
      + r("전 소유자 주소", v(f.addr))
      + r("매도자와의 관계", "지방세기본법 제2조 제34호에 따른 특수관계인이 아닙니다. ■")
      + '</tbody></table>'
      + '<h4 class="doc-sub">취득물건 내역</h4>'
      + '<table class="doc-t"><thead><tr><th class="doc-l">소재지</th><th>취득물건</th><th>취득일</th><th>면적</th><th>종류(지목/차종)</th><th>용도</th><th>취득원인</th><th>취득가액</th></tr></thead><tbody>'
      + '<tr><td>' + (vv(s.addr) || "&nbsp;") + '</td><td class="doc-c">' + kindItem(s.kind) + '</td><td class="doc-c">' + (kdateDot(acqDate) || "&nbsp;") + '</td>'
      + '<td class="doc-num">' + (s.area ? String(s.area) + "㎡" : "&nbsp;") + '</td><td class="doc-c">' + (s.kind === "land" ? "대지" : s.kind === "house" ? "아파트" : "건축물") + '</td>'
      + '<td class="doc-c">' + kindPurpose(s.kind) + '</td><td class="doc-c">' + cause + '</td><td class="doc-num">' + won(s.amount) + '</td></tr>'
      + '</tbody></table>'
      + '<h4 class="doc-sub">세액</h4>'
      + '<table class="doc-t"><thead><tr><th class="doc-l">세목</th><th>과세표준</th><th>세율</th><th>산출세액</th></tr></thead><tbody>'
      + '<tr><td>취득세</td><td class="doc-num">' + won(s.amount) + '</td><td class="doc-c">' + (c.surcharge ? pct(c.surcharge) : pct(c.rate)) + '</td><td class="doc-num">' + won(c.acq + c.reduction) + '</td></tr>'
      + (c.reduction ? '<tr><td>생애최초 감면</td><td class="doc-c">—</td><td class="doc-c">—</td><td class="doc-num">- ' + won(c.reduction) + '</td></tr>' : '')
      + '<tr><td>지방교육세</td><td class="doc-num">' + won(s.amount) + '</td><td class="doc-c">' + (c.surcharge ? "0.4%" : pct(c.rate * 0.1)) + '</td><td class="doc-num">' + won(c.edu) + '</td></tr>'
      + '<tr><td>농어촌특별세</td><td class="doc-num">' + won(s.amount) + '</td><td class="doc-c">' + (c.farmBase ? (s.kind === "house" ? (s.area > 85 ? (c.surcharge === 0.12 ? "1.0%" : c.surcharge === 0.08 ? "0.6%" : "0.2%") : "—") : "0.2%") : "—") + '</td><td class="doc-num">' + won(c.farmBase) + '</td></tr>'
      + (c.farmReduce ? '<tr><td>농어촌특별세(감면분)</td><td class="doc-c">—</td><td class="doc-c">20%</td><td class="doc-num">' + won(c.farmReduce) + '</td></tr>' : '')
      + '<tr class="doc-total"><th class="doc-l">합계</th><td colspan="2"></td><td class="doc-num">' + money(c.taxTotal) + '</td></tr>'
      + '</tbody></table>'
      + '<h4 class="doc-sub">첨부서류</h4>'
      + list(attach, true)
      + '<p class="doc-mini">종이 고지서·팩스 안내는 요청하지 않고, 위택스·이택스에 이름으로 전산 등록만 요청합니다. 신분증 도장 날인도 요청하지 않습니다.</p>'
      + '<div class="doc-sign"><p class="doc-date">' + (kdate(acqDate) || "20&nbsp;&nbsp;년&nbsp;&nbsp;월&nbsp;&nbsp;일") + '</p>'
      + '<p>신고인 <span class="doc-line">' + (vv(b.name) || "&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;") + '</span> <span class="doc-stamp">(서명 또는 인)</span></p>'
      + '</div><p class="doc-to">시장 · 군수 · 구청장 귀하</p>';

    return sheet("acqtax", "취득세 신고서", "지방세법 시행규칙 별지 제3호서식 · 앞면", body);
  }

  /* ---------------- 등록면허세 신고서 (말소분) ---------------- */
  function docRegTax(s, c) {
    var b = buyer(s);
    var n = s.erasures || 1;
    var body = '<table class="doc-t"><tbody>'
      + r2("신고인", v(b.name) + (vv(b.rrn) ? ' <span class="doc-mini">' + vv(b.rrn) + '</span>' : ''), "전화번호", v(b.tel))
      + r("주소", v(b.addr))
      + '</tbody></table>'
      + '<table class="doc-t"><tbody>'
      + r("소재지", (vv(s.addr) || "&nbsp;"))
      + r2("물건명", kindItem(s.kind), "등기·등록 종류", "말소등기")
      + r2("등기·등록 원인", "말소 " + n + "건", "등기·등록가액", "건당 정액")
      + '</tbody></table>'
      + '<h4 class="doc-sub">납부할 세액</h4>'
      + '<table class="doc-t"><tbody>'
      + r2("등록면허세", money(c.erasureFee) + ' <span class="doc-mini">(6,000원 × ' + n + '건)</span>', "지방교육세", money(c.erasureEdu) + ' <span class="doc-mini">(등록면허세의 20%)</span>')
      + '<tr class="doc-total"><th class="doc-l">합계</th><td colspan="3" class="doc-num">' + money(c.erasureTotal) + ' <span class="doc-mini">(건당 7,200원)</span></td></tr>'
      + '</tbody></table>'
      + '<p class="doc-mini">「지방세법」 제28조 제4항의 최저한세(건당 6,000원)를 적용했습니다. 지자체에 종이로 내지 않고 위택스·이택스에 입력해 바로 발급합니다.</p>'
      + '<div class="doc-sign"><p class="doc-date">' + (kdate(s.date2) || "20&nbsp;&nbsp;년&nbsp;&nbsp;월&nbsp;&nbsp;일") + '</p>'
      + '<p>신고인 <span class="doc-line">' + (vv(b.name) || "&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;") + '</span> <span class="doc-stamp">(서명 또는 인)</span></p></div>'
      + '<p class="doc-to">시장 · 군수 · 구청장 귀하</p>';
    return sheet("regtax", "등록면허세 신고서", "말소등기분 · 위택스·이택스 신고용", body);
  }

  /* ---------------- 영수필확인서 ---------------- */
  function docFeeReceipt(s, c) {
    var b = buyer(s);
    var items = [
      ["취득세", c.acq],
      ["지방교육세", c.edu],
      ["농어촌특별세", c.farm]
    ];
    if (c.erasureTotal) items.push(["등록면허세(말소분)", c.erasureTotal]);
    if (s.type === "auction") items.push(["수입인지", c.stamp]);
    else if (c.stamp) items.push(["인지세", c.stamp]);
    items.push(["등기신청수수료", c.fee]);
    var total = items.reduce(function (a, x) { return a + x[1]; }, 0);
    var body = '<table class="doc-t"><tbody>'
      + r2("납부자", v(b.name), "주민등록번호", v(b.rrn))
      + r2("부동산", addrShort(s), "납부일", "&nbsp;")
      + '</tbody></table>'
      + '<h4 class="doc-sub">납부 내역</h4>'
      + '<table class="doc-t"><thead><tr><th class="doc-l">세목</th><th>금액</th><th>납부번호·영수번호</th><th>납부기관</th></tr></thead><tbody>'
      + items.map(function (x) {
        return '<tr><td>' + x[0] + '</td><td class="doc-num">' + money(x[1]) + '</td><td>' + (/수수료|인지/.test(x[0]) ? '인터넷등기소' : '위택스·이택스') + ' 영수번호 기재</td><td>' + (/수수료/.test(x[0]) ? '인터넷등기소·수납은행' : /인지/.test(x[0]) ? '전자수입인지' : '구청·위택스') + '</td></tr>';
      }).join("")
      + '<tr class="doc-total"><th class="doc-l">합계</th><td class="doc-num">' + money(total) + '</td><td colspan="2"></td></tr>'
      + '</tbody></table>'
      + '<p class="doc-mini">등기소에 내는 영수필확인서는 위택스·이택스 납부 후 출력본 또는 인터넷등기소 수수료 납부 확인서로 갈음합니다. 접수 전 납부번호를 채워 넣으세요.</p>'
      + '<div class="doc-sign"><p class="doc-date">' + (kdate(s.date2 || s.date1) || "20&nbsp;&nbsp;년&nbsp;&nbsp;월&nbsp;&nbsp;일") + '</p>'
      + '<p>납부자 <span class="doc-line">' + (vv(b.name) || "&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;") + '</span> <span class="doc-stamp">(인)</span></p></div>';
    return sheet("feereceipt", "취득세 · 등기신청수수료 영수필확인서", "납부 확인 정리용", body);
  }

  /* ---------------- 주택 취득 상세 명세서 ---------------- */
  function docHouseDetail(s, c) {
    if (s.kind !== "house") return "";
    var b = buyer(s);
    var cause = s.type === "sale" ? "일반매매" : s.type === "auction" ? "경락" : "공매";
    var box = function (on, label) { return (on ? "■ " : "□ ") + label; };
    var body = '<p class="doc-lead">주택 ( [ ]무상 / [V]유상거래 ) 취득 상세 명세서</p>'
      + '<table class="doc-t"><tbody>'
      + r("① 취득자 구분", box(true, "개인") + "　" + box(false, "법인 또는 단체"))
      + '<tr><th class="doc-l">② 세대 현황</th><td colspan="3"><table class="doc-t" style="margin:0"><thead><tr><th>구분</th><th>세대주와의 관계</th><th>성명</th><th>주민등록번호</th><th>1세대 포함</th></tr></thead><tbody>'
      + '<tr><td class="doc-c">세대주</td><td class="doc-c">본인</td><td class="doc-c">' + v(b.name) + '</td><td class="doc-c">' + v(b.rrn) + '</td><td class="doc-c">' + box(true, "포함") + '</td></tr>'
      + '</tbody></table></td></tr>'
      + r("③ 취득 주택 소재지", v(s.addr) + "<br><span class=\"doc-mini\">조정대상지역 " + box(s.adjust, "여") + " " + box(!s.adjust, "부") + " · 별장·고급주택 " + box(false, "여") + " " + box(true, "부") + "</span>")
      + r("④ 중과세 제외 주택", box(true, "해당 없음") + "　" + box(false, "해당 (임대주택 등)"))
      + r("⑤ 취득 원인", box(false, "무상취득") + " / 유상거래 ( " + box(s.type !== "sale", "경락") + " " + box(s.type === "sale", "일반매매") + " )")
      + r2("⑥ 계약일", (kdateDot(s.date1) || "&nbsp;"), "⑦ 취득일", (kdateDot(s.date2) || "&nbsp;"))
      + r("⑧ 취득 가격", money(s.amount))
      + r2("⑨ 취득주택 면적", (s.area ? String(s.area) + "㎡" : "&nbsp;"), "취득지분", "1 (전부)")
      + r("⑩ 일시적 2주택", box(s.temp2, "일시적 2주택") + "　" + box(!s.temp2, "해당 없음"))
      + r("⑪ 1세대 소유주택 수", (s.houseCount >= 4 ? "■ 4주택 이상" : "■ " + s.houseCount + "주택") + " <span class=\"doc-mini\">신규 취득 주택 포함</span>")
      + r("⑫ 적용 취득세율", '<b>' + (c.surcharge ? pct(c.surcharge) + " (중과)" : pct(c.rate)) + '</b> · 취득세 ' + won(c.acq) + '원')
      + '</tbody></table>'
      + '<p class="doc-mini">2주택 이상이면 세대원이 소유한 주택까지 적고, 세대주 등본·주민등록초본·가족관계증명서를 함께 냅니다. 취득세 신고서에 첨부합니다.</p>'
      + '<div class="doc-sign"><p class="doc-date">' + (kdate(s.date2 || s.date1) || "20&nbsp;&nbsp;년&nbsp;&nbsp;월&nbsp;&nbsp;일") + '</p>'
      + '<p>신고인 <span class="doc-line">' + (vv(b.name) || "&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;") + '</span> <span class="doc-stamp">(서명 또는 인)</span></p></div>';
    return sheet("housedetail", "주택 취득 상세 명세서", "지방세법 시행규칙 별지 제3호서식 부표 · " + cause, body);
  }

  /* ---------------- 위임장 ---------------- */
  function docPower(s) {
    var purpose = s.type === "sale" ? "소유권이전등기 신청" : s.type === "auction" ? "소유권이전등기 촉탁신청" : "등기청구";
    var delegator = s.type === "sale"
      ? { label: "매도인", name: s.sellerName, rrn: s.sellerRrn, addr: s.sellerAddr }
      : { label: "매수인", name: s.buyerName, rrn: s.buyerRrn, addr: s.buyerAddr };
    var cause = s.type === "sale" ? kdate(s.date1) + " 매매"
      : s.type === "auction" ? kdate(s.date2) + " 매각"
        : kdate(s.date2) + " 공매";
    var body = '<table class="doc-t"><tbody>'
      + r("부동산의 표시", addrBlock(s))
      + r("등기원인과 그 연월일", v(cause))
      + r("등기의 목적", s.type === "sale" ? "일반 매매 소유권 이전" : "소유권이전(경매·공매)")
      + r("이전할 지분", vv(s.share) || "전부")
      + r("대리인", v(s.agentName))
      + r("대리인 연락처", v(s.agentTel))
      + r("대리인 주소", v(s.agentAddr))
      + '</tbody></table>'
      + '<p class="doc-body">위 사람을 대리인으로 정하고, 위 부동산의 ' + purpose + ' 및 취하에 관한 모든 권한을 위임합니다. 또한 복대리인의 선임을 허락합니다.</p>'
      + '<div class="doc-sign">'
      + '<table class="doc-t" style="margin-bottom:10px"><thead><tr><th class="doc-l">위임인</th><th>성명</th><th>주민등록번호</th><th>주소</th><th>날인</th></tr></thead><tbody>'
      + (s.type === "sale"
        ? '<tr><td class="doc-c">매도인</td><td class="doc-c">' + v(s.sellerName) + '</td><td class="doc-c">' + v(s.sellerRrn) + '</td><td>' + v(s.sellerAddr) + '</td><td class="doc-c">(인)</td></tr>'
        + '<tr><td class="doc-c">매수인</td><td class="doc-c">' + v(s.buyerName) + '</td><td class="doc-c">' + v(s.buyerRrn) + '</td><td>' + v(s.buyerAddr) + '</td><td class="doc-c">(인)</td></tr>'
        : '<tr><td class="doc-c">매수인</td><td class="doc-c">' + v(s.buyerName) + '</td><td class="doc-c">' + v(s.buyerRrn) + '</td><td>' + v(s.buyerAddr) + '</td><td class="doc-c">(인)</td></tr>')
      + '</tbody></table>'
      + '<p class="doc-date">' + (kdate(s.date2 || s.date1) || "20&nbsp;&nbsp;년&nbsp;&nbsp;월&nbsp;&nbsp;일") + '</p>'
      + '</div><p class="doc-to">' + (s.type === "gongmae" ? "한국자산관리공사 귀중" : "등기소 귀중") + '</p>';
    return sheet("power", "위 임 장", "대리인이 접수할 때", body);
  }

  /* ---------------- 개인정보 확인 (주민등록초본) 안내 대신 매매대금 확인서 ---------------- */
  function docReceipt(s) {
    var body = '<table class="doc-t"><tbody>'
      + r("부동산의 표시", addrBlock(s))
      + r("매매대금", money(s.amount) + " (" + illGeum(s.amount) + ")")
      + r("계약일 / 잔금일", dateCell(s.date1) + " / " + dateCell(s.date2))
      + '</tbody></table>'
      + '<p class="doc-body">위 부동산의 매매와 관련하여 매수인이 매도인에게 위 매매대금 전액을 지급하였고, 매도인이 이를 수령하였음을 확인합니다. 대금은 매수인 명의 계좌에서 매도인 명의 계좌로 이체하여 금융기록을 남겼습니다.</p>'
      + '<div class="doc-sign"><p class="doc-date">' + (kdate(s.date2) || "20&nbsp;&nbsp;년&nbsp;&nbsp;월&nbsp;&nbsp;일") + '</p>'
      + '<p>매도인 ' + line(s.sellerName) + '</p>'
      + '<p>매수인 ' + line(s.buyerName) + '</p></div>';
    return sheet("receipt", "매매대금 수령·지급 확인서", "부동산 매매 잔금 확인용", body);
  }

  /* ---------------- 일반매매: 매매계약서 ---------------- */
  function docContract(s, c) {
    var pays = payInfo(s);
    var special = (s.special || "").trim();
    if (!special) {
      special = "1. 매도인은 잔금 수령 전까지 등기부에 기재된 근저당권·압류 등 권리제한을 전액 상환·말소하고, 잔금 1개월 전까지 금융거래확인서를 매수인에게 제시한다.\n"
        + "2. 본 계약은 당사자 간 직거래로 진행하며, 모든 대금은 매수인 명의 계좌에서 매도인 명의 계좌로 이체해 금융기록을 남긴다. (자금조달계획서 소명용)\n"
        + "3. 매도인이 잔금 수령을 거부하거나 본등기를 지연하면 기지급 금액의 배액을 배상한다.\n"
        + "4. 잔금일 이전에 임의경매·강제경매가 개시되면 본 계약은 해제되고, 매도인은 기수령 대금 전액에 매매대금 총액의 10%를 더해 즉시 반환한다.\n"
        + "5. 이 계약에 정하지 않은 사항은 민법과 관례에 따른다.";
    }
    var body = '<p class="doc-lead">매도인과 매수인 쌍방은 아래 표시 부동산에 관하여 다음 계약 내용과 같이 매매계약을 체결한다.</p>'
      + '<table class="doc-t doc-t--cols"><colgroup><col style="width:20%"><col style="width:30%"><col style="width:20%"><col style="width:30%"></colgroup><tbody>'
      + r2("소재지(지번)", v(s.addr), "가등기 접수번호", v(s.regPreNo))
      + r2("부동산 고유번호", v(s.uniq), "필증 일련번호", v(s.serialNo))
      + r2("이전할 지분", v(s.share), "필증 비밀번호", v(s.passNo))
      + r2("매매 계약일", dateCell(s.date1), "입금 계좌번호", v(s.account))
      + r2("잔금 완납일", dateCell(s.date2), "입금 은행", v(s.bank))
      + r2("계약 면적(표시)", addrBlock(s), "거래가액(취득가액)", money(s.amount) + " (" + illGeum(s.amount) + ")")
      + '</tbody></table>'
      + '<h4 class="doc-sub">계약내용</h4>'
      + '<p class="doc-body">제1조 (목적) 위 부동산의 매매에 대하여 매도인과 매수인은 합의에 의하여 매매대금을 아래와 같이 지급하기로 한다.</p>'
      + '<table class="doc-t"><thead><tr><th class="doc-l">구분</th><th>지급일</th><th>금액</th><th>비율</th></tr></thead><tbody>'
      + pays.map(function (p) {
        return '<tr><td class="doc-c">' + p.k + '</td><td class="doc-c">' + (kdateDot(p.date) || "&nbsp;") + '</td>'
          + '<td class="doc-num">' + (p.amt ? money(p.amt) : "&nbsp;") + '</td>'
          + '<td class="doc-c">' + (p.amt ? ratio(p.amt, s.amount) : "&nbsp;") + '</td></tr>';
      }).join("")
      + '<tr class="doc-total"><th class="doc-l">합계</th><td></td><td class="doc-num">' + money(s.amount) + '</td><td class="doc-c">100%</td></tr>'
      + '</tbody></table>'
      + '<h4 class="doc-sub">제2조 특약사항</h4>'
      + '<p class="doc-body">' + esc(special).replace(/\n/g, "<br>") + '</p>'
      + '<p class="doc-body">본 계약을 증명하기 위하여 계약 당사자가 이의 없음을 확인하고 각각 서명·날인한다.</p>'
      + '<table class="doc-t doc-t--cols"><colgroup><col style="width:10%"><col style="width:16%"><col style="width:24%"><col style="width:20%"><col style="width:20%"><col style="width:10%"></colgroup><thead><tr><th class="doc-l">구분</th><th>성명</th><th>주민등록번호</th><th>전화번호</th><th>주소</th><th>날인</th></tr></thead><tbody>'
      + '<tr><td class="doc-c">매도인</td><td class="doc-c">' + v(s.sellerName) + '</td><td>' + v(s.sellerRrn) + '</td><td>' + v(s.sellerTel) + '</td><td>' + v(s.sellerAddr) + '</td><td class="doc-c">(인)</td></tr>'
      + '<tr><td class="doc-c">매수인</td><td class="doc-c">' + v(s.buyerName) + '</td><td>' + v(s.buyerRrn) + '</td><td>' + v(s.buyerTel) + '</td><td>' + v(s.buyerAddr) + '</td><td class="doc-c">(인)</td></tr>'
      + '</tbody></table>'
      + '<p class="doc-mini">전자수입인지 ' + (c.stamp ? won(c.stamp) + "원" : "해당 없음(1억원 이하 주택·1천만원 이하 비과세)") + ' — 계약서 2통에 각각 첨부합니다.</p>'
      + signBlock(kdate(s.date1), [], "");
    return sheet("contract", "부동산 매매 계약서", "전자수입인지 첨부 · 2통 작성", body);
  }

  /* ---------------- 일반매매: 소유권이전등기신청서(매매) ---------------- */
  function docSaleApp(s, c) {
    var b = buyer(s);
    var body = '<table class="doc-t"><tbody>'
      + '<tr><th class="doc-l">접수</th><td>' + (vv(s.acceptNo) ? vv(s.acceptNo) : "　　　년 　월 　일 제 　　　호") + '</td><th class="doc-l">처리인</th><td>등기관 확인 · 각종 통지</td></tr>'
      + '<tr><th class="doc-l">제출자</th><td colspan="3">' + (vv(b.name) || "&nbsp;") + ' <span class="doc-mini">· 총 1건</span></td></tr>'
      + '</tbody></table>'
      + '<h4 class="doc-sub">부동산의 표시 (거래신고관리번호 / 거래가액)</h4>'
      + rows([
        r("소재지·표시", addrBlock(s)),
        r2("거래신고관리번호", v(s.dealNo), "거래가액", money(s.amount)),
        r2("등기원인과 그 연월일", dateCell(s.date1) + " 매매", "등기의 목적", "소유권이전"),
        r("이전할 지분", vv(s.share) || "전부")
      ])
      + '<h4 class="doc-sub">당사자</h4>' + partyTable(s)
      + '<h4 class="doc-sub">시가표준액 및 국민주택채권매입금액</h4>' + bondTable(s, c)
      + '<h4 class="doc-sub">세액</h4>' + taxTable(s, c)
      + '<h4 class="doc-sub">등기의무자의 등기필정보</h4>' + deedInfoTable(s)
      + '<h4 class="doc-sub">첨부서면</h4>'
      + list([
        "매매계약서(전자수입인지 첨부) 1통",
        "취득세(등록면허세) 영수필확인서 1통",
        "등기신청수수료 영수필확인서 1통",
        "위임장 1통",
        "등기필증 1통",
        "토지·임야·건축물대장등본 각 1통",
        "주민등록표초본(또는 등본) — 매도인·매수인 각 1통",
        "부동산거래계약신고필증 1통",
        "매매목록 1통",
        "인감증명서 또는 본인서명사실확인서·전자본인서명확인서 발급증 1통"
      ])
      + signBlock(kdate(s.date2), [
        '위 신청인 <span class="doc-line">' + (vv(b.name) || "&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;") + '</span> <span class="doc-stamp">(인)</span>',
        '(또는) 위 대리인 <span class="doc-line">' + (vv(s.agentName) || "&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;") + '</span> (전화 : ' + (vv(s.agentTel) || vv(b.tel) || "") + ')'
      ], "○○지방법원 등기소 귀중")
      + '<p class="doc-mini" style="margin-top:8px">① 부동산표시란에 2개 이상을 적으면 일련번호를 붙입니다. ② 신청인란 여백이 없으면 별지를 씁니다. ③ 담당 등기관이 첨부서면 외 추가 서면을 요구할 수 있습니다.</p>';
    return sheet("app-sale", "소유권이전등기신청서(매매)", "일반매매 · 부동산 1건", body);
  }

  /* ---------------- 경매: 완납증명 신청서 ---------------- */
  function docPaid(s, c) {
    var body = '<table class="doc-t"><tbody>'
      + r2("사건번호", v(s.caseNo), "수입인지", "500원")
      + r("채권자", v(s.creditor))
      + r("채무자", v(s.debtor))
      + r("소유자", v(s.owner || s.debtor))
      + '</tbody></table>'
      + '<p class="doc-body">위 사건에 관하여 다음 사항을 증명하여 주시기 바랍니다.</p>'
      + '<table class="doc-t"><tbody>'
      + r("매수인", v(applicant(s)) + (vv(s.buyerRrn) ? ' <span class="doc-mini">' + vv(s.buyerRrn) + '</span>' : ''))
      + r("매각대금", money(s.amount) + " (" + illGeum(s.amount) + ")")
      + r("매각대금 완납일", v(kdate(s.date2)))
      + '</tbody></table>'
      + '<div class="doc-sign"><p class="doc-date">' + (kdate(s.date2) || "20&nbsp;&nbsp;년&nbsp;&nbsp;월&nbsp;&nbsp;일") + '</p>'
      + '<p>신청인 <span class="doc-line">' + (vv(applicant(s)) || "&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;") + '</span> <span class="doc-stamp">(날인 또는 서명)</span></p>'
      + '<p>연락처 ' + (vv(s.buyerTel) || "&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;") + '</p></div>'
      + '<p class="doc-to">' + (vv(s.court) || "○○지방법원") + ' 귀중</p>';
    return sheet("paid", "매각대금완납증명 신청서", "법원 경매계 제출 · 수입인지 500원", body);
  }

  /* ---------------- 경매: 매각허가결정문 등 제증명 신청서 ---------------- */
  function docCertApp(s) {
    var body = '<table class="doc-t"><tbody>'
      + r2("사건번호", v(s.caseNo), "법원", v(s.court))
      + r2("(채권자, 신청인)", v(s.creditor), "(채무자, 피신청인)", v(s.debtor))
      + r("전화번호", v(s.buyerTel))
      + r("신청인", v(applicant(s)) + ' <span class="doc-mini">(날인 또는 서명)</span>')
      + '</tbody></table>'
      + '<p class="doc-body">위 사건에 대한 아래의 신청에 따른 제증명을 발급하여 주시기 바랍니다. 신청할 제증명 사항을 신청번호에 ◯표하고, 필요한 통수와 발급 대상자의 성명을 적습니다.</p>'
      + '<table class="doc-t"><thead><tr><th class="doc-l" style="width:10%">신청번호</th><th style="width:12%">발급 통수</th><th>신청의 종류</th><th style="width:22%">발급 대상자 성명</th></tr></thead><tbody>'
      + '<tr><td class="doc-c">1</td><td class="doc-c"></td><td>집행문 부여</td><td></td></tr>'
      + '<tr><td class="doc-c">2</td><td class="doc-c"></td><td>송 달 증 명</td><td></td></tr>'
      + '<tr><td class="doc-c">3</td><td class="doc-c"></td><td>확 정 증 명</td><td></td></tr>'
      + '<tr><td class="doc-c">4</td><td class="doc-c"></td><td>승계송달증명</td><td></td></tr>'
      + '<tr><td class="doc-c">5</td><td class="doc-c"></td><td>배당표등본</td><td></td></tr>'
      + '<tr class="doc-total"><td class="doc-c">6 ◯</td><td class="doc-c">1</td><td>매각허가결정 정본·등본</td><td class="doc-c">' + (vv(applicant(s)) || "&nbsp;") + '</td></tr>'
      + '<tr><td class="doc-c">7</td><td class="doc-c"></td><td>재판서·조서의 정본·등본·초본</td><td></td></tr>'
      + '</tbody></table>'
      + '<p class="doc-mini">수수료: 각 1통당 500원, 재판서·조서의 정본·등본·초본은 1통당 1,000원. 매각허가결정 정본은 수입인지 1,000원을 붙입니다. 인지는 사무실 안 은행에서 삽니다.</p>'
      + '<h4 class="doc-sub">수령 확인</h4>'
      + '<p class="doc-body">위 증명 문서를 틀림없이 수령하였습니다.</p>'
      + '<div class="doc-sign"><p class="doc-date">' + (kdate(s.date2) || "20&nbsp;&nbsp;년&nbsp;&nbsp;월&nbsp;&nbsp;일") + '</p>'
      + '<p>수령인 성명 <span class="doc-line">' + (vv(applicant(s)) || "&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;") + '</span> <span class="doc-stamp">(인)</span></p></div>'
      + '<p class="doc-to">' + (vv(s.court) || "○○지방법원") + ' 귀중</p>';
    return sheet("certapp", "매각허가결정문 등 제증명 신청서", "정본·등본 교부 신청 · 수입인지 1,000원", body);
  }

  /* ---------------- 경매: 촉탁신청서 ---------------- */
  function docEntrust(s, c) {
    var attach = [
      "부동산 목록 4통",
      "부동산등기사항전부증명서 1통",
      "토지대장등본 1통",
      "건축물대장등본 1통",
      "주민등록초본 1통",
      "등기신청수수료 영수증 (18,000 + 말소 " + s.erasures + "건 × 4,000 = " + won(c.fee) + "원)",
      "취득세 영수증(이전) (" + won(c.taxTotal) + "원)",
      "등록면허세 영수증(말소) (" + won(c.erasureTotal) + "원)",
      "말소할 사항 4부",
      "국민주택채권 발행번호: " + (vv(s.bondNo) || "________________") + " (매입금액 " + won(c.bondAmount) + "원)",
      "우편송부 신청서, 영수증",
      "선납등기 대봉투 2개 (5,600원 × 2)"
    ];
    var body = '<table class="doc-t"><tbody>'
      + r("사건번호", v(s.caseNo))
      + r2("채권자", v(s.creditor), "채무자", v(s.debtor))
      + r("매수인", v(s.buyerName) + (vv(s.buyerRrn) ? ' <span class="doc-mini">' + vv(s.buyerRrn) + '</span>' : ""))
      + '</tbody></table>'
      + '<p class="doc-body">위 사건에 관하여 매수인 <b>' + (vv(s.buyerName) || "○○○") + '</b>은(는) 귀원으로부터 매각허가결정을 받고 '
      + (kdate(s.date2) || "20&nbsp;&nbsp;년&nbsp;&nbsp;월&nbsp;&nbsp;일") + ' 대금 전액(' + money(s.amount) + ')을 완납하였으므로, '
      + '별지 목록 기재 부동산에 대하여 <b>소유권이전 및 말소등기</b>를 촉탁하여 주시기 바랍니다.</p>'
      + '<h4 class="doc-sub">첨부서류</h4>' + list(attach, true)
      + '<div class="doc-sign"><p class="doc-date">' + (kdate(s.date2) || "20&nbsp;&nbsp;년&nbsp;&nbsp;월&nbsp;&nbsp;일") + '</p>'
      + '<p>신청인 <span class="doc-line">' + (vv(applicant(s)) || "&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;") + '</span> <span class="doc-stamp">(인)</span></p>'
      + '<p>연락처 ' + (vv(s.buyerTel) || "&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;") + '</p></div>'
      + '<p class="doc-to">' + (vv(s.court) || "○○지방법원") + ' 귀중</p>'
      + '<p class="doc-mini" style="margin-top:10px">☞ 등기사항전부증명서·주민등록등(초)본·토지대장 및 건축물대장등본은 발행일로부터 3개월 이내의 것이어야 합니다. 등록면허세 영수필확인서의 시가표준액이 500만원 이상이면 국민주택채권을 매입하고 발행번호를 적습니다.</p>';
    return sheet("entrust", "부동산소유권이전등기 촉탁신청서", "법원에 제출 → 법원이 등기소에 촉탁", body);
  }

  /* ---------------- 경매: 부동산 목록 ---------------- */
  function docPropertyList(s) {
    var body = '<table class="doc-t"><thead><tr><th style="width:54px">번호</th><th>부동산의 표시</th></tr></thead><tbody>'
      + '<tr><td class="doc-c">1</td><td>' + addrBlock(s) + (s.uniq ? '<br><span class="doc-mini">부동산고유번호 ' + vv(s.uniq) + '</span>' : '') + '</td></tr>'
      + '</tbody></table>'
      + '<p class="doc-mini">4부를 만들어 법원과 등기소에 냅니다. 면적·구조는 등기사항전부증명서 표제부와 같게 적습니다.</p>';
    return sheet("bplist", "부동산 목록 (4부)", "촉탁 대상 부동산", body);
  }

  /* ---------------- 경매·공매: 말소할 사항 ---------------- */
  function parseErasures(text) {
    return String(text || "").split(/\n+/).map(function (l) { return l.trim(); }).filter(Boolean).map(function (l) {
      var parts = l.split(/\s*\|\s*|\t+/);
      return { rank: parts[0] || "", what: parts[1] || "", date: parts[2] || "", no: parts[3] || "", memo: parts[4] || "" };
    });
  }
  function docErasures(s) {
    var items = parseErasures(s.erasureList);
    var blank = { rank: "", what: "", date: "", no: "", memo: "" };
    while (items.length < Math.max(6, s.erasures || 0)) items.push(blank);
    var body = '<table class="doc-t"><thead><tr><th style="width:64px">순위번호</th><th>등기목적</th><th style="width:96px">접수일자</th><th style="width:92px">접수번호</th><th>비고</th></tr></thead><tbody>'
      + items.map(function (x) {
        return '<tr><td class="doc-c">' + esc(x.rank) + '</td><td>' + esc(x.what) + '</td><td class="doc-c">' + esc(x.date) + '</td><td class="doc-c">' + esc(x.no) + '</td><td>' + esc(x.memo) + '</td></tr>';
      }).join("")
      + '</tbody></table>'
      + '<p class="doc-mini">말소 ' + (s.erasures || items.length) + '건 · 4부 작성. 입력한 순서대로 적었으니 등기사항전부증명서와 대조하세요.</p>';
    return sheet("erasures", "말 소 할 사 항 (4부)", "경매·공매로 소멸하는 권리", body);
  }

  /* ---------------- 경매: 등기필증 우편송부 신청서 ---------------- */
  function docMail(s) {
    var body = '<table class="doc-t"><tbody>'
      + r("사건번호", v(s.caseNo))
      + r("부동산의 표시", addrBlock(s))
      + '</tbody></table>'
      + '<p class="doc-body">위 사건에 관하여 매수인은 소유권이전등기촉탁으로 인한 등기필증을 다음과 같이 우편송부하여 줄 것을 신청합니다.</p>'
      + '<table class="doc-t"><tbody>'
      + r("1. 수령받을 매수인", v(applicant(s)) + '<br><span class="doc-mini">' + vv(pickupAddr(s)) + '</span>')
      + r("2. 송달장소", v(pickupAddr(s)))
      + r("3. 연락처", v(s.buyerTel))
      + r("4. 우편료", "5,600원 (선납등기 라벨을 붙인 대봉투 2개)")
      + '</tbody></table>'
      + '<div class="doc-sign"><p class="doc-date">' + (kdate(s.date2) || "20&nbsp;&nbsp;년&nbsp;&nbsp;월&nbsp;&nbsp;일") + '</p>'
      + '<p>신청인(매수인) <span class="doc-line">' + (vv(applicant(s)) || "&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;") + '</span> <span class="doc-stamp">(서명)</span></p></div>'
      + '<p class="doc-mini">매수인 또는 수인의 매수인 중 1인이어야 합니다. 수인의 매수인 중 1인을 수령인으로 지정하면 본인서명사실확인서 발급증을 함께 냅니다.</p>'
      + '<div class="doc-pagebreak"></div>'
      + '<h4 class="doc-sub">(뒷면) 영 수 증</h4>'
      + '<table class="doc-t"><tbody>'
      + r("사건번호", v(s.caseNo))
      + r("영수 내용", "위 경매사건의 등기필정보 및 등기완료통지서를 " + (vv(pickupAddr(s)) || "____") + "에서 영수하였습니다.")
      + '</tbody></table>'
      + '<div class="doc-sign"><p class="doc-date">' + (kdate(s.date2) || "20&nbsp;&nbsp;년&nbsp;&nbsp;월&nbsp;&nbsp;일") + '</p>'
      + '<p>영수인 <span class="doc-line">' + (vv(applicant(s)) || "&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;") + '</span> <span class="doc-stamp">(서명)</span></p></div>';
    return sheet("mail", "등기필증 우편송부 신청서", "경매계에 대봉투와 함께 제출 · 앞면·뒷면", body);
  }

  /* ---------------- 경매 직접등기: 신청서 ---------------- */
  function docAuctionDirect(s, c) {
    var b = buyer(s);
    var body = '<table class="doc-t"><tbody>'
      + '<tr><th class="doc-l">접수</th><td>　　　년 　월 　일 제 　　　호</td><th class="doc-l">처리인</th><td>등기관 확인 · 각종 통지</td></tr>'
      + '</tbody></table>'
      + '<h4 class="doc-sub">부동산의 표시</h4>'
      + rows([
        r("소재지·표시", addrBlock(s)),
        r("부동산 고유번호", v(s.uniq)),
        r("등기원인과 그 연월일", dateCell(s.date2) + " 매각 (강제경매)"),
        r("등기의 목적", "소유권이전"),
        r("이전할 지분", "전부")
      ])
      + '<h4 class="doc-sub">당사자</h4>'
      + partyTable(s)
      + '<h4 class="doc-sub">시가표준액 및 국민주택채권매입금액</h4>'
      + bondTable(s, c)
      + '<h4 class="doc-sub">세액</h4>'
      + taxTable(s, c)
      + '<h4 class="doc-sub">등기의무자의 등기필정보</h4>'
      + deedInfoTable(s)
      + '<h4 class="doc-sub">첨부서면</h4>'
      + list([
        "매각허가결정 정본 1통",
        "매각대금완납증명서 1통",
        "등기사항전부증명서 1통",
        "토지대장등본 1통",
        "건축물대장등본 1통",
        "주민등록초본 1통",
        "취득세 영수필확인서 1통",
        "등록면허세 영수필확인서(말소분) 1통",
        "등기신청수수료 영수필확인서 1통",
        "위임장 1통",
        "인감증명서 또는 본인서명사실확인서 발급증 1통"
      ])
      + signBlock(kdate(s.date2), [
        '위 신청인 <span class="doc-line">' + (vv(b.name) || "&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;") + '</span> <span class="doc-stamp">(인)</span>',
        '(또는) 위 대리인 <span class="doc-line">' + (vv(s.agentName) || "&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;") + '</span> (전화 : ' + (vv(s.agentTel) || vv(b.tel) || "") + ')'
      ], "○○지방법원 등기소 귀중")
      + '<p class="doc-mini" style="margin-top:8px">등기원인일은 매각대금 완납일로 적었습니다. 관할 등기소 관행에 따라 매각기일로 적는 경우가 있으니 접수 전 확인하세요.</p>';
    return sheet("app-auction", "소유권이전등기신청서", "경매(직접 등기) · 부동산 1건", body);
  }

  function docEraseApp(s, c) {
    var b = buyer(s);
    var body = '<table class="doc-t"><tbody>'
      + '<tr><th class="doc-l">접수</th><td>　　　년 　월 　일 제 　　　호</td><th class="doc-l">처리인</th><td>등기관 확인 · 각종 통지</td></tr>'
      + '</tbody></table>'
      + rows([
        r("부동산의 표시", addrBlock(s)),
        r("등기원인과 그 연월일", dateCell(s.date2) + " 매각"),
        r("등기의 목적", "말소"),
        r("말소할 등기", s.erasureList ? esc(s.erasureList).replace(/\n/g, "<br>") : "별지 말소할 사항 참조")
      ])
      + '<h4 class="doc-sub">당사자</h4>'
      + partyTable(s)
      + '<h4 class="doc-sub">세액 · 수수료</h4>'
      + rows([
        r2("등록면허세(말소분)", money(c.erasureFee), "지방교육세", money(c.erasureEdu)),
        r("등기신청수수료", money(s.erasures * 4000) + " <span class=\"doc-mini\">(말소 " + s.erasures + "건 × 4,000원)</span>")
      ])
      + '<h4 class="doc-sub">첨부서면</h4>'
      + list([
        "매각허가결정 정본 1통",
        "매각대금완납증명서 1통",
        "등록면허세 영수필확인서 1통",
        "등기신청수수료 영수필확인서 1통",
        "등기사항전부증명서 1통"
      ], true)
      + signBlock(kdate(s.date2), ['위 신청인 <span class="doc-line">' + (vv(b.name) || "&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;") + '</span> <span class="doc-stamp">(인)</span>'], "○○지방법원 등기소 귀중");
    return sheet("erase-app", "말소등기신청서", "경매로 소멸한 권리 말소", body);
  }

  /* ---------------- 공매: 등기(등록)청구서 ---------------- */
  function docGongmae(s, c) {
    var b = buyer(s);
    var body = '<table class="doc-t"><tbody>'
      + r2("처분청(위임기관)", v(s.disposer), "관리번호", v(s.manageNo))
      + '</tbody></table>'
      + '<table class="doc-t doc-t--cols"><colgroup><col style="width:15%"><col style="width:16%"><col style="width:24%"><col style="width:45%"></colgroup><thead><tr><th class="doc-l">구분</th><th>성명(상호)</th><th>주민(법인)등록번호</th><th>주소 또는 거소</th></tr></thead><tbody>'
      + '<tr><th class="doc-l">등기(등록)의무자<br><span class="doc-mini">(체납자)</span></th><td>' + v(s.gmDebtor) + '</td><td>' + v(s.gmRrn) + '</td><td>' + v(s.gmAddr) + '</td></tr>'
      + '<tr><th class="doc-l">등기(등록)청구인<br><span class="doc-mini">(매수자)</span></th><td>' + v(b.name) + '</td><td>' + v(b.rrn) + '</td><td>' + v(b.addr) + '</td></tr>'
      + '</tbody></table>'
      + '<table class="doc-t"><tbody>'
      + r("재산의 표시", addrBlock(s))
      + r2("매각결정일자", v(kdateDot(s.date1)), "대금납부 일자", v(kdateDot(s.date2)))
      + r2("납부금액", money(s.amount), "취득세", money(c.taxTotal))
      + '</tbody></table>'
      + '<p class="doc-body">「국세징수법」 제93조 및 「지방세징수법」 제96조에 의하여 위 공매재산의 소유권이전등기촉탁을 청구합니다.</p>'
      + '<div class="doc-sign"><p class="doc-date">' + (kdate(s.date2) || "20&nbsp;&nbsp;년&nbsp;&nbsp;월&nbsp;&nbsp;일") + '</p>'
      + '<p>청구인 <span class="doc-line">' + (vv(b.name) || "&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;") + '</span> <span class="doc-stamp">(서명 또는 인)</span>　' + (vv(b.tel) || "") + '</p></div>'
      + '<p class="doc-to">한국자산관리공사 귀중</p>'
      + '<p class="doc-mini" style="margin-top:10px">붙임: 취득세 납부영수증 1부. 매수인 인적사항에 서명(주민등록초본으로 확인)하고, 등록면허세(말소분) 납부영수증·등기부·토지대장을 함께 냅니다.</p>';
    return sheet("gongmae", "등기(등록)청구서", "온비드 공매 · 캠코 제출", body);
  }

  /* ---------------- 공매: 등기필증 수령 요청서 ---------------- */
  function docCertPickup(s) {
    var body = '<p class="doc-lead">(관리번호 : ' + (vv(s.manageNo) || "&nbsp;") + ')</p>'
      + '<table class="doc-t"><tbody>'
      + r("매수물건의 표시", addrBlock(s))
      + '</tbody></table>'
      + '<p class="doc-body">귀사의 공매에서 매수한 위 물건의 소유권이전등기촉탁 완료 후 「등기필증」을 다음과 같이 수령하고자 합니다.</p>'
      + '<p class="doc-body" style="text-align:center">- 다 음 -</p>'
      + '<table class="doc-t"><thead><tr><th class="doc-l">수령 방법</th><th>확인(체크표시)</th></tr></thead><tbody>'
      + '<tr><td>본인이 귀사에서 직접 수령</td><td class="doc-c">□</td></tr>'
      + '<tr><td>배달증명우편으로 송부 요청</td><td class="doc-c">■</td></tr>'
      + '</tbody></table>'
      + '<p class="doc-mini">단, 배달증명우편 송부를 요청할 경우 1회 발송을 원칙으로 하고 반송되면 신청인이 귀사에 직접 방문해 수령하며, 발송 중 분실·훼손 등으로 생길 수 있는 민·형사상 모든 문제는 귀사에 책임을 묻지 않습니다.</p>'
      + '<table class="doc-t"><tbody>'
      + r("등기필증 수령지", v(pickupAddr(s)))
      + r2("신청인", v(s.buyerName), "연락처", v(s.buyerTel))
      + r("배달증명 우편료", "5,600원 (선납라벨을 붙인 대봉투 2개)")
      + '</tbody></table>'
      + '<div class="doc-sign"><p class="doc-date">' + (kdate(s.date2) || "20&nbsp;&nbsp;년&nbsp;&nbsp;월&nbsp;&nbsp;일") + '</p>'
      + '<p>신청인 <span class="doc-line">' + (vv(s.buyerName) || "&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;") + '</span> <span class="doc-stamp">(인)</span></p></div>';
    return sheet("pickup", "등기필증 수령 요청서", "캠코 제출", body);
  }

  /* ---------------- 우편봉투 ---------------- */
  function envBlock(k, name, addr, meta, tel) {
    return '<div class="doc-env">'
      + '<p class="doc-env__k">' + k + '</p>'
      + (name ? '<p class="doc-env__name">' + vv(name) + '</p>' : '')
      + '<p class="doc-env__addr">' + (vv(addr) ? esc(addr).replace(/\n/g, "<br>") : "&nbsp;") + '</p>'
      + (meta || []).map(function (m) { return '<p class="doc-env__meta">' + m + '</p>'; }).join("")
      + (tel ? '<p class="doc-env__tel">☎ ' + vv(tel) + '</p>' : '')
      + '</div>';
  }
  function envSheet(key, title, sub, blocks, notes) {
    var body = blocks.join('<p class="doc-cut">─ ─ ─ ─ ─ ─  자르는 선  ─ ─ ─ ─ ─ ─</p>')
      + (notes && notes.length ? '<h4 class="doc-sub">봉투에 적는 요령</h4>' + list(notes, true) : '');
    return sheet(key, title, sub, body);
  }
  function saleEnvelopes(s) {
    var b = buyer(s), gu = findGu(s.addr);
    var blocks = [
      envBlock("① 취득세 우편봉투 — 보내는 사람", b.name, b.addr, [], b.tel),
      envBlock("② 취득세 우편봉투 — 받는 사람", gu ? gu.name : "○○구청 담당자",
        gu ? gu.addr : "관할 구청 주소를 적으세요",
        ["우편 내부 등기 해당 물건 소재지: " + (vv(s.addr) || "____"), "개인 부동산 취득세 위 주소 담당자 앞", "종이 고지서·팩스 없이 이택스·위택스 입력만 요청합니다."], ""),
      envBlock("③ 매수자 우편봉투 — 받는 사람", b.name, b.addr,
        ["우편 내부 등기 해당 물건 소재지: " + (vv(s.addr) || "____"), "선납 준등기 배송. 매수자 등기필증을 동봉한 봉투에 넣어 보냅니다."], b.tel)
    ];
    return envSheet("env-sale", "우편봉투 기재 (2종)", "취득세 우편봉투 · 매수자 우편봉투",
      blocks, ["보내는 사람은 매수인 이름·주소·전화로 적습니다.", "받는 사람 구청은 물건 소재지 관할 구청입니다(입력한 소재지로 자동 표시).", "봉투는 크게 인쇄해 오려 붙이거나 그대로 봉투 앞면에 옮겨 적습니다."]);
  }
  function auctionEnvelopes(s) {
    var b = buyer(s), court = s.court || "○○지방법원";
    var blocks = [
      envBlock("① 촉탁신청 우편봉투 — 보내는 사람", applicant(s), b.addr, [], b.tel),
      envBlock("② 촉탁신청 우편봉투 — 받는 사람", court, s.courtAddr || "법원 주소를 적으세요",
        ["소유권 이전 등기 촉탁신청서 우편 접수", s.caseNo ? "사건번호: " + vv(s.caseNo) : ""], ""),
      envBlock("③ 등기받을 대봉투 — 받는 사람", applicant(s), pickupAddr(s),
        ["우편 내부 등기 해당 물건 소재지: " + (vv(s.addr) || "____"), "등기필증 우편 송부 신청서·위임장 모두 작성해 동봉했습니다."], b.tel),
      envBlock("④ 경매계 대봉투 — 받는 사람", court + " 경매계", s.courtAddr || "법원 주소를 적으세요",
        [s.caseNo ? "사건번호: " + vv(s.caseNo) : "", "선납등기만 붙여 비워 둔 대봉투입니다."], "")
    ];
    return envSheet("env-auction", "우편봉투 기재 (3종)", "촉탁신청 우편봉투 · 등기받을 대봉투 · 경매계 대봉투",
      blocks, [
        "경매계에 대봉투 하나를 더 보냅니다. 비워둔 상태로 선납등기만 붙입니다.",
        "선납등기는 5,600원씩 최대치로 붙입니다. 서류가 적으면 3,000원 선으로 줄지만, 보정·통화 비용이 더 큽니다.",
        "받는 사람은 매수인 본인(또는 수인 중 1인)이어야 하고, 대리인이면 본인서명사실확인서 발급증을 함께 냅니다."
      ]);
  }
  function gongmaeEnvelopes(s) {
    var b = buyer(s), gu = findGu(s.addr);
    var camco = s.camcoAddr || CAMCO_DEFAULT;
    var blocks = [
      envBlock("① 취득세 우편봉투 — 보내는 사람", b.name, b.addr, [], b.tel),
      envBlock("② 취득세 우편봉투 — 받는 사람", gu ? gu.name : "○○구청 담당자",
        gu ? gu.addr : "관할 구청 주소를 적으세요",
        ["우편 내부 등기 해당 물건 소재지: " + (vv(s.addr) || "____"), "개인 부동산 취득세 위 주소 담당자 앞", "종이 고지서 없이 이택스·위택스 입력만 요청합니다."], ""),
      envBlock("③ 캠코 발송봉투 — 받는 사람", "한국자산관리공사", camco,
        ["관리번호: " + (vv(s.manageNo) || "____"),
          "매수인 인적사항에 서명(초본 확인) · 선납라벨 5,600원 붙인 우편대봉투 2개",
          "취득세 납부영수증 / 등록면허세 납부확인서 / 등기부 / 토지대장"], "")
    ];
    return envSheet("env-gongmae", "우편봉투 기재 (2종)", "취득세 우편봉투 · 캠코 발송봉투",
      blocks, ["캠코는 지역본부로 보냅니다. 물건 소재지 관할 지역본부 주소를 확인해 ‘캠코 보낼 곳’에 적으세요.", "등기신청수수료는 18,000원 + 말소 건당 4,000원입니다."]);
  }

  /* ---------------- 준비서류 체크리스트 ---------------- */
  function checklist(s, c) {
    if (s.type === "sale") {
      return [
        ["#준비서류 (원본 엑셀 기준)", [
          "소유권이전등기신청서(매매) — 거래신고관리번호·거래가액·등기필정보 기재",
          "매매계약서(전자수입인지 첨부) 2통",
          "취득세·등기신청수수료 영수필확인서",
          "위임장(대리인 성명·주소·인감)",
          "등기필증(또는 등기필정보 일련번호·비밀번호)",
          "토지·임야·건축물대장등본 각 1통",
          "주민등록초본 — 매도인·매수인 각 1통",
          "부동산거래계약신고필증·매매목록",
          "매도용 인감증명서(또는 본인서명사실확인서·전자본인서명확인서 발급증)"
        ]],
        ["#계약 전", [
          "등기사항전부증명서(말소사항 포함) — 근저당·가압류·가처분 확인",
          "건축물대장·토지대장 — 면적·용도·위반건축물 확인",
          "전입세대 열람 — 임차인·주민등록 확인",
          "국세·지방세 완납증명서, 매도인 신분증",
          "매도인 인감증명서 또는 본인서명사실확인서(3개월 이내)"
        ]],
        ["#계약", [
          "매매계약서 2통 작성 — 전자수입인지 " + (c.stamp ? won(c.stamp) + "원" : "해당 없음"),
          "계약금 영수증, 특약(근저당 말소·잔금일·위약금)",
          "부동산거래신고 — 계약일부터 30일 이내(거래신고필증)"
        ]],
        ["#잔금 전 (은행)", [
          "국민주택채권 매입 — " + (c.bondRate ? won(c.bondAmount) + "원 (매입률 " + (c.bondRate * 100).toFixed(2) + "%)" : "매입 대상 아님"),
          "즉시매도 선택 시 실부담 약 " + won(c.bondCost) + "원 (할인 " + c.discount + "%)",
          "매도인 근저당 말소 확인, 등기필정보(일련·비밀번호) 확인"
        ]],
        ["#등기 전 (관공서)", [
          "취득세 신고·납부 — 위택스·이택스, 취득일부터 60일 이내 (예상 " + won(c.taxTotal) + "원)",
          "등기신청수수료 — 인터넷등기소·수납은행 (" + won(c.fee) + "원)",
          "인지세 — 전자수입인지 (" + (c.stamp ? won(c.stamp) + "원" : "비과세") + ")"
        ]],
        ["#등기 (등기소)", [
          "소유권이전등기신청서 + 위임장",
          "매매계약서, 취득세·등기신청수수료 영수필확인서",
          "매도인 등기필정보(일련번호·비밀번호) 또는 등기필증",
          "매도·매수 주민등록초본, 매매목록, 인감증명/본인서명확인서",
          "접수 후 등기완료통지·등기필정보 수령"
        ]]
      ];
    }
    if (s.type === "auction" && s.mode === "chuktak") {
      return [
        ["#준비서류 (원본 엑셀 기준)", [
          "소유권이전등기 촉탁신청서",
          "부동산목록 4통",
          "말소할 사항 4부 (갑구·을구 목록)",
          "부동산등기사항전부증명서 1통 · 토지대장등본 1통 · 건축물대장등본 1통 · 주민등록초본 1통 (발행 3개월 이내)",
          "등기신청수수료 " + won(c.fee) + "원 (18,000 + 말소 " + s.erasures + "건 × 4,000)",
          "취득세·등록면허세 영수증 — 취득세 " + won(c.taxTotal) + "원, 말소 등록면허세 " + won(c.erasureTotal) + "원 (건당 7,200원)",
          "국민주택채권 발행번호 (" + (vv(s.bondNo) || "매입 후 기재") + ")",
          "등기필증 우편송부 신청서 + 뒷면 영수증",
          "선납등기 대봉투 2개 (5,600원씩)",
          "매각대금완납증명 신청서(수입인지 500원) · 매각허가결정문 신청서(수입인지 1,000원)"
        ]],
        ["#잔금 전 (법원)", [
          "매각허가결정 확정 확인 — 항고 기간 경과",
          "잔금 준비(매각대금 + 이자), 수입인지 500원·1,000원",
          "등기신청수수료 " + won(c.fee) + "원 현금·카드 준비"
        ]],
        ["#잔금일 (법원 경매계)", [
          "매각대금 완납 → 매각대금완납증명 신청서 제출",
          "매각허가결정 정본·등본 교부 신청",
          "소유권이전등기 촉탁신청서 + 부동산목록 4부 + 말소할 사항 4부",
          "등기필증 우편송부 신청서 + 선납등기 대봉투 2개 + 촉탁신청 우편봉투"
        ]],
        ["#관공서 (구청)", [
          "취득세 신고·납부 — 위택스·이택스 (" + won(c.taxTotal) + "원, 60일 이내)",
          "말소분 등록면허세 — 위택스 (" + won(c.erasureTotal) + "원)",
          "영수필확인서를 법원에 제출"
        ]],
        ["#은행", [
          "국민주택채권 매입 " + won(c.bondAmount) + "원 → 발행번호 기재",
          "즉시매도 실부담 약 " + won(c.bondCost) + "원"
        ]],
        ["#등기 후", [
          "등기필증 우편 수령, 등기사항전부증명서로 말소 확인",
          "명도·인도명령, 점유자 협상"
        ]]
      ];
    }
    if (s.type === "auction") {
      return [
        ["#준비서류", [
          "매각허가결정 정본 1통 · 매각대금완납증명서 1통",
          "소유권이전등기신청서 + 말소등기신청서",
          "등기사항전부증명서·토지대장·건축물대장등본·주민등록초본 (3개월 이내)",
          "취득세·등록면허세(말소분)·등기신청수수료 영수필확인서",
          "위임장, 인감증명서 또는 본인서명사실확인서 발급증",
          "국민주택채권 발행번호"
        ]],
        ["#등기 전 (법원)", [
          "매각대금완납증명서, 매각허가결정 정본 확보",
          "등기필정보(일련번호·비밀번호) 발급 확인",
          "수입인지 500원·1,000원"
        ]],
        ["#관공서 (구청)", [
          "취득세 신고·납부 (" + won(c.taxTotal) + "원, 60일 이내)",
          "말소분 등록면허세 (" + won(c.erasureTotal) + "원)",
          "영수필확인서 출력"
        ]],
        ["#은행", [
          "국민주택채권 매입 " + won(c.bondAmount) + "원",
          "즉시매도 실부담 약 " + won(c.bondCost) + "원"
        ]],
        ["#등기 (등기소)", [
          "소유권이전등기신청서 + 말소등기신청서",
          "등기신청수수료 " + won(c.fee) + "원 (18,000 + 말소 " + s.erasures + "건 × 4,000)",
          "첨부: 매각허가결정 정본, 완납증명서, 등기사항전부증명서, 토지·건축물대장, 주민등록초본, 인감증명/본인서명확인서"
        ]]
      ];
    }
    return [
      ["#준비서류 (원본 엑셀 기준)", [
        "온비드 등기(등록)청구서 — 처분청·관리번호·체납자·매수인·재산표시·매각결정일·납부일",
        "등기필증 수령 요청서 — 배달증명우편 체크·수령지·연락처",
        "취득세 신고서 + 납부영수증 (매각결정문·잔대금납입영수증 첨부)",
        "등록면허세(말소) 영수증 — 건당 7,200원",
        "주민등록초본 1통",
        "국민주택채권 발행번호",
        "등기신청수수료 " + won(c.fee) + "원 (18,000 + 말소 " + s.erasures + "건 × 4,000)",
        "선납라벨 5,600원 우편대봉투 2개"
      ]],
      ["#잔대금 납부 (온비드)", [
        "매각결정 후 기한 내 잔대금 납부",
        "매각결정문, 잔대금 납입영수증 출력"
      ]],
      ["#관공서 (구청)", [
        "취득세 신고·납부 (" + won(c.taxTotal) + "원, 60일 이내)",
        "말소분 등록면허세 (" + won(c.erasureTotal) + "원, 건당 7,200원)",
        "납부영수증을 캠코에 제출"
      ]],
      ["#은행", [
        "국민주택채권 매입 " + won(c.bondAmount) + "원",
        "즉시매도 실부담 약 " + won(c.bondCost) + "원"
      ]],
      ["#캠코", [
        "등기(등록)청구서 + 취득세·등록면허세 납부영수증",
        "등기필증 수령 요청서 + 선납 라벨 붙인 대봉투 2개",
        "매수인 인적사항 확인용 주민등록초본"
      ]],
      ["#등기 후", [
        "등기필증 수령, 등기사항전부증명서 확인",
        "점유자 명도·인도명령"
      ]]
    ];
  }

  function docChecklist(s, c) {
    var groups = checklist(s, c);
    var body = '<p class="doc-body">' + esc(
      s.type === "sale" ? "일반매매 셀프등기 순서입니다. 위에서부터 확인하며 지우면 빠뜨리지 않습니다."
        : s.type === "auction" ? "경매 낙찰 후 등기 순서입니다. 법원 → 구청 → 은행 → 등기소 순으로 돈과 서류가 오갑니다."
          : "공매(온비드) 낙찰 후 등기 순서입니다. 캠코에 청구하고, 세금은 구청·위택스에서 냅니다."
    ) + '</p>'
      + costTable(s, c)
      + groups.map(function (g) {
        return '<h4 class="doc-sub">' + esc(g[0].slice(1)) + '</h4>' + list(g[1], true);
      }).join("");
    return sheet("checklist", "준비서류 체크리스트", (s.type === "sale" ? "일반매매" : s.type === "auction" ? "경매" : "공매") + " · " + groups[0][1].length + "종", body);
  }

  /* ============================================================
     문서 모음
     ============================================================ */
  function buildDocs(s, c) {
    var out = [];
    if (s.type === "sale") {
      out.push(docSaleApp(s, c));
      out.push(docContract(s, c));
      out.push(docPower(s));
      out.push(docAcqTax(s, c));
      out.push(docFeeReceipt(s, c));
      if (s.kind === "house") out.push(docHouseDetail(s, c));
      out.push(docReceipt(s));
      out.push(saleEnvelopes(s));
      out.push(docChecklist(s, c));
      return out.filter(Boolean);
    }
    if (s.type === "auction" && s.mode === "chuktak") {
      out.push(docPaid(s, c));
      out.push(docCertApp(s));
      out.push(docEntrust(s, c));
      out.push(docPropertyList(s));
      out.push(docErasures(s));
      out.push(docAcqTax(s, c));
      if (s.kind === "house") out.push(docHouseDetail(s, c));
      out.push(docRegTax(s, c));
      out.push(docMail(s));
      out.push(docPower(s));
      out.push(auctionEnvelopes(s));
      out.push(docChecklist(s, c));
      return out.filter(Boolean);
    }
    if (s.type === "auction") {
      out.push(docPaid(s, c));
      out.push(docCertApp(s));
      out.push(docAuctionDirect(s, c));
      out.push(docEraseApp(s, c));
      out.push(docAcqTax(s, c));
      if (s.kind === "house") out.push(docHouseDetail(s, c));
      out.push(docRegTax(s, c));
      out.push(docPower(s));
      out.push(auctionEnvelopes(s));
      out.push(docChecklist(s, c));
      return out.filter(Boolean);
    }
    out.push(docGongmae(s, c));
    out.push(docCertPickup(s));
    out.push(docAcqTax(s, c));
    if (s.kind === "house") out.push(docHouseDetail(s, c));
    out.push(docRegTax(s, c));
    out.push(docPower(s));
    out.push(gongmaeEnvelopes(s));
    out.push(docChecklist(s, c));
    return out.filter(Boolean);
  }

  /* ============================================================
     입력값 저장 / 복원
     ============================================================ */
  function collect() {
    var o = { type: TYPE, mode: MODE };
    Object.keys(F).forEach(function (k) {
      var el = $(F[k]);
      if (!el) return;
      o[k] = el.type === "checkbox" ? el.checked : el.value;
    });
    var radios = root.querySelectorAll('input[name="auctionMode"]');
    for (var i = 0; i < radios.length; i++) if (radios[i].checked) o.mode = radios[i].value;
    return o;
  }
  function save() {
    try { localStorage.setItem(KEY, JSON.stringify(collect())); } catch (e) {}
  }
  function restore() {
    var raw = null;
    try { raw = localStorage.getItem(KEY); } catch (e) {}
    if (!raw) return false;
    var o;
    try { o = JSON.parse(raw); } catch (e) { return false; }
    if (!o || !o.type) return false;
    TYPE = o.type === "auction" || o.type === "gongmae" ? o.type : "sale";
    MODE = o.mode === "direct" ? "direct" : "chuktak";
    Object.keys(F).forEach(function (k) {
      var el = $(F[k]);
      if (!el || !(k in o)) return;
      if (el.type === "checkbox") el.checked = !!o[k];
      else el.value = o[k];
    });
    var radios = root.querySelectorAll('input[name="auctionMode"]');
    for (var i = 0; i < radios.length; i++) radios[i].checked = radios[i].value === MODE;
    return true;
  }

  /* ============================================================
     렌더
     ============================================================ */
  var LABELS = {
    sale: { amount: "거래가액(취득가액)", d1: "매매 계약일", d2: "잔금 완납일" },
    auction: { amount: "매각대금(낙찰가)", d1: "매각기일(낙찰일)", d2: "잔금 납부일" },
    gongmae: { amount: "납부금액(매각대금)", d1: "매각결정일", d2: "대금 납부일" }
  };

  function syncUI() {
    var lb = LABELS[TYPE];
    var a = $("#lbAmount"), d1 = $("#lbDate1"), d2 = $("#lbDate2");
    if (a) a.textContent = lb.amount;
    if (d1) d1.textContent = lb.d1;
    if (d2) d2.textContent = lb.d2;

    $$("[data-show]").forEach(function (el) {
      var l = el.getAttribute("data-show").split(",");
      el.hidden = l.indexOf(TYPE) === -1;
    });
    $$("[data-show-mode]").forEach(function (el) {
      el.hidden = TYPE !== "auction" || el.getAttribute("data-show-mode") !== MODE;
    });
    $$(".type-card").forEach(function (b) {
      var on = b.getAttribute("data-type") === TYPE;
      b.classList.toggle("is-on", on);
      b.setAttribute("aria-checked", on ? "true" : "false");
    });
    var houseOnly = $("#houseOnly");
    if (houseOnly) houseOnly.hidden = val("kind") !== "house";
    var firstOpt = $("#firstLimitField");
    if (firstOpt) firstOpt.hidden = !chk("first");

    // 보이는 블록만 1,2,3… 으로 번호 매김
    var no = 0;
    $$(".deed-block").forEach(function (b) {
      if (b.hidden) return;
      var tag = b.querySelector(".deed-block__t span");
      if (tag) tag.textContent = ++no;
    });
  }

  var timer = null;
  function render(now) {
    if (timer) clearTimeout(timer);
    var run = function () {
      timer = null;
      syncUI();
      var s = readState();
      var c = calc(s);
      renderSum(s, c);
      var docs = $("#deedDocs");
      if (docs) docs.innerHTML = buildDocs(s, c).join("");
      save();
    };
    if (now) run(); else timer = setTimeout(run, 140);
  }

  /* ============================================================
     이벤트
     ============================================================ */
  $$(".type-card").forEach(function (btn) {
    btn.addEventListener("click", function () {
      TYPE = btn.getAttribute("data-type");
      render(true);
    });
  });

  $$('input[name="auctionMode"]').forEach(function (r) {
    r.addEventListener("change", function () {
      MODE = r.value;
      render(true);
    });
  });

  $("#deedForm").addEventListener("input", function (ev) {
    var t = ev.target;
    if (t && t.classList && t.classList.contains("js-money")) fmtInput(t);
    render();
  });
  $("#deedForm").addEventListener("change", function () { render(); });
  $("#deedForm").addEventListener("submit", function (ev) { ev.preventDefault(); });

  var printBtn = $("#deedPrint");
  if (printBtn) printBtn.addEventListener("click", function () {
    trackEvent("deed_print", { deed_type: TYPE });
    window.print();
  });

  var copyBtn = $("#deedCopy");
  if (copyBtn) copyBtn.addEventListener("click", function () {
    trackEvent("deed_copy", { deed_type: TYPE });
    var sheets = $$("#deedDocs .doc-sheet");
    var text = sheets.map(function (s) { return (s.innerText || "").trim(); }).join("\n\n────────────────\n\n");
    var done = function () {
      var old = copyBtn.textContent;
      copyBtn.textContent = "복사됨";
      setTimeout(function () { copyBtn.textContent = old; }, 1600);
    };
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(done, function () { fallbackCopy(text, done); });
    } else fallbackCopy(text, done);
  });
  function fallbackCopy(text, done) {
    var ta = document.createElement("textarea");
    ta.value = text;
    ta.setAttribute("readonly", "");
    ta.style.position = "fixed";
    ta.style.top = "-1000px";
    document.body.appendChild(ta);
    ta.select();
    try { document.execCommand("copy"); done(); } catch (e) {}
    document.body.removeChild(ta);
  }

  var resetBtn = $("#deedReset");
  if (resetBtn) resetBtn.addEventListener("click", function () {
    if (!window.confirm("입력한 내용을 모두 지웁니다. 저장된 값도 함께 삭제됩니다.")) return;
    $("#deedForm").reset();
    TYPE = "sale"; MODE = "chuktak";
    $$('input[name="auctionMode"]').forEach(function (r) { r.checked = r.value === "chuktak"; });
    render(true);
    try { localStorage.removeItem(KEY); } catch (e) {}
  });

  /* 예시값 (가상 인물·금액, 주민번호는 가운데를 가림) */
  var SAMPLE = {
    sale: {
      addr: "서울특별시 성동구 성수동2가 000-0",
      display: "1. 건물\n  철근콘크리트조 84.74㎡\n2. 토지\n  대지권 비율 49,671.6분의 43.10",
      uniq: "1111-2026-0000001", kind: "house", area: "84.74", std: "620,000,000",
      amount: "1,150,000,000", date1: "2026-11-02", date2: "2026-12-28",
      dealNo: "2026-11110-0000001", share: "전부", acceptNo: "",
      pay1Date: "2026-11-02", pay1Amt: "115,000,000",
      pay2Date: "2026-11-20", pay2Amt: "460,000,000",
      pay3Date: "2026-12-28", pay3Amt: "575,000,000",
      serialNo: "1111-1111-1111", passNo: "01-1111", regPreNo: "",
      bank: "○○은행", account: "000-000-000000", special: "",
      sellerName: "김매도", sellerRrn: "700101-1******", sellerAddr: "서울특별시 성동구 성수동2가 000-0", sellerTel: "010-0000-0001",
      buyerName: "이매수", buyerRrn: "900115-1******", buyerAddr: "서울특별시 송파구 올림픽로 300, 101동 1001호", buyerTel: "010-0000-0002",
      agentName: "박대리", agentTel: "010-0000-0003", agentAddr: "서울특별시 송파구 올림픽로 300, 101동 1002호",
      bondNo: "4350-10-0180-0000"
    },
    auction: {
      addr: "서울특별시 서초구 양재동 000-0, 1동 2층 201호",
      display: "1. 건물\n  철근콘크리트조 59.82㎡\n2. 토지\n  대지권 비율 218.75분의 18.18",
      uniq: "1111-2025-0000456", kind: "house", area: "59.82", std: "430,000,000",
      amount: "320,000,000", date1: "2026-11-18", date2: "2026-12-24",
      court: "서울중앙지방법원", courtAddr: "(06594) 서울특별시 서초구 서초중앙로 157 서울중앙지법", caseNo: "2025타경530182",
      creditor: "○○신용협동조합", debtor: "김채무", owner: "김채무", applicant: "",
      erasures: "3",
      erasureList: "갑구 2번 | 압류 | 2024. 9. 3. | 156563 | 채권자 국\n갑구 3번 | 임의경매개시결정 | 2024. 3. 6. | 802563 | 채권자 ○○신용협동조합\n을구 11번 | 근저당권설정 | 2023. 9. 8. | 135358 | 채권최고액 4억 5,600만원",
      buyerName: "이매수", buyerRrn: "900115-1******", buyerAddr: "서울특별시 송파구 올림픽로 300, 101동 1001호", buyerTel: "010-0000-0002",
      agentName: "박대리", agentTel: "010-0000-0003", agentAddr: "서울특별시 송파구 올림픽로 300, 101동 1002호",
      bondNo: "4350-10-0180-0000"
    },
    gongmae: {
      addr: "서울특별시 송파구 석촌동 000 대 120.0㎡",
      display: "대 120.0㎡ (지목: 대)",
      uniq: "1111-2024-0000789", kind: "land", area: "120", std: "380,000,000",
      amount: "210,000,000", date1: "2026-11-20", date2: "2026-12-22",
      disposer: "○○세무서", manageNo: "2021-06532-002",
      gmDebtor: "김체납", gmRrn: "781021-1******", gmAddr: "서울특별시 노원구 노해로 00",
      pickupAddr: "", camcoAddr: "서울특별시 강남구 강남대로 262, 캠코양재타워 5층",
      erasures: "2",
      erasureList: "갑구 2번 | 압류 | 2024. 5. 2. | 231144 | 채권자 ○○세무서\n을구 5번 | 근저당권설정 | 2022. 8. 19. | 445120 | 채권최고액 1억원",
      buyerName: "이매수", buyerRrn: "900115-1******", buyerAddr: "서울특별시 송파구 올림픽로 300, 101동 1001호", buyerTel: "010-0000-0002",
      agentName: "박대리", agentTel: "010-0000-0003", agentAddr: "서울특별시 송파구 올림픽로 300, 101동 1002호",
      bondNo: "4350-10-0180-0000"
    }
  };
  var deedSampleIdx = -1;
  function normalizeCourtFull(c) {
    if (!c) return "서울중앙지방법원";
    return c.replace(/지법(\s|$)/, "지방법원$1");
  }
  var sampleBtn = $("#deedSample");
  if (sampleBtn) sampleBtn.addEventListener("click", function () {
    var d = Object.assign({}, SAMPLE[TYPE] || SAMPLE.sale);
    var list = (window.ZLBU_AUCTIONS && window.ZLBU_AUCTIONS.items) ? window.ZLBU_AUCTIONS.items : [];
    if (list.length && TYPE !== "gongmae") {
      deedSampleIdx = (deedSampleIdx + 1) % list.length;
      var it = list[deedSampleIdx];
      var mArea = (it.area || "").match(/([\d.]+)\s*㎡/);
      var areaStr = mArea ? mArea[1] : d.area;
      var minWon = (Number(it.minValue) || 0) * 10000;
      d.addr = [it.region, it.name, it.dong].filter(Boolean).join(" ");
      d.area = areaStr;
      d.display = "1. 건물\n  철근콘크리트조 " + areaStr + "㎡\n2. 토지\n  대지권 미상(등기부 표제부 확인)";
      if (minWon) {
        d.amount = minWon.toLocaleString("ko-KR");
        d.std = (Math.round(minWon * 0.7 / 1000000) * 1000000).toLocaleString("ko-KR");
      }
      if (TYPE === "auction") {
        d.court = normalizeCourtFull(it.court);
        d.caseNo = it.caseNo || d.caseNo;
        d.date1 = it.date || d.date1;
      } else if (TYPE === "sale" && minWon) {
        var p1 = Math.round(minWon * 0.1);
        var p2 = Math.round(minWon * 0.4);
        var p3 = minWon - p1 - p2;
        d.pay1Amt = p1.toLocaleString("ko-KR");
        d.pay2Amt = p2.toLocaleString("ko-KR");
        d.pay3Amt = p3.toLocaleString("ko-KR");
      }
      sampleBtn.textContent = "예시값 넣기 (" + (it.name || it.caseNo) + ")";
    }
    Object.keys(d).forEach(function (k) {
      var el = $(F[k]);
      if (!el) return;
      el.value = d[k];
    });
    ["pay1Amt", "pay2Amt", "pay3Amt"].forEach(function (k) { var el = $(F[k]); if (el) fmtInput(el); });
    var amt = $(F["amount"]);
    if (amt) fmtInput(amt);
    render(true);
  });

  /* 시작 */
  restore();
  render(true);
})();
