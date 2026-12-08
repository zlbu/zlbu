/* ============================================================
   즐부 허브 — 물건분석 (타경번호 → 8개 항목 리포트)
   ------------------------------------------------------------
   1) 데이터
      · window.ZLBU_AUCTIONS (auctions.js) 의 추천경매 확인값
      · 아래 DETAIL 의 매각물건명세서·등기 확인값
   2) API (Vercel · 대법원 경매정보 + 국토부 실거래가)
      · window.ZLBU_ANALYZE_API 가 있으면
        GET {API}/api/analyze?caseNo=2025타경6271&court=부산지법 동부지원
        응답 { ok:true, item:{ caseNo, court, name, status, address{road,lot,building,area},
                rights{base,baseNote,deposit,depositNote,assume,assumeNote},
                appraisal{value,minPrice,rate}, trades[{date,price,area}],
                volume12m, nearby{avg,count,scope}, nearbyVolume{avg,months,total},
                registry[], updatedAt },
              meta:{ regionName, tradeScope, courtError{code,message}, courtLink, warnings[] } }
        를 확인값 위에 덮어씁니다. 없는 항목은 그대로 둡니다.
      · 대법원 조회는 왕복 9~10초가 걸려 API_TIMEOUT 은 30초, 화면에는
        "조회 중… 약 5~10초 소요" 를 먼저 띄웁니다.
      · meta.courtError(사건 없음·법원명 불일치·차단)는 안내 카드로 보여 줍니다.
   3) 공유
      · navigator.share 지원 → 시스템 공유 시트
      · WebView·미지원 → 클립보드 복사 + 토스트
   ============================================================ */
