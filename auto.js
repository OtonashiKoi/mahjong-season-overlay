const $=selector=>document.querySelector(selector);
for(const [id,relative] of [['foreground-url','/overlay.html'],['background-url','/overlay.html?layer=background']]){
  $(`#${id}`).textContent=new URL(relative,location.origin).href;
}
for(const button of document.querySelectorAll('[data-copy-source]')){
  button.addEventListener('click',async()=>{
    const target=document.getElementById(button.dataset.copySource);
    try{
      await navigator.clipboard.writeText(target.textContent);
      button.textContent='已複製';
      $('#source-copy-status').textContent=button.dataset.copySource==='foreground-url'?'前景網址已複製，貼到 OBS 最上層的瀏覽器來源。':'背景網址已複製，貼到 OBS 最下層的瀏覽器來源。';
      setTimeout(()=>{button.textContent='複製';},1800);
    }catch{
      const range=document.createRange();range.selectNodeContents(target);
      const selection=getSelection();selection.removeAllRanges();selection.addRange(range);
      $('#source-copy-status').textContent='網址已選取，按 Ctrl+C 複製。';
    }
  });
}
let roi=null, drawing=null, busy=false, selected=false, liveEnabled=false, frameBusy=false, trackedRoi=null;
async function api(action,payload){const response=await fetch(`/api/auto/${action}`,payload===undefined?{}:{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload)});const value=await response.json();if(!response.ok)throw new Error(value.error||'操作失敗');return value;}
async function action(callback){if(busy)return;busy=true;$('#operation').textContent='處理中…';try{await callback();$('#operation').textContent='';}catch(error){$('#operation').textContent=error.message;}finally{busy=false;await updateStatus();}}
function drawRoi(){if(!roi)return;const shown=liveEnabled&&trackedRoi?trackedRoi:roi;Object.assign($('#roi').style,{left:`${shown.x*100}%`,top:`${shown.y*100}%`,width:`${shown.width*100}%`,height:`${shown.height*100}%`});$('#roi').hidden=false;$('#roi-note').textContent=liveEnabled?'畫面自動更新中；要重選範圍，請先暫停自動。':`辨識區：X ${Math.round(roi.x*100)}% / Y ${Math.round(roi.y*100)}% · 拖曳可重選`;}
function showTest(result){$('#test-caption').textContent='上次測試結果';$('#test-label').textContent=result?.label||'尚未讀到局數';$('#test-detail').textContent=result?.round?'範圍已確認。按「啟用自動跟局數」後才會持續切換。':result?.message||'請框住中央局數，再測試辨識。';$('#test-result').className=`test-result ${result?.round?'success':''}`;}
function resetTest(){showTest(null);$('#enable').disabled=true;}
async function loadWindows(){const list=await api('windows');$('#windows').replaceChildren();for(const item of list){const option=document.createElement('option');option.value=item.hwnd;option.textContent=`${item.title}（${item.process}）`;$('#windows').append(option);}if(!list.length){const option=document.createElement('option');option.textContent='找不到雀魂，請先開啟遊戲';option.value='';$('#windows').append(option);}$('#select').disabled=liveEnabled||!list.length;return list;}
async function refreshFrame(){if(frameBusy||drawing)return;frameBusy=true;try{const frame=await api('frame');const source=`data:image/jpeg;base64,${frame.image}`;await new Promise((resolve,reject)=>{const image=$('#capture');image.onload=resolve;image.onerror=()=>reject(new Error('畫面載入失敗'));image.src=source;});$('#live-game').src=source;$('#live-game').hidden=false;$('#capture').hidden=false;$('#capture-empty').hidden=true;$('#refresh-frame').disabled=false;selected=true;$('#test').disabled=liveEnabled;$('#frame-note').textContent=frame.ageSeconds>8?'遊戲畫面暫停更新；保留最後畫面':'即時畫面 · 每 0.5 秒更新';drawRoi();}finally{frameBusy=false;}}
$('#refresh').addEventListener('click',()=>action(loadWindows));
$('#select').addEventListener('click',()=>action(async()=>{const hwnd=Number($('#windows').value);if(!hwnd)throw new Error('請先開啟雀魂');await api('select',{hwnd});const status=await api('status');roi=status.config.roi||{x:.465,y:.343,width:.07,height:.09};await api('roi',{roi});resetTest();await refreshFrame();$('#window-note').textContent='來源已選擇。請確認框內是中央局數，再測試及啟用。';}));
$('#refresh-frame').addEventListener('click',()=>action(refreshFrame));
$('#test').addEventListener('click',()=>action(async()=>{showTest(await api('test',{}));}));
$('#enable').addEventListener('click',()=>action(async()=>{await api('enable',{});$('#window-note').textContent='已啟用；換局時會同步更新預覽與 OBS 來源。';}));
$('#pause').addEventListener('click',()=>action(async()=>{await api('pause',{});}));
function position(event){const bounds=$('#capture').getBoundingClientRect();return{x:Math.max(0,Math.min(1,(event.clientX-bounds.left)/bounds.width)),y:Math.max(0,Math.min(1,(event.clientY-bounds.top)/bounds.height))};}
$('#capture-stage').addEventListener('pointerdown',event=>{if(!selected||busy||frameBusy)return;if(liveEnabled){$('#operation').textContent='要修改辨識範圍，請先按「暫停自動」。';return;}event.preventDefault();drawing=position(event);$('#capture-stage').setPointerCapture(event.pointerId);roi={...drawing,width:.01,height:.01};drawRoi();resetTest();});
$('#capture-stage').addEventListener('pointermove',event=>{if(!drawing)return;const point=position(event);roi={x:Math.min(drawing.x,point.x),y:Math.min(drawing.y,point.y),width:Math.abs(point.x-drawing.x),height:Math.abs(point.y-drawing.y)};drawRoi();});
$('#capture-stage').addEventListener('pointerup',event=>{if(!drawing)return;drawing=null;$('#capture-stage').releasePointerCapture(event.pointerId);action(async()=>{await api('roi',{roi});});});
$('#capture-stage').addEventListener('pointercancel',()=>{drawing=null;});
let statusBusy=false;
async function updateStatus(){if(statusBusy)return;statusBusy=true;try{const status=await api('status');liveEnabled=status.enabled;const win=status.winLast;$('#win-label').textContent=win?.label||'等待本人和牌';$('#win-detail').textContent=win?`${win.player} · ${win.points} · ${new Date(win.at).toLocaleTimeString('zh-TW',{hour12:false})}（上次確認）`:'在和牌結算畫面確認自摸／榮和。';$('#win-status').textContent=liveEnabled?(status.winMessage||'和牌辨識連接中…'):'自動模式已暫停';trackedRoi=status.roiUsed||null;const confirmed=status.lastAccepted||'等待確認';$('#scan-rate').textContent='每 '+((status.scanIntervalMs||250)/1000)+' 秒';$('#mode-banner').textContent=liveEnabled?'快速辨識已啟用 · 換局後約 1 秒同步':'自動模式已暫停 · 換局不會切換季節';$('#mode-banner').classList.toggle('paused',!liveEnabled);$('#auto-status').textContent=liveEnabled?(status.label&&status.count>=3?`自動執行中 · 已確認 ${confirmed}`:`自動執行中 · ${status.message}`):`已暫停 · ${status.message}`;$('#last-round').textContent=status.lastAccepted||'—';$('#preview-round').textContent=status.lastAccepted||'等待確認局數';$('#streak').textContent=liveEnabled?`${Math.min(status.count||0,3)} / 3`:'已暫停';$('#languages').textContent=status.languages.join(' / ')||'—';$('#ocr-text').textContent=liveEnabled&&status.label?`${status.matches} 種影像讀取一致`:'';$('#pause').disabled=!liveEnabled;$('#enable').disabled=liveEnabled||!status.lastTest?.round;$('#enable').textContent=liveEnabled?'✓ 自動跟局數已啟用':'啟用自動跟局數';$('#enable').setAttribute('aria-pressed',String(liveEnabled));$('#select').disabled=liveEnabled||!$('#windows').value;$('#test').disabled=liveEnabled||!selected;$('#test').textContent=liveEnabled?'持續辨識中，無需重測':'測試辨識';if(liveEnabled){$('#test-caption').textContent='自動確認局數';$('#test-label').textContent=confirmed;$('#test-detail').textContent=status.label&&status.count>=3?'持續跟隨局數，背景與上層特效同步。':status.message;$('#test-result').className='test-result success';}else{showTest(status.lastTest);}drawRoi();}catch(error){$('#auto-status').textContent=error.message;}finally{statusBusy=false;}}
await action(async()=>{const status=await api('status');roi=status.config.roi;liveEnabled=status.enabled;await loadWindows();if(status.config.window){$('#windows').value=String(status.config.window.hwnd);$('#window-note').textContent=status.enabled?'已連接雀魂，正在自動跟隨中央局數。':`上次來源：${status.config.window.title}。`;if(status.lastTest?.round)await refreshFrame();else $('#window-note').textContent+=' 請按讀取畫面重新連接。';}});
setInterval(updateStatus,250);
setInterval(()=>{if(selected&&!busy&&!drawing)refreshFrame().catch(error=>{$('#frame-note').textContent=error.message;});},500);

