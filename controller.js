import { phases, defaultColors, defaultState, roundLabel, phase, phaseId } from './rounds.js';
let state = defaultState();
let demoTimer;
let demoIndex = 0;
let online = false;
let pending = false;
const frame = document.querySelector('#preview');
const backgroundFrame = document.querySelector('#background-preview');
const previewFrames = [backgroundFrame, frame];
if (new URLSearchParams(location.search).get('dock') === '1') document.body.classList.add('dock-mode');
if (new URLSearchParams(location.search).get('stage') === '1') document.body.classList.add('stage-mode');
if (new URLSearchParams(location.search).get('scene') === 'background') document.body.classList.add('background-mode');
const connection = document.querySelector('#connection');
const status = document.querySelector('#action-status');
const demoButton = document.querySelector('#demo');
const url = `${location.origin}/overlay.html`;
document.querySelector('#overlay-url').textContent = url;
const backgroundUrl = `${location.origin}/overlay.html?layer=background`;
document.querySelector('#background-url').textContent = backgroundUrl;
document.querySelector('#copy-background').addEventListener('click', async event => { const button=event.currentTarget; try { await navigator.clipboard.writeText(backgroundUrl); button.textContent='已複製'; setTimeout(()=>button.textContent='複製網址',1600); } catch { button.textContent='請選取網址'; } });
for (const wind of ['east', 'south']) {
  for (let hand = 1; hand <= 4; hand++) {
    const button = document.createElement('button');
    button.className = 'round-button'; button.textContent = roundLabel({ wind, hand }).slice(0, 2);
    button.dataset.wind = wind; button.dataset.hand = hand; button.setAttribute('aria-pressed', 'false');
    button.title = `切換至${roundLabel({ wind, hand })}`;
    button.addEventListener('click', () => setRound(wind, hand));
    document.querySelector(`#${wind}-rounds`).append(button);
  }
}
for (const item of phases) {
  const row = document.createElement('div'); row.className = 'palette';
  row.innerHTML = `<input type="color" id="color-${item.id}" value="${item.color}" aria-label="${item.name}配色"><label for="color-${item.id}"><span class="palette-name">${item.title}<small id="hex-${item.id}">${item.color.toUpperCase()}</small></span><span class="palette-range">${item.name}</span></label>`;
  row.querySelector('input').addEventListener('change', event => { stopDemo(); save({ colors: { ...state.colors, [item.id]: event.target.value } }); });
  document.querySelector('#palettes').append(row);
}
for (const group of document.querySelectorAll('.ghost-tiles')) {
  for (let i = 0; i < 13; i++) { const tile = document.createElement('i'); tile.textContent = group.classList.contains('bottom-tiles') ? ['一', '二', '三', '四', '五', '六', '七', '八', '九', '東', '南', '白', '發'][i] : ''; group.append(tile); }
}
function updatePreview(value) {
  for (const target of previewFrames) target.contentWindow.postMessage({ type: 'mahjong-preview', state: value }, location.origin);
  const info = phase(value);
  document.querySelector('#current-label').textContent = info.title;
  document.querySelector('#current-range').textContent = info.name;
  document.querySelector('#current-color').style.background = value.colors[info.id];
}
function render() {
  for (const button of document.querySelectorAll('.round-button')) {
    button.setAttribute('aria-pressed', String(button.dataset.wind === state.wind && Number(button.dataset.hand) === state.hand));
    button.style.setProperty('--button-color', state.colors[phaseId({ wind: button.dataset.wind, hand: Number(button.dataset.hand) })]);
    button.disabled = !online || pending;
  }
  for (const item of phases) { document.querySelector(`#color-${item.id}`).value = state.colors[item.id]; document.querySelector(`#hex-${item.id}`).textContent = state.colors[item.id].toUpperCase(); document.querySelector(`#color-${item.id}`).disabled = !online || pending; }
  document.querySelector('#next-round').disabled = !online || pending;
  document.querySelector('#reset-colors').disabled = !online || pending;
  document.querySelector('#live-round').textContent = `直播框：${roundLabel(state)}`;
  if (!demoTimer) updatePreview(state);
}
function stopDemo() {
  clearInterval(demoTimer); demoTimer = undefined;
  demoButton.textContent = '▷ 播放四段演示';
  demoButton.setAttribute('aria-pressed', 'false');
  document.querySelector('#preview-note').textContent = '目前直播框';
  updatePreview(state);
}
async function save(patch) {
  if (pending || !online) return;
  pending = true; status.textContent = ''; render();
  try {
    const response = await fetch('/api/state', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(patch) });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || '切換失敗');
    if (result.revision >= state.revision) state = result;
  } catch (error) { status.textContent = `未切換：${error.message}`; }
  finally { pending = false; render(); }
}
function setRound(wind, hand) { stopDemo(); return save({ wind, hand }); }
document.querySelector('#next-round').addEventListener('click', () => {
  if (state.wind === 'south' && state.hand === 4) { status.textContent = '已到南四；新一場請點「東一」。'; return; }
  setRound(state.hand === 4 ? 'south' : state.wind, state.hand === 4 ? 1 : state.hand + 1);
});
document.querySelector('#reset-colors').addEventListener('click', () => { stopDemo(); save({ colors: { ...defaultColors } }); });
demoButton.addEventListener('click', () => {
  if (demoTimer) return stopDemo();
  demoIndex = 0;
  const tick = () => { const info = phases[demoIndex++ % phases.length]; updatePreview({ ...state, wind: info.wind, hand: info.hand }); };
  demoTimer = setInterval(tick, 8500); tick();
  demoButton.textContent = 'Ⅱ 停止演示'; demoButton.setAttribute('aria-pressed', 'true');
  document.querySelector('#preview-note').textContent = '演示中 · OBS 維持原局數';
});
document.querySelector('#copy-url').addEventListener('click', async event => {
  const button = event.currentTarget;
  try { await navigator.clipboard.writeText(url); button.textContent = '已複製'; setTimeout(() => button.textContent = '複製網址', 1600); }
  catch { const range = document.createRange(); range.selectNodeContents(document.querySelector('#overlay-url')); const selection = getSelection(); selection.removeAllRanges(); selection.addRange(range); button.textContent = '請按 Ctrl+C'; }
});
addEventListener('keydown', event => { if (event.altKey || event.ctrlKey || event.metaKey || event.repeat || /INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName)) return; if (/^[1-8]$/.test(event.key)) { const index = Number(event.key) - 1; setRound(index < 4 ? 'east' : 'south', index % 4 + 1); } });
addEventListener('message', event => { if (event.origin === location.origin && previewFrames.some(target => event.source === target.contentWindow) && event.data?.type === 'mahjong-preview-ready') updatePreview(state); });
for (const target of previewFrames) target.addEventListener('load', () => updatePreview(state));
const events = new EventSource('/events');
events.onmessage = event => { const next = JSON.parse(event.data); if (next.revision >= state.revision) state = next; online = true; connection.textContent = '直播框已連線'; connection.className = 'status online'; render(); };
events.onerror = () => { online = false; connection.textContent = '連線中斷 · 重連中'; connection.className = 'status offline'; render(); };
render();

