const canvas=document.querySelector('#canvas'), background=false, preview=new URLSearchParams(location.search).get('preview')==='1';
function resize(){canvas.style.transform=`scale(${Math.min(innerWidth/1920,innerHeight/1080)})`;}
addEventListener('resize',resize);resize();
// The first status establishes a baseline: reopening OBS never replays an old win.
if(!background){
  const shot=document.createElement('section');shot.className='win-shot';shot.hidden=true;
  shot.innerHTML='<div class="cutin-slash slash-one"></div><div class="cutin-slash slash-two"></div><div class="win-band"><div class="impact-ring"></div><div class="speed-burst"></div><video class="win-portrait" muted playsinline preload="auto" aria-label="和牌動畫"></video><div class="win-copy"><small>MAHJONG WIN</small><strong></strong><span></span></div></div>';
  canvas.append(shot);
  let winTimer,seenWin,initialized=false;
  const portrait=shot.querySelector('video');
  portrait.muted=true;
  const asset=new Promise((resolve)=>{
    portrait.addEventListener('loadeddata',()=>resolve(true),{once:true});
    portrait.addEventListener('error',()=>resolve(false),{once:true});
  });
  portrait.src='/win.webm?v=4k-compressed';
  portrait.load();
  async function showWin(kind){
    if(!['ron','tsumo'].includes(kind))return;
    const hasPortrait=await asset;
    portrait.hidden=!hasPortrait;
    clearTimeout(winTimer);shot.hidden=true;shot.classList.remove('playing');
    portrait.currentTime=0;
    if(hasPortrait) portrait.play().catch(error=>console.error(error));
    shot.querySelector('strong').textContent=kind==='tsumo'?'自摸':'榮和';
    shot.hidden=false;void shot.offsetWidth;shot.classList.add('playing');
    winTimer=setTimeout(()=>{portrait.pause();shot.hidden=true;shot.classList.remove('playing');},3000);
  }
  if(preview){
    addEventListener('message',event=>{if(event.origin===location.origin&&event.source===parent&&event.data?.type==='mahjong-win-preview')showWin(event.data.kind);});
  }
  {
    let polling=false,seenTest;
    async function pollWin(){
      if(polling)return;polling=true;
      try{
        const response=await fetch('/api/auto/status');if(!response.ok)return;
        const status=await response.json(),win=status.winLast;
        if(!initialized){seenWin=win?.id;seenTest=status.winTest?.id;initialized=true;return;}
        const test=status.winTest;
        if(test&&test.id!==seenTest){seenTest=test.id;if(Date.now()-Date.parse(test.at)<10000)showWin(test.kind);}
        if(preview)return;
        if(!win||win.id===seenWin)return;
        seenWin=win.id;
        const age=Date.now()-Date.parse(win.at);
        if(status.enabled&&win.player===(status.winPlayer||'音無戀')&&age>=0&&age<15000)showWin(win.kind);
      }catch{}finally{polling=false;}
    }
    pollWin();setInterval(pollWin,100);
  }
}