const winLayer=document.createElement('iframe');winLayer.id='auto-win';winLayer.title='獨立和牌特寫';winLayer.src='/win.html';winLayer.style.cssText='position:absolute;inset:0;width:100%;height:100%;border:0;pointer-events:none;z-index:30';document.querySelector('#auto-foreground').parentElement.append(winLayer);
const winSource=document.createElement('p');winSource.innerHTML='和牌特寫／第三層（最上層）：<br><a href="/win.html" target="_blank">http://127.0.0.1:17863/win.html</a>';document.querySelector('#source-links-title').parentElement.append(winSource);

const obsTestBox=document.createElement('div');obsTestBox.style.cssText='display:flex;gap:12px;margin:14px 0;flex-wrap:wrap';
for(const [kind,label] of [['tsumo','發送 OBS 自摸測試'],['ron','發送 OBS 榮和測試']]){const button=document.createElement('button');button.textContent=label;button.type='button';button.onclick=async()=>{button.disabled=true;try{const response=await fetch('/api/auto/win-test',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({kind})});if(!response.ok)throw Error('發送失敗');button.textContent='已發送：請看 OBS（3 秒）';}catch{button.textContent='發送失敗，請重試';}setTimeout(()=>{button.disabled=false;button.textContent=label;},3500);};obsTestBox.append(button);}
document.querySelector('#source-links-title').parentElement.after(obsTestBox);
