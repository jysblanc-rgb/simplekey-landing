/* 심플키 공통 상단 바: 휴대폰 메뉴 열기·닫기 */
(function(){
  var tg=document.querySelector('.sk-tg'),p=document.querySelector('.sk-panel');
  if(!tg||!p) return;
  var x=p.querySelector('.sk-x');
  function set(o){p.classList.toggle('open',o);document.body.classList.toggle('sk-lock',o);tg.setAttribute('aria-expanded',o?'true':'false');}
  tg.addEventListener('click',function(){set(true);});
  if(x) x.addEventListener('click',function(){set(false);});
  p.addEventListener('click',function(e){if(e.target.closest('a')) set(false);});
  document.addEventListener('keydown',function(e){if(e.key==='Escape') set(false);});
})();
