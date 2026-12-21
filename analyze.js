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
  var SHARE_URL = "https://zlbu.kr/#analyze";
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
  /* 경매 ↔ 온비드 공매 전환 */
  var modeBtns = view ? view.querySelectorAll("[data-an-mode]") : [];
  var mainLabel = document.getElementById("anMainLabel");
  var hintEl = document.getElementById("anHint");
  var goBtn = document.getElementById("anGoBtn");
  var itemWrap = document.getElementById("anItemWrap");
  var courtWrap = document.getElementById("anCourtWrap");
  var quickTitle = document.getElementById("anQuickTitle");
  var gmEl = document.getElementById("anGm");

  var state = { report: null, text: "", apiPending: false, apiState: "off", meta: null, items: [], unknown: false, mode: "auction" };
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
      .replace(/"/g, "&quot;").replace(/'/g, "&#39;");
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

  function todayStr() {
    var n = new Date();
    return n.getFullYear() + "-" + ("0" + (n.getMonth() + 1)).slice(-2) + "-" + ("0" + n.getDate()).slice(-2);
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

    if (a.address) {
      /* API 가 다른 물건(예: 같은 사건 1번 토지 vs 5번 아파트)을 돌려주면
         즐부 등록 확인값의 건물명·동·면적이 남아 섞입니다 — 주소가 다르면 먼저 지웁니다. */
      if (a.address.lot && rep.address.lot && String(a.address.lot).trim() !== String(rep.address.lot).trim()) {
        rep.address.building = "";
        rep.address.area = "";
        rep.dong = "";
      }
      assignIf(rep.address, a.address, ["lot", "road", "building", "area"]);
    }
    if (a.rights) {
      assignIf(rep.rights, a.rights, ["base", "baseNote", "assumeNote"]);
      if (a.rights.assume) rep.rights.assume = a.rights.assume;
      /* API 의 deposit 은 '매수신청보증금(최저가의 10%)' — 임차인 보증금과 뜻이 달라
         권리 카드의 보증금을 덮어쓰지 않고 따로 표시합니다. */
      if (a.rights.deposit) rep.bidDeposit = a.rights.deposit;
    }
    if (a.appraisal) {
      /* 유찰 직후 법원이 다음 기일을 아직 공고하지 않았으면(sale.state=pending) 법원 응답의
         최저가는 지난 회차 값이다 — 추천경매에 등록된 더 최신 최저가가 있으면 그대로 둔다. */
      var pendingSale = a.sale && a.sale.state === "pending";
      if (pendingSale && rep.appraisal && rep.appraisal.minPrice && a.appraisal.minPrice && rep.appraisal.minPrice !== a.appraisal.minPrice) {
        assignIf(rep.appraisal, a.appraisal, ["value"]);
      } else {
        assignIf(rep.appraisal, a.appraisal, ["value", "minPrice", "rate"]);
      }
    }

    /* 다음 매각기일 — 유찰된 물건은 API 가 내려준 다음 기일로 바꾼다.
       아직 법원이 다음 기일을 공고하지 않았으면(a.date 없음) 기존 추천경매 날짜를 지우지 않고
       sale{state:"pending", lastDate, lastResult} 만 남겨 화면이 "미지정"으로 표시하게 한다. */
    if (a.sale && typeof a.sale === "object") rep.sale = a.sale;
    if (a.date) {
      rep.date = a.date;
      if (a.time) rep.time = a.time;
    }
    if (a.areaSource) rep.areaSource = a.areaSource;

    if (Object.prototype.toString.call(a.trades) === "[object Array]") {
      /* API 는 해당 면적(전용면적)과 같은 거래만 내려준다 — 빈 배열이면 그 면적 거래 없음으로 그대로 덮어쓴다 */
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
    /* 4~7번 실거래 종류(아파트·토지·상가…) — 화면이 라벨·상태를 그대로 씁니다 */
    if (a.market && typeof a.market === "object") rep.market = a.market;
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

    /* 법원을 모르는 사건은 court=auto — 서버가 전국 법원에서 찾는다 */
    var url = API_BASE + "/api/analyze?caseNo=" + encodeURIComponent(p.canonical) +
      "&court=" + encodeURIComponent(court || "auto") + "&itemNo=" + n;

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
      if (json && json.code === "AMBIGUOUS") { done(null, "ambiguous", null, json); return; }
      if (json && json.ok !== false && json.item) done(json.item, "ok", meta, json);
      else { API_FAILED[key] = true; done(null, "empty", meta, json); }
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
        return '<div class="an-notice is-warn"><b>실거래·경매 응답을 받지 못했습니다</b>' +
          "<p>등록된 확인값으로 먼저 보여 드렸습니다. 아래 버튼을 누르면 국토부 실거래를 다시 부릅니다.</p>" +
          '<button class="an-retry" type="button" id="anRetryBtn">실거래 다시 조회</button>' +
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
    /* 전국 자동 조회로 이미 찾은 결과가 있으면 이 안내를 띄우지 않습니다 */
    if (!court && !(r && (r.source === "api" || String(r.court || "").trim()))) {
      return '<div class="an-notice"><b>법원을 고르면 자동 조회됩니다</b>' +
        "<p>사건번호만으로는 관할 법원을 특정할 수 없어 대법원 경매정보를 조회하지 않았습니다. 위 법원 선택에서 관할 법원을 고르면 실거래·주변시세까지 채워집니다.</p>" +
        noticeLinks(meta) + "</div>";
    }

    var scope = String(meta.tradeScope || "");
    if (scope.indexOf("찾지 못함") !== -1 && !(r && r.trades && r.trades.length)) {
      return '<div class="an-notice"><b>같은 단지 실거래를 찾지 못했습니다</b>' +
        "<p>" + esc(scope) + " — 국토부 " + esc(r ? marketLabel(r) : "아파트 매매") +
        " 실거래에 이 물건이 없거나(유형·단지명·지번이 달라 이어 붙지 못함) 최근 12개월 계약이 없습니다. 아실에서 단지명으로 직접 확인해 보세요.</p>" +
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

  function pendingHtml(text, variant) {
    return '<span class="an-pending' + (variant ? " is-" + variant : "") + '">' + text + "</span>";
  }

  /* 4~7번 행의 지금 상태 — 미연결 안내 대신 실제 상태를 구분해 씁니다.
     live: 국토부 실거래 응답을 받아 그린 카드 / loading: 조회 중 / fail: 응답 실패
     off: 서버 주소 없음 / empty: 응답은 왔는데 병합할 값이 없음 / registered: 즐부 등록 확인값 */
  function marketPhase(r) {
    if (r && r.source === "api") return "live";
    if (state.apiState === "loading") return "loading";
    if (state.apiState === "fail") return "fail";
    if (state.apiState === "ok") return "empty";
    if (state.apiState === "off") return "off";
    return "registered";
  }

  /* API가 알려 준 실거래 종류(아파트·토지·상가…) — 없으면 예전과 같이 아파트 */
  function marketLabel(r) {
    return (r && r.market && r.market.label) || "아파트 매매";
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
  /* "47.33㎡ (103동 실거래 기준)" 같은 문장에서 앞의 숫자만 꺼냅니다(동·호 숫자를 면적으로 읽지 않게) */
  function firstNumber(v) {
    var m = String(v == null ? "" : v).match(/[0-9]+(?:\.[0-9]+)?/);
    return m ? parseFloat(m[0]) : 0;
  }
  /* 실거래 목록 — API 는 이미 해당 면적(전용면적)과 같은 계약만 내려준다. 등록 확인값(소스 없음)만 물건 면적으로 걸러 낸다. */
  function pickTrades(r) {
    var list = r.trades || [];
    if (r.source === "api") return list;
    if (!r.address.area) return list;
    var want = firstNumber(r.address.area);
    if (!want) return list;
    var same = list.filter(function (t) {
      var a = firstNumber(t.area);
      return a && Math.abs(a - want) <= Math.max(0.5, want * 0.005);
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

    rows.push.apply(rows, marketRows(r));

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

  /* 면적 표기 — "59.40㎡ (대법원 물건상세)" → "59.40㎡"만 꺼낸다 */
  function areaNumberText(r) {
    var s = String((r && r.address && r.address.area) || "");
    var m = s.match(/[0-9]+(?:\.[0-9]+)?\s*㎡/);
    return m ? m[0].replace(/\s+/g, "") : "";
  }

  /* 4~7번(실거래·거래량·주변 시세) — 경매·공매 카드가 같은 문장을 씁니다.
     미연결 안내 문구는 쓰지 않습니다 — 지금 실제 상태(조회 중·실거래·0건·실패)를
     그대로 보여 주고, 값이 없으면 왜 없는지(같은 단지 계약 없음 / 유형 비교 거래 없음)를 적습니다. */
  function marketRows(r, caution) {
    var rows = [];
    /* 아파트 매매 실거래는 아파트만 집계합니다 — 지식산업센터·상가는 제외 */
    var aptOnly = r.source === "api" && String(r.address.area || "").indexOf("㎡") === -1;
    var caut = caution ? "<br>" + esc(caution) : "";
    var phase = marketPhase(r);
    var mkt = marketLabel(r);
    var mktUnit = (r.market && r.market.unit) || "단지";
    var mktNote = (r.market && r.market.note) || "같은 " + mktUnit + " 최근 계약(면적 함께 표시)";
    var fallbackNote = r.market && r.market.fallbackNote ? esc(r.market.fallbackNote) : "";
    /* 이 물건 유형 실거래를 아예 못 부른 경우(공공데이터포털 활용신청 전) — 0건으로 단정하지 않고 이유와 신청 링크를 적습니다 */
    var typeOff = !!(r.market && r.market.typeUnavailable);
    var applyLink = r.market && r.market.needApply
      ? '<a class="an-apply" href="' + esc(r.market.needApply.url) + '" target="_blank" rel="noopener">' + esc(r.market.needApply.label) + ' 활용신청</a>'
      : "";

    /* 국토부 최근 실거래가 — 해당 면적(전용면적)과 같은 계약만 */
    var tradeList = pickTrades(r);
    var areaTxt = areaNumberText(r);
    var tradeValue;
    var tradeSub = "";
    if (tradeList.length) {
      tradeValue = tradeList.slice(0, 2).map(function (t) {
        return '<span class="an-trade"><b>' + esc(won(t.price)) + "</b>" +
          '<span class="an-dim">' + esc(tradeDateLabel(t.date)) +
          (t.area ? " · " + esc(t.area) : "") +
          (t.memo ? " · " + esc(t.memo) : "") + "</span></span>";
      }).join("");
      tradeSub = phase === "live"
        ? "국토부 " + esc(mkt) + " 실거래 공개분 · " + esc(mktNote) + (areaTxt ? "(" + esc(areaTxt) + ")" : "") + fallbackNote + caut
        : "즐부 등록 확인값 · [분석하기]를 누르면 국토부 실거래 최신 계약으로 바뀝니다";
    } else if (typeOff) {
      tradeValue = pendingHtml(esc(mkt) + " 실거래 조회 전", "off");
      tradeSub = "국토부 " + esc(mkt) + " 실거래는 공공데이터포털 활용신청(자동승인) 후 채워집니다" +
        (applyLink ? " — " + applyLink : "") +
        "<br>지금은 아래 6·7번 주변 시세를 아파트 매매 실거래로 계산해 두었습니다 — " +
        (r.market && r.market.lookup ? esc(r.market.lookup) : "아실에서 확인");
    } else if (phase === "live") {
      if (areaTxt) {
        tradeValue = pendingHtml("해당 면적 최근 실거래 없음", "zero");
        tradeSub = "국토부 " + esc(mkt) + " 실거래에 이 " + esc(mktUnit) + "의 " + esc(areaTxt) + "와 같은 면적 계약이 최근 12개월 없습니다 — 다른 면적 거래는 섞지 않습니다" +
          fallbackNote + caut + " — " + (r.market && r.market.lookup ? esc(r.market.lookup) : "아실에서 단지명으로 확인");
      } else {
        tradeValue = pendingHtml("최근 12개월 계약 0건", "zero");
        tradeSub = "국토부 " + esc(mkt) + " 실거래에 이 " + esc(mktUnit) + "의 최근 12개월 계약이 없습니다" +
          fallbackNote + " — " + (r.market && r.market.lookup ? esc(r.market.lookup) : "아실에서 단지명으로 확인");
      }
    } else if (phase === "loading") {
      tradeValue = pendingHtml("실거래 조회 중…", "loading");
      tradeSub = "국토부 " + esc(mkt) + " 실거래를 불러오고 있습니다 — 보통 5~10초 걸립니다";
    } else if (phase === "fail") {
      tradeValue = pendingHtml("실거래 조회 실패", "fail");
      tradeSub = "국토부 실거래 응답을 받지 못했습니다 · 아래 [실거래 다시 조회]를 누르면 다시 부릅니다";
    } else if (phase === "off") {
      tradeValue = pendingHtml("실거래 조회 불가", "off");
      tradeSub = "이 화면에는 실거래 서버 주소가 설정되어 있지 않습니다";
    } else {
      tradeValue = pendingHtml("실거래 확인값 없음", "zero");
      tradeSub = "즐부 등록 확인값이 없는 사건입니다 · [분석하기]를 누르면 국토부 실거래를 조회합니다";
    }
    rows.push(rowHtml(4, "국토부 최근 실거래가", tradeValue, tradeSub));

    /* 1년 거래량 */
    var vol = r.volume || { series: [], total: 0, months: 0, avg: 0 };
    var volValue;
    var volSub;
    if (vol.months) {
      volValue = '<span class="an-pair"><b>' + vol.total + "건</b>" +
        '<span class="an-dim">2026.' + vol.from + "~" + vol.to + (vol.to === 12 ? " (12월 진행 중)" : "") + "</span></span>" +
        barsHtml(vol);
      volSub = "확인된 " + vol.months + "개월 · 월평균 " + vol.avg.toFixed(1) + "건";
    } else if (vol.total || vol.range12m) {
      volValue = "<b>" + vol.total + "건</b>" +
        (vol.avg ? '<span class="an-dim"> · 월평균 ' + vol.avg.toFixed(1) + "건</span>" : "") +
        '<span class="an-dim"> · 최근 12개월</span>';
      volSub = "국토부 " + esc(mkt) + " 실거래 · 같은 " + esc(mktUnit) + " · 같은 면적 기준 최근 12개월 매매 건수" +
        (fallbackNote ? "<br>" + fallbackNote : "") + caut;
      if (vol.api && !vol.total && aptOnly) volSub += " (아파트 매매 실거래만 집계 · 지식산업센터·상가는 대상 아님)";
    } else if (typeOff) {
      volValue = pendingHtml(esc(mkt) + " 거래량 조회 전", "off");
      volSub = "국토부 " + esc(mkt) + " 실거래 활용신청 후 최근 12개월 매매 건수가 채워집니다" +
        (applyLink ? " — " + applyLink : "");
    } else if (phase === "live") {
      volValue = pendingHtml(areaTxt ? "해당 면적 최근 1년 거래 0건" : "최근 1년 거래 0건", "zero");
      volSub = "국토부 " + esc(mkt) + " 실거래에 이 " + esc(mktUnit) + "의 " + (areaTxt ? esc(areaTxt) + " 같은 면적 " : "") + "최근 12개월 매매가 없습니다" + fallbackNote;
    } else if (phase === "loading") {
      volValue = pendingHtml("거래량 조회 중…", "loading");
      volSub = "국토부 실거래에서 최근 12개월 매매 건수를 세는 중입니다";
    } else if (phase === "fail") {
      volValue = pendingHtml("거래량 조회 실패", "fail");
      volSub = "국토부 실거래 응답을 받지 못했습니다 · 아래 [실거래 다시 조회]로 재시도";
    } else if (phase === "off") {
      volValue = pendingHtml("거래량 조회 불가", "off");
      volSub = "이 화면에는 실거래 서버 주소가 설정되어 있지 않습니다";
    } else {
      volValue = pendingHtml("거래량 확인값 없음", "zero");
      volSub = "즐부 등록 확인값이 없는 사건입니다 · [분석하기]로 국토부 실거래를 조회하세요";
    }
    rows.push(rowHtml(5, "최근 1년 거래량", volValue, volSub));

    /* 주변 50km 유사 매물 평균 */
    var nb = r.nearby || { avg: "", count: 0, scope: "" };
    var nbValue;
    var nbSub;
    if (nb.avg) {
      nbValue = '<b class="an-min">' + esc(won(nb.avg)) + "</b>" +
        (nb.count ? '<span class="an-dim"> · 표본 ' + Number(nb.count).toLocaleString() + "건</span>" : "");
      nbSub = (phase === "live" && nb.scope ? esc(nb.scope) : "비교 범위 " + esc(nb.scope || "같은 시·도")) +
        (fallbackNote ? "<br>" + fallbackNote : "") + caut;
    } else if (phase === "live") {
      nbValue = pendingHtml("비교 거래 0건", "zero");
      nbSub = "비교 범위 " + esc(nb.scope || "같은 시·도") + " · 최근 6개월 유사 면적 거래가 없습니다" + fallbackNote;
    } else if (phase === "loading") {
      nbValue = pendingHtml("주변 시세 조회 중…", "loading");
      nbSub = "비교 범위 " + esc(nb.scope || "같은 시·도") + " · 반경 50km 상한 · 유사 면적(±10%)";
    } else if (phase === "fail") {
      nbValue = pendingHtml("주변 시세 조회 실패", "fail");
      nbSub = "국토부 실거래 응답을 받지 못했습니다 · 아래 [실거래 다시 조회]로 재시도하거나 아실·호갱노노에서 확인하세요";
    } else if (phase === "off") {
      nbValue = pendingHtml("주변 시세 조회 불가", "off");
      nbSub = "이 화면에는 실거래 서버 주소가 설정되어 있지 않습니다";
    } else {
      nbValue = pendingHtml("주변 시세 확인값 없음", "zero");
      nbSub = "비교 범위 " + esc(nb.scope || "같은 시·도") + " · [분석하기]를 누르면 주변 시세를 계산합니다";
    }
    rows.push(rowHtml(6, "주변 50km 비슷한 매물 평균가", nbValue, nbSub));

    /* 주변 거래량 6개월 평균 */
    var nv = r.nearbyVolume || { avg: 0, months: 6 };
    var nvValue;
    var nvSub;
    if (nv.avg) {
      nvValue = '<b class="an-min">월 ' + esc(nv.avg) + "건</b>" +
        '<span class="an-dim"> · 최근 ' + nv.months + "개월 평균</span>";
      nvSub = phase === "live"
        ? "국토부 " + esc((r.market && r.market.nearbyLabel) || mkt) + " 실거래 · 반경 50km 주변 시군구" + (nv.total ? " · 표본 " + Number(nv.total).toLocaleString() + "건" : "")
        : "비교 범위 " + esc(nb.scope || "같은 시·도") + " · 최근 6개월 월평균";
    } else if (phase === "live") {
      nvValue = pendingHtml("주변 거래 0건", "zero");
      nvSub = "반경 50km 주변 시군구에 최근 6개월 유사 거래가 없습니다" + fallbackNote;
    } else if (phase === "loading") {
      nvValue = pendingHtml("거래량 조회 중…", "loading");
      nvSub = "비교 범위 " + esc(nb.scope || "같은 시·도") + " · 최근 6개월 월평균";
    } else if (phase === "fail") {
      nvValue = pendingHtml("거래량 조회 실패", "fail");
      nvSub = "국토부 실거래 응답을 받지 못했습니다 · 아래 [실거래 다시 조회]로 재시도";
    } else if (phase === "off") {
      nvValue = pendingHtml("거래량 조회 불가", "off");
      nvSub = "이 화면에는 실거래 서버 주소가 설정되어 있지 않습니다";
    } else {
      nvValue = pendingHtml("거래량 확인값 없음", "zero");
      nvSub = "비교 범위 " + esc(nb.scope || "같은 시·도") + " · [분석하기]를 누르면 주변 거래량을 계산합니다";
    }
    rows.push(rowHtml(7, "주변 거래량 6개월 평균", nvValue, nvSub));

    return rows;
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
      return '<span class="an-src">대법원·국토부 실거래 조회 중</span>';
    }
    if (apiState === "fail") {
      return '<span class="an-src">실거래 조회 실패 · 등록 확인값 표시</span>';
    }
    if (r.source === "api") {
      return '<span class="an-src is-live">대법원 경매정보 + 국토부 ' + esc(marketLabel(r)) + ' 실거래' +
        (r.updatedAt ? " · " + esc(r.updatedAt) + " 기준" : "") + "</span>";
    }
    if (apiState === "ok") {
      return '<span class="an-src">법원 자료 없음 · 등록 확인값 표시</span>';
    }
    if (API_BASE) {
      return '<span class="an-src">등록 확인값 · 실거래는 [분석하기]로 조회</span>';
    }
    return '<span class="an-src">즐부 등록 확인값</span>';
  }

  function cardHtml(r, apiState) {
    var meta = [];
    if (r.court) meta.push(esc(r.court));
    if (r.itemCount > 1) meta.push("<b>물건 " + esc(r.objNo || 1) + "/" + r.itemCount + "</b>");
    if (r.date && r.date >= todayStr()) meta.push("매각기일 " + esc(dayLabel(r.date)) + " " + esc(r.time || "") + " (" + esc(dday(r.date)) + ")");
    else if (r.sale && (r.sale.lastDate || r.sale.state === "pending" || r.sale.failedCount > 0)) {
      meta.push("다음 매각기일 미지정" + (r.sale.lastDate ? " · 최근 기일 " + esc(dayLabel(r.sale.lastDate)) + " " + esc(r.sale.lastResult || "유찰") : ""));
    } else if (r.date) {
      meta.push("매각기일 " + esc(dayLabel(r.date)) + " " + esc(r.time || "") + " (" + esc(dday(r.date)) + ")");
    }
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
      '<div class="an-savebar">' +
        '<button class="an-save" type="button" id="anSaveBtn">📌 내 물건함에 담기</button>' +
        '<span class="an-savebar__hint">메모·입찰가와 함께<br>내 계정/기기에 저장</span>' +
      "</div>" +
      '<div class="an-sheetrow">' +
        '<button class="an-tosheet" type="button" id="anSheetBtn" title="분석한 타경번호·물건번호·감정가·최저가·상태를 검산도표 회차 칸에 넣습니다">🧾 검산도표에 넣기 (내 기록에 자동 입력)</button>' +
      "</div>" +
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
    if (r.date && r.date >= todayStr()) L.push("매각기일 " + dayLabel(r.date) + " " + (r.time || "") + " (" + dday(r.date) + ")" + (r.status ? " · " + r.status : ""));
    else if (r.sale && (r.sale.lastDate || r.sale.state === "pending" || r.sale.failedCount > 0)) {
      L.push("다음 매각기일 미지정" + (r.sale.lastDate ? " · 최근 기일 " + dayLabel(r.sale.lastDate) + " " + (r.sale.lastResult || "유찰") : "") + (r.status ? " · " + r.status : ""));
    } else if (r.date) {
      L.push("매각기일 " + dayLabel(r.date) + " " + (r.time || "") + " (" + dday(r.date) + ")" + (r.status ? " · " + r.status : ""));
    }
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
      var areaNote = areaNumberText(r);
      L.push(" · " + (r.source === "api"
        ? areaNote
          ? "국토부 " + marketLabel(r) + " 실거래에 같은 " + ((r.market && r.market.unit) || "단지") + "의 " + areaNote + "와 같은 면적 계약이 최근 12개월 없음 — 다른 면적 거래는 섞지 않습니다"
          : "국토부 " + marketLabel(r) + " 실거래에 같은 " + ((r.market && r.market.unit) || "단지") + " 계약 0건"
        : "실거래 확인값 없음 — 물건분석에서 [분석하기]로 조회"));
    }

    L.push("5. 최근 1년 거래량");
    if (r.volume.months) {
      var monthly = r.volume.series.map(function (s) { return s.month + "월 " + s.count; }).join(" · ");
      L.push(" · 확인 " + r.volume.total + "건 (2026." + r.volume.from + "~" + r.volume.to + ", 월평균 " + r.volume.avg.toFixed(1) + "건)");
      L.push(" · " + monthly);
    } else if (r.volume.total || r.volume.range12m) {
      L.push(" · " + r.volume.total + "건 (최근 12개월" + (r.volume.avg ? ", 월평균 " + r.volume.avg.toFixed(1) + "건" : "") + ")");
    } else {
      L.push(" · " + (r.source === "api"
        ? (r.volume.api && r.volume.range12m ? "같은 " + ((r.market && r.market.unit) || "단지") + " 최근 12개월 0건" : "최근 12개월 거래 0건")
        : "거래량 확인값 없음 — 물건분석에서 [분석하기]로 조회"));
    }

    L.push("6. 주변 50km 비슷한 매물 평균가");
    L.push(" · " + (r.nearby.avg
      ? won(r.nearby.avg) + (r.nearby.count ? " (표본 " + Number(r.nearby.count).toLocaleString() + "건)" : "")
      : (r.source === "api" ? "비교 거래 0건" : "확인값 없음")));
    L.push(" · 비교 범위 " + (r.nearby.scope || "같은 시·도"));

    L.push("7. 주변 거래량 6개월 평균");
    L.push(" · " + (r.nearbyVolume.avg ? "월 " + r.nearbyVolume.avg + "건" : (r.source === "api" ? "주변 거래 0건" : "확인값 없음")) +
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
    state.unknown = !!o.unknown;
    state.apiState = o.apiState || "off";
    var kind = (r && r.kind) || "";
    state.text = o.text != null
      ? o.text
      : (o.unknown ? unknownText(p, o) : (kind === "gongmae" ? gongmaeText(r) : reportText(r)));
    renderItemChips(o.items, o.itemNo || r.objNo, !!o.loading);

    var html = "";
    if (o.loading) {
      html += '<p class="an-loading" id="anLoading">' + API_WAIT_TEXT +
        " — 대법원 경매정보·국토부 실거래가를 불러오고 있습니다</p>";
    }
    /* 사건을 채운 카드에서만 안내를 따로 띄웁니다 — 미등록 카드는 본문에 같은 안내가 있습니다 */
    /* 응답 실패는 meta 가 없어도 안내(다시 조회 버튼)를 띄웁니다 */
    if (!o.loading && !o.unknown && (o.meta || o.apiState === "fail")) {
      html += kind === "gongmae" ? gongmaeNotice(o.meta) : noticeHtml(o.meta, o.apiState, r);
    }
    html += o.unknown ? unknownHtml(p, o) : (kind === "gongmae" ? gongmaeCardHtml(r, o.apiState) : cardHtml(r, o.apiState));
    resultEl.innerHTML = html;
    syncSaveBtn();

    /* 아래 대출상담 서식(loan.js)이 대상 물건을 받아 갈 수 있게 알립니다 */
    try {
      document.dispatchEvent(new CustomEvent("zlbu:analyze", {
        detail: { report: r, unknown: !!o.unknown, loading: !!o.loading, text: state.text }
      }));
    } catch (e) {}

    /* 다음 단계 ‘선생님께 이 물건 질문하기’ 칸도 같은 물건으로 채웁니다 */
    if (!o.loading && !o.unknown && r) askSync(r);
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
    /* [실거래 다시 조회] 버튼이 같은 사건·물건을 그대로 다시 부를 수 있게 기억합니다 */
    state.lastRun = { raw: raw, itemNo: itemNo, key: key };
    /* 법원 없이도 대법원 경매정보를 찾을 수 있다 — 서버가 전국 법원을 훑는다(court=auto) */
    var useApi = !!API_BASE && !API_FAILED[key];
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
      /* 같은 사건번호가 여러 법원 — 첫 법원으로 바로 조회하고 다른 곳은 안내만 */
      if (status === "ambiguous") {
        var ms = (extra && extra.matches) || [];
        if (ms.length) {
          var others = ms.slice(1).map(function (m) { return m.court; });
          msg("같은 사건번호가 법원 " + ms.length + "곳에 있습니다 — " + ms[0].court + "에서 조회합니다" +
            (others.length ? " (다른 곳: " + others.join(", ") + ")" : ""));
          fetchApi(p, ms[0].court, itemNo, handleApiResult);
          return;
        }
      }
      handleApiResult(apiItem, status, meta, extra);
    });

    function handleApiResult(apiItem, status, meta, extra) {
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
    }
  }

  /* 실거래 다시 조회 — 실패 기억(API_FAILED)을 지우고 같은 사건·물건을 다시 부릅니다 */
  function retryMarket() {
    var last = state.lastRun;
    if (!last || !String(last.raw || "").trim()) {
      toast("먼저 타경번호로 분석해 주세요.", false);
      return;
    }
    API_FAILED = {};
    run(last.raw, { itemNo: last.itemNo, scroll: false });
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
     관심물건 저장 · 메모 (가입 없이 이 기기의 localStorage)
     · 키 = 사건번호|법원|물건번호 — 다물건 사건은 물건마다 따로
     · 저장값 = 분석 카드 값 + 메모·예상 입찰가 + 저장 시각
     ------------------------------------------------------------ */
  var SAVED_KEY = "zlbu_saved_properties_v1";
  var savedEl = document.getElementById("anSaved");
  var savedBodyEl = document.getElementById("anSavedBody");
  var savedListEl = document.getElementById("anSavedList");
  var savedCountEl = document.getElementById("anSavedCount");
  var savedToggleEl = document.getElementById("anSavedToggle");
  var savedItems = savedRead();
  var savedOpen = true;

  function savedRead() {
    try {
      var raw = localStorage.getItem(SAVED_KEY);
      if (!raw) return [];
      var o = JSON.parse(raw);
      var list = Object.prototype.toString.call(o) === "[object Array]" ? o : (o && o.items) || [];
      if (Object.prototype.toString.call(list) !== "[object Array]") return [];
      return list.filter(function (x) { return x && x.caseNo; });
    } catch (e) {
      return [];
    }
  }

  function savedWrite(list) {
    try {
      localStorage.setItem(SAVED_KEY, JSON.stringify({ v: 1, items: list }));
      return true;
    } catch (e) {
      toast("이 브라우저에 저장하지 못했습니다. 저장 공간을 확인해 주세요.", false);
      return false;
    }
  }

  function savedObjNo(v) {
    var n = parseInt(v, 10);
    return n > 0 ? Math.floor(n) : 1;
  }

  function savedKeyOf(caseNo, court, objNo) {
    return [String(caseNo || ""), String(court || ""), savedObjNo(objNo)].join("|");
  }

  function savedKeyFor(r) {
    return savedKeyOf(r.caseNo, r.court, r.objNo);
  }

  function savedByKey(k) {
    for (var i = 0; i < savedItems.length; i++) {
      if (savedItems[i].key === k) return savedItems[i];
    }
    return null;
  }

  function currentSaved() {
    var r = state.report;
    if (!r || !r.caseNo) return null;
    return savedByKey(savedKeyFor(r));
  }

  /* 숫자로만 온 값은 '4억 4,400만원'처럼 읽기 좋게 */
  function koreanMoney(n) {
    var eok = Math.floor(n / 100000000);
    var man = Math.round((n % 100000000) / 10000);
    var out = "";
    if (eok) out += eok.toLocaleString() + "억";
    if (man) out += (out ? " " : "") + man.toLocaleString() + "만";
    return (out || "0") + "원";
  }

  function priceLabel(v) {
    if (v == null || v === "") return "";
    var s = String(v).trim();
    var digits = s.replace(/[,\s]/g, "");
    if (!/^\d+$/.test(digits)) return s; /* '2억 7,790만' 같은 표기는 그대로 */
    var n = Number(digits);
    return n ? koreanMoney(n) : s;
  }

  function savedSummaryLine(r) {
    var bits = [];
    if (r.appraisal.value) bits.push("감정가 " + priceLabel(r.appraisal.value));
    if (r.appraisal.minPrice) {
      bits.push("최저가 " + priceLabel(r.appraisal.minPrice) +
        (r.appraisal.rate ? "(" + r.appraisal.rate + ")" : ""));
    }
    var t = pickTrades(r)[0];
    if (t) bits.push("최근 실거래 " + priceLabel(t.price) + " " + tradeDateLabel(t.date).replace(" 계약", ""));
    if (r.nearby && r.nearby.avg) bits.push("주변 평균 " + priceLabel(r.nearby.avg));
    if (r.rights && r.rights.deposit && r.rights.deposit !== "없음" && r.rights.deposit !== "확인 필요") {
      bits.push("임차 보증금 " + r.rights.deposit);
    }
    return bits.join(" · ");
  }

  /* 분석 카드 하나를 저장 항목으로 */
  function savedEntryFrom(r) {
    var building = r.address.building || "";
    if (building && r.address.lot && r.address.lot.indexOf(building) !== -1) building = "";
    var area = r.address.area && String(r.address.area).indexOf("㎡") !== -1 ? r.address.area : "";
    var now = new Date().toISOString();
    return {
      key: savedKeyFor(r),
      kind: r.kind || "",
      pbctCdtnNo: (r.gongmae && r.gongmae.pbctCdtnNo) || "",
      caseNo: r.caseNo || "",
      court: r.court || "",
      objNo: savedObjNo(r.objNo),
      itemCount: r.itemCount || 0,
      name: r.name || "",
      dong: r.dong || "",
      status: r.status || "",
      date: r.date || "",
      time: r.time || "",
      households: r.households || 0,
      lot: r.address.lot || "",
      road: r.address.road || "",
      building: building,
      area: area,
      appraisal: r.appraisal.value || "",
      minPrice: r.appraisal.minPrice || "",
      rate: r.appraisal.rate || "",
      bidDeposit: r.bidDeposit || "",
      deposit: r.rights && r.rights.deposit && r.rights.deposit !== "없음" && r.rights.deposit !== "확인 필요" ? r.rights.deposit : "",
      trades: pickTrades(r).slice(0, 3).map(function (t) {
        return priceLabel(t.price) + " (" + tradeDateLabel(t.date) + (t.area ? " · " + t.area : "") + ")";
      }),
      summary: savedSummaryLine(r),
      memo: "",
      targetBid: "",
      savedAt: now,
      updatedAt: now
    };
  }

  function savedWhen(iso) {
    var d = new Date(iso);
    if (isNaN(d.getTime())) return "";
    var p = function (n) { return ("0" + n).slice(-2); };
    return p(d.getMonth() + 1) + "." + p(d.getDate()) + " " + p(d.getHours()) + ":" + p(d.getMinutes());
  }

  function savedObjLabel(e) {
    var n = savedObjNo(e.objNo);
    if (Number(e.itemCount) > 1) return "물건 " + n + "/" + e.itemCount;
    return n > 1 ? "물건 " + n : "";
  }

  function savedItemHtml(e) {
    var obj = savedObjLabel(e);
    var meta = [];
    if (e.court) meta.push(esc(e.court));
    if (e.date) meta.push("매각기일 " + esc(dayLabel(e.date)) + (e.time ? " " + esc(e.time) : "") + " (" + esc(dday(e.date)) + ")");
    if (e.status) meta.push(esc(e.status));
    var addr = [e.lot, e.building].filter(function (s) { return s; }).join(" ");
    if (!addr) addr = e.name || "";
    var sum = e.summary || (e.trades && e.trades.length ? "최근 실거래 " + e.trades[0] : "");

    return '<article class="an-saved__item" data-saved-key="' + esc(e.key) + '">' +
      '<div class="an-saved__top">' +
        '<span class="an-case">' + esc(e.caseNo) + "</span>" +
        (obj ? '<span class="an-saved__obj">' + esc(obj) + "</span>" : "") +
        '<span class="an-saved__when">' + esc(savedWhen(e.savedAt)) + " 저장</span>" +
      "</div>" +
      '<h3 class="an-saved__name">' + esc(e.name || "물건명 확인 필요") +
        (e.dong ? ' <span class="an-dong">' + esc(e.dong) + "</span>" : "") + "</h3>" +
      (meta.length ? '<p class="an-saved__line">' + meta.join(" · ") + "</p>" : "") +
      (addr ? '<p class="an-saved__line">' + esc(addr) + (e.area ? " · " + esc(e.area) : "") + "</p>" : "") +
      (sum ? '<p class="an-saved__line an-saved__line--sum"><b>' + esc(sum) + "</b></p>" : "") +
      '<textarea class="an-saved__memo" data-field="memo" rows="2" maxlength="500" ' +
        'placeholder="현장 임장 메모 · 권리 특이사항 · 명도 일정">' + esc(e.memo || "") + "</textarea>" +
      '<input class="an-saved__bid" type="text" data-field="targetBid" maxlength="40" autocomplete="off" ' +
        'placeholder="예상 입찰가 (선택) — 예: 2억 3,000만" value="' + esc(e.targetBid || "") + '">' +
      '<div class="an-saved__acts">' +
        '<button type="button" class="an-saved__act" data-act="open">다시 불러오기</button>' +
        '<button type="button" class="an-saved__act" data-act="copy">복사</button>' +
        '<button type="button" class="an-saved__act" data-act="del">삭제</button>' +
        '<span class="an-saved__state" data-saved-state>저장됨</span>' +
      "</div>" +
    "</article>";
  }

  function renderSaved() {
    if (!savedCountEl || !savedListEl) return;
    savedCountEl.textContent = savedItems.length;
    if (!savedItems.length) {
      savedListEl.innerHTML = '<p class="an-saved__empty">아직 저장한 물건이 없습니다.<br>' +
        "분석 결과 카드의 [📌 관심물건 저장]을 누르면 여기에 쌓이고, 메모는 바로 적어 두면 자동 저장됩니다.</p>";
      return;
    }
    savedListEl.innerHTML = savedItems.map(savedItemHtml).join("");
  }

  function setSavedOpen(on) {
    savedOpen = !!on;
    if (savedBodyEl) savedBodyEl.hidden = !savedOpen;
    if (savedToggleEl) {
      savedToggleEl.setAttribute("aria-expanded", savedOpen ? "true" : "false");
      savedToggleEl.classList.toggle("is-open", savedOpen);
    }
  }

  function syncSaveBtn() {
    var btn = document.getElementById("anSaveBtn");
    if (!btn) return;
    var e = currentSaved();
    btn.classList.toggle("is-on", !!e);
    btn.textContent = e ? "📌 담김 · 메모 보기" : "📌 내 물건함에 담기";
    btn.title = e ? "저장한 카드로 이동해 메모를 고칩니다" : "메모·입찰가와 함께 이 기기에 저장";
  }

  function savedNodeOf(k) {
    if (!savedListEl) return null;
    var node = null;
    Array.prototype.forEach.call(savedListEl.children, function (c) {
      if (c.getAttribute && c.getAttribute("data-saved-key") === k) node = c;
    });
    return node;
  }

  function focusSaved(k) {
    var node = savedNodeOf(k);
    if (!node) return;
    try { node.scrollIntoView({ behavior: "smooth", block: "center" }); } catch (e) { node.scrollIntoView(); }
    var ta = node.querySelector("textarea");
    if (ta) setTimeout(function () { try { ta.focus({ preventScroll: true }); } catch (e) {} }, 340);
  }

  function saveCurrent() {
    var r = state.report;
    if (!r || !r.caseNo) {
      toast("먼저 타경번호를 분석해 주세요.", false);
      return;
    }
    var key = savedKeyFor(r);
    var already = savedByKey(key);
    if (already) {
      setSavedOpen(true);
      focusSaved(key);
      toast("이미 저장한 물건입니다 — 메모를 고쳐 주세요", true);
      return;
    }
    var entry = savedEntryFrom(r);
    savedItems.unshift(entry);
    if (!savedWrite(savedItems)) {
      savedItems = savedItems.filter(function (x) { return x.key !== key; });
      return;
    }
    renderSaved();
    syncSaveBtn();
    setSavedOpen(true);
    track("analyze_save", { case_no: entry.caseNo, item_no: entry.objNo });
    toast("관심물건에 저장했습니다 — 메모를 적어 두세요", true);
    focusSaved(key);
  }

  function savedText(e) {
    var L = [];
    var obj = savedObjLabel(e);
    L.push("[즐부 관심물건] " + e.caseNo + (obj ? " " + obj : "") + (e.court ? " · " + e.court : ""));
    if (e.name) L.push(e.name + (e.dong ? " " + e.dong : ""));
    var addr = [e.lot, e.building].filter(function (s) { return s; }).join(" ");
    if (addr) L.push(" · " + addr + (e.area ? " (" + e.area + ")" : ""));
    if (e.date) L.push(" · 매각기일 " + dayLabel(e.date) + (e.time ? " " + e.time : "") + " (" + dday(e.date) + ")" + (e.status ? " · " + e.status : ""));
    if (e.summary) L.push(" · " + e.summary);
    if (e.bidDeposit) L.push(" · 매수신청보증금 " + e.bidDeposit + "원");
    if (e.memo) L.push("메모 · " + e.memo);
    if (e.targetBid) L.push("예상 입찰가 · " + e.targetBid);
    L.push("저장 " + savedWhen(e.savedAt) + " · 즐부 허브 물건분석 " + SHARE_URL);
    return L.join("\n");
  }

  function openSaved(e) {
    /* 공매 물건은 온비드 상세로 다시 엽니다 */
    if (e.kind === "gongmae") {
      setMode("gongmae");
      if (input) input.value = e.caseNo;
      gmOpen({ cltrMngNo: e.caseNo, pbctCdtnNo: e.pbctCdtnNo || "" });
      return;
    }
    if (state.mode !== "auction") setMode("auction");
    if (input) input.value = e.caseNo;
    if (itemNoInput) itemNoInput.value = savedObjNo(e.objNo) > 1 ? String(savedObjNo(e.objNo)) : "";
    if (courtSel && e.court) {
      var found = false;
      Array.prototype.forEach.call(courtSel.options, function (o) { if (o.value === e.court) found = true; });
      if (!found) {
        var opt = document.createElement("option");
        opt.value = e.court;
        opt.textContent = e.court;
        courtSel.appendChild(opt);
      }
      courtSel.value = e.court;
    }
    if (chipsEl) {
      Array.prototype.forEach.call(chipsEl.children, function (c) { c.classList.remove("is-active"); });
    }
    run(e.caseNo, { itemNo: savedObjNo(e.objNo) });
  }

  function copySaved(e) {
    copyText(savedText(e)).then(function (ok) {
      toast(ok ? "물건 요약과 메모를 복사했습니다" : "복사가 막혔어요. 화면을 길게 눌러 복사해 주세요.", ok);
    });
  }

  function deleteSaved(e) {
    var label = e.caseNo + (savedObjLabel(e) ? " " + savedObjLabel(e) : "");
    if (typeof window.confirm === "function" && !window.confirm(label + " 저장을 삭제할까요? 메모도 함께 지워집니다.")) return;
    savedItems = savedItems.filter(function (x) { return x.key !== e.key; });
    savedWrite(savedItems);
    renderSaved();
    syncSaveBtn();
    track("analyze_save_delete", { case_no: e.caseNo, item_no: e.objNo });
    toast("삭제했습니다", true);
  }

  function savedBackup() {
    if (!savedItems.length) {
      toast("백업할 관심물건이 없습니다", false);
      return;
    }
    var text = JSON.stringify({ v: 1, app: "zlbu-hub", exportedAt: new Date().toISOString(), items: savedItems }, null, 2);
    copyText(text).then(function (ok) {
      toast(ok ? "관심물건 " + savedItems.length + "건 백업을 복사했습니다 — 메모장에 붙여 두세요"
        : "복사가 막혔어요. 화면을 길게 눌러 복사해 주세요.", ok);
    });
  }

  function savedRestore() {
    if (typeof window.prompt !== "function") return;
    var raw = window.prompt("백업한 JSON을 그대로 붙여넣어 주세요. 같은 물건은 백업 내용으로 바뀝니다.", "");
    if (raw == null) return;
    var data = null;
    try { data = JSON.parse(raw); } catch (e) { data = null; }
    var list = data && (Object.prototype.toString.call(data) === "[object Array]" ? data : data.items);
    if (Object.prototype.toString.call(list) !== "[object Array]" || !list.length) {
      toast("백업 내용을 읽지 못했습니다. 복사한 JSON을 그대로 붙여넣어 주세요.", false);
      return;
    }
    var added = 0;
    list.forEach(function (x) {
      if (!x || !x.caseNo) return;
      var k = x.key || savedKeyOf(x.caseNo, x.court, x.objNo);
      var e = savedByKey(k);
      x.key = k;
      x.objNo = savedObjNo(x.objNo);
      x.memo = x.memo || "";
      x.targetBid = x.targetBid || "";
      x.savedAt = x.savedAt || new Date().toISOString();
      if (e) {
        Object.keys(x).forEach(function (f) { e[f] = x[f]; });
      } else {
        savedItems.unshift(x);
        added++;
      }
    });
    savedWrite(savedItems);
    renderSaved();
    syncSaveBtn();
    setSavedOpen(true);
    toast("관심물건 " + savedItems.length + "건" + (added ? " (새로 " + added + "건)" : "") + "으로 복원했습니다", true);
  }

  /* ------------------------------------------------------------
     검산도표에 넣기 — 분석 결과를 check-sheet 의 저장소(zlbu_check_sheet_v1)에 적고
     check-sheet.html?filled=N 으로 넘겨 그 회차를 채워 보여 줍니다.
     ------------------------------------------------------------ */
  var SHEET_KEY = "zlbu_check_sheet_v1";

  /* "1억 5,900만" → 15900 (만원) */
  function manwonOf(text) {
    var s = String(text == null ? "" : text).replace(/\s+/g, "");
    var v = 0;
    var hit = false;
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

  /* 진행상태 → 검산도표 기타사항(없음·유찰·변경·취소·개찰전) */
  function sheetExtraOf(r) {
    var s = String((r && r.status) || "");
    if (/취소/.test(s)) return "취소";
    if (/변경/.test(s)) return "변경";
    var d = String((r && r.date) || "");
    if (/^\d{4}-\d{2}-\d{2}$/.test(d)) {
      var today = new Date(Date.now() + 9 * 3600 * 1000).toISOString().slice(0, 10);
      if (d > today) return "개찰전";
    }
    if (/유찰/.test(s)) return "유찰";
    return "";
  }

  function sheetSlotFromUrl() {
    try {
      var n = parseInt(new URLSearchParams(window.location.search || "").get("slot"), 10);
      return n > 0 && n <= 20 ? n : 0;
    } catch (e) { return 0; }
  }

  function sendToSheet() {
    var r = state.report;
    if (!r || !String(r.caseNo || "").trim()) {
      toast("분석 결과가 없어 검산도표에 넣을 수 없습니다", false);
      return;
    }
    if (state.mode === "gongmae") {
      toast("공매는 타경번호가 없어 검산도표에 넣을 수 없습니다", false);
      return;
    }
    var p = parseCaseNo(r.caseNo);
    var base = p ? p.canonical : String(r.caseNo).trim();
    var itemNo = Number(r.objNo) > 0
      ? Math.floor(Number(r.objNo))
      : (itemNoFromField() || (p && p.itemNo) || 1);
    var court = String(r.court || "").trim() || (courtSel ? courtSel.value : "");

    var store = null;
    try { store = JSON.parse(localStorage.getItem(SHEET_KEY) || "null"); } catch (e) { store = null; }
    if (!store || typeof store !== "object") store = {};
    if (!Array.isArray(store.rounds)) store.rounds = [];
    var count = Number(store.count) === 20 ? 20 : 15;
    for (var i = 0; i < 20; i++) {
      if (!store.rounds[i] || typeof store.rounds[i] !== "object") store.rounds[i] = {};
    }

    /* slot 이 있으면 그 회차, 없으면 지금 입력이 가장 적은(비어 있는) 첫 회차 */
    var slot = sheetSlotFromUrl();
    var idx = -1;
    if (slot) {
      idx = slot - 1;
    } else {
      for (var j = 0; j < count; j++) {
        var rr = store.rounds[j];
        if (!(rr.caseNo || rr.expected || rr.actual)) { idx = j; break; }
      }
      if (idx < 0) idx = count - 1;
    }
    if (idx >= count) { count = 20; store.count = 20; }

    var t = store.rounds[idx];
    t.caseNo = base;
    t.itemNo = itemNo > 1 ? String(itemNo) : "";
    if (court) t.court = court;
    var addr = String((r.address && (r.address.lot || r.address.road)) || "").trim();
    if (addr) t.address = addr;
    var ap = manwonOf(r.appraisal && r.appraisal.value);
    if (ap > 0) t.appraisal = String(ap);
    var mn = manwonOf(r.appraisal && r.appraisal.minPrice);
    if (mn > 0) t.minBid = String(mn);
    if (/^\d{4}-\d{2}-\d{2}$/.test(String(r.date || ""))) t.saleDate = r.date;
    t.analyzedCaseNo = base;
    t.analyzedItemNo = itemNo;
    var extra = sheetExtraOf(r);
    if (extra) {
      t.extra = extra;
      t.autoExtra = false;
      /* 유찰·취소·개찰전은 낙찰가가 없는 회차 — 남아 있던 실제 낙찰가는 비웁니다 */
      if (extra !== "없음") t.actual = "";
    } else if (t.extra && t.autoExtra) {
      t.extra = "";
      t.autoExtra = false;
    }
    t.track = null;
    t.trackAt = 0;
    store.rounds[idx] = t;
    store.v = 1;
    store.count = count;
    store.savedAt = Date.now();

    try {
      localStorage.setItem(SHEET_KEY, JSON.stringify(store));
    } catch (e) {
      toast("이 기기에 저장하지 못했습니다 — 저장 공간을 확인해 주세요", false);
      return;
    }
    track("analyze_to_sheet", { case_no: base, item_no: itemNo, slot: idx + 1 });
    toast((idx + 1) + "회차에 넣었습니다 — 검산도표로 이동합니다", true);
    window.location.href = "check-sheet.html?filled=" + (idx + 1);
  }

  /* 메모·예상 입찰가는 치는 대로 저장 (450ms 묶어서) */
  var savedFieldTimer = 0;
  if (savedListEl) {
    savedListEl.addEventListener("input", function (ev) {
      var t = ev.target;
      if (!t || !t.getAttribute) return;
      var card = t.closest ? t.closest("[data-saved-key]") : null;
      if (!card) return;
      var field = t.getAttribute("data-field");
      if (field !== "memo" && field !== "targetBid") return;
      var e = savedByKey(card.getAttribute("data-saved-key"));
      if (!e) return;
      e[field] = t.value;
      e.updatedAt = new Date().toISOString();
      clearTimeout(savedFieldTimer);
      savedFieldTimer = setTimeout(function () {
        if (!savedWrite(savedItems)) return;
        var st = card.querySelector("[data-saved-state]");
        if (!st) return;
        st.classList.add("is-on");
        setTimeout(function () { st.classList.remove("is-on"); }, 1400);
      }, 450);
    });

    savedListEl.addEventListener("click", function (ev) {
      var t = ev.target;
      while (t && t !== savedListEl && !(t.getAttribute && t.getAttribute("data-act"))) t = t.parentNode;
      if (!t || t === savedListEl) return;
      var card = t.closest ? t.closest("[data-saved-key]") : null;
      if (!card) return;
      var e = savedByKey(card.getAttribute("data-saved-key"));
      if (!e) return;
      var act = t.getAttribute("data-act");
      if (act === "open") openSaved(e);
      else if (act === "copy") copySaved(e);
      else if (act === "del") deleteSaved(e);
    });
  }

  if (savedToggleEl) {
    savedToggleEl.addEventListener("click", function () { setSavedOpen(!savedOpen); });
    savedToggleEl.classList.toggle("is-open", savedOpen);
  }

  var savedBackupEl = document.getElementById("anSavedBackup");
  var savedRestoreEl = document.getElementById("anSavedRestore");
  if (savedBackupEl) savedBackupEl.addEventListener("click", savedBackup);
  if (savedRestoreEl) savedRestoreEl.addEventListener("click", savedRestore);

  /* 다른 탭에서 저장·삭제하면 목록을 맞춥니다 */
  window.addEventListener("storage", function (ev) {
    if (ev.key !== SAVED_KEY) return;
    savedItems = savedRead();
    renderSaved();
    syncSaveBtn();
  });

  /* ------------------------------------------------------------
     온비드 공매 — 물건관리번호·주소·물건명으로 검색해 같은 8항목 카드로
       · 검색  GET  {API}/api/analyze?kind=gongmae&q=송파구
       · 분석  POST {API}/api/analyze  {kind:"gongmae", no:물건관리번호, pbctCdtnNo, hint}
     · 목록에서 고를 수 있게 보여 주고, 한 건이면 바로 분석합니다.
     ------------------------------------------------------------ */
  var GM_WAIT = "온비드 공매 물건을 찾는 중…";
  var GM_HOME = "https://www.onbid.co.kr/";
  var GM_API_LIST = "https://www.data.go.kr/data/15157207/openapi.do";
  var GM_API_DETAIL = "https://www.data.go.kr/data/15157247/openapi.do";
  var gm = { items: [], total: 0, query: "", loading: false, pbctCdtnNo: "", page: 1, pvct: "", prpt: "" };

  function gmFetch(url, body) {
    var opts = { headers: { Accept: "application/json" }, cache: "no-store" };
    if (body) {
      opts.method = "POST";
      opts.headers["Content-Type"] = "application/json";
      opts.body = JSON.stringify(body);
    }
    var ctrl = null;
    var timer = 0;
    if (typeof AbortController === "function") {
      ctrl = new AbortController();
      opts.signal = ctrl.signal;
      timer = setTimeout(function () { try { ctrl.abort(); } catch (e) {} }, API_TIMEOUT);
    }
    return fetch(url, opts).then(function (res) {
      return res.json();
    }).then(function (json) {
      clearTimeout(timer);
      return json;
    }, function (err) {
      clearTimeout(timer);
      throw err;
    });
  }

  /* 공매 카드 위 안내 — 상세 누락·실거래 없음 같은 서버 경고만 짧게 */
  function gongmaeNotice(meta) {
    var warns = (meta && meta.warnings) || [];
    if (!warns.length) return "";
    return '<div class="an-notice"><b>확인해 두세요</b>' +
      warns.map(function (w) { return "<p>" + esc(w) + "</p>"; }).join("") +
      (meta.tradeScope ? "<p>" + esc(meta.tradeScope) + "</p>" : "") +
      "</div>";
  }

  function gmNoticeCard(tag, head, leadHtml, linksHtml) {    return '<article class="an-card an-card--empty">' +
      '<header class="an-card__head">' +
        '<div class="an-card__tags"><span class="an-case">온비드 공매</span>' +
        '<span class="an-status">' + esc(tag) + "</span></div>" +
        "<h2>" + esc(head) + "</h2>" +
      "</header>" +
      '<p class="an-empty__lead">' + leadHtml + "</p>" +
      (linksHtml ? '<ul class="an-links">' + linksHtml + "</ul>" : "") +
    "</article>";
  }

  function gmFail(json, network) {
    var code = (json && json.code) || (network ? "NETWORK" : "ERROR");
    var note = (json && json.message) || "";
    if (code === "KEY_NOT_REGISTERED" || code === "KEY_MISSING" || code === "SERVICE_NOT_FOUND") {
      resultEl.innerHTML = gmNoticeCard(
        "활용신청 필요",
        "온비드 공매 API 활용신청이 아직 없습니다",
        "공공데이터포털 인증키는 정상인데, 온비드 「부동산 물건목록·물건상세 조회서비스」에 <b>활용신청</b>이 없어 조회가 거절됐습니다(무료·자동승인, 한 번만 하면 됩니다). 신청한 뒤에는 이 화면에서 바로 조회됩니다." +
          (note ? '<br><span class="an-dim">서버 응답 · ' + esc(note) + "</span>" : ""),
        '<li><a href="' + GM_API_LIST + '" target="_blank" rel="noopener"><b>온비드 물건목록 조회서비스</b><span>공공데이터포털에서 활용신청</span></a></li>' +
        '<li><a href="' + GM_API_DETAIL + '" target="_blank" rel="noopener"><b>온비드 물건상세 조회서비스</b><span>공공데이터포털에서 활용신청</span></a></li>' +
        '<li><a href="' + GM_HOME + '" target="_blank" rel="noopener"><b>온비드에서 직접 찾기</b><span>공매 물건 검색·입찰</span></a></li>'
      );
      return;
    }
    if (code === "QUOTA_EXCEEDED" || code === "RATE_LIMITED") {
      resultEl.innerHTML = gmNoticeCard("잠시 뒤 다시", "온비드 호출 한도에 걸렸습니다",
        esc(note || "잠시 뒤 다시 시도해 주세요."),
        '<li><a href="' + GM_HOME + '" target="_blank" rel="noopener"><b>온비드에서 직접 찾기</b><span>공매 물건 검색·입찰</span></a></li>');
      return;
    }
    resultEl.innerHTML = gmNoticeCard("조회 실패", "공매 물건을 불러오지 못했습니다",
      esc(note || "온비드 응답이 지연되고 있습니다. 잠시 뒤 [공매 검색]을 다시 눌러 주세요.") +
        (network ? "" : ""),
      '<li><a href="' + GM_HOME + '" target="_blank" rel="noopener"><b>온비드에서 직접 찾기</b><span>공매 물건 검색·입찰</span></a></li>');
  }

  function gmItemHtml(it, idx) {
    var priceLine = [];
    if (it.minPrice) priceLine.push("최저 " + it.minPrice + (it.rate ? " (" + it.rate + ")" : ""));
    if (it.appraisal) priceLine.push("감정 " + it.appraisal);
    var when = it.bidTbd
      ? "입찰일정 미정"
      : (it.bidStart || it.bidEnd) ? "입찰 " + [it.bidStart, it.bidEnd].filter(Boolean).join(" ~ ") : "";
    return '<button type="button" class="an-gm__item" data-gm-no="' + esc(it.cltrMngNo) +
      '" data-gm-cdtn="' + esc(it.pbctCdtnNo || "") + '" data-gm-idx="' + esc(idx == null ? "" : idx) + '">' +
      '<span class="an-gm__top"><b>' + esc(it.name || it.fullName || "물건명 확인 중") + "</b>" +
        (it.propertyType ? "<em>" + esc(it.propertyType) + "</em>" : "") + "</span>" +
      '<span class="an-gm__addr">' + esc(it.lot || "") + (it.area ? " · " + esc(it.area) : "") + "</span>" +
      (priceLine.length ? '<span class="an-gm__price">' + esc(priceLine.join(" · ")) + "</span>" : "") +
      '<span class="an-gm__when">' + esc(when) +
        (it.status ? " · " + esc(it.status) : "") +
        (Number(it.failedCount) > 0 ? " · 유찰 " + esc(it.failedCount) + "회" : "") + "</span>" +
      '<span class="an-gm__no">' + esc(it.cltrMngNo) + "</span>" +
      "</button>";
  }

  function renderGmList(items, total, query, append) {
    if (!gmEl) return;
    items = items || [];
    gm.items = append ? gm.items.concat(items) : items.slice();
    gm.total = Number(total) || gm.items.length;
    if (!gm.items.length) {
      gmEl.hidden = true;
      gmEl.innerHTML = "";
      return;
    }
    var html = '<p class="an-gm__t">‘' + esc(query) + "’ 공매 물건 <b>" + gm.items.length + "</b>건" +
      (gm.total > gm.items.length ? ' <span class="an-dim">· 전체 ' + Number(gm.total).toLocaleString() + "건 중</span>" : "") +
      ' <span class="an-dim">— 누르면 물건분석</span></p><div class="an-gm__list">';
    gm.items.forEach(function (it, i) {
      html += gmItemHtml(it, i);
    });
    html += "</div>";
    if (gm.total > gm.items.length) {
      html += '<button type="button" class="an-gm__more" id="anGmMore"' + (gm.loading ? " disabled" : "") +
        ">더 보기 · " + gm.items.length + " / " + Number(gm.total).toLocaleString() + "건</button>";
    }
    gmEl.innerHTML = html;
    gmEl.hidden = false;
  }

  function gmEmpty(json) {
    var q = (json && json.query) || gm.query;
    resultEl.innerHTML = gmNoticeCard("검색 결과 없음", "공매 물건을 찾지 못했습니다",
      "‘<b>" + esc(q) + "</b>’로 지금 입찰 중이거나 입찰 예정인 부동산 공매 물건이 없습니다. <b>시·군·구 이름만</b> 넣거나(예: 송파구) 단지를 빼고 <b>동 이름</b>으로 찾아 보세요. 물건관리번호(예: 2024-0100-008372)를 넣으면 그 물건을 바로 분석합니다.",
      '<li><a href="' + GM_HOME + '" target="_blank" rel="noopener"><b>온비드에서 직접 찾기</b><span>공매 물건 검색·입찰</span></a></li>');
  }

  function gmSearch(q) {
    q = String(q == null ? "" : q).trim();
    if (!q) {
      msg("공매 물건관리번호나 주소·물건명을 입력해 주세요. 예: 송파구 아파트 · 2024-0100-008372");
      if (input) input.focus();
      return;
    }
    if (!API_BASE) {
      resultEl.innerHTML = gmNoticeCard("연결 없음", "분석 서버 주소가 없습니다", "window.ZLBU_ANALYZE_API 가 설정된 페이지에서 열어 주세요.", "");
      return;
    }
    msg("");
    gm.query = q;
    gm.loading = true;
    gm.page = 1;
    gm.pvct = "";
    gm.prpt = "";
    renderGmList([], 0, q);
    state.report = null;
    state.text = "";
    state.unknown = false;
    resultEl.innerHTML = '<p class="an-loading">' + GM_WAIT + " — 온비드 공매정보를 불러오고 있습니다</p>";
    scrollToResult();
    track("gongmae_search", { q: q });

    gmFetch(API_BASE + "/api/analyze?kind=gongmae&q=" + encodeURIComponent(q) + "&numOfRows=20")
      .then(function (json) {
        gm.loading = false;
        if (!json || json.ok === false) { gmFail(json); return; }
        var items = json.items || [];
        if (!items.length) { gmEmpty(json); return; }
        gm.pvct = json.pvctTrgtYn || "";
        gm.prpt = json.prptDivCd || "";
        if (items.length === 1) { gmOpen(items[0]); return; }
        renderGmList(items, json.total || items.length, q);
        resultEl.innerHTML = gmNoticeCard("검색 결과", "물건을 골라 주세요",
          "위 목록에서 물건을 누르면 소재지·권리분석 포인트·감정가·최저입찰가·실거래·거래량·주변 시세를 한 카드로 정리합니다.", "");
        track("gongmae_search_ok", { q: q, n: items.length });
      })
      .catch(function () { gm.loading = false; gmFail(null, true); });
  }

  /* 같은 검색어의 다음 페이지 — 한 번에 20건씩 */
  function gmMore() {
    if (gm.loading || !gm.query) return;
    if (gm.items.length >= gm.total) return;
    gm.loading = true;
    gm.page += 1;
    var btn = document.getElementById("anGmMore");
    if (btn) { btn.disabled = true; btn.textContent = "불러오는 중…"; }
    var url = API_BASE + "/api/analyze?kind=gongmae&q=" + encodeURIComponent(gm.query) +
      "&numOfRows=20&pageNo=" + gm.page +
      (gm.pvct ? "&pvctTrgtYn=" + encodeURIComponent(gm.pvct) : "") +
      (gm.prpt ? "&prptDivCd=" + encodeURIComponent(gm.prpt) : "");
    gmFetch(url).then(function (json) {
      gm.loading = false;
      if (!json || json.ok === false) {
        gm.page -= 1;
        if (btn) { btn.disabled = false; btn.textContent = "더 보기 다시 시도"; }
        return;
      }
      var items = json.items || [];
      if (!items.length) {
        gm.total = gm.items.length;
        renderGmList(gm.items, gm.total, gm.query, false);
        return;
      }
      renderGmList(items, json.total || gm.total, gm.query, true);
    }, function () {
      gm.loading = false;
      gm.page -= 1;
      if (btn) { btn.disabled = false; btn.textContent = "더 보기 다시 시도"; }
    });
  }

  function gmOpen(it) {
    var no = String((it && it.cltrMngNo) || "").trim();
    if (!no) return;
    if (!API_BASE) { gmFail(null); return; }
    gm.pbctCdtnNo = String((it && it.pbctCdtnNo) || "");
    if (input) input.value = no;
    msg("");
    resultEl.innerHTML = '<p class="an-loading">' + esc(no) + " 공매 물건을 분석하고 있습니다 — 실거래·주변 시세까지 약 5~10초</p>";
    scrollToResult();
    track("gongmae_open", { cltr_mng_no: no });

    gmFetch(API_BASE + "/api/analyze", {
      kind: "gongmae",
      no: no,
      pbctCdtnNo: (it && it.pbctCdtnNo) || "",
      hint: it || null
    }).then(function (json) {
      if (!json || json.ok === false || !json.item) { gmFail(json); return; }
      paint(json.item, null, { apiState: "ok", meta: json.meta || null, items: [], anchor: no });
      track("gongmae_open_ok", { cltr_mng_no: no });
    }).catch(function () { gmFail(null, true); });
  }

  /* 공매 카드 — 경매 카드와 같은 1~8번 틀에 공매 용어를 맞춰 넣습니다 */
  function gongmaeRows(r) {
    var g = r.gongmae || {};
    var rows = [];

    /* 1. 소재지 · 물건 */
    var building = r.address.building || "";
    if (building && r.address.lot && r.address.lot.indexOf(building) !== -1) building = "";
    var addrValue = '<b>' + esc(r.address.lot || r.address.road || "소재지 확인 필요") + "</b>" +
      (building ? ' <span class="an-dim">' + esc(building) + "</span>" : "");
    var addrSub =
      (g.bldSqms || g.landSqms
        ? "면적 " + (g.landSqms ? "토지 " + esc(g.landSqms) + "㎡" : "") +
          (g.bldSqms ? (g.landSqms ? " · " : "") + "건물 " + esc(g.bldSqms) + "㎡" : "") + "<br>"
        : r.address.area && String(r.address.area).indexOf("㎡") !== -1
        ? "면적 " + esc(r.address.area) + "<br>"
        : "") +
      "도로명 " + (r.address.road ? esc(r.address.road) : pendingHtml("확인 중 · 온비드 공고문 기준")) +
      (g.usage ? " · 용도 " + esc(g.usage) : "");
    rows.push(rowHtml(1, "소재지 · 물건", addrValue, addrSub));

    /* 2. 권리분석 포인트 — 공매는 배분요구종기·인수 책임·점유관계가 핵심 */
    var tags = [];
    if (r.rights.deposit) tags.push('<em class="an-tag">점유 보증금 ' + esc(r.rights.deposit) + "</em>");
    if (g.delivery) tags.push('<em class="an-tag is-warn">인도·인수 ' + esc(g.delivery) + "</em>");
    if (g.share === "Y") tags.push('<em class="an-tag is-warn">지분 물건</em>');
    var rightsValue = tags.length ? '<span class="an-pair">' + tags.join("") + "</span>" : pendingHtml("공매재산명세서 확인");
    var rightsSub =
      (r.rights.depositNote ? esc(r.rights.depositNote) : "") +
      (g.allocationDeadline
        ? "<br>배분요구종기 <b>" + esc(g.allocationDeadline) + "</b> — 이 날짜까지 배분요구해야 배당 대상에 들어갑니다"
        : "") +
      (g.occupation ? "<br>점유 " + esc(g.occupation) : "") +
      (r.rights.bidDeposit
        ? "<br>공매보증금 <b>" + esc(r.rights.bidDeposit) + "</b> · " + esc(r.rights.bidDepositNote || "입찰할 때 내는 돈·임차인 보증금이 아닙니다")
        : "") +
      (r.rights.baseNote ? "<br>" + esc(r.rights.baseNote) : "");
    rows.push(rowHtml(2, "권리분석 포인트", rightsValue, rightsSub, true));

    /* 3. 감정가 · 최저입찰가 */
    var ap = r.appraisal || {};
    var priceValue = ap.minPrice
      ? '<span class="an-min">' + esc(won(ap.minPrice)) + "</span>" +
        (ap.rate ? '<em class="an-rate">' + esc(ap.rate) + "</em>" : "")
      : pendingHtml("최저입찰가 확인 중");
    var priceSub = (ap.value ? "감정가 " + esc(won(ap.value)) + (ap.rate ? " · 감정가 대비 " + esc(ap.rate) : "") : "감정가 미공개 — 온비드 공매재산명세서·감정평가서로 확인") +
      (Number(g.failedCount) > 0 ? " · 유찰 " + esc(g.failedCount) + "회" : "") +
      (Number(g.round) ? " · " + esc(g.round) + "회차" : "");
    rows.push(rowHtml(3, "감정가 · 최저입찰가 · 최저가율", priceValue, priceSub, true));

    /* 주거용이 아닌 물건(상가·지식산업센터·임야 등)은 아파트 실거래와 비교하면 안 된다 — 카드에 그대로 알린다 */
    var nonResi = /상가|판매시설|업무용|공장|창고|임야|지식산업|근린|숙박|위락|주유소/.test(g.usage || "");
    rows.push.apply(rows, marketRows(r, nonResi
      ? "국토부 아파트 매매 실거래 기준입니다 — 이 물건(" + (g.usage || "주거용 아님") + ")과 유형이 달라 시세 비교용으로만 보세요"
      : ""));

    /* 8. 공매 특이사항 */
    var regValue = '<ul class="an-flags">' + (r.registry || []).map(function (t) {
      return "<li>" + esc(t) + "</li>";
    }).join("") + "</ul>";
    var regSub = "온비드 공고문·공매재산명세서(권리관계·점유관계)를 원문으로 확인하세요" +
      (g.onbidUrl ? "" : " · 원문 링크는 물건관리번호로 온비드에서 검색");
    rows.push(rowHtml(8, "공매 특이사항", regValue, regSub));

    return '<ol class="an-rows">' + rows.join("") + "</ol>";
  }

  function gongmaeCardHtml(r, apiState) {
    var g = r.gongmae || {};
    var meta = [];
    if (r.court) meta.push(esc(r.court));
    if (g.bidTbd) meta.push("입찰일정 미정");
    else if (g.bidStart || g.bidEnd) meta.push("입찰 " + esc(g.bidStart || "") + (g.bidEnd ? " ~ " + esc(g.bidEnd) : ""));
    if (g.bidType) meta.push(esc(g.bidType));

    var badge = apiState === "loading"
      ? '<span class="an-src">온비드 공매정보 조회 중</span>'
      : '<span class="an-src is-live">온비드 공매정보 · 국토부 실거래 연동' +
        (r.updatedAt ? " · " + esc(r.updatedAt) + " 기준" : "") + "</span>";

    var srcLinks = (g.onbidUrl ? '<a href="' + esc(g.onbidUrl) + '" target="_blank" rel="noopener">온비드 원문</a>' : "") +
      LINKS.map(function (l) {
        return '<a href="' + l.href + '" target="_blank" rel="noopener">' + esc(l.name) + "</a>";
      }).join("");

    return '<article class="an-card" id="anCard">' +
      '<header class="an-card__head">' +
        '<div class="an-card__tags">' +
          '<span class="an-case">' + esc(r.caseNo) + "</span>" +
          (r.status ? '<span class="an-status">' + esc(r.status) + "</span>" : "") +
        "</div>" +
        "<h2>" + esc(r.name || "공매 물건") + "</h2>" +
        '<p class="an-meta">' + meta.join(" · ") + "</p>" +
        badge +
      "</header>" +
      gongmaeRows(r) +
      '<div class="an-savebar">' +
        '<button class="an-save" type="button" id="anSaveBtn">📌 내 물건함에 담기</button>' +
        '<span class="an-savebar__hint">메모·입찰가와 함께<br>내 계정/기기에 저장</span>' +
      "</div>" +
      '<footer class="an-card__foot">' +
        '<button class="an-share" type="button" id="anShareBtn">' +
          '<svg aria-hidden="true"><use href="#i-ext"/></svg>분석 내용 공유하기</button>' +
        '<button class="an-copy" type="button" id="anCopyBtn">텍스트 복사</button>' +
      "</footer>" +
      '<div class="an-srclinks">' + srcLinks + "</div>" +
    "</article>";
  }

  /* 공매 카드 공유·복사 문장 */
  function gongmaeText(r) {
    var g = r.gongmae || {};
    var L = [];
    L.push("[즐부 물건분석 · 온비드 공매] " + r.caseNo + (g.propertyType ? " · " + g.propertyType : ""));
    if (r.name) L.push(r.name);
    if (g.bidTbd) L.push("입찰일정 미정");
    else if (g.bidStart || g.bidEnd) L.push("입찰 " + (g.bidStart || "") + (g.bidEnd ? " ~ " + g.bidEnd : "") + (r.status ? " · " + r.status : ""));
    else if (r.status) L.push(r.status);
    L.push("");

    L.push("1. 소재지 · 물건");
    var gmBuilding = r.address.building || "";
    if (gmBuilding && r.address.lot && r.address.lot.indexOf(gmBuilding) !== -1) gmBuilding = "";
    L.push(" · " + (r.address.lot || "확인 필요") + (gmBuilding ? " " + gmBuilding : ""));
    if (r.address.area) L.push(" · 면적 " + r.address.area);
    if (r.address.road) L.push(" · 도로명 " + r.address.road);
    if (g.usage) L.push(" · 용도 " + g.usage);

    L.push("2. 권리분석 포인트");
    if (r.rights.deposit) L.push(" · 점유 보증금 " + r.rights.deposit);
    if (r.rights.bidDeposit) L.push(" · 공매보증금 " + r.rights.bidDeposit);
    if (g.delivery) L.push(" · 인도·인수 책임 " + g.delivery);
    if (g.allocationDeadline) L.push(" · 배분요구종기 " + g.allocationDeadline);
    if (g.occupation) L.push(" · 점유 " + g.occupation);
    if (g.share === "Y") L.push(" · 지분 물건 — 단독 처분 제한");
    L.push(" · " + (r.rights.baseNote || "공매재산명세서 확인"));

    L.push("3. 감정가 · 최저입찰가");
    L.push(" · 감정가 " + (r.appraisal.value ? won(r.appraisal.value) : "확인 중"));
    L.push(" · 최저입찰가 " + (r.appraisal.minPrice ? won(r.appraisal.minPrice) + (r.appraisal.rate ? " (" + r.appraisal.rate + ")" : "") : "확인 중"));
    if (Number(g.failedCount) > 0) L.push(" · 유찰 " + g.failedCount + "회" + (Number(g.round) ? " · " + g.round + "회차" : ""));

    L.push("4. 국토부 최근 실거래가");
    var trades = pickTrades(r);
    if (trades.length) {
      trades.slice(0, 3).forEach(function (t) {
        L.push(" · " + won(t.price) + " (" + tradeDateLabel(t.date) + (t.area ? " · " + t.area : "") + ")");
      });
    } else {
      L.push(" · " + (r.source === "api"
        ? "국토부 " + marketLabel(r) + " 실거래에 같은 " + ((r.market && r.market.unit) || "단지") + " 계약 0건"
        : "실거래 확인값 없음"));
    }

    L.push("5. 최근 1년 거래량");
    if (r.volume && r.volume.total) L.push(" · " + r.volume.total + "건" + (r.volume.avg ? " (월평균 " + r.volume.avg.toFixed(1) + "건)" : ""));
    else L.push(" · 같은 " + ((r.market && r.market.unit) || "단지") + " 최근 12개월 거래 0건");

    L.push("6. 주변 50km 비슷한 매물 평균가");
    L.push(" · " + (r.nearby && r.nearby.avg ? won(r.nearby.avg) + (r.nearby.count ? " (표본 " + Number(r.nearby.count).toLocaleString() + "건)" : "") : "비교 거래 0건"));
    L.push(" · 비교 범위 " + ((r.nearby && r.nearby.scope) || "같은 시·도"));

    L.push("7. 주변 거래량 6개월 평균");
    L.push(" · " + (r.nearbyVolume && r.nearbyVolume.avg ? "월 " + r.nearbyVolume.avg + "건" : "주변 거래 0건"));

    L.push("8. 공매 특이사항");
    (r.registry || []).forEach(function (t) { L.push(" · " + t); });
    L.push("");
    L.push("※ 온비드 공고문과 공매재산명세서를 입찰 전에 꼭 원문으로 확인하세요.");
    if (g.onbidUrl) L.push("온비드 원문 · " + g.onbidUrl);
    L.push("출처 · 즐부 허브 물건분석 " + SHARE_URL);
    return L.join("\n");
  }

  /* 경매 ↔ 공매 화면 전환 */
  function setMode(mode) {
    var m = mode === "gongmae" ? "gongmae" : "auction";
    if (state.mode === m) return;
    state.mode = m;
    Array.prototype.forEach.call(modeBtns, function (b) {
      var on = b.getAttribute("data-an-mode") === m;
      if (on) b.classList.add("is-on"); else b.classList.remove("is-on");
      b.setAttribute("aria-selected", on ? "true" : "false");
    });
    var isGm = m === "gongmae";
    if (mainLabel) mainLabel.textContent = isGm ? "공매 물건관리번호 또는 주소·물건명" : "타경번호";
    if (goBtn) goBtn.textContent = isGm ? "공매 검색" : "분석하기";
    if (input) {
      input.value = "";
      input.placeholder = isGm ? "예: 송파구 아파트 · 2024-0100-008372" : "예: 2025타경6271";
    }
    if (hintEl) {
      hintEl.innerHTML = isGm
        ? "주소·물건명 일부로 찾습니다 — 송파구 · 송파구 아파트 · 창천동 근린생활시설<br><b>물건관리번호</b>(예: 2024-0100-008372)를 넣으면 그 물건을 바로 분석합니다."
        : "‘타경’을 빼고 숫자만 넣어도 됩니다 — 2025타경6271 · 2025-6271 · 2025타 6271 · 6271<br>물건이 여러 개인 사건은 뒤에 물건번호를 붙여도 됩니다 — 2024타경6934-2 · 2024타경6934 물건2";
    }
    if (itemWrap) itemWrap.hidden = isGm;
    if (courtWrap) courtWrap.hidden = isGm;
    if (quickTitle) quickTitle.hidden = isGm;
    if (chipsEl) { chipsEl.hidden = isGm; }
    if (gmEl) { gmEl.hidden = true; gmEl.innerHTML = ""; }
    if (itemsEl) { itemsEl.hidden = true; itemsEl.innerHTML = ""; }
    if (resultEl) resultEl.innerHTML = "";
    state.report = null;
    state.text = "";
    state.unknown = false;
    msg("");
    syncSaveBtn();
    track("analyze_mode", { mode: m });
  }

  if (modeBtns && modeBtns.length) {
    Array.prototype.forEach.call(modeBtns, function (b) {
      b.addEventListener("click", function () {
        setMode(b.getAttribute("data-an-mode"));
      });
    });
  }

  if (gmEl) {
    gmEl.addEventListener("click", function (ev) {
      var t = ev.target;
      if (t && t.id === "anGmMore") { gmMore(); return; }
      while (t && t !== gmEl && !(t.getAttribute && t.getAttribute("data-gm-no"))) t = t.parentNode;
      if (!t || t === gmEl) return;
      var no = t.getAttribute("data-gm-no");
      if (!no) return;
      var cdtn = t.getAttribute("data-gm-cdtn") || "";
      /* 같은 물건관리번호로 회차(공매조건번호)가 여러 건인 경우가 많다 — 조건번호까지 같아야 그 행 */
      var found = null;
      gm.items.forEach(function (it, i) {
        if (!it || it.cltrMngNo !== no) return;
        if (cdtn && String(it.pbctCdtnNo || "") !== cdtn) return;
        if (!found) found = it;
      });
      gmOpen(found || { cltrMngNo: no, pbctCdtnNo: cdtn });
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
        msg(state.mode === "gongmae"
          ? "공매 물건관리번호나 주소·물건명을 입력해 주세요. 예: 송파구 아파트 · 2024-0100-008372"
          : "타경번호를 입력해 주세요. 예: 2025타경6271");
        if (input) input.focus();
        return;
      }
      if (state.mode === "gongmae") gmSearch(v);
      else run(v);
    });
  }

  if (courtSel) {
    courtSel.addEventListener("change", function () {
      if (state.mode !== "auction") return;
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
      /* 공매: 앞서 띄운 검색 목록은 다른 검색어와 섞이지 않게 지웁니다 */
      if (state.mode === "gongmae" && gmEl && !gmEl.hidden) {
        gmEl.hidden = true;
        gmEl.innerHTML = "";
        gm.items = [];
      }
    });
  }

  if (itemNoInput) {
    itemNoInput.addEventListener("keydown", function (ev) {
      if (ev.key === "Enter") {
        ev.preventDefault();
        if (state.mode !== "auction") return;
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
        if (t.id === "anRetryBtn") { retryMarket(); return; }
        if (t.id === "anShareBtn" || (t.classList && t.classList.contains("an-share"))) { share(); return; }
        if (t.id === "anCopyBtn" || (t.classList && t.classList.contains("an-copy"))) { copyOnly(); return; }
        if (t.id === "anSaveBtn" || (t.classList && t.classList.contains("an-save"))) { saveCurrent(); return; }
        if (t.id === "anSheetBtn" || (t.classList && t.classList.contains("an-tosheet"))) { sendToSheet(); return; }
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
    setMode("auction");
    var tabBtn = document.querySelector('.tabbar [data-tab="analyze"]') ||
      document.querySelector('[data-tab="analyze"]');
    if (tabBtn) tabBtn.click();
    if (input) input.value = caseNo;
    if (itemNoInput) itemNoInput.value = "";
    var it = matchItems(parseCaseNo(caseNo))[0];
    if (it && courtSel && it.court) courtSel.value = it.court;
    setTimeout(function () { run(caseNo); }, 60);
  }, true);

  /* ------------------------------------------------------------
     선생님께 이 물건 질문하기 — 다음 단계 세 번째 카드
     · 분석한 물건(report)의 사건번호·주소·면적·가격·시세·권리를 칸에 그대로 채운다
     · 질문과 합쳐 보낼 문장을 실시간으로 만들고 [공유하기]·[복사]
     · 공유 시트가 없거나 막히는 WebView·인앱 브라우저에서는 클립보드 복사 + 안내
     ------------------------------------------------------------ */
  var ASK_EMPTY_Q = "(여기에 질문이 들어갑니다)";
  var ask = { el: null, edited: false, caseKey: "" };

  /* 126000000 → 1억 2,600만 원 · '2,240만' 같은 표기는 그대로 살린다 */
  function askPrice(v) {
    var s = String(priceLabel(v) || "").replace(/\s*원$/, "");
    return s ? s + " 원" : "";
  }

  function askFromReport(r) {
    var out = { caseNo: "", addr: "", area: "", price: "", market: "", rights: "" };
    if (!r) return out;
    var court = String(r.court || "").trim();
    var caseNo = String(r.caseNo || "").trim();
    if (Number(r.itemCount) > 1) caseNo += " 물건 " + (Number(r.objNo) || 1) + "/" + r.itemCount;
    if (court) caseNo += (caseNo ? " · " : "") + court;
    out.caseNo = caseNo;

    var name = [String(r.name || "").trim(), String(r.dong || "").trim()].filter(Boolean).join(" ");
    var lot = String((r.address && (r.address.lot || r.address.road)) || "").trim();
    /* 주소에 단지명이 이미 들어 있으면 이름을 또 붙이지 않는다 */
    out.addr = (name && lot.replace(/\s/g, "").indexOf(name.replace(/\s/g, "")) === -1)
      ? [name, lot].filter(Boolean).join(" · ")
      : (lot || name);

    var kb = r.kbPrice || null;
    if (kb && Number(kb.areaM2) > 0) {
      out.area = "전용 " + Number(kb.areaM2).toFixed(2) + "㎡ (" +
        (Number(kb.areaM2) / 3.305785).toFixed(2) + "평)";
      if (Number(kb.supplyM2) > 0) out.area += " · 공급 " + Number(kb.supplyM2).toFixed(2) + "㎡";
    } else if (r.address && r.address.area) {
      out.area = String(r.address.area);
    }

    var price = [];
    if (r.appraisal && r.appraisal.value) price.push("감정가 " + askPrice(r.appraisal.value));
    if (r.appraisal && r.appraisal.minPrice) {
      price.push("최저가 " + askPrice(r.appraisal.minPrice) +
        (r.appraisal.rate ? " (" + r.appraisal.rate + ")" : ""));
    }
    out.price = price.join(" · ");

    var market = [];
    var t3 = r.trades3m;
    if (t3 && (t3.count || t3.avg)) {
      market.push(!t3.count
        ? "최근 3개월 실거래 없음"
        : (String(t3.min) === String(t3.max)
          ? "최근 3개월 실거래 " + t3.count + "건 " + t3.min
          : "최근 3개월 실거래 " + t3.count + "건 " + t3.min + "~" + t3.max));
    } else {
      var tr = pickTrades(r);
      if (tr.length) {
        market.push("최근 실거래 " + askPrice(tr[0].price) +
          " (" + tradeDateLabel(tr[0].date) + (tr[0].area ? ", " + tr[0].area : "") + ")");
      }
    }
    var kbText = (kb && kb.text) || "";
    if (kbText) market.push("KB시세 " + kbText);
    else if (r.kbNote) market.push(r.kbNote);
    out.market = market.join(" · ");

    var rt = r.rights || {};
    var rights = [];
    if (rt.deposit) rights.push("보증금 " + rt.deposit + (rt.assume ? " (" + rt.assume + ")" : ""));
    if (rt.base) rights.push((r.kind === "gongmae" ? "공매 구분 " : "말소기준권리 ") + rt.base);
    if (r.registry && r.registry.length) {
      rights.push(r.registry.slice(0, 2).map(registryLabel).join(" / "));
    }
    out.rights = rights.join(" · ");
    return out;
  }

  function askRead() {
    var e = ask.el;
    return {
      caseNo: e.caseNo ? e.caseNo.value.trim() : "",
      addr: e.addr ? e.addr.value.trim() : "",
      area: e.area ? e.area.value.trim() : "",
      price: e.price ? e.price.value.trim() : "",
      market: e.market ? e.market.value.trim() : "",
      rights: e.rights ? e.rights.value.trim() : "",
      q: e.q ? e.q.value.trim() : ""
    };
  }

  function askBuildText() {
    var v = askRead();
    var L = ["[즐부 물건분석 · 선생님께 질문]"];
    var info = [];
    if (v.caseNo) info.push("· 사건번호 " + v.caseNo);
    if (v.addr) info.push("· 물건 " + v.addr);
    if (v.area) info.push("· 면적 " + v.area);
    if (v.price) info.push("· 가격 " + v.price);
    if (v.market) info.push("· 시세 " + v.market);
    if (v.rights) info.push("· 권리 " + v.rights);
    if (info.length) {
      L.push("");
      L.push("[물건 정보]");
      L = L.concat(info);
    }
    L.push("");
    L.push("[질문]");
    L.push(v.q || ASK_EMPTY_Q);
    L.push("");
    L.push("※ 즐부 허브 물건분석에서 정리했습니다 — " + SHARE_URL);
    return L.join("\n");
  }

  function askRender() {
    if (!ask.el || !ask.el.preview) return;
    ask.el.preview.textContent = askBuildText();
    askFit();
  }

  /* 긴 주소·시세·권리는 두 줄 칸에 가두지 않고 내용만큼 늘려 보여 준다 */
  function askFit() {
    [ask.el.addr, ask.el.market, ask.el.rights].forEach(function (el) {
      if (!el || el.tagName !== "TEXTAREA") return;
      el.style.height = "auto";
      el.style.height = Math.min(el.scrollHeight, 180) + "px";
    });
  }

  function askFill(r) {
    if (!ask.el) return;
    var v = askFromReport(r);
    if (ask.el.caseNo) ask.el.caseNo.value = v.caseNo;
    if (ask.el.addr) ask.el.addr.value = v.addr;
    if (ask.el.area) ask.el.area.value = v.area;
    if (ask.el.price) ask.el.price.value = v.price;
    if (ask.el.market) ask.el.market.value = v.market;
    if (ask.el.rights) ask.el.rights.value = v.rights;
    ask.edited = false;
    ask.caseKey = askKey(r);
    askRender();
  }

  function askKey(r) {
    return String((r && r.caseNo) || "") + "/" + (Number(r && r.objNo) || 1);
  }

  /* 분석 결과가 없을 때 — 앞 물건의 값이 남아 잘못 보내지지 않도록 칸을 비운다 */
  function askClear() {
    if (!ask.el) return;
    [ask.el.caseNo, ask.el.addr, ask.el.area, ask.el.price, ask.el.market, ask.el.rights]
      .forEach(function (el) { if (el) el.value = ""; });
    ask.edited = false;
    ask.caseKey = "";
    askRender();
  }

  /* 물건분석이 끝날 때마다 — 그 물건 값으로 채운다(직접 고친 값은 같은 물건이면 지킨다) */
  function askSync(r) {
    if (!ask.el || !r) return;
    if (ask.edited && askKey(r) === ask.caseKey) return;
    askFill(r);
  }

  function askOpen() {
    if (!ask.el) return;
    var r = state.report;
    /* 미등록·오류 카드는 물건 값이 아니다 — 사건번호·주소가 있는 분석 결과만 채운다 */
    if (state.unknown) r = null;
    var hasProp = !!(r && (r.caseNo || r.name || (r.address && (r.address.lot || r.address.road))));
    if (!hasProp) r = null;
    if (r) {
      /* 다른 물건으로 바뀌었으면 직접 고쳤던 값보다 새 물건 값을 우선한다 */
      if (!ask.edited || askKey(r) !== ask.caseKey) askFill(r);
      if (ask.el.note) ask.el.note.textContent = "분석한 물건 내용이 그대로 들어 있습니다. 필요한 부분만 고쳐 주세요.";
    } else {
      if (!ask.edited) askClear();
      if (ask.el.note) ask.el.note.textContent = "아직 분석한 물건이 없습니다. 사건번호와 물건 정보를 직접 적어도 됩니다.";
    }
    ask.el.modal.hidden = false;
    document.body.classList.add("is-ask");
    askRender();
    try { ask.el.body.scrollTop = 0; } catch (e) {}
    track("analyze_ask_open", { case_no: String((r && r.caseNo) || ""), filled: !!r });
  }

  function askClose() {
    if (!ask.el || ask.el.modal.hidden) return;
    ask.el.modal.hidden = true;
    document.body.classList.remove("is-ask");
    var btn = document.getElementById("goAsk");
    if (btn && btn.focus) {
      try { btn.focus({ preventScroll: true }); } catch (e) { try { btn.focus(); } catch (e2) {} }
    }
  }

  function askCopyFallback(text) {
    copyText(text).then(function (ok) {
      if (ok) {
        toast("복사되었어요. 카카오톡에 붙여넣기 하세요", true);
        track("analyze_ask_share", { method: "copy", ok: true });
      } else {
        toast("복사가 막혔어요 — 미리보기를 길게 눌러 복사해 주세요", false);
        track("analyze_ask_share", { method: "copy", ok: false });
      }
    });
  }

  /* 질문이 비어 있으면 보내지 않고 그 칸으로 안내한다 */
  function askNeedsQuestion() {
    var v = askRead();
    if (v.q) return false;
    toast("궁금한 점을 한 줄 적어 주세요", false);
    if (ask.el.q) { try { ask.el.q.focus(); } catch (e) {} }
    return true;
  }

  function askShare() {
    if (!ask.el || askNeedsQuestion()) return;
    var v = askRead();
    var text = askBuildText();
    var title = "즐부 물건분석 · " + (v.caseNo || "물건 질문");
    var canShare = false;
    try { canShare = typeof navigator.share === "function"; } catch (e) { canShare = false; }
    if (canShare) {
      try {
        navigator.share({ title: title, text: text }).then(function () {
          track("analyze_ask_share", { method: "sheet", ok: true });
        }, function (err) {
          if (err && err.name === "AbortError") return;
          askCopyFallback(text);
        });
        return;
      } catch (e) { /* WebView 동기 오류 → 복사로 */ }
    }
    askCopyFallback(text);
  }

  function askCopyOnly() {
    if (!ask.el || askNeedsQuestion()) return;
    askCopyFallback(askBuildText());
    track("analyze_ask_copy", { ok: true });
  }

  function askInit() {
    var modal = document.getElementById("askModal");
    var openBtn = document.getElementById("goAsk");
    if (!modal || !openBtn) return;
    ask.el = {
      modal: modal,
      body: modal.querySelector(".askModal__body"),
      note: document.getElementById("askNote"),
      caseNo: document.getElementById("askCaseNo"),
      addr: document.getElementById("askAddr"),
      area: document.getElementById("askArea"),
      price: document.getElementById("askPrice"),
      market: document.getElementById("askMarket"),
      rights: document.getElementById("askRights"),
      q: document.getElementById("askQuestion"),
      preview: document.getElementById("askPreview"),
      share: document.getElementById("askShare"),
      copy: document.getElementById("askCopy")
    };
    [ask.el.caseNo, ask.el.addr, ask.el.area, ask.el.price, ask.el.market, ask.el.rights]
      .forEach(function (el) {
        if (!el) return;
        el.addEventListener("input", function () { ask.edited = true; askRender(); });
      });
    if (ask.el.q) ask.el.q.addEventListener("input", askRender);
    openBtn.addEventListener("click", askOpen);
    Array.prototype.forEach.call(modal.querySelectorAll("[data-ask-close]"), function (el) {
      el.addEventListener("click", askClose);
    });
    if (ask.el.share) ask.el.share.addEventListener("click", askShare);
    if (ask.el.copy) ask.el.copy.addEventListener("click", askCopyOnly);
    document.addEventListener("keydown", function (e) {
      if ((e.key === "Escape" || e.keyCode === 27) && ask.el && !ask.el.modal.hidden) askClose();
    });
    askRender();
  }

  fillCourts();
  buildChips();
  setSavedOpen(savedOpen);
  renderSaved();
  syncSaveBtn();
  askInit();

  /* 다른 화면(검산도표)에서 analyze.html?caseNo=…&court=…&itemNo=… 로 들어오면 여기서 바로 조회합니다.
     analyze.html 은 이 주소로 넘겨 주고, 이 값이 있을 때만 자동 조회합니다. */
  (function autoFromQuery() {
    var q;
    try { q = new URLSearchParams(window.location.search || ""); } catch (e) { return; }
    var cno = String(q.get("caseNo") || q.get("case_no") || q.get("q") || "").trim();
    if (!cno) return;
    var court = String(q.get("court") || "").trim();
    var itemNo = String(q.get("itemNo") || q.get("item_no") || "").replace(/[^0-9]/g, "");
    if (court && courtSel) {
      /* “수원지방법원 여주지원”과 “수원지법 여주지원”을 같은 법원으로 봅니다 */
      var want = court.replace(/\s+/g, "").replace(/지방법원/g, "지법");
      var found = "";
      Array.prototype.forEach.call(courtSel.options, function (o) {
        if (!o.value) return;
        var v = String(o.value).replace(/\s+/g, "").replace(/지방법원/g, "지법");
        if (v === want) found = o.value;
        else if (!found && (v.slice(-want.length) === want || want.slice(-v.length) === v)) found = o.value;
      });
      if (found) courtSel.value = found;
      else {
        var opt = document.createElement("option");
        opt.value = court;
        opt.textContent = court;
        courtSel.appendChild(opt);
        courtSel.value = court;
      }
    }
    if (input) input.value = cno;
    if (itemNo && itemNoInput) itemNoInput.value = itemNo;
    run(cno, { itemNo: itemNo });
  })();

  /* 앱 곳곳에서 바로 열 수 있게 */
  window.ZLBU_ANALYZE = {
    run: function (caseNo, o) { run(caseNo, o); },
    runGongmae: function (q) { setMode("gongmae"); gmSearch(q); },
    openGongmae: function (cltrMngNo, pbctCdtnNo) {
      setMode("gongmae");
      gmOpen({ cltrMngNo: String(cltrMngNo || ""), pbctCdtnNo: String(pbctCdtnNo || "") });
    },
    mode: function () { return state.mode; },
    shareText: function () { return state.text; },
    askText: function () { return askBuildText(); },
    getState: function () { return { apiState: state.apiState, meta: state.meta, report: state.report }; },
    apiBase: API_BASE
  };
})();
