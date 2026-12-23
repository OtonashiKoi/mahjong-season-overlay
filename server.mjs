import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { defaultState, validateState } from './rounds.js';
import { AutoManager } from './auto-manager.mjs';

const directory = path.dirname(fileURLToPath(import.meta.url));
const port = Number(process.env.MAHJONG_OVERLAY_PORT || 17863);
const origin = `http://127.0.0.1:${port}`;
const statePath = path.join(directory, 'runtime-state.json');
let state = defaultState();
let winTest=null;
try { state = validateState(JSON.parse(fs.readFileSync(statePath, 'utf8'))); }
catch (error) { if (error.code !== 'ENOENT') console.error('狀態檔無法讀取，使用預設配色：', error.message); }
const clients = new Set();
const files = new Set(['index.html', 'controller.js', 'controller.css', 'overlay.html', 'overlay.js', 'overlay.css', 'rounds.js', 'wind.js', 'wind.css', 'season-art.js', 'win.gif', 'win.webm', 'win.html', 'win.js', 'win.css', 'auto.html', 'auto.js', 'auto.css']);
const mime = { '.gif': 'image/gif', '.webm': 'video/webm', '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8' };
function json(res, status, value) { res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' }); res.end(JSON.stringify(value)); }
function applyState(patch) {
  const incoming=validateState({...state,...patch});
  if(incoming.wind===state.wind&&incoming.hand===state.hand&&JSON.stringify(incoming.colors)===JSON.stringify(state.colors))return state;
  incoming.revision=state.revision+1;
  fs.writeFileSync(`${statePath}.tmp`,JSON.stringify(incoming,null,2));fs.renameSync(`${statePath}.tmp`,statePath);state=incoming;
  for(const client of clients)client.write(`data: ${JSON.stringify(state)}\n\n`);
  return state;
}
const automatic = new AutoManager(directory, round=>applyState(round));
async function readBody(req) {
  let body='';for await(const chunk of req){body+=chunk;if(body.length>4096)throw new Error('內容過長');}
  const value=body?JSON.parse(body):{};
  if(!value||typeof value!=='object'||Array.isArray(value))throw new Error('需要 JSON 物件');
  return value;
}
const server = http.createServer(async (req, res) => {
  try {
    if (req.headers.host !== `127.0.0.1:${port}` && req.headers.host !== `localhost:${port}`) return json(res, 403, { error: '僅支援本機連線' });
    const url = new URL(req.url, origin);
    if(url.pathname.startsWith('/api/auto/')){
      if(req.headers['sec-fetch-site']==='cross-site'||(req.headers.origin&&![origin,`http://localhost:${port}`].includes(req.headers.origin)))return json(res,403,{error:'拒絕跨網站控制'});
      try{
        const action=url.pathname.slice('/api/auto/'.length);
        if(req.method==='GET'&&action==='status'){await automatic.ensure().catch(()=>{});return json(res,200,{...automatic.status(),winPlayer:(process.env.MAHJONG_PLAYER||'音無戀').normalize('NFKC').replace(/\s+/g,''),winTest});}
        if(req.method==='GET'&&action==='windows')return json(res,200,await automatic.command('windows'));
        if(req.method==='GET'&&action==='frame')return json(res,200,await automatic.command('frame',{format:url.searchParams.get('format')}));
        if(req.method!=='POST')return json(res,405,{error:'不支援此操作'});
        if(!(req.headers['content-type']||'').startsWith('application/json'))return json(res,415,{error:'需要 JSON 格式'});
        const payload=await readBody(req);
        if(action==='win-test'){if(!['ron','tsumo'].includes(payload.kind))return json(res,400,{error:'無效和牌類型'});winTest={id:String(Date.now()),kind:payload.kind,at:new Date().toISOString()};return json(res,200,winTest);}
        if(action==='select')return json(res,200,await automatic.select(payload.hwnd));
        if(action==='roi')return json(res,200,await automatic.configure(payload.roi));
        if(action==='test')return json(res,200,await automatic.test());
        if(action==='enable')return json(res,200,await automatic.enable());
        if(action==='pause')return json(res,200,await automatic.pause());
        return json(res,404,{error:'不支援此操作'});
      }catch(error){return json(res,400,{error:error.message});}
    }
    if (url.pathname === '/events' && req.method === 'GET') {
      res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache', 'Connection': 'keep-alive', 'X-Content-Type-Options': 'nosniff' });
      res.write(`data: ${JSON.stringify(state)}\n\n`);
      clients.add(res);
      const timer = setInterval(() => res.write(': heartbeat\n\n'), 15000);
      req.on('close', () => { clearInterval(timer); clients.delete(res); });
      return;
    }
    if (url.pathname === '/api/state' && req.method === 'GET') return json(res, 200, state);
    if (url.pathname === '/api/state' && req.method === 'POST') {
      if (req.headers['sec-fetch-site'] === 'cross-site' || (req.headers.origin && ![origin, `http://localhost:${port}`].includes(req.headers.origin))) return json(res, 403, { error: '拒絕跨網站控制' });
      if (!(req.headers['content-type'] || '').startsWith('application/json')) return json(res, 415, { error: '需要 JSON 格式' });
      let incoming, payload;
      try { payload=await readBody(req);incoming = validateState({ ...state, ...payload }); }
      catch (error) { return json(res, 400, { error: error.message }); }
      if(automatic.config.enabled&&(('wind' in payload)||('hand' in payload)))await automatic.pause('已手動選局，按啟用自動可恢復');
      try {
        applyState(incoming);
      } catch (error) { return json(res, 500, { error: `無法儲存狀態：${error.message}` }); }
      return json(res, 200, state);
    }
    if (req.method !== 'GET' && req.method !== 'HEAD') return json(res, 405, { error: '不支援此操作' });
    const file = url.pathname === '/' ? 'index.html' : url.pathname.slice(1);
    if (!files.has(file)) return json(res, 404, { error: '找不到頁面' });
    const filePath = path.join(directory, file);
    if (!fs.existsSync(filePath)) return json(res, 404, { error: '找不到素材' });
    const data = fs.readFileSync(filePath);
    res.writeHead(200, { 'Content-Type': mime[path.extname(file)], 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' });
    res.end(req.method === 'HEAD' ? undefined : data);
  } catch (error) { if (!res.headersSent) json(res, 500, { error: error.message }); else res.end(); }
});
server.on('error', error => { console.error(error.code === 'EADDRINUSE' ? `連接埠 ${port} 已被使用。若已啟動，直接開啟 ${origin}` : error.message); process.exitCode = 1; });
server.listen(port, '127.0.0.1', () => console.log(`雀魂背景板與風轉場\n控制與預覽：${origin}/\n精簡控制台：${origin}/?dock=1\nOBS 底層背景：${origin}/overlay.html?layer=background\nOBS 頂層風特效：${origin}/overlay.html\n解析度：1920 × 1080\n關閉此程序即可停止服務。`));
automatic.restore();
setInterval(()=>automatic.restore(),5000).unref();
for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => { automatic.close();for (const client of clients) client.end(); server.close(() => process.exit(0)); });
