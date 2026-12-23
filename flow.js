/* Diagram walk-through. The spec placed inside a <figure> names elements that already
   exist in that figure's SVG and paths that follow its arrows; nothing is redrawn.
   Without this script the figure is the plain diagram. */
window.FLOW=function(makeSpec){
var script=document.currentScript, fig=(script&&script.closest('figure'))||document;
var svg=fig.querySelector('.svgbox svg')||fig.querySelector('svg'); if(!svg)return;
var NS='http://www.w3.org/2000/svg', K=(window.__flowAll=window.__flowAll||[]).length;
var reduce=window.matchMedia('(prefers-reduced-motion: reduce)').matches;
var SHAPES='rect, text, line, polyline, polygon, path, circle, ellipse';
function arr(x){return [].slice.call(x);}
function flat(l){var o=[];(function f(x){if(!x)return;if(Array.isArray(x))x.forEach(f);else o.push(x);})(l);return o;}
svg.setAttribute('data-fl',K);
arr(svg.querySelectorAll(SHAPES)).forEach(function(e){if(!e.closest('defs')){e.classList.add('fl-dm');e.style.setProperty('--o',getComputedStyle(e).opacity);}});
arr(svg.querySelectorAll('g')).forEach(function(g){
  var r=g.firstElementChild; if(!r||r.tagName!=='rect')return;
  var cs=getComputedStyle(r), w=+r.getAttribute('width')||0, h=+r.getAttribute('height')||0;
  if(cs.stroke==='none'||w<40||h<20)return;
  g.classList.add('fl-bx'); g.style.setProperty('--glow',cs.stroke);
});
var warned={};
function warn(m){if(!warned[m]){warned[m]=1;console.warn('FLOW: '+m);}}
var H={
  /* T: the text element whose content starts with the given words (nth match, from 0) */
  T:function(p,n){var m=arr(svg.querySelectorAll('text')).filter(function(x){return x.textContent.trim().indexOf(p)===0;});if(!m[n||0])warn('no text "'+p+'"'+(n?' #'+n:''));return m[n||0]||null;},
  /* G: the group (box, row, bar) that contains that text */
  G:function(p,n){var t=H.T(p,n);if(!t)return null;return t.closest('g[class]')||t;},
  Q:function(c){var e=svg.querySelector(c);if(!e)warn('no element '+c);return e;},
  QA:function(c){var e=arr(svg.querySelectorAll(c));if(!e.length)warn('no element '+c);return e;},
  /* D: the path data of an existing line, polyline or path, to run a pulse along it */
  D:function(e){if(!e){warn('D() of nothing');return 'M0,0';}
    if(e.tagName==='line')return 'M'+e.getAttribute('x1')+','+e.getAttribute('y1')+' L'+e.getAttribute('x2')+','+e.getAttribute('y2');
    if(e.tagName==='polyline')return 'M'+e.getAttribute('points').trim().split(/\s+/).join(' L');
    return e.getAttribute('d');}
};
var spec=makeSpec(H), STEPS=spec.steps;
if(spec.css){var st=document.createElement('style');st.textContent=spec.css.split('svg.fl-stepping').join('svg.fl-stepping[data-fl="'+K+'"]');document.head.appendChild(st);}

/* controls, built here so that a page without script shows nothing extra */
var ui=document.createElement('div'); ui.className='fl-ui';
var nav=document.createElement('div'); nav.className='fl-steps'; nav.setAttribute('role','group'); nav.setAttribute('aria-label','Walk through the diagram');
var say=document.createElement('p'); say.className='fl-say'; say.setAttribute('aria-live','polite');
ui.appendChild(nav); ui.appendChild(say);
var box=svg.closest('.svgbox')||svg; box.parentNode.insertBefore(ui,box);
function btn(step,html){var b=document.createElement('button');b.type='button';b.dataset.step=step;b.setAttribute('aria-pressed','false');b.innerHTML=html;nav.appendChild(b);return b;}
btn('auto','<b>&#9654;</b>Play');
STEPS.forEach(function(s,i){btn(String(i),'<b>'+(i+1)+'</b>'+(s.label||s.title));});
var gap=document.createElement('span');gap.className='fl-gap';nav.appendChild(gap);
btn('rest','Full diagram');
var buttons=arr(nav.querySelectorAll('button'));

var defs=svg.querySelector('defs')||svg.insertBefore(document.createElementNS(NS,'defs'),svg.firstChild);
var mk=document.createElementNS(NS,'marker'), MID='fl-head-'+K;
[['id',MID],['viewBox','0 0 10 10'],['refX','9'],['refY','5'],['markerWidth','6'],['markerHeight','6'],['orient','auto-start-reverse']].forEach(function(a){mk.setAttribute(a[0],a[1]);});
mk.innerHTML='<path d="M0 0 L10 5 L0 10 z" fill="context-stroke"/>'; defs.appendChild(mk);
var layer=document.createElementNS(NS,'g'); layer.setAttribute('class','fl-layer'); svg.appendChild(layer);
function el(n,a){var e=document.createElementNS(NS,n);for(var k in a)e.setAttribute(k,a[k]);layer.appendChild(e);return e;}
var SPEED=spec.speed||85, MIN=0.75, PAUSE=0.4, HOLD=spec.hold||1.7;
var cur=-1, auto=false, raf=0, t0=0, plan=null, frozen=false;

function clear(){
  cancelAnimationFrame(raf);
  while(layer.firstChild)layer.removeChild(layer.firstChild);
  arr(svg.querySelectorAll('.fl-on,.fl-pop,.fl-deny')).forEach(function(e){e.classList.remove('fl-on','fl-pop','fl-deny');});
}
function light(list,pop){flat(list).forEach(function(e){e.classList.add('fl-on');if(pop&&e.classList.contains('fl-bx')){e.classList.remove('fl-pop');void e.getBoundingClientRect();e.classList.add('fl-pop');}});}
function unlight(list){flat(list).forEach(function(e){e.classList.remove('fl-on','fl-pop');});}

function build(step){
  var t=0.5, last=null, segs=(step.segs||[]).map(function(s){
    var from=(s.par&&last)?last.from:t, o={s:s,from:from,done:false,trails:[]};
    if(s.d){
      o.live=el('path',{d:s.d,'class':'fl-live'+(s.bad?' fl-bad':'')}); if(!s.noHead)o.live.setAttribute('marker-end','url(#'+MID+')'); if(s.color&&!s.bad)o.live.style.stroke=s.color;
      o.len=o.live.getTotalLength(); var tl=Math.min(46,o.len*0.55), k=s.bad?' fl-bad':'';
      o.trails=[[tl,2.4,.2],[tl*0.6,3,.45],[tl*0.25,3.6,.95]].map(function(p){
        return {len:p[0],e:el('path',{d:s.d,'class':'fl-trail'+k,'stroke-width':p[1],'stroke-opacity':p[2],'stroke-dasharray':p[0]+' '+(o.len+200),visibility:'hidden'})};});
      o.head=el('circle',{r:3.4,'class':'fl-head'+k,visibility:'hidden'});
      if(s.cross)o.cross=el('path',{'class':'fl-cross',d:'M'+(s.cross[0]-5)+','+(s.cross[1]-5)+' l10,10 m0,-10 l-10,10'});
      o.to=from+(s.dur||Math.max(MIN,o.len/(s.speed||SPEED)));
    } else o.to=from+(s.wait==null?0.9:s.wait);
    t=Math.max(t,o.to+(s.d?PAUSE:0)); last=o; return o;});
  return {segs:segs,end:t+HOLD};
}
function arrive(g){
  g.done=true;
  if(g.live){g.live.classList.add('fl-on');g.head.setAttribute('visibility','hidden');g.trails.forEach(function(x){x.e.setAttribute('visibility','hidden');});}
  if(g.s.off)unlight(g.s.off);
  if(g.s.on)light(g.s.on,true);
  if(g.s.deny)flat(g.s.deny).forEach(function(e){e.classList.add('fl-on','fl-deny');});
  if(g.cross)g.cross.classList.add('fl-on');
}
function frame(now){
  var t=(now-t0)/1000;
  plan.segs.forEach(function(g){
    if(g.done||t<g.from)return;
    if(t>=g.to){arrive(g);return;}
    if(!g.live)return;
    var u=(t-g.from)/(g.to-g.from); u=u*u*(3-2*u); var pos=u*g.len, p=g.live.getPointAtLength(pos);
    g.head.setAttribute('cx',p.x); g.head.setAttribute('cy',p.y); g.head.setAttribute('visibility','visible');
    g.trails.forEach(function(x){x.e.setAttribute('stroke-dashoffset',x.len-pos); x.e.setAttribute('visibility','visible');});
  });
  if(frozen)return;
  if(t>=plan.end){ play(auto?(cur+1)%STEPS.length:cur); return; }
  raf=requestAnimationFrame(frame);
}
function press(){buttons.forEach(function(b){var s=b.dataset.step;b.setAttribute('aria-pressed',String(cur<0?(s==='rest'):(auto?(s==='auto'):(s===String(cur)))));});}
function play(i){
  frozen=false; clear(); cur=i; var step=STEPS[i];
  svg.classList.add('fl-stepping');
  say.innerHTML='<strong>'+(i+1)+' · '+step.title+(/[.?!:]$/.test(step.title)?'':'.')+'</strong> '+step.text;
  press(); light(step.start,false);
  plan=build(step);
  if(reduce){plan.segs.forEach(arrive);return;}
  t0=performance.now(); raf=requestAnimationFrame(frame);
}
function rest(){
  clear(); cur=-1; auto=false; svg.classList.remove('fl-stepping');
  say.innerHTML='Press <strong>Play</strong>, or pick a step, to walk through the diagram.';
  press();
}
buttons.forEach(function(b){b.addEventListener('click',function(){
  var s=b.dataset.step;
  if(s==='rest')return rest();
  if(s==='auto'){auto=!reduce;return play(cur<0?0:cur);}
  auto=false; play(+s);
});});
/* a walk-through left on Play stops when the figure scrolls out of view */
if('IntersectionObserver' in window)new IntersectionObserver(function(en){if(!en[0].isIntersecting&&auto)rest();}).observe(svg);
var api={count:STEPS.length,rest:rest,
  dur:function(i){play(i);var d=plan.end-HOLD;cancelAnimationFrame(raf);return d;},
  seek:function(i,sec){auto=false;play(i);cancelAnimationFrame(raf);frozen=true;t0=performance.now()-sec*1000;frame(performance.now());}};
window.__flowAll.push(api); window.__pilot=api;
rest();
};