(function () {
  "use strict";

  var DATA = window.ZLBU_AUCTIONS || { items: [] };
  var API_BASE = String(window.ZLBU_ANALYZE_API || "").replace(/\/+$/, "");
  var SHARE_URL = "https://zlbu.github.io/zlbu/#analyze";
  var API_TIMEOUT = 30000; /* 대법원 경매정보 왕복 9~10초 + 국토부 실거래 조회 */
  var API_WAIT_TEXT = "조회 중… 약 5~10초 소요";

  /* ------------------------------------------------------------
     확인값 (auctions.js note·trade 에 적힌 내용만 옮겨 적었습니다)
     monthly  : 2026년 월별 매매 확인 건수
     trades   : 국토부 실거래 공개분 (월 단위까지만 확인된 건은 날짜 생략)
     ------------------------------------------------------------ */
  var DETAIL = {
    "2026타경219": {
      lot: "전남 광양시 태인동",
      road: "",
      building: "선미태인하이츠아파트 101동 110호",
      area: "59.892㎡ (18.12평형 · 23평형)",
      scope: "전남 광양시 일대",
      rights: {
        base: "매각물건명세서 확인",
        baseNote: "근저당·압류 등은 매각물건명세서에서 직접 대조",
        deposit: "없음",
        depositNote: "임차인 없음 · 소유자 점유",
        assume: "인수 없음",
        assumeNote: "대항력 있는 임차내역이 없어 보증금 인수 없음"
      },
      monthly: { "6": 4, "8": 1, "12": 1 },
      trades: [
        { date: "2026-12", price: "3,450만", area: "59.892㎡" },
        { date: "2026-08", price: "3,000만", area: "59.892㎡" }
      ],
      registry: [
        "1995년 준공 · 230세대 단지, 1층 물건",
        "미납관리비 39만 원 (매각물건명세서 기재)",
        "1회 유찰 · 최저가 2,240만 원(감정가의 70%)"
      ]
    },
    "2025타경3631": {
      lot: "부산광역시 사하구 장림동",
      road: "",
      building: "강남아파트 5동 408호",
      area: "84.945㎡ (25.7평형 · 30평형)",
      scope: "부산광역시 사하구 일대",
      rights: {
        base: "매각물건명세서 확인",
        baseNote: "근저당·압류 등은 매각물건명세서에서 직접 대조",
        deposit: "없음",
        depositNote: "임차인 없음 · 소유자 점유",
        assume: "인수 없음",
        assumeNote: "대항력 있는 임차내역이 없어 보증금 인수 없음"
      },
      monthly: { "6": 1, "7": 1, "8": 2, "9": 1, "10": 0, "11": 1 },
      trades: [
        { date: "2026-11", price: "9,500만", area: "84.945㎡" }
      ],
      registry: [
        "1992년 준공 · 447세대 단지",
        "신장림역 648m (도보권)",
        "1회 유찰 · 미납관리비 기재 없음"
      ]
    },
    "2026타경10253": {
      lot: "부산광역시 영도구 청학동",
      road: "",
      building: "미주비치아파트 101동 1609호",
      area: "84.94㎡ (25.7평형 · 31평형)",
      scope: "부산광역시 영도구 일대",
      rights: {
        base: "매각물건명세서 확인",
        baseNote: "근저당·압류 등은 매각물건명세서에서 직접 대조",
        deposit: "없음",
        depositNote: "임차인 없음",
        assume: "인수 없음",
        assumeNote: "대항력 있는 임차내역이 없어 보증금 인수 없음"
      },
      monthly: { "6": 1, "7": 2, "8": 1, "9": 1, "10": 1 },
      trades: [
        { date: "2026-10", price: "1억 1,300만", area: "84.94㎡" },
        { date: "", price: "1억 4,000만", area: "84㎡", memo: "최근(월 미확인)" }
      ],
      registry: [
        "1999년 준공 · 418세대 단지",
        "1회 유찰 · 최저가 1억 570만 원(감정가의 70%)"
      ]
    },
    "2025타경22269": {
      lot: "부산광역시 부산진구 연지동",
      road: "",
      building: "연지2차청구아파트 103동 1602호",
      area: "59.895㎡ (18평형 · 24평형)",
      scope: "부산광역시 부산진구 일대",
      rights: {
        base: "매각물건명세서 확인",
        baseNote: "근저당·압류 등은 매각물건명세서에서 직접 대조",
        deposit: "없음",
        depositNote: "임차인 없음",
        assume: "인수 없음",
        assumeNote: "대항력 있는 임차내역이 없어 보증금 인수 없음"
      },
      monthly: { "6": 3, "7": 4, "8": 2, "9": 0, "10": 1, "11": 2 },
      trades: [
        { date: "2026-11", price: "1억 5,300만", area: "59.895㎡" }
      ],
      registry: [
        "2002년 준공 · 554세대 단지",
        "인근 중개업소 시세 1억 5,000만 ~ 1억 6,000만 원",
        "1회 유찰 · 최저가 1억 2,320만 원(감정가의 70%)"
      ]
    },
    "2025타경6271": {
      lot: "부산광역시 해운대구 반여동",
      road: "",
      building: "해운대더샵센텀그린 105동 1801호",
      area: "72.97㎡ (22.07평형 · 29평형)",
      scope: "부산광역시 해운대구 일대",
      rights: {
        base: "매각물건명세서 확인",
        baseNote: "근저당·압류 등은 매각물건명세서에서 직접 대조",
        deposit: "없음",
        depositNote: "임차인 없음",
        assume: "인수 없음",
        assumeNote: "대항력 있는 임차내역이 없어 보증금 인수 없음"
      },
      monthly: { "6": 2, "7": 2, "8": 2, "9": 4, "10": 3, "11": 2 },
      trades: [
        { date: "2026-12-04", price: "4억 500만", area: "72.97㎡" }
      ],
      registry: [
        "2019년 준공 · 464세대 포스코더샵 단지",
        "1회 유찰 · 최저가 2억 7,790만 원(감정가의 70%)",
        "임차인 없음 · 명도 부담 없음"
      ]
    },
    "2026타경600763": {
      lot: "세종특별자치시 고운동",
      road: "",
      building: "가락마을19단지(가락19단지파라곤) 1909동 404호",
      area: "84.954㎡ (25.7평형 · 33평형)",
      scope: "세종특별자치시 일대",
      rights: {
        base: "매각물건명세서 확인",
        baseNote: "근저당·압류 등은 매각물건명세서에서 직접 대조",
        deposit: "없음",
        depositNote: "임차내역 없음 · 폐문, 소유자 배우자 거주로 확인",
        assume: "인수 없음",
        assumeNote: "임차내역이 없어 보증금 인수 없음 · 점유자 명도 필요"
      },
      monthly: { "6": 2, "7": 1, "8": 2, "9": 6, "10": 2, "11": 3 },
      trades: [
        { date: "2026-09", price: "4억 8,000만", area: "84.95㎡" },
        { date: "2026-08", price: "4억 7,500만", area: "84.95㎡" }
      ],
      registry: [
        "2019년 준공 · 998세대 단지",
        "1차 기일(10/26) 유찰 · 미납관리비 78만 원(매각물건명세서 기재)",
        "점유자: 소유자 배우자(폐문) — 인도·명도 확인 필요"
      ]
    },
    "2025타경22108": {
      lot: "부산광역시 동래구 사직동",
      road: "",
      building: "사직2차쌍용예가 205동 1304호",
      area: "84.995㎡ (25.7평형 · 32평형)",
      scope: "부산광역시 동래구 일대",
      rights: {
        base: "매각물건명세서 확인",
        baseNote: "근저당·압류 등은 매각물건명세서에서 직접 대조",
        deposit: "없음",
        depositNote: "임차인 없음 · 소유자 점유",
        assume: "인수 없음",
        assumeNote: "대항력 있는 임차내역이 없어 보증금 인수 없음"
      },
      monthly: { "6": 3, "7": 2, "8": 2, "9": 2, "10": 1, "11": 3 },
      trades: [
        { date: "2026-11", price: "5억 ~ 5억 3,000만", area: "84.995㎡" }
      ],
      registry: [
        "2010년 준공 · 625세대 단지",
        "2차 기일 4억 8,780만 원 최고가 후 매각불허가",
        "1회 유찰 · 최저가 3억 4,370만 원(감정가의 70%)"
      ]
    },
    "2025타경3992": {
      lot: "대전광역시 유성구 원신흥동",
      road: "",
      building: "인스빌리베라 806동 1201호",
      area: "130.648㎡ (39.5평형 · 49평형)",
      scope: "대전광역시 유성구 일대",
      rights: {
        base: "매각물건명세서 확인",
        baseNote: "근저당·압류 등은 매각물건명세서에서 직접 대조",
        deposit: "없음",
        depositNote: "임차인 없음",
        assume: "인수 없음",
        assumeNote: "대항력 있는 임차내역이 없어 보증금 인수 없음"
      },
      monthly: { "7": 2, "8": 1, "9": 2, "11": 1 },
      trades: [
        { date: "2026-11", price: "7억", area: "130.648㎡" }
      ],
      registry: [
        "2012년 준공 · 540세대(신안종합건설) 단지",
        "1회 유찰 · 최저가 5억 8,240만 원(감정가의 70%)",
        "대전 유성 원신흥동 생활권"
      ]
    },
    "2026타경50816": {
      lot: "경기도 성남시 분당구 백현동",
      road: "",
      building: "더샵판교퍼스트파크 107동 1502호",
      area: "84.975㎡ (25.7평형 · 35평형)",
      scope: "경기도 성남시 분당구 일대",
      rights: {
        base: "매각물건명세서 확인",
        baseNote: "근저당·압류 등은 매각물건명세서에서 직접 대조",
        deposit: "없음",
        depositNote: "임차인 없음 · 소유자 점유",
        assume: "인수 없음",
        assumeNote: "대항력 있는 임차내역이 없어 보증금 인수 없음"
      },
      monthly: { "6": 2, "7": 2, "8": 2, "9": 1, "10": 1, "11": 3 },
      trades: [
        { date: "2026-11", price: "16억 9,000만", area: "84.975㎡" },
        { date: "2026-09", price: "15억 4,700만", area: "84.975㎡" }
      ],
      registry: [
        "2021년 준공 · 1,223세대 단지",
        "공시가격 10억 2,000만 원",
        "1회 유찰 · 최저가 10억 5,000만 원(감정가의 70%)"
      ]
    }
  };

  /* ------------------------------------------------------------
     법원 선택
     ------------------------------------------------------------ */
  var COURTS = [
    { group: "서울", list: ["서울중앙지법", "서울동부지법", "서울서부지법", "서울남부지법", "서울북부지법"] },
    { group: "수도권", list: ["인천지법", "수원지법", "수원지법 성남지원", "수원지법 안산지원", "수원지법 안양지원", "수원지법 여주지원", "수원지법 평택지원", "의정부지법", "의정부지법 고양지원", "의정부지법 남양주지원"] },
    { group: "강원", list: ["춘천지법", "춘천지법 강릉지원", "춘천지법 원주지원", "춘천지법 속초지원", "춘천지법 영월지원"] },
    { group: "충북", list: ["청주지법", "청주지법 충주지원", "청주지법 제천지원", "청주지법 영동지원"] },
    { group: "대전·충남", list: ["대전지법", "대전지법 논산지원", "대전지법 서산지원", "대전지법 천안지원", "대전지법 홍성지원"] },
    { group: "광주·전남", list: ["광주지법", "광주지법 목포지원", "광주지법 장흥지원", "광주지법 순천지원", "광주지법 해남지원"] },
    { group: "전북", list: ["전주지법", "전주지법 군산지원", "전주지법 정읍지원", "전주지법 남원지원"] },
    { group: "대구·경북", list: ["대구지법", "대구지법 서부지원", "대구지법 안동지원", "대구지법 경주지원", "대구지법 포항지원", "대구지법 김천지원", "대구지법 상주지원", "대구지법 영덕지원"] },
    { group: "부산·울산·경남", list: ["부산지법", "부산지법 동부지원", "부산지법 서부지원", "울산지법", "창원지법", "창원지법 마산지원", "창원지법 진주지원", "창원지법 통영지원", "창원지법 밀양지원", "창원지법 거창지원"] },
    { group: "제주", list: ["제주지법", "제주지법 서귀포시지원"] }
  ];

  var LINKS = [
    { name: "대법원 경매정보", desc: "법원·사건번호로 사건 조회", href: "https://www.courtauction.go.kr/" },
    { name: "아실", desc: "단지 실거래·시세", href: "https://asil.kr/" },
    { name: "호갱노노", desc: "단지 시세·거래 이력", href: "https://hogangnono.com/" },
    { name: "인터넷등기소", desc: "등기부 갑구·을구 열람", href: "https://www.iros.go.kr/" }
  ];

  /* API meta.courtError.code → 안내 문구 */
  var COURT_ERROR_TEXT = {
    NOT_FOUND: "대법원 경매정보에서 이 사건을 찾지 못했습니다.",
    COURT_NOT_FOUND: "법원명을 확인하지 못해 대법원 경매정보를 조회하지 못했습니다.",
    IP_BLOCKED: "대법원 서버가 잠시 조회를 막고 있습니다. 몇 분 뒤 다시 시도해 주세요.",
    COURT_ERROR: "대법원 경매정보가 오류를 돌려주었습니다.",
    NETWORK: "대법원 경매정보 응답이 지연되고 있습니다.",
    BAD_RESPONSE: "대법원 응답을 해석하지 못했습니다."
  };

  /* ------------------------------------------------------------
     DOM
     ------------------------------------------------------------ */
  var view = document.getElementById("view-analyze");
  var form = document.getElementById("anForm");
  if (!view || !form) return;

  var input = document.getElementById("anCaseNo");
  var itemNoInput = document.getElementById("anItemNo");
  var courtSel = document.getElementById("anCourt");
  var msgEl = document.getElementById("anMsg");
  var chipsEl = document.getElementById("anChips");
  var itemsEl = document.getElementById("anItems");
  var resultEl = document.getElementById("anResult");
  var toastEl = document.getElementById("toast");

  var state = { report: null, text: "", apiPending: false, apiState: "off", meta: null, items: [] };
  var API_FAILED = {}; /* 같은 사건을 반복 조회하지 않도록 */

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

  function won(v) { return v ? v + "원" : "-"; }

  function toast(msg, ok) {
    if (!toastEl) return;
    toastEl.textContent = msg;
    toastEl.style.borderColor = ok ? "rgba(111, 206, 158, 0.5)" : "rgba(255, 122, 60, 0.55)";
    toastEl.style.color = ok ? "#dcf7e8" : "#ffd9c6";
    toastEl.classList.add("is-on");
    clearTimeout(toast.__t);
    toast.__t = setTimeout(function () { toastEl.classList.remove("is-on"); }, 2400);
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

  function msg(text) {
    if (!msgEl) return;
    if (!text) {
      msgEl.hidden = true;
      msgEl.textContent = "";
      return;
    }
    msgEl.hidden = false;
    msgEl.textContent = text;
  }

  function dayLabel(dateStr) {
    var d = new Date(dateStr + "T00:00:00");
    if (isNaN(d.getTime())) return "";
    var WEEK = ["일", "월", "화", "수", "목", "금", "토"];
    var md = (d.getMonth() + 1) + "." + ("0" + d.getDate()).slice(-2);
    return md + " (" + WEEK[d.getDay()] + ")";
  }

  function dday(dateStr) {
    var d = new Date(dateStr + "T00:00:00");
    if (isNaN(d.getTime())) return "";
    var now = new Date();
    var today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    var diff = Math.round((d - today) / 86400000);
    if (diff === 0) return "오늘";
    if (diff > 0) return "D-" + diff;
    return "종료";
  }

  function tradeDateLabel(date) {
    if (!date) return "최근";
    var p = String(date).split("-");
    if (p.length === 3) return p[0] + "." + p[1] + "." + p[2] + " 계약";
    return p[0] + "." + p[1] + " 계약";
  }

  /* ------------------------------------------------------------
     타경번호 정규화
     ------------------------------------------------------------ */
  /* "2024타경6934-2" · "2024타경6934 물건2" 처럼 뒤에 붙은 물건번호를 떼어 냅니다. */
  function splitItemSuffix(raw) {
    var s = String(raw == null ? "" : raw)
      .replace(/[０-９]/g, function (d) { return String.fromCharCode(d.charCodeAt(0) - 0xFEE0); })
      .trim();
    if (!s) return { base: s, itemNo: 0 };
    var m = s.match(/^(.*?)\s*물건\s*(\d{1,3})\s*번?$/);
    if (m) return { base: m[1], itemNo: parseInt(m[2], 10) || 0 };
    m = s.match(/^(.*?[\d타경])\s*[-–_#·]\s*(\d{1,3})\s*번?$/);
    if (m) {
      var base = m[1].trim();
      /* "2025-6271" 의 -6271 을 물건번호로 잘못 떼지 않도록 기준을 둡니다 */
      if (/타\s*경/.test(base) || base.replace(/\D/g, "").length >= 7) {
        return { base: base, itemNo: parseInt(m[2], 10) || 0 };
      }
    }
    return { base: s, itemNo: 0 };
  }

  function parseCaseNo(raw) {
    var parts = splitItemSuffix(raw);
    var s = String(parts.base)
      .replace(/[０-９]/g, function (d) { return String.fromCharCode(d.charCodeAt(0) - 0xFEE0); })
      .replace(/[\s\-_,./\\()]/g, "")
      .replace(/타경|타/g, "타경");
    if (!s) return null;

    var year = "";
    var num = "";
    var m = s.match(/^(\d{2,4})?타경(\d{1,8})$/);

    if (m) {
      year = m[1] || "";
      num = m[2];
    } else if (/^\d+$/.test(s)) {
      if (/^(19|20)\d{2}/.test(s) && s.length >= 7) {
        year = s.slice(0, 4);
        num = s.slice(4);
      } else {
        num = s;
      }
    } else {
      return null;
    }

    num = num.replace(/^0+(?=\d)/, "");
    if (!num) return null;
    if (year.length === 2) year = (parseInt(year, 10) > 50 ? "19" : "20") + year;
    if (year && year.length !== 4) return null;

    return {
      year: year,
      num: num,
      canonical: (year ? year + "타경" : "타경") + num,
      typed: String(raw).trim(),
      itemNo: parts.itemNo || 0
    };
  }

  function matchItems(p) {
    var items = DATA.items || [];
    return items.filter(function (it) {
      var q = parseCaseNo(it.caseNo);
      if (!q || q.num !== p.num) return false;
      if (p.year && q.year !== p.year) return false;
      return true;
    });
  }

  function pickItem(items, court) {
    if (!items.length) return null;
    if (!court) return items[0];
    var same = items.filter(function (it) { return it.court === court; });
    return same.length ? same[0] : items[0];
  }

  /* ------------------------------------------------------------
     법원 셀렉트
     ------------------------------------------------------------ */
  function fillCourts() {
    if (!courtSel) return;
    var html = '<option value="">자동 검색 (전체)</option>';
    COURTS.forEach(function (g) {
      html += '<optgroup label="' + esc(g.group) + '">';
      g.list.forEach(function (c) {
        html += '<option value="' + esc(c) + '">' + esc(c) + '</option>';
      });
      html += "</optgroup>";
    });
    /* 추천경매에만 있는 법원 표기를 그대로 고를 수 있게 덧붙입니다 */
    var extra = [];
    (DATA.items || []).forEach(function (it) {
      if (it.court && extra.indexOf(it.court) === -1) extra.push(it.court);
    });
    if (extra.length) {
      html += '<optgroup label="추천경매 법원">';
      extra.forEach(function (c) {
        html += '<option value="' + esc(c) + '">' + esc(c) + "</option>";
      });
      html += "</optgroup>";
    }
    courtSel.innerHTML = html;
  }

  /* ------------------------------------------------------------
     리포트 만들기
     ------------------------------------------------------------ */
  function buildReport(item) {
    var d = DETAIL[item.caseNo] || {};
    var monthly = d.monthly || {};
    var months = [];
    Object.keys(monthly).forEach(function (k) { months.push(parseInt(k, 10)); });
    var from = months.length ? Math.min.apply(null, months) : 0;
    var to = months.length ? Math.max.apply(null, months) : 0;
    var series = [];
    var total = 0;
    for (var m = from; m && m <= to; m++) {
      var c = monthly[String(m)] || 0;
      series.push({ month: m, count: c });
      total += c;
    }

    return {
      caseNo: item.caseNo,
      objNo: 0,
      itemCount: 0,
      court: item.court || "",
      name: item.name || "",
      dong: item.dong || "",
      status: item.status || "",
      date: item.date || "",
      time: item.time || "",
      households: item.households || 0,
      address: {
        lot: d.lot || item.region || "",
        road: d.road || "",
        building: d.building || ((item.name || "") + " " + (item.dong || "")).trim(),
        area: d.area || item.area || ""
      },
      rights: d.rights || {
        base: "매각물건명세서 확인",
        baseNote: "근저당·압류 등은 매각물건명세서에서 직접 대조",
        deposit: "확인 필요",
        depositNote: "매각물건명세서의 임차내역 확인",
        assume: "",
        assumeNote: "대항력 있는 임차인의 보증금 인수 여부 확인"
      },
      appraisal: {
        value: item.appraisal || "",
        minPrice: item.minPrice || "",
        rate: item.rate || ""
      },
      trades: d.trades || [],
      volume: {
        total: total,
        series: series,
        from: from,
        to: to,
        months: series.length,
        avg: series.length ? total / series.length : 0,
        api: false
      },
      nearby: {
        avg: "",
        count: 0,
        scope: d.scope || ((item.region || "").split(" ")[0] || "")
      },
      nearbyVolume: { avg: 0, months: 6, api: false },
      registry: d.registry || [],
      note: item.note || "",
      source: "local",
      updatedAt: ""
    };
  }

  function emptyReport(p, court) {
    return {
      caseNo: p.canonical,
      objNo: 0,
      itemCount: 0,
      court: court || "",
      name: "",
      dong: "",
      status: "",
      date: "",
      time: "",
      households: 0,
      address: { lot: "", road: "", building: "", area: "" },
      rights: {
        base: "확인 필요", baseNote: "매각물건명세서·등기부 확인이 필요합니다",
        deposit: "확인 필요", depositNote: "임차내역 확인 필요",
        assume: "", assumeNote: "보증금 인수 여부 확인 필요"
      },
      appraisal: { value: "", minPrice: "", rate: "" },
      trades: [],
      volume: { total: 0, series: [], from: 0, to: 0, months: 0, avg: 0, api: false },
      nearby: { avg: "", count: 0, scope: "" },
      nearbyVolume: { avg: 0, months: 6, api: false },
      registry: [],
      note: "",
      source: "none",
      updatedAt: ""
    };
  }

  /* ------------------------------------------------------------
     API 병합
     ------------------------------------------------------------ */
  function assignIf(dst, src, keys) {
    keys.forEach(function (k) {
      if (src[k] !== undefined && src[k] !== null && src[k] !== "") dst[k] = src[k];
    });
  }

  function mergeApi(rep, a) {
    if (!a || typeof a !== "object") return rep;

    assignIf(rep, a, ["caseNo", "court", "name", "status", "updatedAt"]);
    if (typeof a.objNo === "number" && a.objNo > 0) rep.objNo = a.objNo;
    if (typeof a.itemCount === "number" && a.itemCount > 0) rep.itemCount = a.itemCount;
    if (a.households) rep.households = a.households;

    if (a.address) assignIf(rep.address, a.address, ["lot", "road", "building", "area"]);
    if (a.rights) {
      assignIf(rep.rights, a.rights, ["base", "baseNote", "assumeNote"]);
      if (a.rights.assume) rep.rights.assume = a.rights.assume;
      /* API 의 deposit 은 '매수신청보증금(최저가의 10%)' — 임차인 보증금과 뜻이 달라
         권리 카드의 보증금을 덮어쓰지 않고 따로 표시합니다. */
      if (a.rights.deposit) rep.bidDeposit = a.rights.deposit;
    }
    if (a.appraisal) assignIf(rep.appraisal, a.appraisal, ["value", "minPrice", "rate"]);

    if (Object.prototype.toString.call(a.trades) === "[object Array]" && a.trades.length) {
      rep.trades = a.trades;
    }

    if (a.monthly && typeof a.monthly === "object") {
      var months = Object.keys(a.monthly).map(function (k) { return parseInt(k, 10); })
        .filter(function (n) { return !isNaN(n); });
      if (months.length) {
        var from = Math.min.apply(null, months);
        var to = Math.max.apply(null, months);
        var series = [];
        var total = 0;
        for (var m = from; m <= to; m++) {
          var c = a.monthly[String(m)] || 0;
          series.push({ month: m, count: c });
          total += c;
        }
        rep.volume = {
          total: total, series: series, from: from, to: to,
          months: series.length, avg: series.length ? total / series.length : 0, api: true
        };
      }
    } else if (typeof a.volume12m === "number") {
      /* 국토부 응답은 12개월 합계만 줍니다 — 등록 확인값 월별 막대와 섞지 않고 통째로 교체 */
      rep.volume = {
        total: a.volume12m, series: [], from: 0, to: 0, months: 0,
        avg: a.volume12m / 12, api: true, range12m: true
      };
    }

    if (a.nearby) {
      assignIf(rep.nearby, a.nearby, ["avg", "scope"]);
      if (a.nearby.count) rep.nearby.count = a.nearby.count;
    }
    if (a.nearbyVolume) {
      if (a.nearbyVolume.avg) rep.nearbyVolume.avg = a.nearbyVolume.avg;
      if (a.nearbyVolume.months) rep.nearbyVolume.months = a.nearbyVolume.months;
      if (a.nearbyVolume.total) rep.nearbyVolume.total = a.nearbyVolume.total;
      rep.nearbyVolume.api = true;
    }
    if (Object.prototype.toString.call(a.registry) === "[object Array]" && a.registry.length) {
      rep.registry = a.registry;
    }
    /* 대출상담 서식이 함께 쓰는 값 — 최근 3개월 실거래 · KB시세 */
    if (a.trades3m) rep.trades3m = a.trades3m;
    if (a.kbPrice) rep.kbPrice = a.kbPrice;
    if (typeof a.kbNote === "string") rep.kbNote = a.kbNote;

    /* status 한 줄에 들어온 매각기일을 날짜·시간으로 떼어 냅니다 */
    if (rep.status) {
      var dm = String(rep.status).match(/매각기일\s*(\d{4})\.(\d{2})\.(\d{2})(?:\s+(\d{1,2}:\d{2}))?/);
      if (dm) {
        if (!rep.date) rep.date = dm[1] + "-" + dm[2] + "-" + dm[3];
        if (!rep.time && dm[4]) rep.time = dm[4];
        rep.status = String(rep.status).split("·")[0].replace(/매각기일.*$/, "").trim();
      }
    }

    /* 동·호수를 따로 주지 않으면 물건명 뒤 나머지를 제목 옆에 붙입니다 */
    if (!rep.dong && rep.name && rep.address.building) {
      var rest = String(rep.address.building).replace(rep.name, "").trim();
      if (rest && rest.length <= 24) rep.dong = rest;
    }

    var gotCourt = !!(a.name || (a.address && (a.address.lot || a.address.road)));
    var gotTrade = !!(a.nearby || (a.trades && a.trades.length) || typeof a.volume12m === "number");
    if (gotCourt || gotTrade) rep.source = "api";
    return rep;
  }

  function fetchApi(p, court, itemNo, done) {
    if (!API_BASE) { done(null, "off", null); return; }
    var n = Number(itemNo) > 0 ? Math.floor(Number(itemNo)) : 1;
    var key = p.canonical + "|" + (court || "") + "|" + n;
    if (API_FAILED[key]) { done(null, "failed", null); return; }

    var url = API_BASE + "/api/analyze?caseNo=" + encodeURIComponent(p.canonical) +
      "&court=" + encodeURIComponent(court || "") + "&itemNo=" + n;

    var ctrl = null;
    var timer = 0;
    var opts = { headers: { Accept: "application/json" }, cache: "no-store" };

    if (typeof AbortController === "function") {
      ctrl = new AbortController();
      opts.signal = ctrl.signal;
      timer = setTimeout(function () { try { ctrl.abort(); } catch (e) {} }, API_TIMEOUT);
    }

    fetch(url, opts).then(function (res) {
      /* 404 로 오는 ITEM_NOT_FOUND 도 본문을 읽어야 합니다 */
      return res.json();
    }).then(function (json) {
      clearTimeout(timer);
      var meta = (json && json.meta) || null;
      if (json && json.code === "ITEM_NOT_FOUND") { done(null, "itemNotFound", null, json); return; }
      if (json && json.ok !== false && json.item) done(json.item, "ok", meta, json);
      else { API_FAILED[key] = true; done(null, "empty", meta); }
    }).catch(function () {
      clearTimeout(timer);
      done(null, "failed", null); /* 일시 장애 — 다시 누르면 재시도합니다 */
    });
  }

  /* ------------------------------------------------------------
     렌더
     ------------------------------------------------------------ */
  function noticeLinks(meta) {
    var courtHref = (meta && meta.courtLink) || LINKS[0].href;
    return '<div class="an-notice__links">' +
      '<a href="' + esc(courtHref) + '" target="_blank" rel="noopener">대법원 경매정보 바로가기</a>' +
      '<a href="https://asil.kr/" target="_blank" rel="noopener">아실에서 시세 보기</a>' +
      "</div>";
  }

  /* API 가 돌려준 meta(법원 오류·실거래 없음·경고)를 카드 위 안내로 정리합니다 */
  function noticeHtml(meta, apiState, r) {
    if (apiState === "idle") return ""; /* 법원 미선택·이미 실패한 조회 — 카드 안내로 충분 */
    if (!meta) {
      if (apiState === "fail") {
        return '<div class="an-notice is-warn"><b>실거래·경매 API 응답이 지연되고 있습니다</b>' +
          "<p>등록된 확인값으로 먼저 보여 드렸습니다. 잠시 후 [분석하기]를 다시 누르면 실거래·주변시세까지 채워집니다.</p>" +
          noticeLinks(null) + "</div>";
      }
      return "";
    }

    var ce = meta.courtError;
    if (ce) {
      var head = COURT_ERROR_TEXT[ce.code] || "대법원 경매정보를 조회하지 못했습니다.";
      return '<div class="an-notice is-warn"><b>' + esc(head) + "</b>" +
        (ce.message ? "<p>대법원 응답 · " + esc(ce.message) + "</p>" : "") +
        "<p>법원과 사건번호를 다시 확인하시고, 아래에서 원문을 바로 열어 보세요.</p>" +
        noticeLinks(meta) + "</div>";
    }

    var court = courtSel ? courtSel.value : "";
    if (!court) {
      return '<div class="an-notice"><b>법원을 고르면 자동 조회됩니다</b>' +
        "<p>사건번호만으로는 관할 법원을 특정할 수 없어 대법원 경매정보를 조회하지 않았습니다. 위 법원 선택에서 관할 법원을 고르면 실거래·주변시세까지 채워집니다.</p>" +
        noticeLinks(meta) + "</div>";
    }

    var scope = String(meta.tradeScope || "");
    if (scope.indexOf("찾지 못함") !== -1 && !(r && r.trades && r.trades.length)) {
      return '<div class="an-notice"><b>같은 단지 실거래를 찾지 못했습니다</b>' +
        "<p>" + esc(scope) + " — 국토부 아파트 매매 실거래에 이 단지가 없거나(지식산업센터·오피스텔은 집계 대상 아님) 단지명·지번이 달라 이어 붙이지 못했습니다. 아실에서 단지명으로 직접 확인해 보세요.</p>" +
        noticeLinks(meta) + "</div>";
    }
    return "";
  }

  function rowHtml(n, title, valueHtml, subHtml, hl) {
    return '<li class="an-row' + (hl ? " an-row--hl" : "") + '">' +
      '<span class="an-no" aria-hidden="true">' + n + "</span>" +
      '<div class="an-row__b">' +
        '<p class="an-k">' + title + "</p>" +
        '<div class="an-v">' + valueHtml + "</div>" +
        (subHtml ? '<p class="an-sub">' + subHtml + "</p>" : "") +
      "</div></li>";
  }

  function pendingHtml(text) {
    return '<span class="an-pending">' + text + "</span>";
  }

  function barsHtml(vol) {
    if (!vol.series.length) return "";
    var max = 0;
    vol.series.forEach(function (s) { if (s.count > max) max = s.count; });
    var bars = vol.series.map(function (s) {
      var h = max ? Math.round(4 + (s.count / max) * 26) : 4;
      return '<span class="an-bar' + (s.count ? "" : " is-zero") + '" title="' + s.month + '월 ' + s.count + '건">' +
        "<u>" + (s.count || "") + "</u>" +
        '<i style="height:' + h + 'px"></i>' +
        "<b>" + s.month + "</b></span>";
    }).join("");
    return '<span class="an-bars" aria-hidden="true">' + bars + "</span>";
  }

  /* 실거래 목록 — API 응답이면 물건 면적과 같은 계약을 먼저 보여 줍니다 */
  function pickTrades(r) {
    var list = r.trades || [];
    if (r.source !== "api" || !r.address.area) return list;
    var want = parseFloat(String(r.address.area).replace(/[^0-9.]/g, ""));
    if (!want) return list;
    var same = list.filter(function (t) {
      var a = parseFloat(String(t.area || "").replace(/[^0-9.]/g, ""));
      return a && Math.abs(a - want) <= Math.max(6, want * 0.1);
    });
    return same.length ? same : list;
  }

  function cardRows(r) {
    var rows = [];
    /* 아파트 매매 실거래는 아파트만 집계합니다 — 지식산업센터·상가는 제외 */
    var aptOnly = r.source === "api" && String(r.address.area || "").indexOf("㎡") === -1;

    /* 1. 주소 */
    var building = r.address.building || "";
    if (building && r.address.lot && r.address.lot.indexOf(building) !== -1) building = "";
    var addrValue = '<b>' + esc(r.address.lot || "주소 확인 필요") + "</b>" +
      (building ? ' <span class="an-dim">' + esc(building) + "</span>" : "");
    var areaHasSize = r.address.area && String(r.address.area).indexOf("㎡") !== -1;
    var addrSub = (areaHasSize ? "면적 " + esc(r.address.area) + "<br>" : "") +
      "도로명 " + (r.address.road
        ? esc(r.address.road)
        : pendingHtml("확인 중 · 매각물건명세서 표시 기준"));
    rows.push(rowHtml(1, "주소", addrValue, addrSub));

    /* 2. 최선순위권리·보증금 */
    var rt = r.rights;
    var core = r.source === "api" ? "이해관계인" : "말소기준권리";
    var rightsValue = '<span class="an-pair"><b>보증금 ' + esc(rt.deposit) + "</b>" +
      (rt.assume
        ? '<em class="an-tag">' + esc(rt.assume) + "</em>"
        : '<em class="an-tag is-warn">인수 여부 확인</em>') + "</span>";
    var rightsSub =
      core + " <b>" + esc(rt.base || "확인 필요") + "</b> — " + esc(rt.baseNote) +
      "<br>" + esc(rt.depositNote) + (rt.assumeNote ? " · " + esc(rt.assumeNote) : "") +
      (r.bidDeposit ? "<br>매수신청보증금 <b>" + esc(r.bidDeposit) + "원</b> (최저가의 10%) · 입찰 때 내는 돈이고 임차인 보증금이 아닙니다" : "");
    rows.push(rowHtml(2, "최선순위권리 · 보증금", rightsValue, rightsSub));

    /* 3. 감정가 */
    var ap = r.appraisal;
    var priceValue = ap.minPrice
      ? '<span class="an-min">' + esc(won(ap.minPrice)) + "</span>" +
        (ap.rate ? '<em class="an-rate">' + esc(ap.rate) + "</em>" : "")
      : pendingHtml("감정가 확인 중");
    var priceSub = ap.value ? "감정가 " + esc(won(ap.value)) + (ap.rate ? " · 최저가율 " + esc(ap.rate) : "") : "";
    rows.push(rowHtml(3, "감정가 · 최저가 · 최저가율", priceValue, priceSub, true));

    /* 4. 국토부 최근 실거래가 */
    var tradeList = pickTrades(r);
    var tradeValue;
    var tradeSub = "";
    if (tradeList.length) {
      tradeValue = tradeList.slice(0, 2).map(function (t) {
        return '<span class="an-trade"><b>' + esc(won(t.price)) + "</b>" +
          '<span class="an-dim">' + esc(tradeDateLabel(t.date)) +
          (t.area ? " · " + esc(t.area) : "") +
          (t.memo ? " · " + esc(t.memo) : "") + "</span></span>";
      }).join("");
      tradeSub = r.source === "api"
        ? "국토교통부 실거래 공개분 · 같은 단지 최근 계약(면적 함께 표시)"
        : "국토교통부 실거래 공개분 · 계약일과 평형이 같은 건만 표시";
    } else if (r.source === "api") {
      tradeValue = pendingHtml("같은 단지 거래 없음");
      tradeSub = "국토부 실거래에 이 단지의 계약이 없거나 단지명이 달라 붙지 못했습니다 — 아실에서 단지명으로 확인";
    } else {
      tradeValue = pendingHtml("API 연결 중");
      tradeSub = "국토부 실거래 API가 연결되면 동일 단지·유사 평형 최근 계약이 자동 표시됩니다";
    }
    rows.push(rowHtml(4, "국토부 최근 실거래가", tradeValue, tradeSub));

    /* 5. 1년 거래량 */
    var vol = r.volume;
    var volValue;
    var volSub;
    if (vol.months) {
      volValue = '<span class="an-pair"><b>' + vol.total + "건</b>" +
        '<span class="an-dim">2026.' + vol.from + "~" + vol.to + (vol.to === 12 ? " (12월 진행 중)" : "") + "</span></span>" +
        barsHtml(vol);
      volSub = "확인된 " + vol.months + "개월 · 월평균 " + vol.avg.toFixed(1) + "건" +
        (vol.months < 12 && !vol.api ? " · 1년 전체는 API 연결 후 자동 집계" : "");
    } else if (vol.total || vol.range12m) {
      volValue = "<b>" + vol.total + "건</b>" +
        (vol.avg ? '<span class="an-dim"> · 월평균 ' + vol.avg.toFixed(1) + "건</span>" : "");
      volSub = (vol.api ? "국토부 실거래 " : "") + "최근 12개월 매매 건수 · 같은 단지 기준";
      if (vol.api && !vol.total && aptOnly) volSub += " (아파트 매매 실거래만 집계 · 지식산업센터·상가는 대상 아님)";
    } else {
      volValue = pendingHtml(r.source === "api" ? "같은 단지 거래 없음" : "API 연결 중");
      volSub = r.source === "api"
        ? "국토부 실거래에 이 단지의 최근 12개월 매매가 없습니다"
        : "국토부 실거래 API가 연결되면 최근 12개월 매매 건수가 표시됩니다";
    }
    rows.push(rowHtml(5, "최근 1년 거래량", volValue, volSub));

    /* 6. 주변 50km 유사 매물 평균 */
    var nb = r.nearby;
    var nbValue = nb.avg
      ? '<b class="an-min">' + esc(won(nb.avg)) + "</b>" +
        (nb.count ? '<span class="an-dim"> · 표본 ' + Number(nb.count).toLocaleString() + "건</span>" : "")
      : pendingHtml("API 연결 중");
    var nbSub = r.source === "api" && nb.scope
      ? esc(nb.scope) + (aptOnly ? "<br>국토부 아파트 매매 실거래 기준입니다 — 지식산업센터·상가 시세와는 다릅니다" : "")
      : "비교 범위 " + esc(nb.scope || "같은 시·도") + " · 반경 50km 상한 · 유사 면적(±10%)" +
        (nb.avg ? "" : "<br>지금은 아실·호갱노노에서 같은 생활권 시세를 바로 볼 수 있습니다");
    rows.push(rowHtml(6, "주변 50km 비슷한 매물 평균가", nbValue, nbSub));

    /* 7. 주변 거래량 6개월 평균 */
    var nv = r.nearbyVolume;
    var nvValue = nv.avg
      ? '<b class="an-min">월 ' + esc(nv.avg) + "건</b>" +
        '<span class="an-dim"> · 최근 ' + nv.months + "개월 평균</span>"
      : pendingHtml("API 연결 중");
    var nvSub = r.source === "api"
      ? "국토부 실거래 · 반경 50km 주변 시군구" + (nv.total ? " · 표본 " + Number(nv.total).toLocaleString() + "건" : "")
      : "비교 범위 " + esc(nb.scope || "같은 시·도") + " · 최근 6개월 월평균";
    rows.push(rowHtml(7, "주변 거래량 6개월 평균", nvValue, nvSub));

    /* 8. 등기상 특이사항 */
    var regValue;
    if (r.registry.length) {
      regValue = '<ul class="an-flags">' + r.registry.map(function (t) {
        return "<li>" + esc(registryLabel(t)) + "</li>";
      }).join("") + "</ul>";
    } else {
      regValue = pendingHtml("등기부·매각물건명세서 확인 필요");
    }
    var regSub = "인터넷등기소에서 등기부(갑구·을구) 열람 후 매각물건명세서 원문과 대조하세요";
    rows.push(rowHtml(8, "등기상 특이사항", regValue, regSub));

    return '<ol class="an-rows">' + rows.join("") + "</ol>";
  }

  /* API 문장을 목록에 어울리게 다듬습니다 */
  function registryLabel(t) {
    var s = String(t == null ? "" : t);
    var m = s.match(/^법원 이해관계인 목록에 '(.+?)'이\(가\) 있습니다\.$/);
    if (m) return m[1] + " 있음 (법원 이해관계인 목록)";
    return s;
  }

  function sourceBadge(r, apiState) {
    if (apiState === "loading") {
      return '<span class="an-src">대법원·국토부 API 조회 중</span>';
    }
    if (apiState === "fail") {
      return '<span class="an-src">API 응답 지연 · 등록 확인값 표시</span>';
    }
    if (r.source === "api") {
      return '<span class="an-src is-live">대법원·국토부 API 연결됨' +
        (r.updatedAt ? " · " + esc(r.updatedAt) + " 기준" : "") + "</span>";
    }
    if (apiState === "ok") {
      return '<span class="an-src">법원 자료 없음 · 등록 확인값 표시</span>';
    }
    if (API_BASE) {
      return '<span class="an-src">등록 확인값 · 실거래 API 연결됨</span>';
    }
    return '<span class="an-src">즐부 등록 확인값</span>';
  }

  function cardHtml(r, apiState) {
    var meta = [];
    if (r.court) meta.push(esc(r.court));
    if (r.itemCount > 1) meta.push("<b>물건 " + esc(r.objNo || 1) + "/" + r.itemCount + "</b>");
    if (r.date) meta.push("매각기일 " + esc(dayLabel(r.date)) + " " + esc(r.time || "") + " (" + esc(dday(r.date)) + ")");
    if (r.households) meta.push(r.households.toLocaleString() + "세대");

    return '<article class="an-card" id="anCard">' +
      '<header class="an-card__head">' +
        '<div class="an-card__tags">' +
          '<span class="an-case">' + esc(r.caseNo) + "</span>" +
          (r.status ? '<span class="an-status">' + esc(r.status) + "</span>" : "") +
        "</div>" +
        "<h2>" + esc(r.name || "물건명 확인 필요") +
          (r.dong ? ' <span class="an-dong">' + esc(r.dong) + "</span>" : "") + "</h2>" +
        '<p class="an-meta">' + meta.join(" · ") + "</p>" +
        sourceBadge(r, apiState) +
      "</header>" +
      cardRows(r) +
      '<footer class="an-card__foot">' +
        '<button class="an-share" type="button" id="anShareBtn">' +
          '<svg aria-hidden="true"><use href="#i-ext"/></svg>분석 내용 공유하기</button>' +
        '<button class="an-copy" type="button" id="anCopyBtn">텍스트 복사</button>' +
      "</footer>" +
      '<div class="an-srclinks">' + LINKS.map(function (l) {
        return '<a href="' + l.href + '" target="_blank" rel="noopener">' + esc(l.name) + "</a>";
      }).join("") + "</div>" +
    "</article>";
  }

  function unknownHtml(p, o) {
    o = o || {};
    var meta = o.meta || null;
    var ce = meta && meta.courtError;
    var nf = o.itemNotFound || null;
    var court = courtSel && courtSel.value ? courtSel.value : "";
    var head, lead, hint;
    var tag = "미등록";
    var subline = o.crossCourt ? "추천경매에는 다른 법원으로 등록된 사건입니다" : "추천경매 9건에 없는 사건번호입니다";

    if (nf) {
      tag = "물건번호 확인";
      subline = "사건은 조회됐고 그 물건번호가 없습니다";
      head = "물건번호를 다시 골라 주세요";
      lead = (nf.message || "이 사건에 그 물건번호는 없습니다.") +
        " 위 ‘물건 1/2/3’ 칩에서 물건을 고르면 바로 다시 조회합니다.";
      hint = "사건번호 " + BC(p.canonical) + (court ? " · 법원 " + BC(court) : "") +
        " — 사건은 조회됐으니 물건번호만 바꾸면 됩니다.";
    } else if (ce) {
      head = "사건을 찾지 못했습니다";
      lead = (COURT_ERROR_TEXT[ce.code] || "대법원 경매정보를 조회하지 못했습니다.") +
        (ce.message ? " " + BC(ce.message) : "") +
        " 법원과 사건번호를 다시 확인해 주세요.";
      hint = "사건번호 " + BC(p.canonical) + (court ? " · 법원 " + BC(court) : "") + "로 대법원 경매정보에서 직접 조회할 수 있습니다.";
    } else if (!court && o.apiState !== "loading") {
      head = "법원을 선택해 주세요";
      lead = "타경번호만으로는 관할 법원을 특정할 수 없어 대법원 경매정보를 조회하지 않았습니다. 위 법원 선택에서 관할 법원을 고르면 실거래·주변시세까지 자동으로 채워집니다.";
      hint = "법원을 고르고 [분석하기]를 누르면 바로 다시 조회합니다.";
    } else if (o.apiState === "fail") {
      head = "API 응답이 지연되고 있습니다";
      lead = "타경번호 " + BC(p.canonical) + " 사건을 대법원 경매정보에서 불러오지 못했습니다. 네트워크가 잠긴 잠시 뒤 [분석하기]를 다시 눌러 주세요.";
      hint = "지금 바로 확인하려면 아래 대법원 경매정보에서 사건번호로 조회하세요.";
    } else {
      head = "등록된 확인값이 없습니다";
      lead = "추천경매 9건에 없는 사건번호이고, 대법원·국토부에서 가져온 값도 아직 없습니다. 아래에서 원문을 바로 확인해 보세요.";
      hint = "대법원 경매정보에서 법원을 고르고 사건번호 " + BC(p.canonical) + "로 조회하시면 매각물건명세서와 감정평가서를 볼 수 있습니다.";
    }

    return '<article class="an-card an-card--empty">' +
      '<header class="an-card__head">' +
        '<div class="an-card__tags"><span class="an-case">' + esc(p.typed || p.canonical) + "</span>" +
        '<span class="an-status">' + esc(tag) + "</span></div>" +
        "<h2>" + head + "</h2>" +
        '<p class="an-meta">' + esc(court || "법원 미선택") + " · " + esc(subline) + "</p>" +
      "</header>" +
      '<p class="an-empty__lead">' + lead + "</p>" +
      '<ul class="an-links">' + LINKS.map(function (l) {
        return "<li><a href=\"" + l.href + "\" target=\"_blank\" rel=\"noopener\">" +
          "<b>" + esc(l.name) + "</b><span>" + esc(l.desc) + "</span></a></li>";
      }).join("") + "</ul>" +
      '<p class="an-empty__hint">' + hint + "</p>" +
    "</article>";
  }

  /* 문장 속 강조 (esc 처리된 <b>) */
  function BC(s) {
    return "<b>" + esc(s) + "</b>";
  }

  /* ------------------------------------------------------------
     공유 텍스트
     ------------------------------------------------------------ */
  function reportText(r) {
    var L = [];
    var objLabel = r.itemCount > 1 ? " 물건 " + (r.objNo || 1) + "/" + r.itemCount : "";
    L.push("[즐부 물건분석] " + r.caseNo + objLabel + (r.court ? " · " + r.court : ""));
    if (r.name) L.push(r.name + (r.dong ? " " + r.dong : ""));
    if (r.date) L.push("매각기일 " + dayLabel(r.date) + " " + (r.time || "") + " (" + dday(r.date) + ")" + (r.status ? " · " + r.status : ""));
    L.push("");

    L.push("1. 주소");
    var building = r.address.building || "";
    if (building && r.address.lot && r.address.lot.indexOf(building) !== -1) building = "";
    L.push(" · " + (r.address.lot || "확인 필요") + (building ? " " + building : ""));
    if (r.address.area && String(r.address.area).indexOf("㎡") !== -1) L.push(" · 면적 " + r.address.area);
    L.push(" · 도로명 " + (r.address.road || "확인 중(매각물건명세서)"));

    L.push("2. 최선순위권리 · 보증금");
    L.push(" · 보증금 " + r.rights.deposit + (r.rights.assume ? " / " + r.rights.assume : ""));
    L.push(" · " + (r.source === "api" ? "이해관계인 " : "말소기준권리 ") +
      (r.rights.base || "확인 필요") + " — " + r.rights.baseNote);
    L.push(" · " + r.rights.depositNote);
    if (r.bidDeposit) L.push(" · 매수신청보증금 " + r.bidDeposit + "원 (최저가의 10%)");

    L.push("3. 감정가");
    L.push(" · 감정가 " + (r.appraisal.value ? won(r.appraisal.value) : "확인 중"));
    L.push(" · 최저가 " + (r.appraisal.minPrice ? won(r.appraisal.minPrice) + " (" + r.appraisal.rate + ")" : "확인 중"));

    L.push("4. 국토부 최근 실거래가");
    var textTrades = pickTrades(r);
    if (textTrades.length) {
      textTrades.slice(0, 3).forEach(function (t) {
        L.push(" · " + won(t.price) + " (" + tradeDateLabel(t.date) + (t.area ? " · " + t.area : "") + ")");
      });
    } else {
      L.push(" · " + (r.source === "api" ? "국토부 아파트 실거래에 같은 단지 계약이 없습니다" : "API 연결 중"));
    }

    L.push("5. 최근 1년 거래량");
    if (r.volume.months) {
      var monthly = r.volume.series.map(function (s) { return s.month + "월 " + s.count; }).join(" · ");
      L.push(" · 확인 " + r.volume.total + "건 (2026." + r.volume.from + "~" + r.volume.to + ", 월평균 " + r.volume.avg.toFixed(1) + "건)");
      L.push(" · " + monthly);
    } else if (r.volume.total || r.volume.range12m) {
      L.push(" · " + r.volume.total + "건 (최근 12개월" + (r.volume.avg ? ", 월평균 " + r.volume.avg.toFixed(1) + "건" : "") + ")");
    } else {
      L.push(" · " + (r.source === "api" ? "같은 단지 최근 12개월 거래 없음" : "API 연결 중"));
    }

    L.push("6. 주변 50km 비슷한 매물 평균가");
    L.push(" · " + (r.nearby.avg ? won(r.nearby.avg) + (r.nearby.count ? " (표본 " + Number(r.nearby.count).toLocaleString() + "건)" : "") : "API 연결 중"));
    L.push(" · 비교 범위 " + (r.nearby.scope || "같은 시·도"));

    L.push("7. 주변 거래량 6개월 평균");
    L.push(" · " + (r.nearbyVolume.avg ? "월 " + r.nearbyVolume.avg + "건" : "API 연결 중") +
      (r.nearbyVolume.total ? " (표본 " + Number(r.nearbyVolume.total).toLocaleString() + "건 / " + r.nearbyVolume.months + "개월)" : ""));

    L.push("8. 등기상 특이사항");
    if (r.registry.length) {
      r.registry.forEach(function (t) { L.push(" · " + registryLabel(t)); });
    } else {
      L.push(" · 등기부·매각물건명세서 확인 필요");
    }
    L.push("");
    L.push("※ 법원 매각물건명세서와 등기부 열람 전 참고값입니다. 입찰 전 원문을 꼭 확인하세요.");
    L.push("출처 · 즐부 허브 물건분석 " + SHARE_URL);
    return L.join("\n");
  }

  /* ------------------------------------------------------------
     표시
     ------------------------------------------------------------ */
  function scrollToResult() {
    if (!resultEl) return;
    var top = resultEl.getBoundingClientRect().top + window.pageYOffset - 64;
    window.scrollTo({ top: top < 0 ? 0 : top, behavior: "smooth" });
  }

  /* 사건을 못 채웠을 때도 복사·공유할 문장 */
  function unknownText(p, o) {
    o = o || {};
    var ce = o.meta && o.meta.courtError;
    var court = courtSel ? courtSel.value : "";
    var L = ["[즐부 물건분석] " + p.canonical + (court ? " · " + court : "")];
    L.push("");
    if (ce) {
      L.push((COURT_ERROR_TEXT[ce.code] || "대법원 경매정보를 조회하지 못했습니다.") +
        (ce.message ? " (" + ce.message + ")" : ""));
      L.push("· 법원과 사건번호를 다시 확인해 주세요.");
    } else if (o.itemNotFound) {
      L.push(o.itemNotFound.message || "이 사건에 그 물건번호는 없습니다.");
      L.push("· 물건번호를 1~" + ((o.itemNotFound.items || []).length || 1) + "번 중에서 다시 골라 주세요.");
    } else if (o.loading) {
      L.push("조회 중입니다. 잠시 후 다시 시도해 주세요.");
    } else if (!court) {
      L.push("법원을 고르면 대법원 경매정보·국토부 실거래가 자동으로 채워집니다.");
    } else if (o.apiState === "fail") {
      L.push("대법원·국토부 API 응답이 지연되고 있습니다. 잠시 후 다시 시도해 주세요.");
    } else {
      L.push("등록된 확인값이 없고, 대법원·국토부에서 가져온 값도 없습니다.");
    }
    L.push("");
    L.push("· 대법원 경매정보 https://www.courtauction.go.kr/");
    L.push("· 아실 https://asil.kr/");
    L.push("출처 · 즐부 허브 물건분석 " + SHARE_URL);
    return L.join("\n");
  }

  /* ------------------------------------------------------------
     물건 선택 칩 (한 사건에 물건이 여러 개일 때)
     ------------------------------------------------------------ */
  function itemChipLabel(it) {
    var s = String((it && (it.building || it.listType)) || "물건 정보 확인 중");
    return s.length > 34 ? s.slice(0, 33) + "…" : s;
  }

  function itemChipTitle(it) {
    var parts = ["물건 " + it.objNo];
    if (it.building) parts.push(it.building);
    if (it.address) parts.push(it.address);
    if (it.appraisal) parts.push("감정가 " + Number(it.appraisal).toLocaleString() + "원");
    if (it.minPrice) parts.push("최저가 " + Number(it.minPrice).toLocaleString() + "원");
    if (it.saleDate) parts.push("매각기일 " + it.saleDate + (it.saleTime ? " " + it.saleTime : ""));
    return parts.join(" · ");
  }

  function renderItemChips(items, currentObjNo, keep) {
    if (!itemsEl) return;
    items = items || [];
    if (!items.length) {
      if (keep) return; /* 조회 중에는 보던 칩을 그대로 둡니다 */
      state.items = [];
      itemsEl.hidden = true;
      itemsEl.innerHTML = "";
      return;
    }
    state.items = items;
    if (items.length < 2) {
      /* 물건이 하나면 보여 줄 선택지가 없습니다 */
      itemsEl.hidden = true;
      itemsEl.innerHTML = "";
      return;
    }
    var html = '<p class="an-items__t">이 사건에는 물건이 ' + items.length +
      "개 있습니다 — 눌러서 바꿔 보세요</p>" +
      '<div class="an-items__row" role="group" aria-label="물건 선택">';
    items.forEach(function (it) {
      var on = Number(it.objNo) === Number(currentObjNo);
      html += '<button type="button" class="an-chip an-item' + (on ? " is-active" : "") +
        '" data-obj-no="' + it.objNo + '" title="' + esc(itemChipTitle(it)) + '">' +
        "<b>물건 " + it.objNo + "</b><span>" + esc(itemChipLabel(it)) + "</span></button>";
    });
    html += "</div>";
    itemsEl.innerHTML = html;
    itemsEl.hidden = false;
  }

  function paint(r, p, o) {
    o = o || {};
    state.report = r;
    state.meta = o.meta || null;
    state.apiState = o.apiState || "off";
    state.text = o.unknown ? unknownText(p, o) : reportText(r);
    renderItemChips(o.items, o.itemNo || r.objNo, !!o.loading);

    var html = "";
    if (o.loading) {
      html += '<p class="an-loading" id="anLoading">' + API_WAIT_TEXT +
        " — 대법원 경매정보·국토부 실거래가를 불러오고 있습니다</p>";
    }
    /* 사건을 채운 카드에서만 안내를 따로 띄웁니다 — 미등록 카드는 본문에 같은 안내가 있습니다 */
    if (!o.loading && !o.unknown && o.meta) html += noticeHtml(o.meta, o.apiState, r);
    html += o.unknown ? unknownHtml(p, o) : cardHtml(r, o.apiState);
    resultEl.innerHTML = html;

    /* 아래 대출상담 서식(loan.js)이 대상 물건을 받아 갈 수 있게 알립니다 */
    try {
      document.dispatchEvent(new CustomEvent("zlbu:analyze", {
        detail: { report: r, unknown: !!o.unknown, loading: !!o.loading, text: state.text }
      }));
    } catch (e) {}
  }

  function itemNoFromField() {
    if (!itemNoInput) return 0;
    var v = String(itemNoInput.value || "").replace(/[^0-9]/g, "");
    var n = parseInt(v, 10);
    return n > 0 ? Math.floor(n) : 0;
  }

  function run(raw, opts) {
    opts = opts || {};
    var p = parseCaseNo(raw);
    if (!p) {
      msg("타경번호를 확인해 주세요. 예: 2025타경6271");
      return;
    }
    msg("");

    /* 물건번호: 칩에서 고른 값 > 입력칸 > 사건번호 뒤 '-2' > 기본 1번 */
    var itemNo = Number(opts.itemNo) > 0
      ? Math.floor(Number(opts.itemNo))
      : (itemNoFromField() || p.itemNo || 1);

    var court = courtSel ? courtSel.value : "";
    var hits = matchItems(p);
    var item = pickItem(hits, court);
    /* 다른 법원을 골라 조회하면 등록 확인값(그 사건의 것)을 섮지 않습니다 */
    var crossCourt = !!item && !!court && item.court !== court;

    if (crossCourt) {
      msg("선택한 법원과 사건의 법원이 다릅니다 — 이 사건은 " + item.court + "입니다.");
    } else {
      msg("");
    }

    track("analyze_run", { case_no: p.canonical, item_no: itemNo, registered: !!item });

    var key = p.canonical + "|" + (court || "") + "|" + itemNo;
    /* 법원 없이는 대법원 경매정보를 조회할 수 없습니다 — 안내를 띄우고 호출은 건너뜁니다 */
    var useApi = !!API_BASE && !API_FAILED[key] && (!!court || !!item);
    var base = item && !crossCourt ? buildReport(item) : emptyReport(p, court);

    paint(base, p, {
      unknown: !item || crossCourt,
      crossCourt: crossCourt,
      loading: useApi,
      itemNo: itemNo,
      apiState: useApi ? "loading" : (API_BASE ? "idle" : "off"),
      meta: null
    });
    if (!opts || opts.scroll !== false) scrollToResult();

    if (!useApi) return;

    fetchApi(p, court, itemNo, function (apiItem, status, meta, extra) {
      if (status === "itemNotFound") {
        var none = emptyReport(p, court);
        paint(none, p, {
          unknown: true,
          crossCourt: false,
          loading: false,
          itemNo: itemNo,
          itemNotFound: extra || null,
          items: (extra && extra.items) || [],
          apiState: "fail",
          meta: null
        });
        return;
      }
      var merged = item && !crossCourt ? buildReport(item) : emptyReport(p, court);
      if (apiItem) mergeApi(merged, apiItem);
      /* 건물명이 없는 토지 물건은 이름이 비어도 주소를 받아 왔으면 카드로 보여 줍니다 */
      var gotApi = merged.source === "api";
      paint(merged, p, {
        unknown: (!item || crossCourt) && !gotApi,
        crossCourt: crossCourt,
        loading: false,
        itemNo: itemNo,
        items: (extra && extra.items) || [],
        apiState: status === "ok" ? "ok" : "fail",
        meta: meta
      });
      track(apiItem ? "analyze_api_ok" : "analyze_api_fail", { case_no: p.canonical, item_no: itemNo });
      if (typeof opts === "object" && opts && typeof opts.onDone === "function") opts.onDone();
    });
  }

  function share() {
    var r = state.report;
    if (!r || !state.text) {
      toast("먼저 타경번호를 분석해 주세요.", false);
      return;
    }
    var title = "즐부 물건분석 " + r.caseNo;

    if (navigator.share) {
      navigator.share({ title: title, text: state.text, url: SHARE_URL }).then(function () {
        track("analyze_share", { method: "sheet", case_no: r.caseNo });
      }, function (err) {
        if (err && err.name === "AbortError") return;
        copyFallback(title);
      });
      return;
    }
    copyFallback(title);
  }

  function copyFallback(title) {
    copyText(state.text).then(function (ok) {
      if (ok) {
        toast("분석 내용이 복사되었습니다");
        track("analyze_share", { method: "copy", ok: true });
      } else {
        toast("복사가 막혔어요. 화면을 길게 눌러 복사해 주세요.", false);
        track("analyze_share", { method: "copy", ok: false });
      }
    });
  }

  function copyOnly() {
    if (!state.text) {
      toast("먼저 타경번호를 분석해 주세요.", false);
      return;
    }
    copyText(state.text).then(function (ok) {
      if (ok) {
        toast("분석 내용이 복사되었습니다");
        track("analyze_copy", { ok: true });
      } else {
        toast("복사가 막혔어요. 화면을 길게 눌러 복사해 주세요.", false);
      }
    });
  }

  /* ------------------------------------------------------------
     빠른 선택 칩
     ------------------------------------------------------------ */
  function buildChips() {
    if (!chipsEl) return;
    var items = (DATA.items || []).slice();
    chipsEl.innerHTML = "";
    items.forEach(function (it) {
      var btn = document.createElement("button");
      btn.type = "button";
      btn.className = "an-chip";
      btn.setAttribute("data-case", it.caseNo);
      btn.innerHTML = "<b>" + esc(it.name) + "</b><span>" + esc(it.caseNo) + "</span>";
      btn.addEventListener("click", function () {
        if (input) input.value = it.caseNo;
        if (itemNoInput) itemNoInput.value = "";
        if (courtSel) courtSel.value = it.court || "";
        Array.prototype.forEach.call(chipsEl.children, function (c) {
          c.classList.toggle("is-active", c === btn);
        });
        run(it.caseNo);
      });
      chipsEl.appendChild(btn);
    });
  }

  /* ------------------------------------------------------------
     이벤트
     ------------------------------------------------------------ */
  if (form) {
    form.addEventListener("submit", function (ev) {
      ev.preventDefault();
      var v = input ? input.value : "";
      if (!String(v).trim()) {
        msg("타경번호를 입력해 주세요. 예: 2025타경6271");
        if (input) input.focus();
        return;
      }
      run(v);
    });
  }

  if (courtSel) {
    courtSel.addEventListener("change", function () {
      if (input && input.value.trim()) run(input.value);
    });
  }

  if (input) {
    input.addEventListener("input", function () {
      msg("");
      /* 사건번호를 새로 쓰면 앞서 고른 물건번호는 지웁니다 — 딸린 물건번호가 남아 엉뚱한 물건을 조회하지 않도록 */
      if (itemNoInput && itemNoInput.value) itemNoInput.value = "";
      if (chipsEl) {
        Array.prototype.forEach.call(chipsEl.children, function (c) { c.classList.remove("is-active"); });
      }
    });
  }

  if (itemNoInput) {
    itemNoInput.addEventListener("keydown", function (ev) {
      if (ev.key === "Enter") {
        ev.preventDefault();
        if (input && String(input.value || "").trim()) run(input.value);
      }
    });
  }

  /* 물건 선택 칩 — 같은 사건의 다른 물건으로 바로 바꿔 봅니다 */
  if (itemsEl) {
    itemsEl.addEventListener("click", function (ev) {
      var t = ev.target;
      while (t && t !== itemsEl && !(t.getAttribute && t.getAttribute("data-obj-no"))) t = t.parentNode;
      if (!t || t === itemsEl) return;
      var n = parseInt(t.getAttribute("data-obj-no"), 10);
      if (!(n > 0)) return;
      Array.prototype.forEach.call(itemsEl.querySelectorAll("[data-obj-no]"), function (c) {
        c.classList.toggle("is-active", c === t);
      });
      if (itemNoInput) itemNoInput.value = String(n);
      var caseNo = input ? input.value : "";
      if (!String(caseNo || "").trim()) return;
      run(caseNo, { itemNo: n });
    });
  }

  if (resultEl) {
    resultEl.addEventListener("click", function (ev) {
      var t = ev.target;
      while (t && t !== resultEl) {
        if (t.id === "anShareBtn" || (t.classList && t.classList.contains("an-share"))) { share(); return; }
        if (t.id === "anCopyBtn" || (t.classList && t.classList.contains("an-copy"))) { copyOnly(); return; }
        t = t.parentNode;
      }
    });
  }

  /* 추천경매 카드·다른 탭에서 넘어올 때: [data-analyze-case] */
  document.addEventListener("click", function (ev) {
    var el = ev.target;
    while (el && el !== document && !(el.getAttribute && el.getAttribute("data-analyze-case"))) {
      el = el.parentNode;
    }
    if (!el || el === document) return;
    var caseNo = el.getAttribute("data-analyze-case");
    if (!caseNo) return;
    ev.preventDefault();
    var tabBtn = document.querySelector('.tabbar [data-tab="analyze"]') ||
      document.querySelector('[data-tab="analyze"]');
    if (tabBtn) tabBtn.click();
    if (input) input.value = caseNo;
    if (itemNoInput) itemNoInput.value = "";
    var it = matchItems(parseCaseNo(caseNo))[0];
    if (it && courtSel && it.court) courtSel.value = it.court;
    setTimeout(function () { run(caseNo); }, 60);
  }, true);

  fillCourts();
  buildChips();

  /* 앱 곳곳에서 바로 열 수 있게 */
  window.ZLBU_ANALYZE = {
    run: function (caseNo, o) { run(caseNo, o); },
    shareText: function () { return state.text; },
    getState: function () { return { apiState: state.apiState, meta: state.meta, report: state.report }; },
    apiBase: API_BASE
  };
})();
