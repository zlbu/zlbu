/* ============================================================
   즐부 허브 — 인테리어 문의 (독립 페이지 interior.html · 물건분석에서 이어짐)
   ------------------------------------------------------------
   1) 물건지 주소 — 물건분석에서 본 주소를 자동으로 넣고, 직접 고칠 수 있다
   2) 공종(철거·샷시·목공·도배·장판 …) 하나 선택
   3) 평형·면적 / 희망 공사 내용 / 희망 시기 / 메모
   4) 서버(/api/interior-vendor)가 그 지역·공종의 업체 1곳만 내려 준다
      · [업체 바꾸기] 같은 조건의 다음 업체로 순환
      · [인테리어 업체에게 문자로 보내기] sms:{전화번호}?body=...
      · [공유] Web Share API, 없으면 클립보드 복사
   업체 명단은 서버에만 있고 브라우저에는 지금 고른 한 곳만 남는다.
   ============================================================ */
(function () {
  "use strict";

  var root = document.getElementById("interiorCard");
  if (!root) return;

  var API_BASE = String(window.ZLBU_ANALYZE_API || window.ZLBU_LOAN_API || "https://zlbu-auction-api.vercel.app").replace(/\/+$/, "");
  var STORE_KEY = "zlbu_interior_inquiry_v1";
  var LOAN_KEY = "zlbu_loan_consult_v1";
  var STORE_TTL_MS = 24 * 60 * 60 * 1000; /* 24시간 뒤 자동 삭제 (loan.js와 같은 기준) */
  /* 예전 테스트로 저장했던 물건(원베일리101동1001호) — 어느 경로로 들어와도 화면에 다시 뜨지 않게 건다 */
  var STALE_RE = /원베일리/;

  function isStale(v) { return STALE_RE.test(String(v == null ? "" : v)); }
  var FALLBACK_TRADES = [
    { q: "전체", label: "전체" },
    { q: "철거", label: "철거" },
    { q: "샷시(창호)", label: "샷시·창호" },
    { q: "목공(문 문틀)", label: "목공·문" },
    { q: "도배", label: "도배" },
    { q: "장판", label: "장판" },
    { q: "타일", label: "타일" },
    { q: "욕실", label: "욕실" },
    { q: "싱크대", label: "싱크대" },
    { q: "조명(전기)", label: "조명·전기" },
    { q: "난방(배관)", label: "난방·배관" },
    { q: "필름", label: "필름" },
    { q: "청소", label: "청소" }
  ];

  var el = {
    address: document.getElementById("interiorAddress"),
    fromProp: document.getElementById("interiorFromProp"),
    addrMsg: document.getElementById("interiorAddrMsg"),
    trades: document.getElementById("interiorTrades"),
    area: document.getElementById("interiorArea"),
    areaEcho: document.getElementById("interiorAreaEcho"),
    work: document.getElementById("interiorWork"),
    workChips: document.getElementById("interiorWorkChips"),
    when: document.getElementById("interiorWhen"),
    whenChips: document.getElementById("interiorWhenChips"),
    memo: document.getElementById("interiorMemo"),
    region: document.getElementById("interiorVendorRegion"),
    why: document.getElementById("interiorVendorWhy"),
    card: document.getElementById("interiorVendorCard"),
    toggle: document.getElementById("interiorVendorToggle"),
    sms: document.getElementById("interiorSms"),
    share: document.getElementById("interiorShare"),
    copy: document.getElementById("interiorCopy"),
    reset: document.getElementById("interiorReset"),
    toast: document.getElementById("toast")
  };
  if (!el.address || !el.card) return;

  var state = {
    address: "",
    trade: "전체",
    area: "",
    work: "",
    when: "",
    memo: "",
    autoAddress: true,
    autoArea: true
  };

  /* 화면에 걸린 업체 1곳 — 서버 응답만 들고 있는다 */
  var found = { vendor: null, total: 0, index: 0, matchLevel: 0, matchNote: "", region: "", tradeLabel: "", loading: false, error: "", seq: 0, key: "" };
  var searchTimer = 0;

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

  function toast(msg, ok) {
    var t = el.toast;
    if (!t) return;
    t.textContent = msg;
    t.style.borderColor = ok === false ? "rgba(255, 122, 60, 0.55)" : "rgba(111, 206, 158, 0.5)";
    t.style.color = ok === false ? "#ffd9c6" : "#dcf7e8";
    t.classList.add("is-on");
    clearTimeout(toast.__t);
    toast.__t = setTimeout(function () { t.classList.remove("is-on"); }, 2800);
  }

  function copyText(text) {
    if (navigator.clipboard && navigator.clipboard.writeText && window.isSecureContext) {
      return navigator.clipboard.writeText(text).then(function () { return true; }, function () { return legacyCopy(text); });
    }
    return Promise.resolve(legacyCopy(text));
  }

  function legacyCopy(text) {
    try {
      var ta = document.createElement("textarea");
      ta.value = text;
      ta.setAttribute("readonly", "");
      ta.style.position = "fixed";
      ta.style.top = "-1000px";
      document.body.appendChild(ta);
      ta.select();
      var ok = document.execCommand && document.execCommand("copy");
      document.body.removeChild(ta);
      return !!ok;
    } catch (e) {
      return false;
    }
  }

  function isIOS() {
    var ua = navigator.userAgent || "";
    return /iPad|iPhone|iPod/.test(ua) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  }

  function smsLink(phone, body) {
    var num = String(phone || "").replace(/[^\d+]/g, "");
    return "sms:" + num + (isIOS() ? "&body=" : "?body=") + encodeURIComponent(String(body || ""));
  }

  function openSms(href) {
    try {
      var a = document.createElement("a");
      a.href = href;
      a.setAttribute("aria-hidden", "true");
      a.style.position = "fixed";
      a.style.left = "-9999px";
      document.body.appendChild(a);
      a.click();
      setTimeout(function () { if (a.parentNode) a.parentNode.removeChild(a); }, 1500);
    } catch (e) {
      try { window.location.href = href; } catch (e2) {}
    }
  }

  /* ------------------------------------------------------------
     저장 / 불러오기
     ------------------------------------------------------------ */
  function save() {
    try {
      localStorage.setItem(STORE_KEY, JSON.stringify({
        savedAt: Date.now(),
        address: state.address, trade: state.trade, area: state.area,
        work: state.work, when: state.when, memo: state.memo,
        autoAddress: state.autoAddress, autoArea: state.autoArea
      }));
    } catch (e) {}
  }

  function load() {
    try {
      var raw = localStorage.getItem(STORE_KEY);
      if (!raw) return;
      var s = JSON.parse(raw) || {};
      /* 24시간 자동 삭제: 저장 시각이 없거나(구버전 데이터) 24시간이 지났으면 삭제하고 불러오지 않는다 */
      if (typeof s.savedAt !== "number" || Date.now() - s.savedAt > STORE_TTL_MS) {
        try { localStorage.removeItem(STORE_KEY); } catch (e2) {}
        return;
      }
      ["address", "trade", "area", "work", "when", "memo"].forEach(function (k) {
        if (typeof s[k] === "string") state[k] = s[k];
      });
      if (typeof s.autoAddress === "boolean") state.autoAddress = s.autoAddress;
      if (typeof s.autoArea === "boolean") state.autoArea = s.autoArea;
      if (!state.trade) state.trade = "전체";
      /* 옛 테스트 물건이 저장돼 있으면 지우고, 물건분석 주소를 다시 따라가게 되돌린다 */
      var dropped = false;
      if (isStale(state.address)) { state.address = ""; dropped = true; }
      if (isStale(state.area)) { state.area = ""; dropped = true; }
      if (dropped) { state.autoAddress = true; state.autoArea = true; save(); }
    } catch (e) {}
  }

  /* 대출상담 서식에 남은 옛 테스트 물건도 여기서 같이 지운다 — 어느 페이지를 먼저 열어도 되게 */
  function cleanLoanStale() {
    try {
      var raw = localStorage.getItem(LOAN_KEY);
      if (!raw) return;
      var d = JSON.parse(raw);
      if (!d || typeof d !== "object") return;
      if (typeof d.savedAt !== "number" || Date.now() - d.savedAt > STORE_TTL_MS) {
        try { localStorage.removeItem(LOAN_KEY); } catch (e2) {}
        return;
      }
      var info = d.propInfo || null;
      var stale = isStale(d.propQuery) || isStale(d.basic) ||
        (info && (isStale(info.addr) || isStale(info.name) || isStale(info.caseNo)));
      if (!stale) return;
      d.propQuery = "";
      d.propInfo = null;
      d.prop = null;
      d.report = null;
      d.propSeed = null;
      d.propItemNo = 0;
      d.propItemCount = 0;
      d.propCaseNo = "";
      d.propState = "idle";
      d.propNote = "";
      d.area = "";
      d.basic = "";
      d.trades3m = "";
      d.kb = "";
      d.areaNote = "";
      localStorage.setItem(LOAN_KEY, JSON.stringify(d));
    } catch (e) {}
  }

  /* ------------------------------------------------------------
     물건분석 연동 — 물건 주소·면적
     ------------------------------------------------------------ */
  function propertyAddress() {
    try {
      var p = window.ZLBU_LOAN && window.ZLBU_LOAN.getProperty ? window.ZLBU_LOAN.getProperty() : null;
      if (p && p.addr && !isStale(p.addr)) return String(p.addr);
    } catch (e) {}
    /* 독립 페이지(interior.html)에는 loan.js 가 없으니 대출상담 서식에 저장된 물건 주소를 읽는다 */
    var d = storedLoan();
    var info = d && d.propInfo;
    if (info && info.addr && !isStale(info.addr)) return String(info.addr);
    return "";
  }

  function loanArea() {
    var node = document.getElementById("loanArea");
    if (node && node.value && !isStale(node.value)) return String(node.value).trim();
    var d = storedLoan();
    var a = d && typeof d.area === "string" ? d.area.trim() : "";
    return isStale(a) ? "" : a;
  }

  /* 대출상담 서식이 저장해 둔 마지막 물건 (독립 페이지에서 이어 쓰기) */
  function storedLoan() {
    try {
      var raw = localStorage.getItem(LOAN_KEY);
      if (!raw) return null;
      var d = JSON.parse(raw);
      if (!d || typeof d !== "object") return null;
      /* 대출 저장값도 24시간이 지났으면 삭제하고 읽지 않는다 */
      if (typeof d.savedAt !== "number" || Date.now() - d.savedAt > STORE_TTL_MS) {
        try { localStorage.removeItem(LOAN_KEY); } catch (e2) {}
        return null;
      }
      return d;
    } catch (e) { return null; }
  }

  /* ------------------------------------------------------------
     주소창 인자 — 물건분석에서 [인테리어 연결]로 이어질 때
     interior.html?addr=서울 송파구 석촌동 …&area=전용 59.61㎡ …
     ------------------------------------------------------------ */
  function urlParam(name) {
    try {
      return new URLSearchParams(window.location.search).get(name) || "";
    } catch (e) { return ""; }
  }

  function applyUrlParams() {
    var addr = String(urlParam("addr") || urlParam("address") || "").trim();
    var area = String(urlParam("area") || "").trim();
    if (isStale(addr)) addr = "";
    if (isStale(area)) area = "";
    var changed = false;
    if (addr && addr !== state.address) {
      state.address = addr;
      state.autoAddress = false; /* 넘어온 주소를 그대로 쓴다 */
      changed = true;
    }
    if (area && !state.area) {
      state.area = area;
      state.autoArea = false;
    }
    if (changed) save();
    return changed;
  }

  function applyAuto() {
    if (state.autoAddress) {
      var addr = propertyAddress();
      if (addr && addr !== state.address) {
        state.address = addr;
        if (el.address.value !== addr) el.address.value = addr;
        save();
        return true;
      }
    }
    return false;
  }

  function applyAutoArea() {
    if (!state.autoArea) return false;
    if (state.area) return false;
    var a = loanArea();
    if (!a) return false;
    state.area = a;
    if (el.area) el.area.value = a;
    save();
    return true;
  }

  /* ------------------------------------------------------------
     공종 칩
     ------------------------------------------------------------ */
  function paintTrades() {
    if (!el.trades) return;
    var on = state.trade || "전체";
    el.trades.innerHTML = FALLBACK_TRADES.map(function (t) {
      return '<button type="button" class="loan__chip' + (t.q === on ? " is-on" : "") +
        '" data-trade="' + esc(t.q) + '"' + (t.q === on ? ' aria-pressed="true"' : ' aria-pressed="false"') +
        ">" + esc(t.label) + "</button>";
    }).join("");
  }

  /* ------------------------------------------------------------
     업체 카드
     ------------------------------------------------------------ */
  function whyText() {
    if (found.loading && !found.vendor) return "조건에 맞는 업체를 찾는 중…";
    if (found.error) return found.error;
    if (!found.vendor) return "물건지 주소와 공종을 고르면 그 지역 업체 한 곳을 골라 드립니다.";
    var head = found.region || "전국";
    var trade = found.tradeLabel ? " · " + found.tradeLabel : "";
    var order = found.total > 1 ? " · 후보 " + found.total + "곳 중 " + (found.index + 1) + "번째" : " · 후보 1곳";
    var note = found.matchLevel >= 2 && found.matchNote ? " (" + found.matchNote + ")" : "";
    return head + trade + order + note;
  }

  function paintCard() {
    var v = found.vendor;

    if (el.region) {
      el.region.textContent = found.region || "지역 미지정";
    }
    if (el.why) el.why.textContent = whyText();

    if (v) {
      el.card.innerHTML =
        '<div class="loan__agent-name">' + esc(v.name) +
          '<span class="loan__agent-badge">' + esc(v.trade) + "</span>" +
        "</div>" +
        (v.address ? '<p class="interior__vendor-addr">' + esc(v.address) + "</p>" : "") +
        '<div class="loan__agent-row">' +
          '<a class="loan__agent-tel" href="tel:' + esc(v.phone) + '">' + esc(v.display) + "</a>" +
          '<button type="button" class="loan__agent-copy" data-copy-phone="' + esc(v.display) + '">번호 복사</button>' +
        "</div>";
    } else if (found.error) {
      el.card.innerHTML = '<p class="loan__agent-empty">' + esc(found.error) +
        ' <button type="button" class="loan__agent-retry" data-interior-retry>다시 찾기</button></p>';
    } else {
      el.card.innerHTML = '<p class="loan__agent-empty">' + esc(whyText()) + "</p>";
    }

    if (el.toggle) {
      var many = found.total > 1;
      el.toggle.hidden = !many;
      el.toggle.style.display = many ? "" : "none";
      el.toggle.disabled = found.loading;
      el.toggle.textContent = found.loading ? "바꾸는 중…" : "업체 바꾸기";
    }
  }

  /* ------------------------------------------------------------
     서버 조회 — /api/interior-vendor
     ------------------------------------------------------------ */
  function search(index) {
    var addr = String(state.address || "").trim();
    if (!addr) {
      found.seq++;
      found.vendor = null;
      found.total = 0;
      found.error = "";
      found.loading = false;
      found.region = "";
      paintCard();
      return;
    }

    var seq = ++found.seq;
    found.loading = true;
    found.error = "";
    if (!index) found.vendor = null;
    paintCard();

    var url = API_BASE + "/api/interior-vendor?address=" + encodeURIComponent(addr) +
      "&trade=" + encodeURIComponent(state.trade || "전체") +
      "&index=" + encodeURIComponent(index || 0);

    fetch(url, { cache: "no-store", headers: { Accept: "application/json" } })
      .then(function (res) {
        return res.json().catch(function () { return null; }).then(function (body) { return { ok: res.ok, body: body }; });
      })
      .then(function (r) {
        if (seq !== found.seq) return;
        var j = r.body;
        found.loading = false;
        if (!r.ok || !j || !j.ok) {
          found.vendor = null;
          found.total = 0;
          found.error = (j && j.message) || "업체를 찾지 못했습니다.";
          paintCard();
          return;
        }
        found.vendor = j.vendor || null;
        found.total = Number(j.total) || 0;
        found.index = Number(j.index) || 0;
        found.matchLevel = Number(j.matchLevel) || 0;
        found.matchNote = j.matchNote || "";
        found.region = (j.region && j.region.text) || "";
        found.tradeLabel = j.tradeLabel || "";
        found.key = found.vendor ? found.vendor.key : "";
        paintCard();
      })
      .catch(function () {
        if (seq !== found.seq) return;
        found.loading = false;
        found.vendor = null;
        found.error = "네트워크 때문에 업체를 찾지 못했습니다.";
        paintCard();
      });
  }

  function scheduleSearch(delay) {
    clearTimeout(searchTimer);
    searchTimer = setTimeout(function () { search(0); }, delay == null ? 450 : delay);
  }

  /* ------------------------------------------------------------
     문자·공유 내용
     ------------------------------------------------------------ */
  function lines() {
    var L = ["[인테리어 견적 문의]"];
    var addr = String(state.address || "").trim();
    var v = found.vendor;
    if (addr) L.push("· 물건지: " + addr);
    L.push("· 공종: " + (v && v.trade ? v.trade : (state.trade && state.trade !== "전체" ? state.trade : "전체")));
    if (state.area) L.push("· 평형/면적: " + state.area);
    if (state.work) L.push("· 희망 공사: " + state.work);
    if (state.when) L.push("· 희망 시기: " + state.when);
    if (state.memo) L.push("· 메모: " + state.memo);
    L.push("· 가능하시면 방문 견적과 비용을 알려 주세요.");
    L.push("- 즐부허브에서 보냄");
    return L;
  }

  function smsText() {
    return lines().join("\n");
  }

  function shareText() {
    var v = found.vendor;
    var L = lines().slice();
    if (v) {
      L.splice(1, 0, "· 업체: " + v.name + (v.region ? " (" + v.region + ")" : "") + " · " + v.display);
    }
    return L.join("\n");
  }

  /* ------------------------------------------------------------
     이벤트
     ------------------------------------------------------------ */
  el.address.addEventListener("input", function () {
    state.address = String(el.address.value || "").slice(0, 120);
    state.autoAddress = false;
    save();
    scheduleSearch();
  });

  if (el.fromProp) {
    el.fromProp.addEventListener("click", function () {
      var addr = propertyAddress();
      if (!addr) {
        toast("물건분석에서 물건을 먼저 조회하거나, 주소를 직접 넣어 주세요.", false);
        return;
      }
      state.address = addr;
      state.autoAddress = true;
      el.address.value = addr;
      save();
      search(0);
      toast("물건분석 주소를 넣었습니다");
    });
  }

  if (el.trades) {
    el.trades.addEventListener("click", function (ev) {
      var t = ev.target;
      while (t && t !== el.trades && !(t.getAttribute && t.getAttribute("data-trade") !== null)) t = t.parentNode;
      if (!t || t === el.trades) return;
      var v = t.getAttribute("data-trade");
      if (v === null || v === state.trade) return;
      state.trade = v;
      save();
      paintTrades();
      track("interior_trade", { trade: v });
      search(0);
    });
  }

  el.area.addEventListener("input", function () {
    state.area = String(el.area.value || "").slice(0, 60);
    state.autoArea = false;
    save();
  });

  el.work.addEventListener("input", function () {
    state.work = String(el.work.value || "").slice(0, 80);
    save();
    paintWorkChips();
  });

  el.when.addEventListener("input", function () {
    state.when = String(el.when.value || "").slice(0, 60);
    save();
    paintWhenChips();
  });

  el.memo.addEventListener("input", function () {
    state.memo = String(el.memo.value || "").slice(0, 80);
    save();
  });

  function chipPicker(box, inputNode, attr, key) {
    if (!box) return;
    box.addEventListener("click", function (ev) {
      var t = ev.target;
      while (t && t !== box && !(t.getAttribute && t.getAttribute(attr) !== null)) t = t.parentNode;
      if (!t || t === box) return;
      var v = t.getAttribute(attr);
      if (v === null) return;
      state[key] = state[key] === v ? "" : v;
      if (inputNode) inputNode.value = state[key];
      save();
      paintWorkChips();
      paintWhenChips();
    });
  }

  function paintWorkChips() {
    if (!el.workChips) return;
    var nodes = el.workChips.querySelectorAll("[data-work]");
    for (var i = 0; i < nodes.length; i++) {
      var on = nodes[i].getAttribute("data-work") === state.work;
      nodes[i].classList.toggle("is-on", on);
      nodes[i].setAttribute("aria-pressed", on ? "true" : "false");
    }
  }

  function paintWhenChips() {
    if (!el.whenChips) return;
    var nodes = el.whenChips.querySelectorAll("[data-when]");
    for (var i = 0; i < nodes.length; i++) {
      var on = nodes[i].getAttribute("data-when") === state.when;
      nodes[i].classList.toggle("is-on", on);
      nodes[i].setAttribute("aria-pressed", on ? "true" : "false");
    }
  }

  chipPicker(el.workChips, el.work, "data-work", "work");
  chipPicker(el.whenChips, el.when, "data-when", "when");

  if (el.toggle) {
    el.toggle.addEventListener("click", function () {
      if (found.loading || found.total < 2) return;
      track("interior_vendor_next", { region: found.region, index: (found.index + 1) % found.total });
      search((found.index + 1) % found.total);
    });
  }

  el.card.addEventListener("click", function (ev) {
    var t = ev.target;
    while (t && t !== el.card && !(t.getAttribute && (t.getAttribute("data-copy-phone") || t.hasAttribute("data-interior-retry")))) t = t.parentNode;
    if (!t || t === el.card) return;
    if (t.hasAttribute && t.hasAttribute("data-interior-retry")) {
      search(found.index || 0);
      return;
    }
    var v = t.getAttribute("data-copy-phone") || "";
    copyText(v).then(function (ok) {
      toast(ok ? "업체 번호 " + v + "를 복사했습니다." : "번호 복사가 막혔어요.", ok);
    });
  });

  if (el.sms) {
    el.sms.addEventListener("click", function () {
      if (!String(state.address || "").trim()) {
        toast("물건지 주소를 먼저 넣어 주세요.", false);
        el.address.focus();
        return;
      }
      var v = found.vendor;
      if (!v) {
        toast(found.loading ? "업체를 찾는 중입니다. 잠시 뒤 다시 눌러 주세요." : "먼저 업체를 찾아야 보낼 수 있습니다.", false);
        return;
      }
      var text = smsText();
      copyText(text);
      track("interior_sms", { region: found.region, trade: state.trade, order: found.index + 1 });
      openSms(smsLink(v.phone, text));
      toast(v.name + "(" + v.display + ")에게 문자를 엽니다. 앱이 안 열리면 [문자 내용 복사]를 눌러 주세요.");
    });
  }

  if (el.share) {
    el.share.addEventListener("click", function () {
      var text = shareText();
      var title = "인테리어 견적 문의" + (state.trade && state.trade !== "전체" ? " — " + state.trade : "");
      if (navigator.share) {
        copyText(text);
        navigator.share({ title: title, text: text }).then(function () {
          track("interior_share", { method: "sheet" });
        }, function (err) {
          if (err && err.name === "AbortError") return;
          toast("공유 창을 열지 못했습니다. 내용은 복사해 뒀습니다.");
        });
        return;
      }
      copyText(text).then(function (ok) {
        toast(ok ? "내용을 복사했습니다. 카카오톡 대화창에 붙여넣어 주세요." : "복사가 막혔어요. 내용을 길게 눌러 복사해 주세요.", ok);
        track("interior_share", { method: "copy", ok: !!ok });
      });
    });
  }

  if (el.copy) {
    el.copy.addEventListener("click", function () {
      copyText(smsText()).then(function (ok) {
        toast(ok ? "문자로 보낼 내용을 복사했습니다" : "복사가 막혔어요.", ok);
        track("interior_copy", { ok: !!ok });
      });
    });
  }

  if (el.reset) {
    el.reset.addEventListener("click", function () {
      var ok = true;
      try { ok = window.confirm("인테리어 문의 입력을 모두 지울까요?"); } catch (e) { ok = true; }
      if (!ok) return;
      state.address = "";
      state.trade = "전체";
      state.area = "";
      state.work = "";
      state.when = "";
      state.memo = "";
      state.autoAddress = true;
      state.autoArea = true;
      el.address.value = "";
      el.area.value = "";
      el.work.value = "";
      el.when.value = "";
      el.memo.value = "";
      found.seq++;
      found.vendor = null;
      found.total = 0;
      found.error = "";
      found.region = "";
      found.loading = false;
      try { localStorage.removeItem(STORE_KEY); } catch (e) {}
      paintTrades();
      paintWorkChips();
      paintWhenChips();
      paintCard();
      toast("입력값을 지웠습니다");
    });
  }

  /* 물건분석 결과가 새로 들어오면 자동으로 채운 주소·면적을 따라간다 */
  document.addEventListener("zlbu:analyze", function (ev) {
    var d = (ev && ev.detail) || {};
    if (d.loading) return;
    var r = d.report || null;
    if (!r || d.unknown) return;
    var changedAddr = applyAuto();
    var changedArea = applyAutoArea();
    if (changedAddr) search(0);
    if (changedArea && el.areaEcho) {
      el.areaEcho.textContent = "물건분석 면적을 넣었습니다 — 고쳐도 됩니다.";
      el.areaEcho.classList.add("is-filled");
    }
  });

  /* ------------------------------------------------------------
     시작
     ------------------------------------------------------------ */
  cleanLoanStale(); /* 옛 테스트 물건을 먼저 지우고 시작한다 */
  load();
  applyUrlParams(); /* 물건분석에서 넘어온 주소·면적이 저장값보다 우선 */

  if (el.address) el.address.value = state.address;
  if (el.area) el.area.value = state.area;
  if (el.work) el.work.value = state.work;
  if (el.when) el.when.value = state.when;
  if (el.memo) el.memo.value = state.memo;

  paintTrades();
  paintWorkChips();
  paintWhenChips();

  var autoAddrChanged = applyAuto();
  var autoAreaChanged = applyAutoArea();
  paintCard();

  if (state.address) search(0);
  else if (autoAddrChanged) search(0);

  if (autoAreaChanged && el.areaEcho) {
    el.areaEcho.textContent = "대출상담 서식의 면적을 넣었습니다 — 고쳐도 됩니다.";
    el.areaEcho.classList.add("is-filled");
  }

  /* 앱 곳곳에서 확인할 수 있게 */
  window.ZLBU_INTERIOR = {
    getState: function () { return state; },
    getVendor: function () {
      return {
        name: found.vendor ? found.vendor.name : "",
        phone: found.vendor ? found.vendor.phone : "",
        display: found.vendor ? found.vendor.display : "",
        trade: found.vendor ? found.vendor.trade : "",
        region: found.region,
        order: found.total ? found.index + 1 : 0,
        total: found.total,
        matchLevel: found.matchLevel,
        loading: found.loading,
        error: found.error
      };
    },
    smsText: smsText,
    smsHref: function () { return found.vendor ? smsLink(found.vendor.phone, smsText()) : ""; },
    search: search,
    setAddress: function (v) {
      state.address = String(v || "");
      state.autoAddress = false;
      if (el.address) el.address.value = state.address;
      save();
      search(0);
    },
    setTrade: function (v) {
      state.trade = String(v || "전체");
      save();
      paintTrades();
      search(0);
    }
  };
})();
