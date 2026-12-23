import { defaultState, phaseId, phase, roundLabel, validateState } from './rounds.js';
import { seasonalArtwork } from './season-art.js';
const canvas=document.querySelector('#canvas'), params=new URLSearchParams(location.search);
const preview=params.get('preview')==='1', background=params.get('layer')==='background';
canvas.classList.add(background?'layer-background':'layer-foreground');
let current,timer,transitions=0;
const base=document.querySelector('#board-base'), nextBoard=document.querySelector('#board-next');
const rgb=color=>[1,3,5].map(i=>parseInt(color.slice(i,i+2),16)).join(',');
function applyScene(node,info,color){
  node.style.setProperty('--board-rgb',rgb(color));
  if(node.dataset.season!==info.season){node.innerHTML=seasonalArtwork(info.season,node.id);node.dataset.season=info.season;}
}
// Each petal has an independent, smoothly sampled drift and flutter phase.
const petals=document.querySelector('#petals'), flights=[];
const random=n=>{const v=Math.sin(n*127.1+311.7)*43758.5453;return v-Math.floor(v);};
const shapes=[
 'M-12-14C-1-24 17-14 13 0C10 11-3 19-8 17C-4 8-20-3-12-14Z',
 'M-7-18C7-23 18-9 12 3C8 13-2 18-9 19C-5 8-17-5-7-18Z',
 'M-14-10C-8-22 10-20 13-7C17 7 1 17-5 19C-3 6-20 2-14-10Z'
];
if(!background)for(let i=0;i<145;i++){
  const r=k=>random(i*37+k), near=i%21===0, far=i%3===0;
  const node=document.createElement('i');
  node.className='petal'+(i%3===0?' alt':'')+(near?' near':'')+(far?' far':'');
  const depth=near?1.15:far?.65:.85+r(1)*.2;
  const size=(near?58:far?19:30+r(2)*15);
  // Share the diagonal reveal front with the background; retain individual flutter.
  const across=-1100+r(4)*3000, lag=-115+r(5)*230;
  const x=(across-180+lag)/Math.SQRT2;
  const y=(-across-180+lag)/Math.SQRT2;
  const duration=7000, delay=0;
  const phase=r(10)*Math.PI*2, frequency=.65+r(11)*.6, sway=15+r(12)*30;
  const angle=-65+r(13)*130, alpha=far?.46:near?.8:.86;
  node.style.cssText=`--x:${x}px;--y:${y}px;--size:${size}px;`;
  node.innerHTML=`<span><svg viewBox="-28 -28 56 56" aria-hidden="true"><path d="${shapes[i%3]}"/><path d="M-6 13Q3 0 1-12" fill="none" stroke="#fff" stroke-opacity=".24" stroke-width=".65"/></svg></span>`;
  const frames=[];
  for(let k=0;k<=48;k++){
    const progress=k/48,t=progress*duration/1000;
    const travel=2480*progress/Math.SQRT2;
    const dx=travel+sway*(Math.sin(t*frequency+phase)-Math.sin(phase));
    const dy=travel+18*(Math.sin(t*.9+phase)-Math.sin(phase));
    const rotation=angle+18*Math.sin(t*frequency*.8+phase)+8*Math.sin(t*.47+phase);
    const flutter=Math.sin(t*(1.1+r(14)*.8)+phase);
    const opacity=alpha*Math.min(1,progress/.06,(1-progress)/.18);
    frames.push({offset:progress,opacity,transform:`translate3d(${dx}px,${dy}px,0) rotate(${rotation}deg) scaleX(${.48+.48*(flutter+1)/2}) skewY(${flutter*7}deg)`});
  }
  flights.push({node,frames,duration,delay});petals.append(node);
}
let petalAnimations=[];
function stopPetals(){for(const animation of petalAnimations)animation.cancel();petalAnimations=[];}
function playPetals(){
  if(matchMedia('(prefers-reduced-motion: reduce)').matches)return;
  petalAnimations=flights.map(({node,frames,duration,delay})=>node.animate(frames,{duration,delay,easing:'linear',fill:'both'}));
}
function resize(){canvas.style.transform=`scale(${Math.min(innerWidth/1920,innerHeight/1080)})`;}
addEventListener('resize',resize);resize();
function render(value){
  const next=validateState(value),info=phase(next),color=next.colors[info.id];
  const oldInfo=current?phase(current):undefined,oldColor=current?.colors[phaseId(current)];
  const animate=!!current&&(phaseId(current)!==info.id||oldColor!==color);
  canvas.style.setProperty('--accent',color);canvas.style.setProperty('--accent-rgb',rgb(color));
  canvas.dataset.season=info.season;canvas.dataset.phase=info.id;canvas.dataset.round=roundLabel(next);
  document.querySelector('#round').textContent=roundLabel(next);
  document.querySelector('#phase-name').textContent=info.title;
  document.querySelector('#phase-range').textContent=info.name;
  if(!animate&&current){current=next;return;}
  clearTimeout(timer);stopPetals();canvas.classList.remove('is-transitioning');
  if(animate){
    applyScene(base,oldInfo,oldColor);applyScene(nextBoard,info,color);
    void canvas.offsetWidth;canvas.classList.add('is-transitioning');
    canvas.dataset.transitions=String(++transitions);playPetals();
    timer=setTimeout(()=>{applyScene(base,info,color);canvas.classList.remove('is-transitioning');stopPetals();},7000);
  }else{applyScene(base,info,color);applyScene(nextBoard,info,color);}
  current=next;
}
render(defaultState());
if(preview){
  addEventListener('message',event=>{if(event.origin!==location.origin||event.source!==parent||event.data?.type!=='mahjong-preview')return;try{render(event.data.state);}catch(error){console.error(error);}});
  parent.postMessage({type:'mahjong-preview-ready'},location.origin);
}else{
  let first=true;
  const events=new EventSource('/events');
  events.onmessage=event=>{document.querySelector('#offline').hidden=true;try{if(first)current=undefined;render(JSON.parse(event.data));first=false;}catch(error){console.error(error);}};
  events.onerror=()=>{document.querySelector('#offline').hidden=false;};
}


