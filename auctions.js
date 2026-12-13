/* ============================================================
   즐부 허브 — 금액대별 추천경매 데이터 (매주 일요일 갱신)
   ------------------------------------------------------------
   갱신 방법: meta.updatedAt / meta.updatedLabel 을 새 날짜로 바꾸고
             items 배열만 새 물건으로 교체하면 화면이 그대로 따라갑니다.
   필드
     band      "10"(10억 이상) "59"(5~9억대) "45"(4~5억대) "23"(2~3억대)
               "1"(1억대) "05"(5천~1억) "00"(1천~4천대)
     caseNo    타경번호 (예: 2026타경10525)
     court     관할 법원
     name      단지명 / region 시·군·구 동 / dong 동·호수
     appraisal 감정가 / minPrice 최저매각가 / rate 최저가율
     area      면적 / date 매각기일 / time 시간 / status 진행상태
     households 총세대수
     trade     월 실거래 확인값 (예: "6월 2 · 7월 2 · 8월 2 · 9월 4 · 10월 3 · 11월 2건")
     img       assets/auction/ 상대경로, 없으면 "" (단지명 타일 표시)
     note      특이사항
   ============================================================ */
window.ZLBU_AUCTIONS = {
  meta: {
    updatedAt: "2026-12-13",
    updatedLabel: "2026.12.13 업데이트",
    cycle: "매주 일요일 자동 갱신",
    source: "",
    guide: "금액대는 해당 평형 최근 매매 실거래가 기준입니다. 입찰 전 매각물건명세서·현황조사서를 꼭 다시 보세요.",
    rule: ""
  },
  bands: [
    { key: "00", label: "1천~4천대", desc: "1천만 ~ 5천만" },
    { key: "05", label: "5천~1억", desc: "5천만 ~ 1억" },
    { key: "1", label: "1억대", desc: "1억 ~ 2억" },
    { key: "23", label: "2~3억대", desc: "2억 ~ 4억" },
    { key: "45", label: "4~5억대", desc: "4억 ~ 5억" },
    { key: "59", label: "5~9억대", desc: "5억 ~ 10억" },
    { key: "10", label: "10억 이상", desc: "상한 없음" }
  ],
  items: [
    {
      band: "00", caseNo: "2025타경562", court: "김천지원",
      name: "고아에덴타운", region: "경상북도 구미시 고아읍", dong: "3동 11층 1108호",
      appraisal: "5,300만", minPrice: "3,710만", rate: "70%",
      minValue: 3710, households: 946,
      area: "전용 60.00㎡ (18.15평)", date: "2026-12-16", time: "10:00", status: "유찰 1회",
      trade: "12월 4,100만 · 10월 5,600만 · 9월 5,400만",
      img: "assets/auction/goaeden1213.jpg",
      note: "946세대·1999년 준공. 최저가 3,710만 원은 KB시세 5,000만 원보다 26% 낮습니다. 대항력 임차인 표시 없음(입찰 전 매각물건명세서로 확인)."
    },
    {
      band: "00", caseNo: "2025타경455", court: "군산지원",
      name: "세경아파트", region: "전북특별자치도 군산시 나운동", dong: "204동 10층 1005호",
      appraisal: "6,500만", minPrice: "4,550만", rate: "70%",
      minValue: 4550, households: 1186,
      area: "전용 53.82㎡ (16.28평)", date: "2026-12-21", time: "10:00", status: "유찰 1회",
      trade: "12월 4,300만 · 11월 5,450만·5,500만",
      img: "assets/auction/sekyung1213.jpg",
      note: "1,186세대·2002년 준공. 최저가 4,550만 원은 KB시세 5,450만 원보다 17% 낮습니다. 대항력 임차인 표시 없음(입찰 전 매각물건명세서로 확인)."
    },
    {
      band: "00", caseNo: "2026타경219", court: "광주지법 순천지원",
      name: "선미태인하이츠아파트", region: "전라남도 광양시 태인동", dong: "101동 1층 110호",
      appraisal: "3,200만", minPrice: "2,240만", rate: "70%",
      minValue: 2240, households: 230,
      area: "전용 59.89㎡ (18.12평) · 공급 23평형", date: "2027-01-11", time: "10:00", status: "유찰 1회",
      trade: "12월 3,450만 · 8월 3,000만 · 6월 3,300만",
      img: "assets/auction/seonmi1213.jpg",
      note: "230세대·1995년 준공. 최저가 2,240만 원은 KB시세 2,700만 원보다 17% 낮습니다. 대항력 임차인 표시 없음(입찰 전 매각물건명세서로 확인)."
    },
    {
      band: "00", caseNo: "2026타경1027", court: "대구지법",
      name: "창신황제타운", region: "경상북도 경산시 진량읍", dong: "102동 6층 608호",
      appraisal: "6,400만", minPrice: "4,480만", rate: "70%",
      minValue: 4480, households: 1112,
      area: "전용 59.91㎡ (18.12평)", date: "2026-12-14", time: "10:00", status: "유찰 1회",
      trade: "12월 4,500만 · 11월 6,300만 · 10월 5,200만",
      img: "assets/auction/changsin-hwangje-1213.jpg",
      note: "1,112세대·1996년 준공. 최저가 4,480만 원은 KB시세 5,750만 원보다 22% 낮습니다. 대항력 임차인 표시 없음(입찰 전 매각물건명세서로 확인)."
    },
    {
      band: "00", caseNo: "2026타경100216", court: "부산지법 서부지원",
      name: "다송아파트", region: "부산광역시 사하구 다대동", dong: "101동 9층 902호",
      appraisal: "5,900만", minPrice: "4,130만", rate: "70%",
      minValue: 4130, households: 500,
      area: "전용 41.27㎡ (12.48평)", date: "2026-12-15", time: "10:00", status: "유찰 1회",
      trade: "11월 5,350만 · 8월 5,400만 · 7월 4,700만",
      img: "assets/auction/dasong1213.jpg",
      note: "500세대·1995년 준공. 최저가 4,130만 원은 KB시세 5,750만 원보다 28% 낮습니다. 대항력 임차인 표시 없음(입찰 전 매각물건명세서로 확인)."
    },
    {
      band: "05", caseNo: "2025타경974", court: "서산지원",
      name: "송산중명아파트", region: "충청남도 당진시 송산면", dong: "101동 17층 1703호",
      appraisal: "6,900만", minPrice: "4,830만", rate: "70%",
      minValue: 4830, households: 402,
      area: "전용 59.34㎡ (17.95평)", date: "2027-01-05", time: "10:00", status: "유찰 1회",
      trade: "11월 6,300만 · 10월 6,700만 · 9월 5,500만",
      img: "assets/auction/songsan-jungmyung-1213.jpg",
      note: "402세대·1997년 준공. 최저가 4,830만 원은 KB시세 6,000만 원보다 19% 낮습니다. 대항력 임차인 표시 없음(입찰 전 매각물건명세서로 확인)."
    },
    {
      band: "05", caseNo: "2025타경12956", court: "울산지법",
      name: "우방아파트", region: "울산광역시 북구 천곡동", dong: "101동 1층 104호",
      appraisal: "6,900만", minPrice: "4,830만", rate: "70%",
      minValue: 4830, households: 750,
      area: "전용 49.50㎡ (14.97평)", date: "2026-12-23", time: "10:00", status: "유찰 1회",
      trade: "12월 6,500만·5,950만 · 11월 6,400만",
      img: "assets/auction/woobang-ulsan-1213.jpg",
      note: "750세대·1998년 준공. 최저가 4,830만 원은 KB시세 6,500만 원보다 26% 낮습니다. 대항력 임차인 표시 없음(입찰 전 매각물건명세서로 확인)."
    },
    {
      band: "05", caseNo: "2026타경4077", court: "대구지법 서부지원",
      name: "논공성원아파트", region: "대구광역시 달성군 논공읍", dong: "4동 21층 2113호",
      appraisal: "5,800만", minPrice: "4,060만", rate: "70%",
      minValue: 4060, households: 1364,
      area: "전용 59.34㎡ (17.95평)", date: "2027-01-12", time: "10:00", status: "유찰 1회",
      trade: "12월 5,250만 · 11월 5,400만·6,100만",
      img: "assets/auction/nongong1213.jpg",
      note: "1,364세대·1996년 준공. 최저가 4,060만 원은 KB시세 5,450만 원보다 26% 낮습니다. 선순위 전세권 등재 — 인수 여부를 매각물건명세서로 확인하세요."
    },
    {
      band: "05", caseNo: "2026타경50017", court: "광주지법 순천지원",
      name: "성호아파트", region: "전라남도 광양시 중동", dong: "105동 15층 1508호",
      appraisal: "6,300만", minPrice: "4,410만", rate: "70%",
      minValue: 4410, households: 1362,
      area: "전용 59.94㎡ (18.13평)", date: "2026-12-14", time: "10:00", status: "유찰 1회",
      trade: "12월 4,900만 · 11월 5,200만 · 10월 6,250만",
      img: "assets/auction/sungho-gwangyang-1213.jpg",
      note: "1,362세대. 최저가 4,410만 원은 KB시세 5,350만 원보다 18% 낮습니다. 대항력 있는 임차인 표시가 있어 인수 보증금을 확인하세요."
    },
    {
      band: "1", caseNo: "2026타경10343", court: "천안지원",
      name: "안서코아루", region: "충청남도 천안시 동남구 안서동", dong: "104동 2층 201호",
      appraisal: "1억 6,000만", minPrice: "1억 1,200만", rate: "70%",
      minValue: 11200, households: 276,
      area: "전용 54.44㎡ (16.47평)", date: "2026-12-15", time: "10:00", status: "유찰 1회",
      trade: "9월 1억 9,500만 · 8월 1억 7,000만 · 7월 1억 8,800만",
      img: "assets/auction/anseo-coaru-1213.jpg",
      note: "276세대·2018년 준공. 최저가 1억 1,200만 원은 KB시세 1억 9,250만 원보다 42% 낮습니다. 대항력 임차인 표시 없음(입찰 전 매각물건명세서로 확인)."
    },
    {
      band: "1", caseNo: "2026타경10647", court: "천안지원",
      name: "아산배방금호어울림아파트", region: "충청남도 아산시 배방읍", dong: "101동 1층 101호",
      appraisal: "1억 6,100만", minPrice: "1억 1,270만", rate: "70%",
      minValue: 11270, households: 410,
      area: "전용 85.00㎡ (25.71평)", date: "2027-01-11", time: "10:00", status: "유찰 1회",
      trade: "11월 1억 5,500만 · 10월 1억 8,000만",
      img: "assets/auction/kumho-eoulrim-1213.jpg",
      note: "410세대. 최저가 1억 1,270만 원은 KB시세 1억 7,000만 원보다 34% 낮습니다. 대항력 임차인 표시 없음(입찰 전 매각물건명세서로 확인)."
    },
    {
      band: "1", caseNo: "2026타경50450", court: "수원지법 안산지원",
      name: "한양3차산호아파트", region: "경기도 안산시 단원구 선부동", dong: "102동 8층 810호",
      appraisal: "1억 8,600만", minPrice: "1억 3,020만", rate: "70%",
      minValue: 13020, households: 1086,
      area: "전용 42.62㎡ (12.89평)", date: "2026-12-31", time: "10:30", status: "유찰 1회",
      trade: "10월 1억 6,300만·1억 9,500만 · 8월 1억 8,500만",
      img: "assets/auction/hanyang3-1213.jpg",
      note: "1,086세대. 최저가 1억 3,020만 원은 KB시세 1억 6,750만 원보다 22% 낮습니다. 대항력 있는 임차인 표시가 있어 인수 보증금을 확인하세요."
    },
    {
      band: "23", caseNo: "2026타경10002", court: "천안지원",
      name: "청당마을벽산블루밍아파트", region: "충청남도 천안시 동남구 청당동", dong: "103동 1층 104호",
      appraisal: "2억 800만", minPrice: "1억 4,560만", rate: "70%",
      minValue: 14560, households: 1647,
      area: "전용 84.57㎡ (25.58평)", date: "2026-12-15", time: "10:00", status: "유찰 1회",
      trade: "10월 2억 2,000만·2억 1,500만 · 9월 2억 1,800만",
      img: "assets/auction/cheongdang-1213.jpg",
      note: "1,647세대·2007년 준공. 최저가 1억 4,560만 원은 KB시세 2억 4,000만 원보다 39% 낮습니다. 대항력 임차인 표시 없음(입찰 전 매각물건명세서로 확인)."
    },
    {
      band: "23", caseNo: "2026타경10347", court: "천안지원",
      name: "배방6차한성필하우스", region: "충청남도 아산시 배방읍", dong: "604동 9층 905호",
      appraisal: "2억 4,800만", minPrice: "1억 7,360만", rate: "70%",
      minValue: 17360, households: 511,
      area: "전용 59.98㎡ (18.14평)", date: "2026-12-15", time: "10:00", status: "유찰 1회",
      trade: "11월 2억 2,900만 · 10월 2억 2,700만·2억 2,750만",
      img: "assets/auction/baebang-hansung-1213.jpg",
      note: "511세대. 최저가 1억 7,360만 원은 KB시세 2억 2,000만 원보다 21% 낮습니다. 대항력 임차인 표시 없음(입찰 전 매각물건명세서로 확인)."
    },
    {
      band: "23", caseNo: "2025타경21120", court: "원주지원",
      name: "남원주두산위브아파트", region: "강원특별자치도 원주시 흥업면", dong: "106동 7층 703호",
      appraisal: "2억 2,500만", minPrice: "1억 5,750만", rate: "70%",
      minValue: 15750, households: 627,
      area: "전용 84.86㎡ (25.67평)", date: "2026-12-14", time: "10:00", status: "유찰 1회",
      trade: "12월 2억 400만 · 11월 2억 600만 · 10월 2억 3,400만",
      img: "assets/auction/namwonju-doosan-1213.jpg",
      note: "627세대·2009년 준공. 최저가 1억 5,750만 원은 KB시세 2억 1,500만 원보다 27% 낮습니다. 대항력 임차인 표시 없음(입찰 전 매각물건명세서로 확인)."
    },
    {
      band: "23", caseNo: "2026타경10243", court: "천안지원",
      name: "이편한세상두정2차", region: "충청남도 천안시 서북구 두정동", dong: "104동 9층 901호",
      appraisal: "3억 2,800만", minPrice: "2억 2,960만", rate: "70%",
      minValue: 22960, households: 848,
      area: "전용 84.66㎡ (25.61평)", date: "2026-12-22", time: "10:00", status: "유찰 1회",
      trade: "11월 2억 2,500만·2억 5,500만 · 9월 2억 2,300만",
      img: "assets/auction/dujeong2-1213.jpg",
      note: "848세대·2013년 준공. 최저가 2억 2,960만 원은 KB시세 3억 4,000만 원보다 32% 낮습니다. 대항력 임차인 표시 없음(입찰 전 매각물건명세서로 확인)."
    },
    {
      band: "45", caseNo: "2025타경72646", court: "남양주지원",
      name: "평내마을중흥에스-클래스", region: "경기도 남양주시 평내동", dong: "2001동 2층 203호",
      appraisal: "4억 5,700만", minPrice: "3억 1,990만", rate: "70%",
      minValue: 31990, households: 942,
      area: "전용 121.85㎡ (36.86평)", date: "2026-12-15", time: "10:30", status: "유찰 1회",
      trade: "9월 4억 8,000만 · 4월 4억 7,000만",
      img: "assets/auction/pyeongnae-jungheung-1213.jpg",
      note: "942세대·2005년 준공. 최저가 3억 1,990만 원은 KB시세 5억 원보다 36% 낮습니다. 대항력 임차인 표시 없음(입찰 전 매각물건명세서로 확인)."
    },
    {
      band: "45", caseNo: "2026타경503299", court: "인천지법",
      name: "연수1차우성아파트", region: "인천광역시 연수구 연수동", dong: "103동 14층 1406호",
      appraisal: "4억 8,300만", minPrice: "3억 3,810만", rate: "70%",
      minValue: 33810, households: 1088,
      area: "전용 101.97㎡ (30.85평)", date: "2026-12-14", time: "10:00", status: "유찰 1회",
      trade: "11월 4억 7,000만 · 8월 4억 2,000만",
      img: "assets/auction/yeonsu-woosung-1213.jpg",
      note: "1,088세대·1994년 준공. 최저가 3억 3,810만 원은 KB시세 4억 6,500만 원보다 27% 낮습니다. 2회차 낙찰 후 대금 미납으로 다시 나온 물건입니다."
    },
    {
      band: "59", caseNo: "2026타경20239", court: "남양주지원",
      name: "남양주덕소동부센트레빌", region: "경기도 남양주시 와부읍", dong: "101동 6층 605호",
      appraisal: "8억 700만", minPrice: "5억 6,490만", rate: "70%",
      minValue: 56490, households: 1220,
      area: "전용 134.04㎡ (40.55평)", date: "2026-12-15", time: "10:30", status: "유찰 1회",
      trade: "10월 6억 8,000만·6억 4,000만 · 9월 6억 3,500만",
      img: "assets/auction/deokso-dongbu-1213.jpg",
      note: "1,220세대·2006년 준공. 최저가 5억 6,490만 원은 KB시세 6억 5,500만 원보다 14% 낮습니다. 대항력 임차인 표시 없음(입찰 전 매각물건명세서로 확인)."
    },
    {
      band: "59", caseNo: "2026타경10589", court: "서울북부지법",
      name: "중계그린아파트", region: "서울특별시 노원구 중계동", dong: "122동 15층 1503호",
      appraisal: "6억 2,200만", minPrice: "4억 9,760만", rate: "80%",
      minValue: 49760, households: 3481,
      area: "전용 49.50㎡ (14.97평)", date: "2027-01-26", time: "10:00", status: "유찰 1회",
      trade: "11월 7억 5,000만·7억 2,000만 · 7억 900만",
      img: "assets/auction/junggye-green-1213.jpg",
      note: "3,481세대. 최저가 4억 9,760만 원은 KB시세 7억 원보다 29% 낮습니다. 대항력 임차인 표시 없음(입찰 전 매각물건명세서로 확인)."
    },
    {
      band: "10", caseNo: "2025타경51854", court: "성남지원",
      name: "판교원마을", region: "경기도 성남시 분당구 판교동", dong: "1203동 3층 304호",
      appraisal: "17억 8,000만", minPrice: "12억 4,600만", rate: "70%",
      minValue: 124600, households: 1045,
      area: "전용 115.87㎡ (35.05평)", date: "2027-01-11", time: "10:00", status: "유찰 1회",
      trade: "11월 15억 7,800만 · 10월 15억 6,500만·16억",
      img: "assets/auction/pangyo-won-1213.jpg",
      note: "1,045세대·2009년 준공. 최저가 12억 4,600만 원은 KB시세 18억 5,000만 원보다 33% 낮습니다. 재매각 물건입니다."
    }
  ]
};
