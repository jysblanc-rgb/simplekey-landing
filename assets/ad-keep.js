/* 네이버 검색광고 자동 추적 값(n_*)을 기존 utm_* 로 옮긴다. 다른 스크립트가 주소창을 읽기 전에 돌아야 해서 <head> 맨 위에서 불러온다.
   n_keyword(누른 키워드) → utm_term (뒤에 | 이용자 검색어), n_ad(광고 소재 ID) → utm_content. 이미 utm 값이 있으면 덮어쓰지 않는다. (세스, 2026-12-22) */
(function () {
  try {
    var q = new URLSearchParams(location.search);
    if (!q.get("n_keyword") && !q.get("n_ad") && !q.get("n_query")) return;
    var changed = false;
    function put(k, v) { if (v && !q.get(k)) { q.set(k, v); changed = true; } }
    if (!q.get("utm_source")) { put("utm_source", "naver"); put("utm_medium", "powerlink"); }
    var kw = q.get("n_keyword") || "", sq = q.get("n_query") || "";
    put("utm_term", sq && sq !== kw ? kw + "|" + sq : kw);
    put("utm_content", q.get("n_ad") || "");
    if (changed) history.replaceState(null, "", location.pathname + "?" + q.toString() + location.hash);
  } catch (e) {}
})();
