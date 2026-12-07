/* 그룹 원데이 상세페이지 동작 (2026-11-29, 2판)
   - 신청 카드: /assets/oneday/config.json 을 읽어 날짜·남은 자리·값·할부·마감을 그린다.
     카드는 여러 개가 같은 선택을 함께 쓴다(아래쪽 「진행 방식·가격」 카드, 데스크톱 오른쪽 따라오는 카드, 「신청은 이렇게」의 버튼).
   - 마감: 날짜마다 deadline 이 지나면 자동으로 닫힌다. 자리가 0이어도 닫힌다. 둘 다 닫히면 「다음 기수 알림 받기」(카톡 채널)로 바뀐다.
   - 결제하기: 고른 날짜의 pay_url 로 이동. 주소창의 utm_*·fbclid 를 그대로 붙여 넘긴다.
   - 추적(메타 픽셀 fbq + GTM dataLayer). 이름은 광고 세션 요청서(2026-11-29 18:50)와 같다. PageView 는 스켈레톤이 이미 쏜다.
       ViewContent(페이지 열림) / OnedaySelectDate(날짜 고름) / InitiateCheckout(결제하기 누름) / OnedayKakaoClick(카톡 상담 누름)
       덤: OnedayApplyClick(신청 버튼 위치별), OnedayReviewPlay(후기 영상 재생), OnedayTypeSelect(그룹·1:1 고름)
   - 시험용: 주소에 ?od_now=2026-12-11T00:00:00+09:00 를 붙이면 그 시각인 것처럼 그린다 */
