/* 즐부 전자책·도구 카탈로그 — books.html 상품 목록(window.ZLBU_PRODUCTS)과
 * support.html 상단 「저서」 권수가 함께 보는 원본입니다. (2026-12-20)
 *
 *   - 가격·상태·표지는 이 파일만 고치면 books.html 화면과 support.html 숫자에 같이 반영됩니다.
 *     (서버 api/_lib/books.js 의 BOOKS 와 가격·id 를 맞춰 주세요 — 결제 금액은 서버가 다시 계산합니다.)
 *   - kind 기준 (support.html 「저서」 권수 = state "on" && kind "book")
 *       book     : 저서(전자책) — 권수에 센다. 영문판도 별도 전자책이라 각각 센다.
 *       template : 실전 템플릿·양식집(경매 30쪽, 계약서 10종) — 도구로 본다.
 *       tool     : ZIP 도구 세트(셀프등기 3종, 도구 3종)
 *       set      : 묶음 상품(경매근육+임대근육) — 같은 책을 두 번 세지 않도록 뺀다.
 *
 *   state: "on"   = 바로 구매(카드·간편결제)
 *          "soon" = 출간 준비(가격 미정, 문의)
 *          "store"= 외부 출판사·서점 판매(직접 판매 안 함)
 *   참고: books.html 이 [담기] 합계를 계산할 때 쓰는 price 와 서버 /api/payapp 의 priceFor 가 같아야 합니다.
 */
