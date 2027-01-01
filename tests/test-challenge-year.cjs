/* 챌린지 운영 연차 경계 단위 확인 — node tests/test-challenge-year.cjs
   2024년 = 1년차 · 2026년 = 3년차 · 2027년 = 4년차 · 2028년 = 5년차 (한국 시간 기준).
   2027-01-01 지시: "챌린지는 해가 바뀔때마다 지금 3년 표기가 4년차 5년차로 표기되어 넘어가게 해줘. 27년이 4년차야." */
const assert = require("node:assert/strict");
const cy = require("../challenge-year.js");

let pass = 0;
function eq(name, got, want) {
  assert.deepEqual(got, want, name + " — got " + JSON.stringify(got) + " want " + JSON.stringify(want));
  pass += 1;
  console.log("PASS " + name);
}

/* KST 표기 → UTC ms */
function kst(y, m, d, hh = 0, mm = 0) {
  return Date.UTC(y, m - 1, d, hh - 9, mm);
}

eq("2024-06-01 KST = 1년차", cy.yearOf(kst(2024, 6, 1, 0, 0)), 1);
eq("2025-01-01 KST = 2년차", cy.yearOf(kst(2025, 1, 1, 0, 0)), 2);
eq("2026-01-01 KST = 3년차", cy.yearOf(kst(2026, 1, 1, 0, 0)), 3);
eq("2026-12-31 23:59 KST = 3년차", cy.yearOf(kst(2026, 12, 31, 23, 59)), 3);
eq("2027-01-01 00:00 KST = 4년차", cy.yearOf(kst(2027, 1, 1, 0, 0)), 4);
eq("2027-01-01 00:00 KST = UTC 2026-12-31 15:00 → 4년차", cy.yearOf(Date.UTC(2026, 11, 31, 15, 0)), 4);
eq("UTC 2026-12-31 14:59 = KST 2026-12-31 23:59 → 3년차", cy.yearOf(Date.UTC(2026, 11, 31, 14, 59)), 3);
eq("2027-01-07 23:59 KST = 4년차 (기준월이 2026-12 여도)", cy.yearOf(kst(2027, 1, 7, 23, 59)), 4);
eq("2027-12-31 23:59 KST = 4년차", cy.yearOf(kst(2027, 12, 31, 23, 59)), 4);
eq("2028-01-01 00:00 KST = 5년차", cy.yearOf(kst(2028, 1, 1, 0, 0)), 5);
eq("2028-01-01 00:00 KST = UTC 2027-12-31 15:00 → 5년차", cy.yearOf(Date.UTC(2027, 11, 31, 15, 0)), 5);
eq("2029-01-01 KST = 6년차", cy.yearOf(kst(2029, 1, 1, 0, 0)), 6);

eq("label 2027 = 4년차", cy.labelOf(kst(2027, 1, 1, 0, 0)), "4년차");
eq("label 2028 = 5년차", cy.labelOf(kst(2028, 1, 1, 0, 0)), "5년차");
eq("label EN 2027 = Year 4", cy.labelOf(kst(2027, 1, 1, 0, 0), "en"), "Year 4");
eq("label EN 2028 = Year 5", cy.labelOf(kst(2028, 1, 1, 0, 0), "en"), "Year 5");

/* Date 객체·문자열도 허용 */
eq("Date 객체 2028-01-01 KST = 5년차", cy.yearOf(new Date(kst(2028, 1, 1, 0, 0))), 5);

console.log("TOTAL " + pass + " PASS " + pass + " FAIL 0");