async function updateAutomaticSummary(){try{const response=await fetch('/api/auto/status');const automatic=await response.json();document.querySelector('#mode-label').textContent=automatic.enabled?'自動':'手動';document.querySelector('#auto-summary').textContent=automatic.enabled?'自動辨識已啟用':'自動辨識：待啟用';document.querySelector('#auto-detail').textContent=automatic.message;}catch{}}
updateAutomaticSummary();setInterval(updateAutomaticSummary,1800);

const winControls=document.createElement('div');
winControls.style.cssText='display:flex;gap:12px;margin:14px 0;flex-wrap:wrap';
for(const [kind,label] of [['tsumo','預覽自摸特寫'],['ron','預覽榮和特寫']]){
  const button=document.createElement('button');button.textContent=label;button.type='button';button.dataset.winPreview=kind;
  button.addEventListener('click',()=>document.querySelector('#win-preview').contentWindow.postMessage({type:'mahjong-win-preview',kind},location.origin));
  winControls.append(button);
}
document.querySelector('#demo').parentElement.after(winControls);

const winFrame=document.createElement('iframe');winFrame.id='win-preview';winFrame.title='獨立和牌特寫預覽';winFrame.src='/win.html?preview=1';winFrame.style.cssText='position:absolute;inset:0;width:100%;height:100%;border:0;pointer-events:none;z-index:30';document.querySelector('#preview').parentElement.append(winFrame);
const winLink=document.createElement('p');winLink.innerHTML='③ 和牌特寫・獨立 OBS 最上層：<a href="/win.html" target="_blank">http://127.0.0.1:17863/win.html</a>';winControls.after(winLink);

const obsTestBox=document.createElement('div');obsTestBox.style.cssText='display:flex;gap:12px;margin:14px 0;flex-wrap:wrap';
for(const [kind,label] of [['tsumo','發送 OBS 自摸測試'],['ron','發送 OBS 榮和測試']]){const button=document.createElement('button');button.textContent=label;button.type='button';button.onclick=async()=>{button.disabled=true;try{const response=await fetch('/api/auto/win-test',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({kind})});if(!response.ok)throw Error('發送失敗');button.textContent='已發送：請看 OBS（3 秒）';}catch{button.textContent='發送失敗，請重試';}setTimeout(()=>{button.disabled=false;button.textContent=label;},3500);};obsTestBox.append(button);}
winControls.after(obsTestBox);
