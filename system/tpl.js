/* 심플키 구획 템플릿 움직임 (2026-11-29). 화면에 들어온 구획에 .in, 차례 지연, 숫자 세어 올리기 */
(function(){
  var d=document.documentElement; d.classList.add('js-tp');
  function stagger(el){ var kids=el.querySelectorAll('.rc,.bub div,.xs div,.cs div,.it,.nf,.g div,.stat,.years div,.two>div,.t-steps li,.p'); for(var i=0;i<kids.length;i++){ kids[i].style.transitionDelay=(0.12*i+0.2)+'s'; } }
  function count(el){ el.querySelectorAll('[data-count]').forEach(function(n){ var to=parseFloat(n.getAttribute('data-count'))||0, t0=null, dur=1200, fmt=n.getAttribute('data-fmt'); function step(t){ if(!t0)t0=t; var k=Math.min(1,(t-t0)/dur); var v=Math.round(to*(1-Math.pow(1-k,3))); n.textContent=fmt?v.toLocaleString('ko-KR'):v; if(k<1)requestAnimationFrame(step);} requestAnimationFrame(step); }); }
  function go(){ var els=document.querySelectorAll('.tp'); if(!('IntersectionObserver' in window)){ els.forEach(function(e){e.classList.add('in')}); return; }
    var io=new IntersectionObserver(function(es){ es.forEach(function(e){ if(e.isIntersecting){ e.target.classList.add('in'); count(e.target); io.unobserve(e.target);} }); },{threshold:.18});
    els.forEach(function(e){ stagger(e); io.observe(e); }); }
  function cd(){ document.querySelectorAll('.cd[data-deadline]').forEach(function(c){ var end=new Date(c.getAttribute('data-deadline')).getTime(); function tick(){ var s=Math.max(0,Math.floor((end-Date.now())/1000)); var v={d:Math.floor(s/86400),h:Math.floor(s%86400/3600),m:Math.floor(s%3600/60),s:s%60}; c.querySelectorAll('[data-u]').forEach(function(n){ var u=n.getAttribute('data-u'); n.textContent=u==='d'?v.d:String(v[u]).padStart(2,'0'); }); } tick(); setInterval(tick,1000); }); }
  document.addEventListener('DOMContentLoaded',cd); if(document.readyState!=='loading')cd();
  if(document.readyState!=='loading')go(); else document.addEventListener('DOMContentLoaded',go);
})();
