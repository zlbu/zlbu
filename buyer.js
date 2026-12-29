/* 즐부 허브 — 전자책·도구를 사기 전에 이름과 이메일을 받는 창
 *
 *   window.zlbuBuyer.ask({ items: ["『경매근육』"], total: "7,000원" })
 *     → Promise<{ name, email } | null>    (취소하거나 닫으면 null)
 *
 * 전화번호는 받지 않는다. 이름·이메일만 받아 /api/payapp 으로 보내고, 서버가 주문 기록
 * (books/orders/<주문번호>.json)에 남긴다. 적은 값은 이 기기에만(zlbu.buyer) 남겨
 * 다음 구매 때 미리 채워 둔다 — 서버로 따로 보내지 않는다.
 */
(function () {
  "use strict";
  if (window.zlbuBuyer) return;

  var STORE = "zlbu.buyer";
  var CSS_ID = "zbx-css";

  var CSS =
    ".zbx-ov{position:fixed;inset:0;z-index:95;display:flex;align-items:flex-end;justify-content:center;" +
    "background: rgba(255,255,255,0.74);-webkit-backdrop-filter:blur(3px);backdrop-filter:blur(3px);" +
    "animation:zbxIn .16s ease-out}" +
    "@media (min-width:640px){.zbx-ov{align-items:center}}" +
    ".zbx{width:100%;max-width:440px;margin:0 auto;background: var(--card,#ffffff);" +
    "border: 1px solid var(--line,rgba(174,132,44,0.207));border-bottom:0;" +
    "border-radius:20px 20px 0 0;padding:20px 20px calc(18px + env(safe-area-inset-bottom,0px));" +
    "box-shadow: 0 -18px 48px -20px rgba(27,40,66,0.27);color: var(--text,#132036);" +
    "font-family:var(--font,-apple-system,BlinkMacSystemFont,\"Apple SD Gothic Neo\",\"Noto Sans KR\",sans-serif);" +
    "letter-spacing:-.01em;animation:zbxUp .2s ease-out}" +
    "@media (min-width:640px){.zbx{border: 1px solid var(--line,rgba(174,132,44,0.207));border-radius:20px}}" +
    ".zbx__grip{width:38px;height:4px;border-radius:2px;background: #ffffff;margin:-6px auto 12px}" +
    "@media (min-width:640px){.zbx__grip{display:none}}" +
    ".zbx__h{margin:0;font-size:17px;font-weight:800;line-height:1.35}" +
    ".zbx__s{margin:5px 0 0;font-size:12.4px;color: var(--muted,#3a475d);line-height:1.5}" +
    ".zbx__sum{margin:12px 0 0;padding:10px 12px;border-radius:12px;background: #ffffff;" +
    "border: 1px solid var(--line-soft,rgba(26,42,70,0.063));display:flex;gap:10px;align-items:baseline;justify-content:space-between;" +
    "font-size:12.4px;color: var(--muted,#3a475d)}" +
    ".zbx__sum b{color: var(--gold-light,#7d5a12);font-size:14px;font-weight:800;white-space:nowrap}" +
    ".zbx__sum span{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}" +
    ".zbx__f{margin-top:14px}" +
    ".zbx__l{display:block;font-size:11.6px;font-weight:700;color: var(--muted,#3a475d);margin:0 0 5px}" +
    ".zbx__i{width:100%;padding:12px 13px;border-radius:12px;border: 1px solid rgba(26,42,70,0.117);" +
    "background: rgba(255,255,255,0.72);color: var(--text,#132036);font:inherit;font-size:15px;line-height:1.3;" +
    "-webkit-appearance:none;appearance:none;outline:none;transition:border-color .15s,box-shadow .15s}" +
    ".zbx__i::placeholder{color: #5b687f}" +
    ".zbx__i:focus{border-color: rgba(174,132,44,0.69);box-shadow: 0 0 0 3px rgba(174,132,44,0.07)}" +
    ".zbx__i[aria-invalid='true']{border-color: rgba(196,110,62,0.75)}" +
    ".zbx__row+.zbx__row{margin-top:10px}" +
    ".zbx__e{margin:5px 0 0;font-size:11.6px;font-weight:700;color: #a8450f;line-height:1.4;min-height:0}" +
    ".zbx__e:empty{display:none}" +
    ".zbx__note{margin:12px 0 0;font-size:10.8px;line-height:1.5;color: var(--muted-2,#4a5870)}" +
    ".zbx__refund{margin:6px 0 0;font-size:10.8px;line-height:1.5;color: var(--muted-2,#4a5870)}" +
    ".zbx__b{display:flex;gap:8px;margin-top:16px}" +
    ".zbx__b button{border:0;cursor:pointer;font:inherit;border-radius:12px;padding:13px 16px;font-weight:800;" +
    "-webkit-tap-highlight-color:transparent}" +
    ".zbx__no{flex:0 0 auto;background: #ffffff;color: var(--muted,#3a475d);font-size:13.5px}" +
    ".zbx__ok{flex:1 1 auto;background:linear-gradient(180deg,var(--gold-light,#f3dda6),var(--gold,#d9b25f));" +
    "color:#1a1206;font-size:15px;box-shadow: 0 8px 20px -12px rgba(174,132,44,0.4)}" +
    ".zbx__ok:disabled{opacity:.65}" +
    "@keyframes zbxUp{from{transform:translateY(14px);opacity:0}to{transform:none;opacity:1}}" +
    "@keyframes zbxIn{from{opacity:0}to{opacity:1}}" +
    "@media (prefers-reduced-motion:reduce){.zbx,.zbx-ov{animation:none}}";

  function recall() {
    try {
      var o = JSON.parse(localStorage.getItem(STORE) || "null");
      return o && typeof o === "object" ? o : {};
    } catch (e) {
      return {};
    }
  }

  function remember(name, email) {
    try {
      localStorage.setItem(STORE, JSON.stringify({ name: name, email: email, at: Date.now() }));
    } catch (e) {}
  }

  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }

  var EMAIL_RE = /^[^@\s]+@[^@\s]+\.[^@\s]{2,}$/;

  function ask(opts) {
    opts = opts && typeof opts === "object" ? opts : {};
    return new Promise(function (resolve) {
      if (!document.getElementById(CSS_ID)) {
        var st = document.createElement("style");
        st.id = CSS_ID;
        st.textContent = CSS;
        document.head.appendChild(st);
      }

      var saved = recall();
      var label = Array.isArray(opts.items) && opts.items.length
        ? (opts.items.length > 1 ? opts.items.length + "개 · " + opts.items.slice(0, 2).join(", ") + (opts.items.length > 2 ? " 외" : "") : opts.items[0])
        : "";
      var sum = label
        ? '<div class="zbx__sum"><span>' + esc(label) + "</span>" + (opts.total ? "<b>" + esc(opts.total) + "</b>" : "") + "</div>"
        : "";

      var ov = document.createElement("div");
      ov.className = "zbx-ov";
      ov.setAttribute("role", "dialog");
      ov.setAttribute("aria-modal", "true");
      ov.setAttribute("aria-label", "구매자 정보");
      ov.innerHTML =
        '<form class="zbx" novalidate>' +
        '<div class="zbx__grip"></div>' +
        '<h2 class="zbx__h">구매자 정보</h2>' +
        '<p class="zbx__s">영수증과 내려받기 안내에 쓸 이름과 이메일만 받습니다.</p>' +
        sum +
        '<div class="zbx__f">' +
        '<div class="zbx__row"><label class="zbx__l" for="zbxName">이름</label>' +
        '<input class="zbx__i" id="zbxName" name="name" type="text" inputmode="text" autocomplete="name" ' +
        'maxlength="30" placeholder="홍길동" value="' + esc(saved.name || "") + '">' +
        '<p class="zbx__e" id="zbxNamE" aria-live="polite"></p></div>' +
        '<div class="zbx__row"><label class="zbx__l" for="zbxEmail">이메일</label>' +
        '<input class="zbx__i" id="zbxEmail" name="email" type="email" inputmode="email" autocomplete="email" ' +
        'maxlength="80" placeholder="reader@example.com" value="' + esc(saved.email || "") + '">' +
        '<p class="zbx__e" id="zbxMailE" aria-live="polite"></p></div>' +
        "</div>" +
        '<p class="zbx__note">전화번호는 받지 않습니다. 카드 정보는 페이앱 결제창에서만 다루고 저희 쪽에 남지 않습니다.</p>' +
        '<p class="zbx__refund">※ 디지털 파일(PDF·엑셀)은 다운로드 후 환불이 제한되며, 결제를 진행하면 이에 동의한 것으로 봅니다.</p>' +
        '<div class="zbx__b">' +
        '<button class="zbx__no" type="button" data-zbx-cancel>취소</button>' +
        '<button class="zbx__ok" type="submit">결제창 열기</button>' +
        "</div>" +
        "</form>";

      var form = ov.querySelector("form");
      var nameEl = ov.querySelector("#zbxName");
      var mailEl = ov.querySelector("#zbxEmail");
      var nameErr = ov.querySelector("#zbxNamE");
      var mailErr = ov.querySelector("#zbxMailE");

      var prevOverflow = document.body.style.overflow;
      var done = false;

      function close(value) {
        if (done) return;
        done = true;
        document.body.style.overflow = prevOverflow;
        if (ov.parentNode) ov.parentNode.removeChild(ov);
        document.removeEventListener("keydown", onKey, true);
        resolve(value);
      }

      function onKey(ev) {
        if (ev.key === "Escape" || ev.key === "Esc") {
          ev.preventDefault();
          close(null);
        }
      }

      function fail(el, msgEl, msg) {
        el.setAttribute("aria-invalid", "true");
        msgEl.textContent = msg;
        try {
          el.focus();
        } catch (e) {}
      }

      function clear(el, msgEl) {
        el.removeAttribute("aria-invalid");
        msgEl.textContent = "";
      }

      nameEl.addEventListener("input", function () { clear(nameEl, nameErr); });
      mailEl.addEventListener("input", function () { clear(mailEl, mailErr); });

      form.addEventListener("submit", function (ev) {
        ev.preventDefault();
        var name = String(nameEl.value || "").replace(/\s+/g, " ").trim();
        var email = String(mailEl.value || "").trim().toLowerCase();
        if (!name) return fail(nameEl, nameErr, "이름을 적어 주세요.");
        if (!email) return fail(mailEl, mailErr, "이메일을 적어 주세요.");
        if (!EMAIL_RE.test(email)) return fail(mailEl, mailErr, "이메일 형식이 올바르지 않습니다. reader@example.com 처럼 적어 주세요.");
        if (!/^[^@\s]+@[^@\s]+\.[^@\s]{2,}$/.test(email)) return fail(mailEl, mailErr, "이메일 형식이 올바르지 않습니다.");
        remember(name, email);
        close({ name: name.slice(0, 30), email: email.slice(0, 80) });
      });

      ov.querySelector("[data-zbx-cancel]").addEventListener("click", function () { close(null); });
      ov.addEventListener("mousedown", function (ev) {
        if (ev.target === ov) close(null);
      });

      document.addEventListener("keydown", onKey, true);
      document.body.style.overflow = "hidden";
      document.body.appendChild(ov);
      setTimeout(function () {
        try {
          if (!nameEl.value) nameEl.focus();
          else mailEl.focus();
        } catch (e) {}
      }, 80);
    });
  }

  window.zlbuBuyer = { ask: ask, emailOk: function (s) { return EMAIL_RE.test(String(s || "").trim()); } };
})();
