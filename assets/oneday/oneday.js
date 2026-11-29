/* 그룹 원데이 상세페이지 동작 (2026-11-29)
   - 신청 영역: /assets/oneday/config.json 을 읽어 날짜·남은 자리·값·할부·마감을 그린다
   - 마감: 날짜마다 deadline 이 지나면 그 날짜는 자동으로 닫힌다 (자리가 0이어도 닫힘)
   - 결제하기: 고른 날짜의 pay_url 로 이동. 주소창의 utm_*·fbclid 를 그대로 붙여 넘긴다
   - 추적: 메타 픽셀(fbq) + GTM dataLayer. PageView 는 스켈레톤이 이미 쏜다
       ViewContent(페이지 보기) / OnedayDateSelect(날짜 선택) / InitiateCheckout(결제하기 누름) / Contact(카톡 상담 누름)
   - 시험용: 주소에 ?od_now=2026-12-11T00:00:00+09:00 를 붙이면 그 시각인 것처럼 그린다 */
(function () {
  "use strict";
  var CONFIG_URL = "/assets/oneday/config.json";
  var qs = new URLSearchParams(location.search);
  var PASS_KEYS = ["utm_source", "utm_medium", "utm_campaign", "utm_content", "utm_term", "fbclid"];
  var state = { cfg: null, selected: null, type: "group" };

  function now() {
    var t = qs.get("od_now");
    var d = t ? new Date(t) : new Date();
    return isNaN(d) ? new Date() : d;
  }
  function won(n) { return Number(n).toLocaleString("ko-KR") + "원"; }
  function man(n) { return (n / 10000).toLocaleString("ko-KR") + "만 원"; }
  function $(sel, root) { return (root || document).querySelector(sel); }
  function $all(sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); }

  /* ---------- 추적 ---------- */
  function track(kind, name, params) {
    params = params || {};
    try { if (typeof fbq === "function") fbq(kind, name, params); } catch (e) {}
    try { (window.dataLayer = window.dataLayer || []).push(Object.assign({ event: "oneday_" + name }, params)); } catch (e) {}
    try { (window.__odEvents = window.__odEvents || []).push({ kind: kind, name: name, params: params, at: Date.now() }); } catch (e) {}
  }

  /* ---------- 구분값(utm) 보존 ---------- */
  function passParams() {
    var saved = {};
    try { saved = JSON.parse(sessionStorage.getItem("od_utm") || "{}"); } catch (e) {}
    PASS_KEYS.forEach(function (k) { var v = qs.get(k); if (v) saved[k] = v; });
    try { sessionStorage.setItem("od_utm", JSON.stringify(saved)); } catch (e) {}
    return saved;
  }
  function withParams(url) {
    var p = passParams();
    try {
      var u = new URL(url, location.href);
      Object.keys(p).forEach(function (k) { if (!u.searchParams.has(k)) u.searchParams.set(k, p[k]); });
      return u.toString();
    } catch (e) { return url; }
  }

  /* ---------- 날짜 상태 ---------- */
  function sessionState(s, cfg) {
    var left = Math.max(0, (s.capacity || cfg.capacity) - (s.sold || 0));
    var closedByTime = now().getTime() > new Date(s.deadline).getTime();
    return { left: left, closedByTime: closedByTime, soldOut: left <= 0, open: !closedByTime && left > 0 };
  }

  function render() {
    var cfg = state.cfg, box = $("[data-od-sessions]");
    if (!cfg || !box) return;
    box.innerHTML = "";
    var anyOpen = false;
    cfg.sessions.forEach(function (s) {
      var st = sessionState(s, cfg);
      if (st.open) anyOpen = true;
      var b = document.createElement("button");
      b.type = "button";
      b.className = "od-date" + (st.open ? "" : " closed") + (state.selected === s.id ? " on" : "");
      b.setAttribute("role", "radio");
      b.setAttribute("aria-checked", state.selected === s.id ? "true" : "false");
      b.dataset.id = s.id;
      if (!st.open) b.disabled = true;
      var seat = st.closedByTime ? "결제 마감" : st.soldOut ? "마감" : "남은 자리 " + st.left + " / " + (s.capacity || cfg.capacity);
      b.innerHTML = '<span class="d">' + s.label + '</span><span class="t">' + (s.time || "") + '</span><span class="s">' + seat + "</span>";
      b.addEventListener("click", function () { select(s.id); });
      box.appendChild(b);
    });
    if (state.selected) {
      var cur = cfg.sessions.filter(function (x) { return x.id === state.selected; })[0];
      if (!cur || !sessionState(cur, cfg).open) state.selected = null;
    }
    var was = $("[data-od-was]"), nowEl = $("[data-od-now]"), inst = $("[data-od-inst]");
    if (was) was.textContent = man(cfg.price_was);
    if (nowEl) nowEl.textContent = man(cfg.price_now);
    if (inst) inst.textContent = "월 " + won(Math.round(cfg.price_now / cfg.installment_months));
    updatePay(anyOpen);
    updateSticky(anyOpen);
  }

  function updatePay(anyOpen) {
    var cfg = state.cfg, pay = $("[data-od-pay]"), hint = $("[data-od-hint]"), dl = $("[data-od-deadline]");
    if (!pay) return;
    if (!pay.dataset.label) { pay.dataset.label = pay.textContent; hint.dataset.pick = hint.textContent; }
    var cur = cfg.sessions.filter(function (x) { return x.id === state.selected; })[0];
    if (anyOpen === undefined) anyOpen = cfg.sessions.some(function (s) { return sessionState(s, cfg).open; });
    dl.textContent = cur ? "결제 마감 " + cur.deadline_label : cfg.sessions.map(function (s) { return s.label.replace(/월 /, "/").replace(/일/, "") + " 회차는 " + s.deadline_label; }).join(" · ") + "까지 결제";
    if (!anyOpen) { pay.disabled = true; pay.textContent = "신청 마감"; hint.textContent = ""; return; }
    pay.textContent = pay.dataset.label;
    if (!cur) { pay.disabled = true; hint.textContent = hint.dataset.pick; return; }
    if (!cur.pay_url) { pay.disabled = true; hint.textContent = "결제 화면 연결 전입니다 (미리보기)"; return; }
    pay.disabled = false;
    hint.textContent = cur.label + " " + (cur.time || "") + " · 결제는 래피드 결제 화면에서 진행됩니다";
  }

  function updateSticky(anyOpen) {
    var cfg = state.cfg, bar = $("#odSticky");
    if (!bar) return;
    $("[data-od-sticky-price]", bar).textContent = "1기 " + man(cfg.price_now);
    var lefts = cfg.sessions.map(function (s) { var st = sessionState(s, cfg); return s.label.replace(/월 /, "/").replace(/일\(.\)/, "") + " " + (st.open ? "남은 자리 " + st.left : "마감"); });
    $("[data-od-sticky-seats]", bar).textContent = lefts.join(" · ");
  }

  function select(id) {
    var cfg = state.cfg, s = cfg.sessions.filter(function (x) { return x.id === id; })[0];
    if (!s || !sessionState(s, cfg).open) return;
    var changed = state.selected !== id;
    state.selected = id;
    render();
    if (changed) track("trackCustom", "OnedayDateSelect", { session: s.id, session_label: s.label, seats_left: sessionState(s, cfg).left });
  }

  function onPay() {
    var cfg = state.cfg, s = cfg.sessions.filter(function (x) { return x.id === state.selected; })[0];
    if (!s || !s.pay_url || !sessionState(s, cfg).open) { render(); return; }
    var url = withParams(s.pay_url);
    track("track", "InitiateCheckout", { content_name: cfg.product, content_category: "group-oneday", content_ids: ["oneday-" + s.id], value: cfg.price_now, currency: "KRW", session: s.id });
    setTimeout(function () { location.href = url; }, 250);
  }

  /* ---------- 카톡 상담 ---------- */
  function setupKakao() {
    var cfg = state.cfg;
    $all("[data-od-kakao]").forEach(function (a) {
      if (cfg.kakao_url) { a.href = cfg.kakao_url; a.target = "_blank"; a.removeAttribute("aria-disabled"); }
      else { a.setAttribute("aria-disabled", "true"); a.title = "상담 채널 주소 연결 전 (미리보기)"; }
      a.addEventListener("click", function (e) {
        track("track", "Contact", { content_name: cfg.product, method: "kakao_channel", source: a.dataset.odKakao || "" });
        if (!cfg.kakao_url) e.preventDefault();
      });
    });
  }

  /* ---------- 그룹 / 1:1 고르기 (config.one_on_one.enabled 가 true 일 때만 보인다) ---------- */
  function setupType() {
    var cfg = state.cfg, o = cfg.one_on_one || {}, bar = $("[data-od-type]"), pane = $('[data-od-pane="one"]'), group = $('[data-od-pane="group"]');
    if (!bar || !o.enabled) return;
    bar.hidden = false;
    bar.setAttribute("role", "tablist");
    [["group", o.tab_group || "그룹"], ["one", o.tab_one || "1:1"]].forEach(function (t) {
      var b = document.createElement("button");
      b.type = "button"; b.className = "od-type-btn" + (t[0] === "group" ? " on" : ""); b.textContent = t[1]; b.dataset.type = t[0];
      b.setAttribute("role", "tab");
      b.addEventListener("click", function () {
        if (state.type === t[0]) return;
        state.type = t[0];
        $all(".od-type-btn", bar).forEach(function (x) { x.classList.toggle("on", x === b); });
        group.hidden = t[0] !== "group"; pane.hidden = t[0] !== "one";
        track("trackCustom", "OnedayTypeSelect", { type: t[0] });
      });
      bar.appendChild(b);
    });
    var html = "";
    if (o.price_label) html += '<p class="od-one-price">' + o.price_label + "</p>";
    if (o.desc) html += '<p class="od-one-desc">' + o.desc + "</p>";
    if (o.pay_url) html += '<button type="button" class="btn od-pay" data-od-one-pay>결제하기</button>';
    else if (o.use_kakao) html += '<a class="btn od-pay od-kakao" href="#" data-od-kakao="one_on_one" rel="noopener">카카오톡 채널 상담</a>';
    pane.innerHTML = html;
    var op = $("[data-od-one-pay]", pane);
    if (op) op.addEventListener("click", function () {
      track("track", "InitiateCheckout", { content_name: cfg.product + " 1:1", content_category: "one-on-one", currency: "KRW" });
      var url = withParams(o.pay_url); setTimeout(function () { location.href = url; }, 250);
    });
  }

  /* ---------- 영상: 화면에 들어오면 재생, 나가면 멈춤 ---------- */
  function setupVideos() {
    var vids = $all("video.od-auto");
    if (!("IntersectionObserver" in window)) { vids.forEach(function (v) { v.setAttribute("controls", ""); }); return; }
    var io = new IntersectionObserver(function (es) {
      es.forEach(function (e) {
        var v = e.target;
        if (e.isIntersecting) { var p = v.play(); if (p && p.catch) p.catch(function () { v.setAttribute("controls", ""); }); }
        else v.pause();
      });
    }, { threshold: 0.35 });
    vids.forEach(function (v) { io.observe(v); });
    $all("video[data-od-video]").forEach(function (v) {
      var sent = false;
      v.addEventListener("play", function () { if (!sent) { sent = true; track("trackCustom", "OnedayReviewPlay", { video: v.dataset.odVideo }); } });
    });
  }

  /* ---------- 아래 고정 띠: 맨 위 화면을 지나면 보이고, 신청 영역이 보이면 숨는다 ---------- */
  function setupSticky() {
    var bar = $("#odSticky"), hero = $("#top"), apply = $("#apply");
    if (!bar || !hero || !apply || !("IntersectionObserver" in window)) return;
    var pastHero = false, atApply = false;
    function upd() { bar.hidden = !(pastHero && !atApply); document.body.classList.toggle("od-has-sticky", !bar.hidden); }
    new IntersectionObserver(function (es) { pastHero = !es[0].isIntersecting; upd(); }).observe(hero);
    new IntersectionObserver(function (es) { atApply = es[0].isIntersecting; upd(); }, { threshold: 0.05 }).observe(apply);
  }

  function init() {
    passParams();
    setupVideos();
    $all("[data-od-cta]").forEach(function (a) {
      a.addEventListener("click", function () { track("trackCustom", "OnedayApplyClick", { source: a.dataset.odCta }); });
    });
    fetch(CONFIG_URL + "?t=" + Date.now(), { cache: "no-store" })
      .then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); })
      .then(function (cfg) {
        state.cfg = cfg;
        track("track", "ViewContent", { content_name: cfg.product, content_category: "group-oneday", content_ids: ["oneday"], value: cfg.price_now, currency: "KRW" });
        setupType(); render(); setupKakao(); setupSticky();
        var pay = $("[data-od-pay]"); if (pay) pay.addEventListener("click", onPay);
        setInterval(render, 60000); // 페이지를 열어 둔 채 마감 시각이 지나도 닫히게
      })
      .catch(function () {
        var box = $("[data-od-sessions]");
        if (box) box.innerHTML = '<p class="od-loading">날짜 정보를 불러오지 못했습니다. 새로 고침해 주세요.</p>';
      });
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init); else init();
})();