(function () {
  "use strict";
  /* 상품별 설정: 바탕 틀이 window.SK_PRODUCT 로 넘겨 준다(system/products.yml). 없으면 그룹 원데이. */
  var P = window.SK_PRODUCT || {};
  var CONFIG_URL = P.config || "/assets/oneday/config.json";
  var CONTENT = P.content || "group-oneday";
  var PID = P.id || "oneday";
  var EV = P.event_prefix || "Oneday";
  var qs = new URLSearchParams(location.search);
  var PASS_KEYS = ["utm_source", "utm_medium", "utm_campaign", "utm_content", "utm_term", "fbclid"];
  var state = { cfg: null, selected: null, type: "group" };

  function now() { var t = qs.get("od_now"); var d = t ? new Date(t) : new Date(); return isNaN(d) ? new Date() : d; }
  function won(n) { return Number(n).toLocaleString("ko-KR") + "원"; }
  function man(n) { return (n / 10000).toLocaleString("ko-KR") + "만 원"; }
  function $(sel, root) { return (root || document).querySelector(sel); }
  function $all(sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); }
  function short(label) { return label.replace(/월 /, "/").replace(/일\(.\)/, ""); }
  function isMobile() { return /Android|iPhone|iPad|iPod/i.test(navigator.userAgent); }

  /* ---------- 추적 ---------- */
  function track(kind, name, params) {
    params = params || {};
    try { if (typeof fbq === "function") fbq(kind, name, params); } catch (e) {}
    try { (window.dataLayer = window.dataLayer || []).push(Object.assign({ event: (PID === "oneday" ? "oneday" : PID) + "_" + name }, params)); } catch (e) {}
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
  function kakaoUrl() { var c = state.cfg; var u = (isMobile() ? c.kakao_url : (c.kakao_url_pc || c.kakao_url)) || ""; return u ? withParams(u) : ""; }
  /* 밖으로 나가는 모든 링크(래피드·카톡·simplekey.kr 홈·상담)에 주소창 utm 을 붙인다. #·메일·전화는 제외 */
  function setupOutbound() {
    $all("a[href]").forEach(function (a) {
      var h = a.getAttribute("href") || "";
      if (!h || h.charAt(0) === "#" || /^(mailto:|tel:|javascript:)/i.test(h)) return;
      if (!(/^https?:\/\//i.test(h) || h.charAt(0) === "/")) return;
      a.setAttribute("href", withParams(h));
    });
  }

  /* ---------- 날짜 상태 ---------- */
  function sessionState(s) {
    var cfg = state.cfg, cap = s.capacity || cfg.capacity;
    var left = Math.max(0, cap - (s.sold || 0));
    var closedByTime = now().getTime() > new Date(s.deadline).getTime();
    return { cap: cap, left: left, closedByTime: closedByTime, soldOut: left <= 0, open: !closedByTime && left > 0 };
  }
  function current() { return state.cfg.sessions.filter(function (x) { return x.id === state.selected; })[0]; }
  function anyOpen() { return state.cfg.sessions.some(function (s) { return sessionState(s).open; }); }

  /* ---------- 그리기: 카드마다 같은 상태를 그린다 ---------- */
  function renderCard(card) {
    var cfg = state.cfg, box = $("[data-od-sessions]", card);
    if (box) {
      box.innerHTML = "";
      cfg.sessions.forEach(function (s) {
        var st = sessionState(s), b = document.createElement("button");
        b.type = "button";
        b.className = "od-date" + (st.open ? "" : " closed") + (state.selected === s.id ? " on" : "");
        b.setAttribute("role", "radio");
        b.setAttribute("aria-checked", state.selected === s.id ? "true" : "false");
        b.dataset.id = s.id;
        if (!st.open) b.disabled = true;
        var seat = st.closedByTime || st.soldOut ? "마감" : "남은 자리 " + st.left + " / " + st.cap;
        b.innerHTML = '<span class="d">' + s.label + '</span><span class="t">' + (s.time || "") + '</span><span class="s">' + seat + "</span>";
        b.addEventListener("click", function () { select(s.id); });
        box.appendChild(b);
      });
    }
    var set = function (sel, text) { var el = $(sel, card); if (el) el.textContent = text; };
    set("[data-od-was]", man(cfg.price_was));
    set("[data-od-now]", man(cfg.price_now));
    set("[data-od-inst]", "월 " + won(Math.round(cfg.price_now / cfg.installment_months)));
    set("[data-od-time]", cfg.time_label || "");
    set("[data-od-cap]", "회차당 " + cfg.capacity + "명");
    set("[data-od-place]", cfg.place || "");

    var pay = $("[data-od-pay]", card), hint = $("[data-od-hint]", card), dl = $("[data-od-deadline]", card), cur = current(), open = anyOpen();
    if (!pay) return;
    if (!pay.dataset.label) { pay.dataset.label = pay.textContent; if (hint) hint.dataset.pick = hint.textContent; }
    if (dl) dl.textContent = cur ? "결제 마감 " + cur.deadline_label : cfg.sessions.map(function (s) { return short(s.label) + " 회차 " + s.deadline_label; }).join(", ") + "까지 결제";
    pay.classList.toggle("od-waitlist", !open);
    if (!open) { pay.disabled = !kakaoUrl(); pay.textContent = "다음 기수 알림 받기"; if (hint) hint.textContent = "1기 신청이 마감되었습니다"; return; }
    pay.textContent = pay.dataset.label;
    if (!cur) { pay.disabled = true; if (hint) hint.textContent = hint.dataset.pick; return; }
    if (!cur.pay_url) { pay.disabled = true; if (hint) hint.textContent = "결제 화면 연결 전입니다 (미리보기)"; return; }
    pay.disabled = false;
    if (hint) hint.textContent = cur.label + " " + (cur.time || "") + ", 결제는 래피드 결제 화면에서 진행됩니다";
  }

  function render() {
    if (!state.cfg) return;
    if (state.selected) { var cur = current(); if (!cur || !sessionState(cur).open) state.selected = null; }
    $all("[data-od-apply]").forEach(renderCard);
    var bar = $("#odSticky");
    if (bar) {
      $("[data-od-sticky-price]", bar).textContent = "1기 " + man(state.cfg.price_now);
      $("[data-od-sticky-seats]", bar).textContent = state.cfg.sessions.map(function (s) { var st = sessionState(s); return short(s.label) + " " + (st.open ? "남은 자리 " + st.left : "마감"); }).join(", ");
    }
  }

  function select(id) {
    var s = state.cfg.sessions.filter(function (x) { return x.id === id; })[0];
    if (!s || !sessionState(s).open) return;
    var changed = state.selected !== id;
    state.selected = id;
    render();
    if (changed) track("trackCustom", EV + "SelectDate", { content_name: CONTENT, date: s.id, seats_left: sessionState(s).left });
  }

  function onPay(e) {
    var cfg = state.cfg, s = current(), src = (e.currentTarget.closest("[data-od-apply]") || {}).dataset || {};
    if (!anyOpen()) { goKakao("waitlist"); return; }
    if (!s || !s.pay_url || !sessionState(s).open) { render(); return; }
    var url = withParams(s.pay_url);
    track("track", "InitiateCheckout", { content_name: CONTENT, content_ids: [PID + "-" + s.id], value: cfg.price_now, currency: "KRW", date: s.id, source: src.odApply || "" });
    setTimeout(function () { location.href = url; }, 250);
  }

  /* ---------- 카톡 상담 ---------- */
  function goKakao(source) {
    track("trackCustom", EV + "KakaoClick", { content_name: CONTENT, source: source || "" });
    var url = kakaoUrl();
    if (url) window.open(url, "_blank", "noopener");
  }
  function setupKakao() {
    $all("[data-od-kakao]").forEach(function (a) {
      var url = kakaoUrl();
      if (url) { a.href = url; a.target = "_blank"; a.removeAttribute("aria-disabled"); }
      else { a.setAttribute("aria-disabled", "true"); a.title = "상담 채널 주소 연결 전 (미리보기)"; }
      a.addEventListener("click", function (e) { e.preventDefault(); goKakao(a.dataset.odKakao); });
    });
  }

  /* ---------- 그룹 / 1:1 고르기 (config.one_on_one.enabled 가 true 일 때만 보인다) ---------- */
  function setupType(card) {
    var cfg = state.cfg, o = cfg.one_on_one || {}, bar = $("[data-od-type]", card), pane = $('[data-od-pane="one"]', card), group = $('[data-od-pane="group"]', card);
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
        $all("[data-od-apply]").forEach(function (c) {
          $all(".od-type-btn", c).forEach(function (x) { x.classList.toggle("on", x.dataset.type === t[0]); });
          var g = $('[data-od-pane="group"]', c), p = $('[data-od-pane="one"]', c);
          if (g) g.hidden = t[0] !== "group"; if (p) p.hidden = t[0] !== "one";
        });
        track("trackCustom", EV + "TypeSelect", { type: t[0] });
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
      track("track", "InitiateCheckout", { content_name: "one-on-one", currency: "KRW" });
      var url = withParams(o.pay_url); setTimeout(function () { location.href = url; }, 250);
    });
  }

  /* ---------- 데스크톱 오른쪽 따라오는 카드: 아래쪽 신청 카드를 그대로 베껴 넣는다 ---------- */
  function setupAside() {
    var aside = $("#odAside"), src = $('[data-od-apply="main"]'), eb = $(".ebx");
    if (aside && eb) { aside.appendChild(eb.cloneNode(true)); return; } /* 얼리버드 상자만 쓰는 판 */
    if (!aside || !src) return;
    var copy = src.cloneNode(true);
    copy.dataset.odApply = "aside";
    $all("[data-od-kakao]", copy).forEach(function (a) { a.dataset.odKakao = "aside"; });
    aside.appendChild(copy);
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
      v.addEventListener("play", function () { if (!sent) { sent = true; track("trackCustom", EV + "ReviewPlay", { video: v.dataset.odVideo }); } });
    });
  }

  /* ---------- 휴대폰 아래 고정 띠: 맨 위 화면을 지나면 보이고, 신청 구획이 보이면 숨는다 ---------- */
  function setupSticky() {
    var bar = $("#odSticky"), hero = $("#top"), apply = $("#apply");
    if (!bar || !hero || !apply || !("IntersectionObserver" in window)) return;
    var pastHero = false, atApply = false;
    function upd() { bar.hidden = false; document.body.classList.toggle("od-has-sticky", !bar.hidden); }
    new IntersectionObserver(function (es) { pastHero = !es[0].isIntersecting; upd(); }).observe(hero);
    new IntersectionObserver(function (es) { atApply = es[0].isIntersecting; upd(); }, { threshold: 0.05 }).observe(apply);
  }

  /* ---------- 상시 판매(회차 없음): 결제하기가 pay_url 로 바로 간다 ---------- */
  function setupOpenSale() {
    var cfg = state.cfg;
    setupKakao();
    $all("[data-od-pay]").forEach(function (b) {
      b.disabled = !cfg.pay_url;
      b.addEventListener("click", function () {
        if (!cfg.pay_url) return;
        var params = { content_name: CONTENT, content_ids: [PID], currency: "KRW", source: (b.closest("[data-od-apply]") || {}).dataset ? (b.closest("[data-od-apply]").dataset.odApply || "") : "" };
        if (cfg.price_now) params.value = cfg.price_now;
        track("track", "InitiateCheckout", params);
        location.href = withParams(cfg.pay_url);
      });
    });
  }

  /* ---------- 얼리버드 결제하기: 추적을 보낸 뒤 250ms 기다렸다가 래피드로 이동 (페이지 닫힘으로 추적이 끊기지 않게) ---------- */
  function setupEarlybird() {
    $all("[data-od-cta=eb-pay],[data-od-direct]").forEach(function (a) {
      a.addEventListener("click", function (e) {
        e.preventDefault();
        track("track", "InitiateCheckout", { content_name: CONTENT + "-earlybird", content_ids: [PID + "-earlybird"], value: 770000, currency: "KRW", source: a.getAttribute("data-od-cta") === "eb-pay" ? "eb" : a.getAttribute("data-od-cta") });
        var url = withParams(a.href);
        setTimeout(function () { location.href = url; }, 250);
      });
    });
  }

  /* ---------- 구획 도달·머문 시간·클릭 자리·이탈 지점 추적 (2026-12-07) ----------
     구획은 순서 번호가 아니라 구획 고유 id 로 센다(순서를 바꿔도 이름이 안 바뀐다. section_idx 는 그 시점 위치 참고값).
     개인정보 없음: 구획 번호·구획 이름·초·자리 이름만 보낸다.
     GA4(구글 태그 G-EPJTL1TF4X, GTM 경유)는 이벤트 이름 안에 값을 넣어 보내 맞춤 정의 없이도 이름별 건수·value 합으로 읽는다.
       od_v_<구획id>  구획에 처음 도달(건수 = 도달 방문)
       od_t_<구획id>  그 구획에 머문 초(value = 초, 페이지를 떠날 때 한 번)
       od_c_<자리>         버튼·링크 클릭(자리 이름)
       od_x_<구획id>  마지막으로 본 구획(떠나는 순간 화면 가운데 구획)
     메타 픽셀은 OnedaySectionView / OnedaySectionTime / OnedayClick / OnedayExit 로 같은 값을 파라미터와 함께 보낸다. */
  function slug(s) { return String(s || "").toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, ""); }
  var GA_ID = "G-EPJTL1TF4X";
  function cookie(n) { var m = document.cookie.match(new RegExp("(?:^|; )" + n + "=([^;]*)")); return m ? decodeURIComponent(m[1]) : ""; }
  /* GTM 컨테이너에는 od_ 이벤트를 GA4 로 넘기는 태그가 없어서(2026-12-07 실측: dataLayer 로는 page_view·user_engagement 만 나감),
     같은 GA4 속성(G-EPJTL1TF4X)으로 구글 태그가 쓰는 수집 주소에 직접 보낸다. 고객 식별은 구글 태그가 이미 만든 _ga 쿠키 값만 쓴다(새 식별자 없음). */
  function gaDirect(name, params, tries) {
    try {
      var ga = cookie("_ga").split(".");
      if (ga.length < 4) { if ((tries || 0) < 8) setTimeout(function () { gaDirect(name, params, (tries || 0) + 1); }, 700); return; } /* 첫 방문은 쿠키가 잠시 뒤에 생긴다 */
      var cid = ga[2] + "." + ga[3];
      var sm = cookie("_ga_" + GA_ID.slice(2)).match(/GS1\.1\.(\d+)|GS2\.1\.s(\d+)/);
      var sid = sm ? (sm[1] || sm[2]) : "";
      var q = ["v=2", "tid=" + GA_ID, "cid=" + encodeURIComponent(cid), "en=" + encodeURIComponent(name), "dl=" + encodeURIComponent(location.href), "dt=" + encodeURIComponent(document.title), "ul=" + encodeURIComponent(navigator.language || "ko"), "_et=1"];
      if (sid) { q.push("sid=" + sid, "sct=1", "seg=1"); }
      Object.keys(params).forEach(function (k) {
        var v = params[k]; if (v === undefined || v === null) return;
        q.push((typeof v === "number" ? "epn." : "ep.") + encodeURIComponent(k) + "=" + encodeURIComponent(v));
      });
      var url = "https://www.google-analytics.com/g/collect?" + q.join("&");
      if (!(navigator.sendBeacon && navigator.sendBeacon(url, ""))) fetch(url, { method: "POST", keepalive: true, mode: "no-cors" });
    } catch (e) {}
  }
  function gaSend(name, params) {
    name = name.slice(0, 40);
    try { (window.dataLayer = window.dataLayer || []).push(Object.assign({ event: name }, params)); } catch (e) {}
    gaDirect(name, params);
    try { (window.__odEvents = window.__odEvents || []).push({ kind: "ga", name: name, params: params, at: Date.now() }); } catch (e) {}
  }
  function setupSectionTracking() {
    var secs = $all("main.od-main > section, footer.od-footer");
    if (!secs.length || !("IntersectionObserver" in window)) return;
    var info = secs.map(function (el, i) { return { el: el, idx: i + 1, id: slug(el.id) || ("sec" + (i + 1)), seen: false, inview: false, sec: 0 }; });
    var byEl = new Map(); info.forEach(function (x) { byEl.set(x.el, x); });
    var maxIdx = 0, started = Date.now(), exitSent = false;
    function nm(x) { return x.id; }
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) {
        var x = byEl.get(en.target); if (!x) return;
        x.inview = en.isIntersecting && (en.intersectionRatio >= 0.25 || en.intersectionRect.height >= window.innerHeight * 0.4);
        if (x.inview && !x.seen) {
          x.seen = true; if (x.idx > maxIdx) maxIdx = x.idx;
          gaSend("od_v_" + nm(x), { section_idx: x.idx, section_id: x.id, page: PID });
          try { if (typeof fbq === "function") fbq("trackCustom", EV + "SectionView", { section_idx: x.idx, section_id: x.id }); } catch (e) {}
        }
      });
    }, { threshold: [0, 0.1, 0.25, 0.4, 0.6, 1] });
    info.forEach(function (x) { io.observe(x.el); });
    setInterval(function () {
      if (document.visibilityState !== "visible") return;
      info.forEach(function (x) { if (x.inview) x.sec += 1; });
    }, 1000);
    function currentSection() {
      var mid = window.innerHeight / 2, best = null;
      info.forEach(function (x) { var r = x.el.getBoundingClientRect(); if (r.top <= mid && r.bottom >= mid) best = x; });
      if (best) return best;
      var seen = info.filter(function (x) { return x.seen; });
      return seen.length ? seen[seen.length - 1] : null;
    }
    function flush() {
      var last = currentSection();
      info.forEach(function (x) {
        if (x.sec > 0) {
          gaSend("od_t_" + nm(x), { section_idx: x.idx, section_id: x.id, value: x.sec, page: PID });
          try { if (typeof fbq === "function") fbq("trackCustom", EV + "SectionTime", { section_idx: x.idx, section_id: x.id, seconds: x.sec }); } catch (e) {}
          x.sec = 0;
        }
      });
      if (!exitSent && last) {
        exitSent = true;
        var total = Math.round((Date.now() - started) / 1000);
        gaSend("od_x_" + nm(last), { section_idx: last.idx, section_id: last.id, max_idx: maxIdx, value: total, page: PID });
        try { if (typeof fbq === "function") fbq("trackCustom", EV + "Exit", { last_idx: last.idx, last_id: last.id, max_idx: maxIdx, seconds: total }); } catch (e) {}
      }
    }
    document.addEventListener("visibilitychange", function () { if (document.visibilityState === "hidden") flush(); });
    window.addEventListener("pagehide", flush);
    window.__odFlush = flush;
    /* 클릭 자리: 버튼·링크 어디를 눌렀나(자리 이름만) */
    document.addEventListener("click", function (e) {
      var t = e.target && e.target.closest ? e.target.closest("a,button,summary,[data-od-cta],[data-od-kakao],[data-od-pay]") : null;
      if (!t) return;
      var slot = t.getAttribute("data-od-cta") || t.getAttribute("data-od-kakao") || (t.hasAttribute("data-od-pay") ? "pay" : "") || t.getAttribute("data-btn") || "";
      var kind = t.hasAttribute("data-od-kakao") ? "kakao" : t.hasAttribute("data-od-pay") ? "pay" : t.hasAttribute("data-od-cta") ? "cta" : t.tagName === "A" ? "link" : "button";
      if (!slot) {
        if (t.tagName === "A") {
          var h = t.getAttribute("href") || "";
          try { var u = new URL(h, location.href); slot = u.origin === location.origin ? (u.hash ? "hash_" + u.hash.slice(1) : "path_" + u.pathname) : u.hostname + u.pathname; } catch (er) { slot = "link"; }
        } else slot = t.id || t.className || t.tagName;
      }
      slot = slug(slot).slice(0, 26) || "x";
      var sec = t.closest("main.od-main > section, footer.od-footer"), x = sec ? byEl.get(sec) : null;
      gaSend("od_c_" + slot, { slot: slot, kind: kind, section_idx: x ? x.idx : 0, section_id: x ? x.id : "outside", page: PID });
      try { if (typeof fbq === "function") fbq("trackCustom", EV + "Click", { slot: slot, kind: kind, section_idx: x ? x.idx : 0, section_id: x ? x.id : "outside" }); } catch (er) {}
    }, true);
  }

  function init() {
    passParams();
    setupSectionTracking();
    setupVideos();
    $all("[data-od-cta]").forEach(function (a) {
      a.addEventListener("click", function () { track("trackCustom", EV + "ApplyClick", { source: a.dataset.odCta }); });
    });
    fetch(CONFIG_URL + "?t=" + Date.now(), { cache: "no-store" })
      .then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); })
      .then(function (cfg) {
        state.cfg = cfg;
        track("track", "ViewContent", { content_name: CONTENT, content_ids: [PID], value: cfg.price_now, currency: "KRW" });
        if (!cfg.sessions || !cfg.sessions.length) { setupOpenSale(); return; }
        setupAside();
        setupOutbound();
        setupEarlybird();
        $all("[data-od-apply]").forEach(function (card) {
          setupType(card);
          var pay = $("[data-od-pay]", card); if (pay) pay.addEventListener("click", onPay);
        });
        render(); setupKakao(); setupSticky();
        setInterval(render, 60000); // 페이지를 열어 둔 채 마감 시각이 지나도 닫히게
      })
      .catch(function () {
        $all("[data-od-sessions]").forEach(function (box) { box.innerHTML = '<p class="od-loading">날짜 정보를 불러오지 못했습니다. 새로 고침해 주세요.</p>'; });
      });
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init); else init();
})();