window.ZLBU_PRODUCTS = [
    { id: "gyeongmae", kind: "book", cat: "realty", state: "on", price: 7000, listPrice: 10000, listSrc: "교보 eBook",
      title: "경매근육", sub: "소유부터 임대까지 — 내 집 마련과 임대수익을 위한 기본기",
      meta: ["261쪽", "7부", "실전 도구 14개"], cover: "assets/book-gyeongmae.jpg",
      badge: "판매 중", badgeType: "on" },

    { id: "imdae", kind: "book", cat: "realty", state: "on", price: 7000, listPrice: 12000, listSrc: "교보 eBook",
      title: "임대근육", sub: "낙찰은 끝이 아닙니다. 월세가 들어와야 수익입니다",
      meta: ["244쪽", "7부 34장", "수익률 계산표"], cover: "assets/book-imdae.jpg?v=7",
      badge: "판매 중", badgeType: "on",
      stores: [
        ["교보문고 (22,000원)", "https://product.kyobobook.co.kr/detail/S000222176268"],
        ["부크크 (22,000원)", "https://bookk.co.kr/bookStore/6b17e8081c8d9ae615c5df53"]
      ] },

    { id: "set", kind: "set", cat: "realty", state: "on", price: 11000, listPrice: 22000, listSrc: "교보 eBook 2권 합", best: true,
      title: "근육 2부작 세트", sub: "『경매근육』 + 『임대근육』 + 도구 3종 세트(5,000원 상당 포함)",
      meta: ["PDF 2권", "도구 3종 포함"], badge: "세트", badgeType: "set" },

    /* 도구 3종 — 2026-12-09부터 따로 팔기 시작(5,000원). 세트(11,000원)·실행팩(19,000원)에는 값 없이 들어간다. */
    { id: "bonus3", kind: "tool", cat: "realty", state: "on", price: 5000, file: "ZIP",
      title: "도구 3종 세트", sub: "셀프등기 체크리스트 20항목 · 경매 임장표 엑셀 · 2부작 워크북·90일 달력",
      meta: ["PDF 2", "XLSX 1", "ZIP"], badge: "실전 도구", badgeType: "on" },

    /* 2026-12-08 만든 30쪽 실전 핸드북 — 교보 판매본이 아니라 취소선 정가가 없다. */
    { id: "auction30", kind: "template", cat: "realty", state: "on", price: 3000,
      title: "경매 전과정 실전 30쪽 템플릿",
      sub: "묻고, 보내고, 받아내는 30쪽 — 중개사 대화·낙찰 문자·명도 협상·소장까지 바로 쓰는 실전 대본",
      meta: ["30쪽", "6개 파트", "대화·문자 템플릿"], cover: "assets/book-auction30.jpg?v=3",
      badge: "실전 템플릿", badgeType: "on" },

    /* 2026-12-09 만든 계약서 양식집 — 부동산·돈거래 표준계약서 10종 + 작성법(92쪽). */
    { id: "contracts10", kind: "template", cat: "realty", state: "on", price: 3000,
      title: "계약서 템플릿 10종 + 작성법",
      sub: "주택·상가 임대차, 매매, 권리금, 전대차, 차용증, 용역, 해지 합의, 위임장, 분쟁 합의 — 쓰는 법과 양식",
      meta: ["92쪽", "실서식 10종", "체크리스트·특약 40선"], cover: "assets/book-contracts10.jpg?v=1",
      badge: "실전 양식", badgeType: "on" },

    /* 2026-12-09 셀프등기 자동완성 엑셀 3종 — ZIP 한 파일로 받습니다(공매·경매·일반매매 + 수정내역서). */
    { id: "selfreg3", kind: "tool", cat: "realty", state: "on", price: 10000, file: "ZIP",
      title: "셀프등기 자동완성 3종 세트",
      sub: "공매·경매·일반매매 서류를 한 파일에서 — 입력창 한 장만 채우면 신청서·취득세·봉투까지 완성",
      meta: ["엑셀 3개", "ZIP", "수식 자동완성"], cover: "assets/book-selfreg3.jpg?v=1",
      badge: "실전 도구", badgeType: "on" },

    /* 2026-12-11 교보 eBook 등록완료(판매중) — 서울 25개 자치구를 걸으며 쓴 도보 답사기.
       2026-12-16 교보 POD 종이책(상품코드 1400001338024 · ISBN 979-11-999929-7-9) 승인(판매중) — 종이책 링크 추가. */
    { id: "seoul", kind: "book", cat: "travel", state: "on", price: 7000, listPrice: 12000, listSrc: "교보 eBook",
      title: "서울 서울 서울", sub: "골목의 이름, 집값, 하룻밤의 방 — 스물다섯 구를 걸으며 쓴 도시 안내",
      meta: ["229쪽", "25개 구", "성곽길·왕릉 특별장"], cover: "assets/book-seoul.jpg?v=1",
      badge: "판매 중", badgeType: "on", storeLabel: "",   // 링크 글자에 eBook·종이책이 다 들어 있어 작은 라벨은 생략
      stores: [
        ["교보 eBook (12,000원)", "https://ebook-product.kyobobook.co.kr/dig/epd/ebook/E000013942406"],
        ["교보문고 (22,000원)", "https://product.kyobobook.co.kr/detail/S000222243060"]
      ] },

    /* 2026-12-23 전자책(PDF) 판매 중지 — 외부 서점 링크만 표기한다(state "store").
       전자책은 교보eBook·알라딘·예스24(각 10,000원), 종이책은 교보문고 컬러판 26,000원·흑백판 19,800원.
       기존 PDF 구매자의 다운로드 링크는 서버(api/_lib/books.js)의 am 레코드로 계속 열린다. */
    { id: "am", kind: "book", cat: "essay", state: "store",
      title: "아무것도 아닌 암(앎)", sub: "삶의 벼랑 끝에서 다시 일어서는 회복 서사",
      meta: ["361쪽", "eBook·종이책", "공저 리원"], cover: "assets/book-am.jpg",
      badge: "서점 판매", badgeType: "out", storeLabel: "서점 구매",
      stores: [
        ["교보eBook (10,000원)", "https://ebook-product.kyobobook.co.kr/dig/epd/ebook/E000013286133"],
        ["알라딘 eBook (10,000원)", "https://www.aladin.co.kr/shop/wproduct.aspx?ItemId=399508931"],
        ["예스24 eBook (10,000원)", "https://www.yes24.com/product/goods/193985247"],
        ["교보문고 컬러판 (26,000원)", "https://product.kyobobook.co.kr/detail/S000220705880"],
        ["교보문고 흑백판 (19,800원)", "https://product.kyobobook.co.kr/detail/S000220517099"]
      ] },

    /* 2026-12-20 전자책(PDF) 판매 중지 — 종이책 서점 링크만 표기한다(state "store").
       기존 PDF 구매자의 다운로드 링크는 서버(api/_lib/books.js)의 1eok 레코드로 계속 열린다. */
    { id: "1eok", kind: "book", cat: "realty", state: "store",
      title: "1억 근육", sub: "그 어떤 상황에서도 다시 일어설 수 있는 부의 기초 체력 — 쏭북스 출간 종이책",
      meta: ["296쪽", "종이책", "쏭북스 출간"], cover: "assets/book-1eok.jpg",
      badge: "종이책", badgeType: "out", storeLabel: "종이책 구매",
      stores: [
        ["교보문고 (19,800원)", "https://product.kyobobook.co.kr/detail/S000216210464"],
        ["알라딘 (19,800원)", "https://www.aladin.co.kr/shop/wproduct.aspx?ItemId=362152644"],
        ["예스24 (19,800원)", "https://www.yes24.com/product/goods/144484222"]
      ] },

    /* 2026-12-20 입시·수능 신간 4종 — 교보 eBook·예스24·부크크에 올린 전자책 PDF(컬러)와 같은 파일. 허브 판매가 7,000원. */
    /* 2026-12-22 교보 POD 종이책(상품코드 1400001341383 · ISBN 979-11-999929-9-3) 승인(판매중) — 종이책 링크 추가.
       교보 eBook 은 아직 검수중이라 링크 없음. */
    { id: "gs", kind: "book", cat: "exam", state: "on", price: 7000, listPrice: 12000, listSrc: "교보 eBook",
      title: "GS AI시대의 학생부와 대학입시", sub: "수능시험의 종말 — 5등급 내신·고교학점제, 자기 말로 설명하는 3년 생기부 설계서",
      meta: ["258쪽", "5대 계열 질문·답변 DB", "3년 커리큘럼"], cover: "assets/book-gs.jpg",
      badge: "판매 중", badgeType: "on",
      stores: [
        ["교보문고 (22,000원)", "https://product.kyobobook.co.kr/detail/S000222284782"]
      ] },

    { id: "oral", kind: "book", cat: "exam", state: "on", price: 7000, listPrice: 11000, listSrc: "교보 eBook",
      title: "AI시대 면접 구술 대비", sub: "지필평가는 부정행위, 모든 시험은 구술로 — 20년 입시 현장이 정리한 답변의 기술",
      meta: ["157쪽", "의대·KAIST·상위 15개 대학", "실전 답변 구조"], cover: "assets/book-oral.jpg?v=2",
      badge: "판매 중", badgeType: "on" },

    { id: "csat-en", kind: "book", cat: "exam", state: "on", price: 7000, listPrice: 12000, listSrc: "교보 eBook",
      title: "수능영어 29~40번 작살내기", sub: "단기간에 4등급을 2등급으로 만든 반복 심화 학습법",
      meta: ["294쪽", "10년 360문항", "정답·해설 분리"], cover: "assets/book-csat-en.jpg?v=2",
      badge: "판매 중", badgeType: "on" },

    { id: "csat-ko", kind: "book", cat: "exam", state: "on", price: 7000, listPrice: 12000, listSrc: "교보 eBook",
      title: "10년 수능국어 고전·현대 문학 기출 패턴 공부법", sub: "고전문학·현대문학 기출 전수 506문항",
      meta: ["298쪽", "506문항", "정답·해설 분리"], cover: "assets/book-csat-ko.jpg?v=2",
      badge: "판매 중", badgeType: "on" },

    /* 2026-12-20 영문판 2종 — Amazon KDP·Google Play($4.99)에 올린 책. 허브에서는 7,000원에 PDF 로 받는다. */
    { id: "seoul-en", kind: "book", cat: "travel", state: "on", price: 7000,
      title: "Seoul, Seoul, Seoul (English Edition)",
      sub: "Street names, apartment prices, and a room for the night — twenty-five districts on foot",
      meta: ["267쪽", "25 districts", "English Edition"], cover: "assets/book-seoul-en.jpg?v=1",
      badge: "English Edition", badgeType: "on", storeLabel: "",
      stores: [
        ["Amazon Kindle ($4.99)", "https://www.amazon.com/dp/B0HV29BS3K"]
      ] },

    { id: "comeback", kind: "book", cat: "realty", state: "on", price: 7000,
      title: "The Comeback Muscle (English Edition)",
      sub: "A Story About Losing Everything and the Everyday Habit That Brings It Back",
      meta: ["170쪽", "English Edition"], cover: "assets/book-comeback.jpg?v=1",
      badge: "English Edition", badgeType: "on", storeLabel: "",
      stores: [
        ["Amazon Kindle ($4.99)", "https://www.amazon.com/dp/B0HTKBJ8J8"]
      ] }
];
