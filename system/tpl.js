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

  /* 하단 고정 바: 첫 화면 버튼을 지나면 올라옴 / 탭: 지금 보는 구획에 밑줄 */
  function bars(){ var st=document.querySelector('.tp-sticky'); var hb=document.querySelector('.t-hero .tp-btn');
    if(st){ var f=function(){ var y=hb?hb.getBoundingClientRect().bottom:200; st.classList.toggle('show', y<0); var fl=document.querySelector('.tp-float'); if(fl)fl.classList.toggle('show', y<0); }; addEventListener('scroll',f,{passive:true}); f(); }
    var tabs=document.querySelector('.t-tabs'); if(tabs){ var links=[].slice.call(tabs.querySelectorAll('a')), bar=tabs.querySelector('.bar');
      var g=function(){ var cur=links[0]; links.forEach(function(a){ var t=document.getElementById(a.getAttribute('data-to')); if(t&&t.getBoundingClientRect().top<120)cur=a; }); links.forEach(function(a){a.classList.toggle('on',a===cur)}); bar.style.left=cur.offsetLeft+'px'; bar.style.width=cur.offsetWidth+'px'; };
      addEventListener('scroll',g,{passive:true}); g(); } }
  function sheetStep(sh,n){ sh.querySelectorAll('.pg').forEach(function(p,i){ p.hidden=(i!==n-1); }); sh.querySelectorAll('.steps3 li').forEach(function(l,i){ l.classList.toggle('on',i<=n-1); }); }
  document.addEventListener('change',function(e){ var sh=e.target.closest('.tp-sheet'); if(!sh)return;
    if(e.target.name==='tp-round'){ if(e.target.dataset.id)tpTrack('trackCustom',SK.event_prefix+'SelectDate',{content_name:SK.content,date:e.target.dataset.id,seats_left:Number(e.target.dataset.left||0)}); sh.dataset.sid=e.target.dataset.id||''; sh.querySelector('.go2').disabled=false; sh.querySelector('.o-round').textContent=e.target.value; sh.dataset.pay=e.target.dataset.pay||''; var dn=sh.querySelector('.dn'); if(dn){ var b=document.createElement('b'); b.textContent=e.target.value; var t=dn.getAttribute('data-tpl').split('{회차}'); dn.textContent=''; t.forEach(function(x,i){ if(i)dn.appendChild(b.cloneNode(true)); dn.appendChild(document.createTextNode(x)); }); } }
    if(e.target.classList.contains('ag')){ var b=sh.querySelector('.go3'); b.classList.toggle('off',!e.target.checked); b.href=e.target.checked?(sh.dataset.pay?tpWithParams(sh.dataset.pay):'#'):'#'; } });
  document.addEventListener('click',function(e){ var sh=e.target.closest('.tp-sheet'); if(sh){ if(e.target.closest('.go2')){ sheetStep(sh,2); return; } var g3=e.target.closest('.go3'); if(g3){ if(g3.classList.contains('off')){ e.preventDefault(); return; } var c=window.__tpCfg||{}; if(sh.dataset.sid){ tpTrack('track','InitiateCheckout',{content_name:SK.content,content_ids:[SK.id+'-'+sh.dataset.sid],value:c.price_now,currency:'KRW',date:sh.dataset.sid,source:'sheet'}); e.preventDefault(); var to=g3.href; setTimeout(function(){ location.href=to; },250); } return; } if(e.target.closest('.back')){ sheetStep(sh,1); return; } } });
  document.addEventListener('DOMContentLoaded',function(){ if(document.querySelector('.tp-sheet')){ document.querySelectorAll('.nav .nav-cta,.nav a[href="#apply"]').forEach(function(a){ a.setAttribute('data-sheet','open'); }); } });
  document.addEventListener('click',function(e){ var t=e.target.closest('[data-sheet]'); if(!t)return; var sh=document.querySelector('.tp-sheet'); if(!sh)return; var o=t.getAttribute('data-sheet')==='open'; if(o){ e.preventDefault(); sheetStep(sh,1); } else { var ag=sh.querySelector('.ag'); if(ag){ ag.checked=false; var g3=sh.querySelector('.go3'); if(g3){ g3.classList.add('off'); g3.setAttribute('href','#'); } } } sh.classList.toggle('open',o); sh.setAttribute('aria-hidden',o?'false':'true'); });
  document.querySelectorAll('.t-faq2 .dots').forEach(function(d){ var n=+d.dataset.n,t=+d.dataset.t; for(var i=1;i<=t;i++){ var e=document.createElement('i'); if(i===n)e.className='on'; d.appendChild(e);} });

  /* 상품별 추적 이름: 바탕 틀이 넘기는 window.SK_PRODUCT (system/products.yml). 없으면 그룹 원데이 */
  var SK=(function(p){ return {key:p.key||'oneday',content:p.content||'group-oneday',id:p.id||'oneday',event_prefix:p.event_prefix||'Oneday'}; })(window.SK_PRODUCT||{});
  function tpTrack(kind,name,params){ params=params||{}; try{ if(typeof fbq==='function')fbq(kind,name,params); }catch(e){} try{ (window.dataLayer=window.dataLayer||[]).push(Object.assign({event:SK.key+'_'+name},params)); }catch(e){} try{ (window.__odEvents=window.__odEvents||[]).push({kind:kind,name:name,params:params,at:Date.now()}); }catch(e){} }
  function tpWithParams(url){ var p={}; try{ p=JSON.parse(sessionStorage.getItem('od_utm')||'{}'); }catch(e){} var q=new URLSearchParams(location.search); ['utm_source','utm_medium','utm_campaign','utm_content','utm_term','fbclid'].forEach(function(k){ var v=q.get(k); if(v)p[k]=v; }); try{ var u=new URL(url,location.href); Object.keys(p).forEach(function(k){ if(!u.searchParams.has(k))u.searchParams.set(k,p[k]); }); return u.toString(); }catch(e){ return url; } }
  function moShow(c){ return !!c.installment_months; } /* 월 할부는 늘 보임(지영님 00:55 「월 할부만 쓰면 되지」). 10만 원 기준(00:11)은 시간당 같은 나눈 단위에만 */
  function won(n){ return Number(n).toLocaleString('ko-KR')+'원'; }
  function bindConfig(){ var sh=document.querySelector('.tp-sheet[data-config]'); if(!sh)return;
    fetch(sh.getAttribute('data-config'),{cache:'no-store'}).then(function(r){return r.json();}).then(function(c){
      var cap=c.capacity||0, now=Date.now(), opts=sh.querySelector('.opts'), first=null, h='';
      (c.sessions||[]).forEach(function(s){ var left=Math.max(0,cap-(s.sold||0)); var dl=s.deadline?Date.parse(s.deadline):0; var shut=left<=0||(dl&&dl<now)||!s.pay_url;
        if(!shut&&!first)first={s:s,dl:dl,left:left};
        h+='<label class="opt'+(shut?' off':'')+'"><input type="radio" name="tp-round" value="'+s.label+'" data-id="'+s.id+'" data-left="'+left+'" data-pay="'+(s.pay_url||'')+'"'+(shut?' disabled':'')+'><span class="d">'+s.label+'<small>'+(s.time||'')+(s.deadline_label?' · 결제 마감 '+s.deadline_label:'')+'</small></span><span class="r">'+(shut?'마감':'남은 자리 '+left+' / '+cap)+'</span></label>'; });
      if(opts&&h)opts.innerHTML=h;
      if(c.price_now){ sh.querySelectorAll('.sum b, .ord dd:nth-of-type(3)').forEach(function(e){ e.textContent=won(c.price_now); });
        if(c.installment_months){ var m=won(Math.round(c.price_now/c.installment_months/10)*10); sh.querySelectorAll('.mo, .ord dd:nth-of-type(4)').forEach(function(e){ e.textContent=moShow(c)?c.installment_months+'개월 할부 시 월 '+m:c.installment_months+'개월 할부 가능'; });
          if(sh.getAttribute('data-price-view')==='monthly' && moShow(c)){ var sm=sh.querySelector('.sum'); if(sm)sm.innerHTML='<span>'+c.installment_months+'개월 할부 시</span><b>월 '+m+'</b>'; var mo=sh.querySelector('.mo'); if(mo)mo.textContent='총 '+won(c.price_now)+(sh.getAttribute('data-mo-note')?' · '+sh.getAttribute('data-mo-note'):''); } } }
      if(c.product){ var pd=sh.querySelector('.ord dd'); if(pd)pd.textContent=c.product; }
      window.__tpCfg=c; document.body.classList.toggle('no-was', c.show_was===false);
      if(c.kakao_url && !document.querySelector('script[src*="oneday.js"]')){ /* oneday.js 가 있는 페이지는 그쪽이 카톡을 맡음(중복 추적 막기) */ document.querySelectorAll('[data-od-kakao]').forEach(function(k){ var h=k.getAttribute('href'); if(!h||h==='#'){ k.setAttribute('href',c.kakao_url); k.setAttribute('target','_blank'); k.addEventListener('click',function(){ tpTrack('trackCustom',(c.event_prefix||SK.event_prefix)+'KakaoClick',{content_name:c.content_name||SK.content,source:k.getAttribute('data-od-kakao')}); }); } }); }
      if(c.mode==='direct'){ /* 회차 없는 상시 상품: 결제 버튼이 상품 결제 주소로 바로 */
        var cn=c.content_name||SK.content, inf=document.querySelector('.tp-sticky .info');
        if(inf&&c.price_now) inf.innerHTML=(moShow(c)?'<small>'+c.installment_months+'개월 할부</small><strong>월 '+won(Math.round(c.price_now/c.installment_months))+'</strong>':c.installment_months?'<small>'+won(c.price_now)+'</small><strong>'+c.installment_months+'개월 할부 가능</strong>':'<strong>'+won(c.price_now)+'</strong>');
        if(cn!=='group-oneday') tpTrack('track','ViewContent',{content_name:cn,content_ids:[cn],value:c.price_now,currency:'KRW'});
        document.addEventListener('click',function(e){ var t=e.target.closest('[data-sheet="open"], .nav-cta, a[href="#apply"]'); if(!t||!c.pay_url)return; e.preventDefault(); e.stopImmediatePropagation();
          tpTrack('track','InitiateCheckout',{content_name:cn,content_ids:[cn],value:c.price_now,currency:'KRW',source:(t.getAttribute('data-od-cta')||'direct')}); var to=tpWithParams(c.pay_url); setTimeout(function(){ location.href=to; },250); },true);
        return; }
      (c.sessions||[]).forEach(function(s){ var left=Math.max(0,cap-(s.sold||0)); var dl=s.deadline?Date.parse(s.deadline):0; var shut=left<=0||(dl&&dl<now)||!s.pay_url;
        document.querySelectorAll('.t-pricebox [data-sid="'+s.id+'"]').forEach(function(li){ li.classList.toggle('off',shut); var lf=li.querySelector('.lf'); if(lf)lf.textContent=shut?'마감':'남은 자리 '+left+' / '+cap; });
        document.querySelectorAll('.t-urgency .rd[data-sid="'+s.id+'"]').forEach(function(rd){ var d=rd.querySelector('.dots'); if(d){ var h=''; for(var i=0;i<cap;i++)h+=i<(cap-left)?'<i class="x"></i>':'<i></i>'; d.innerHTML=h; } var st=rd.querySelector('em strong'); if(st)st.textContent=shut?0:left; }); });
      var info=document.querySelector('.tp-sticky .info');
      if(info){ if(first){ var d=Math.max(0,Math.ceil((first.dl-now)/86400000)); info.innerHTML='남은 자리<strong>'+first.left+'/'+cap+'</strong>'+(first.dl?'마감 D-'+d:''); } else info.innerHTML='<strong>전 회차 마감</strong>'; }
    }).catch(function(){}); }
  if(document.readyState!=='loading')bars(); else document.addEventListener('DOMContentLoaded',bars);
  if(document.readyState!=='loading')bindConfig(); else document.addEventListener('DOMContentLoaded',bindConfig);
  if(document.readyState!=='loading')go(); else document.addEventListener('DOMContentLoaded',go);
})();
