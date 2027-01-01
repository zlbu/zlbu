/* 즐부 허브 — 명예의 전당: 인원이 늘어도 항상 3줄 이하 (2027-01-01 지시)
 * ------------------------------------------------------------------
 *  · 숨김·더보기 버튼 없이 모든 이름을 항상 그대로 보여 준다.
 *  · 기본 크기(12.6px)로 실제 렌더된 줄 수(offsetTop 기준)가 3줄 이하면 아무것도 바꾸지 않는다.
 *  · 3줄을 넘으면 칩을 내용 폭으로 모으고(.is-compact) font-size 를 0.5px 씩 줄여
 *    실제 줄 수가 3줄 이하가 되는 가장 큰 크기를 고른다.
 *    하한은 7px 이고, 그 아래로도 넘치면 여백·자간만 마지막에 더 조인다.
 *  · 창 크기 변경(resize) · 탭 표시(zlbu:tab) · 명단 갱신(MutationObserver) ·
 *    폰트 로드 완료 때마다 다시 맞춘다.
 *  · index.html 의 챌린지 탭과 challenge.html 신청서가 같은 파일을 부른다.
 */
(function () {
  "use strict";

  var MAX_ROWS = 3;
  var BASE_FS = 12.6;
  var MIN_FS = 7;
  var STEP = 0.5;
  var BASE = { py: 10, px: 6, gap: 8, rad: 11 };
  var VARS = ["--hf-fs", "--hf-py", "--hf-px", "--hf-gap", "--hf-rad", "--hf-ls"];

  /* 실제 렌더된 줄 수 — 칩(li)들의 offsetTop 이 몇 가지인지 센다 */
  function rowsOf(box) {
    var lis = box.children;
    if (!lis.length) return 0;
    var tops = [];
    for (var i = 0; i < lis.length; i++) {
      var t = Math.round(lis[i].offsetTop);
      var seen = false;
      for (var j = 0; j < tops.length; j++) {
        if (Math.abs(tops[j] - t) <= 1) { seen = true; break; }
      }
      if (!seen) tops.push(t);
    }
    return tops.length;
  }

  /* 3줄 이하이고 가로 넘침도 없을 때만 true (넘침 허용 오차 1px) */
  function fits(box) {
    if (rowsOf(box) > MAX_ROWS) return false;
    return box.scrollWidth <= box.clientWidth + 1;
  }

  function clearVars(box) {
    for (var i = 0; i < VARS.length; i++) box.style.removeProperty(VARS[i]);
  }

  /* 단계별 크기 적용: stage 0 = 비례 축소, 1 = 바닥(7px)에서 여백 한 번 더, 2 = 최대 조임 */
  function setStyle(box, fs, stage) {
    var s = fs / BASE_FS;
    var py = Math.max(3, Math.round(BASE.py * s * 10) / 10);
    var px = Math.max(2, Math.round(BASE.px * s * 10) / 10);
    var gap = Math.max(2, Math.round(BASE.gap * s * 10) / 10);
    var rad = Math.max(6, Math.round(BASE.rad * s * 10) / 10);
    var ls = -0.01;
    if (stage >= 1) { py = Math.min(py, 4); px = Math.min(px, 2.5); gap = Math.min(gap, 3); ls = -0.02; }
    if (stage >= 2) { py = 3; px = 1.5; gap = 2; ls = -0.03; rad = 6; }
    box.style.setProperty("--hf-fs", fs + "px");
    box.style.setProperty("--hf-py", py + "px");
    box.style.setProperty("--hf-px", px + "px");
    box.style.setProperty("--hf-gap", gap + "px");
    box.style.setProperty("--hf-rad", rad + "px");
    box.style.setProperty("--hf-ls", ls + "em");
  }

  function fit(box) {
    if (!box || !box.children.length) return;
    if (!box.clientWidth) return; /* 숨겨진 탭 안 — 폭이 생기면 ResizeObserver 가 다시 부른다 */

    /* 1) 기본 크기(현재 모습)로 3줄 이하면 그대로 둔다 */
    box.classList.remove("is-compact");
    clearVars(box);
    box.removeAttribute("data-hall-fit");
    if (fits(box)) { box.setAttribute("data-hall-fit", "base"); return; }

    /* 2) 3줄을 넘으면 — 내용 폭 칩으로 모으고 글자를 0.5px 씩 줄여 가장 큰 크기를 찾는다 */
    box.classList.add("is-compact");
    var k, fs;
    for (k = 1; (fs = Math.round((BASE_FS - STEP * k) * 10) / 10) >= MIN_FS; k++) {
      setStyle(box, fs, 0);
      if (fits(box)) { box.setAttribute("data-hall-fit", fs.toFixed(1)); return; }
    }

    /* 3) 바닥(7px) — 여백·자간만 한 번 더 조여 본다 */
    setStyle(box, MIN_FS, 1);
    if (fits(box)) { box.setAttribute("data-hall-fit", "7.0-tight"); return; }
    setStyle(box, MIN_FS, 2);
    box.setAttribute("data-hall-fit", fits(box) ? "7.0-max-tight" : "floor-overflow");
  }

  function allLists() {
    return document.querySelectorAll(".hall__list");
  }

  function fitAll() {
    var lists = allLists();
    for (var i = 0; i < lists.length; i++) fit(lists[i]);
  }

  /* 같은 프레임에 몰린 요청은 한 번만 — 목록마다 대기 */
  var queue = [];
  var raf = window.requestAnimationFrame || function (fn) { return setTimeout(fn, 16); };
  function schedule(box) {
    if (!box || queue.indexOf(box) !== -1) return;
    queue.push(box);
    raf(function () {
      var list = queue.slice();
      queue.length = 0;
      for (var i = 0; i < list.length; i++) fit(list[i]);
    });
  }

  var widths = typeof WeakMap === "function" ? new WeakMap() : null;

  function watch(box) {
    if (!box || box.__hallFitWatched) return;
    box.__hallFitWatched = true;

    /* 서버 명단으로 다시 그려질 때(innerHTML 교체) */
    if (window.MutationObserver) {
      new MutationObserver(function () { schedule(box); }).observe(box, { childList: true });
    }
    /* 폭이 바뀔 때만 — 높이 변화(우리 자신의 축소)로는 다시 돌지 않게 한다 */
    if (window.ResizeObserver) {
      var ro = new ResizeObserver(function (entries) {
        var w = Math.round(entries[0].contentRect.width);
        if (widths && widths.get(box) === w) return;
        if (widths) widths.set(box, w);
        schedule(box);
      });
      ro.observe(box);
      if (widths) widths.set(box, Math.round(box.getBoundingClientRect().width));
    }
    schedule(box);
  }

  function init() {
    var lists = allLists();
    for (var i = 0; i < lists.length; i++) watch(lists[i]);
  }

  var rt;
  window.addEventListener("resize", function () {
    clearTimeout(rt);
    rt = setTimeout(fitAll, 120);
  });

  /* 홈 탭이 숨김 → 표시될 때 (app.js 가 쏘는 zlbu:tab) */
  window.addEventListener("zlbu:tab", function () {
    setTimeout(fitAll, 30);
  });

  window.addEventListener("load", fitAll);
  try {
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(fitAll);
  } catch (e) {}

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();

  window.ZlbuHallFit = { fit: fit, fitAll: fitAll, rowsOf: rowsOf };
})();
