/* 네이버 검색광고 공통 스크립트 + 전환(wcs.trans) — /biz, /biz/done 공용
   NA_ACCOUNT_ID = 네이버 광고 계정의 공통 스크립트 아이디(s_로 시작). 지영님이 받으면 여기에만 넣는다 → 그때부터 켜짐.
   전환 기준(결정됨): 출강 요청서 「제출 완료」 = /biz/done/ 에서만 lead 1번. 버튼·카톡 클릭은 전환으로 세지 않는다.
   구버전 wcs.cnv 는 같이 쓰지 않는다(중복 집계). */
var NA_ACCOUNT_ID='s_2914b6211a04';
window.naConv=function(){};
(function(){
  if(!NA_ACCOUNT_ID) return;
  window.wcs_add=window.wcs_add||{};wcs_add['wa']=NA_ACCOUNT_ID;window._nasa=window._nasa||{};
  var q=[], ready=false;
  window.naConv=function(t){ t=t||'lead'; if(ready){try{wcs.trans({type:t});}catch(e){}} else q.push(t); };
  var s=document.createElement('script');s.src='https://wcs.pstatic.net/wcslog.js';s.async=true;
  s.onload=function(){ if(!window.wcs) return; wcs.inflow('simplekey.kr'); wcs_do(_nasa); ready=true;
    while(q.length){var t=q.shift();try{wcs.trans({type:t});}catch(e){}} };
  document.head.appendChild(s);
})();
