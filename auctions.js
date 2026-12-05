/* ============================================================
   즐부 허브 — 금액대별 추천경매 데이터 (매주 일요일 갱신)
   ------------------------------------------------------------
   갱신 방법: meta.updatedAt / meta.updatedLabel 을 새 날짜로 바꾸고
             items 배열만 새 물건으로 교체하면 화면이 그대로 따라갑니다.
   필드
     band      "10"(10억대) "59"(5~9억대) "45"(4~5억대) "23"(2~3억대)
               "1"(1억대) "05"(5천~1억) "00"(1천~4천대)
     caseNo    타경번호 (예: 2026타경10525)
     court     관할 법원
     name      단지명 / region 시·군·구 동 / dong 동·호수
     appraisal 감정가 / minPrice 최저매각가 / rate 최저가율
     area      면적 / date 매각기일 / time 시간 / status 진행상태
     trade     월 실거래 확인값 (예: "11월 5건 · 10월 5건 · 9월 5건") — 미확인은 ""
     img       assets/auction/ 상대경로, 없으면 "" (단지명 타일 표시)
     note      특이사항
   ============================================================ */
window.ZLBU_AUCTIONS = {
  meta: {
    updatedAt: "2026-12-05",
    updatedLabel: "2026.12.05 업데이트",
    cycle: "매주 일요일 자동 갱신",
    source: "옥션원 종합검색(전국·아파트·매각기일 2026.12.05~12.19)",
    guide: "금액대는 해당 평형 실거래가 기준입니다(실거래 확인 전 물건은 감정가로 임시 분류). 실거래 건수는 옥션원 실거래 내역으로 확인한 값만 표기했고, 확인 전 물건은 ‘확인 전’으로 남겨 두었습니다. 입찰 전 매각물건명세서·현황조사서를 꼭 다시 보세요.",
    rule: "월 실거래가 꾸준한(최근 3개월 매월 1건 이상) 단지만 추천 대상으로 삼습니다."
  },
  bands: [
    { key: "00", label: "1천~4천대", desc: "1천만 ~ 5천만" },
    { key: "05", label: "5천~1억", desc: "5천만 ~ 1억" },
    { key: "1", label: "1억대", desc: "1억 ~ 2억" },
    { key: "23", label: "2~3억대", desc: "2억 ~ 4억" },
    { key: "45", label: "4~5억대", desc: "4억 ~ 5억" },
    { key: "59", label: "5~9억대", desc: "5억 ~ 10억" },
    { key: "10", label: "10억대", desc: "10억 이상" }
  ],
  items: [
    {
      band: "10", caseNo: "2026타경10525", court: "서울노원지원",
      name: "공릉해링턴플레이스", region: "서울 노원구 공릉동", dong: "309동 902호",
      appraisal: "11억 9,000만", minPrice: "7억 6,160만", rate: "64%",
      minValue: 76160,
      area: "134.91㎡ (40평형대)", date: "2026-12-08", time: "10:00", status: "유찰 2회",
      trade: "", img: "",
      note: "감정가 대비 36% 낮은 최저가. 9층·대단지 — 권리관계는 매각물건명세서로 확인."
    },
    {
      band: "10", caseNo: "2023타경113359", court: "서울노원지원",
      name: "중계 청구아파트", region: "서울 노원구 중계동", dong: "109동 1001호",
      appraisal: "11억 6,500만", minPrice: "11억 6,500만", rate: "100%",
      minValue: 116500,
      area: "84.77㎡ (25평형)", date: "2026-12-15", time: "10:00", status: "신건",
      trade: "", img: "",
      note: "100% 신건 — 가격 메리트는 적지만 중계동 학원가·환금성. 1회 유찰 시 9억 3,200만."
    },
    {
      band: "59", caseNo: "2025타경881", court: "부산지법 동부지원",
      name: "엘지메트로시티", region: "부산 남구 용호동", dong: "138동 2202호",
      appraisal: "8억 2,700만", minPrice: "5억 7,890만", rate: "70%",
      minValue: 57890,
      area: "164.76㎡ (49평형)", date: "2026-12-07", time: "10:00", status: "유찰 1회",
      trade: "11월 5건 · 10월 5건 · 9월 5건", img: "assets/auction/lgmetro.png",
      note: "2,637세대 대단지·22층. 임차인 없음(소유자 점유), 말소기준 2014.12.19."
    },
    {
      band: "59", caseNo: "2025타경3992", court: "대전지법",
      name: "인스빌리베라", region: "대전 유성구 원신흥동", dong: "806동 1201호",
      appraisal: "8억 3,200만", minPrice: "5억 8,240만", rate: "70%",
      minValue: 58240,
      area: "130.65㎡ (39평형)", date: "2026-12-07", time: "10:00", status: "유찰 1회",
      trade: "", img: "assets/auction/insville.png",
      note: "12층·39평형. 유성구 원신흥동 생활권."
    },
    {
      band: "45", caseNo: "2025타경4221", court: "대구지법 포항지원",
      name: "두산위브더제니스", region: "경북 포항시 북구 장성동", dong: "105동 3802호",
      appraisal: "4억 8,200만", minPrice: "4억 8,200만", rate: "100%",
      minValue: 48200,
      area: "123.4㎡ (37평형)", date: "2026-12-07", time: "10:00", status: "신건",
      trade: "", img: "assets/auction/doosan.png",
      note: "38층 최상층부 신건. 1회 유찰 시 3억 8,560만."
    },
    {
      band: "45", caseNo: "2025타경4191", court: "대구지법 포항지원",
      name: "대잠센트럴하이츠", region: "경북 포항시 남구 대잠동", dong: "109동 1402호",
      appraisal: "4억 6,900만", minPrice: "3억 2,830만", rate: "70%",
      minValue: 32830,
      area: "132.73㎡ (40평형)", date: "2026-12-07", time: "10:00", status: "유찰 1회",
      trade: "", img: "assets/auction/daejam.png",
      note: "14층·40평형, 감정가 대비 1억 4,070만 갭."
    },
    {
      band: "23", caseNo: "2025타경6271", court: "부산지법 동부지원",
      name: "해운대더샵센텀그린", region: "부산 해운대구 반여동", dong: "105동 1801호",
      appraisal: "3억 9,700만", minPrice: "2억 7,790만", rate: "70%",
      minValue: 27790,
      area: "72.97㎡ (22평형)", date: "2026-12-07", time: "10:00", status: "유찰 1회",
      trade: "", img: "assets/auction/centum.png",
      note: "18층·센텀 생활권 소형. 전세 수요 확인 후 입찰."
    },
    {
      band: "23", caseNo: "2022타경13485", court: "인천지법",
      name: "광명아파트", region: "인천 서구 심곡동", dong: "102동 401호",
      appraisal: "3억 7,600만", minPrice: "1억 8,424만", rate: "49%",
      minValue: 18424,
      area: "84.78㎡ (25평형)", date: "2026-12-07", time: "10:00", status: "유찰 2회",
      trade: "", img: "assets/auction/gwangmyeong.png",
      note: "2회 유찰로 최저가 49%. 4층·25평형 — 명도·임차인 확인 필수."
    },
    {
      band: "1", caseNo: "2025타경911", court: "대구지법 서부지원",
      name: "성서5주공아파트", region: "대구 달서구 용산동", dong: "505동 806호",
      appraisal: "1억 3,000만", minPrice: "9,100만", rate: "70%",
      minValue: 9100,
      area: "59.99㎡ (18평형)", date: "2026-12-08", time: "10:00", status: "유찰 1회",
      trade: "", img: "assets/auction/seongseo5.jpg",
      note: "8층·성서산단 배후 소형. 월세 수요가 꾸준한 구간."
    },
    {
      band: "1", caseNo: "2026타경10300", court: "창원지법 김해지원",
      name: "어방동원아파트", region: "경남 김해시 어방동", dong: "508동 702호",
      appraisal: "1억 3,000만", minPrice: "1억 3,000만", rate: "100%",
      minValue: 13000,
      area: "71.64㎡ (21평형)", date: "2026-12-14", time: "10:00", status: "신건",
      trade: "", img: "assets/auction/eobang.jpg",
      note: "7층·21평형 신건. 김해 어방동 생활권."
    },
    {
      band: "05", caseNo: "2025타경510357", court: "인천지법 부천지원",
      name: "송림주택", region: "인천 부평구 부평동", dong: "101동 501호",
      appraisal: "1억 3,000만", minPrice: "6,370만", rate: "49%",
      minValue: 6370,
      area: "39.91㎡ (12평형)", date: "2026-12-16", time: "10:00", status: "재매각·유찰 2회",
      trade: "", img: "assets/auction/songrim.jpg",
      note: "재매각 + 대항력 표시 — 인수 보증금·배당 순위를 명세서로 먼저 확인."
    },
    {
      band: "05", caseNo: "2025타경3631", court: "부산지법",
      name: "강남아파트", region: "부산 사하구 장림동", dong: "5동 408호",
      appraisal: "1억 3,000만", minPrice: "9,100만", rate: "70%",
      minValue: 9100,
      area: "84.95㎡ (25평형)", date: "2026-12-17", time: "10:00", status: "유찰 1회",
      trade: "", img: "assets/auction/gangnam.jpg",
      note: "25평형을 9,100만에 — 사하구 실수요·월세 겸용으로 보기 좋은 구간."
    },
    {
      band: "00", caseNo: "2025타경513104", court: "인천지법 부천지원",
      name: "고은아파트", region: "인천 부평구 부평동", dong: "5층 503호",
      appraisal: "1억 3,000만", minPrice: "2,184만 9,000", rate: "17%",
      minValue: 2184.9,
      area: "39.4㎡ (11평형)", date: "2026-12-10", time: "10:00", status: "유찰 5회",
      trade: "", img: "assets/auction/goeun.jpg",
      note: "5회 유찰 초저가. 임차권등기·대항력 표시 — 인수 보증금이 최저가보다 클 수 있습니다."
    },
    {
      band: "00", caseNo: "2024타경85023", court: "수원지법",
      name: "루체스타", region: "수원 팔달구 고등동", dong: "1동 323호",
      appraisal: "1억 3,000만", minPrice: "367만 2,000", rate: "3%",
      minValue: 367.2,
      area: "14.89㎡ (4.5평형)", date: "2026-12-11", time: "10:00", status: "재매각·유찰 10회",
      trade: "", img: "assets/auction/luchestar.jpg",
      note: "10회 유찰·재매각, 선순위 임차권·대항력 — 권리 인수 위험이 커 초보자는 피하는 게 좋습니다."
    }
  ]
};
