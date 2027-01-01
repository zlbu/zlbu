/* 즐부 물건검색 챌린지 — 운영 연차 자동 표기 (2027-01-01 지시)
 * ------------------------------------------------------------------
 *  "챌린지는 해가 바뀔때마다 지금 3년 표기가 4년차 5년차로 표기되어 넘어가게 해줘. 27년이 4년차야."
 *  · 기준: 2024년 = 1년차 · 2025년 = 2년차 · 2026년 = 3년차 · 2027년 = 4년차 · 2028년 = 5년차 ...
 *  · 공식: yearNum = 한국 시간(Asia/Seoul) 연도 - 2023   (CHALLENGE_FIRST_YEAR = 2024)
 *  · 해가 바뀌는 순간은 한국 시간 1월 1일 00:00 (UTC 12-31 15:00).
 *    회차·집계 기준월(매달 1~7일은 지난달)과 달리 연차는 달력 연도 그대로 바꾼다 —
 *    2027-01-01~07 에도 기준월은 2026-12 이지만 운영 연차는 4년차다.
 *  · 명예의 전당 자격(24회 = 2년간)처럼 기간을 뜻하는 숫자는 건드리지 않는다. 이 유틸은 운영 연차 표기만 바꾼다.
 *  · 마크업에 붙이는 방법:
 *      <span data-challenge-year>4년차</span>            → "4년차" (기본)
 *      <span data-challenge-year="num">4</span>          → "4" (숫자만)
 *      <span data-challenge-year="phrase">4년차인 지금까지</span> → "4년차인 지금까지"
 *    HTML 에는 현재 연차를 정적 fallback 으로 적어 두고, 이 스크립트가 켜질 때 다시 칠한다.
 *  · 공개 API: window.ZLBU_CHALLENGE_YEAR = { yearOf(nowMs), labelOf(nowMs, "ko"|"en"), kstYearOf(nowMs), paint(nowMs) }
 */
(function (root, factory) {
  "use strict";
  var api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  if (root) root.ZLBU_CHALLENGE_YEAR = api;
  if (typeof document !== "undefined") {
    if (document.readyState === "loading") {
      document.addEventListener("DOMContentLoaded", function () { api.paint(); });
    } else {
      api.paint();
    }
  }
})(typeof window !== "undefined" ? window : (typeof globalThis !== "undefined" ? globalThis : this), function () {
  "use strict";

  var FIRST_YEAR = 2024;                 /* 2024년 = 1년차 → yearNum = KST연도 - 2023 */
  var KST_OFFSET_MS = 9 * 3600 * 1000;   /* Asia/Seoul = UTC+9 (서머타임 없음) */

  function msOf(nowMs) {
    if (nowMs == null) return Date.now();
    if (nowMs instanceof Date) return nowMs.getTime();
    return Number(nowMs);
  }

  function kstYearOf(nowMs) {
    return new Date(msOf(nowMs) + KST_OFFSET_MS).getUTCFullYear();
  }

  function yearOf(nowMs) {
    return kstYearOf(nowMs) - (FIRST_YEAR - 1);   /* = KST 연도 - 2023 */
  }

  function labelOf(nowMs, lang) {
    var n = yearOf(nowMs);
    return lang === "en" ? "Year " + n : n + "년차";
  }

  function paint(nowMs) {
    var n = yearOf(nowMs);
    if (typeof document === "undefined") return n;
    var label = labelOf(nowMs, "ko");
    var nodes = document.querySelectorAll("[data-challenge-year]");
    Array.prototype.forEach.call(nodes, function (el) {
      var kind = el.getAttribute("data-challenge-year") || "label";
      if (kind === "num") el.textContent = String(n);
      else if (kind === "phrase") el.textContent = label + "인 지금까지";
      else el.textContent = label;
    });
    return n;
  }

  return {
    FIRST_YEAR: FIRST_YEAR,
    kstYearOf: kstYearOf,
    yearOf: yearOf,
    labelOf: labelOf,
    paint: paint
  };
});
