import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';

export class AutoManager {
  constructor(directory, onRound) {
    this.directory = directory;
    this.onRound = onRound;
    this.child = null;
    this.pending = new Map();
    this.counter = 0;
    this.epoch = 0;
    this.boundHwnd = null;
    this.info = { ready:false, enabled:false, message:'尚未啟用', languages:[], count:0 };
    this.config = { roi:null, window:null, enabled:false, calibrated:false };
    this.configPath = path.join(directory, 'auto-config.json');
    try { this.config = { ...this.config, ...JSON.parse(fs.readFileSync(this.configPath,'utf8')) }; } catch {}
  }
  persist() { fs.writeFileSync(`${this.configPath}.tmp`, JSON.stringify(this.config,null,2)); fs.renameSync(`${this.configPath}.tmp`,this.configPath); }
  status() { return { ...this.info, config:this.config, lastTest:this.lastTest ?? null }; }
  async ensure() {
    if (this.starting) return this.starting;
    if (this.info.ready && this.child) return;
    this.starting = new Promise((resolve,reject)=>{
      const python = path.join(this.directory,'.venv-auto','Scripts','python.exe');
      if (!fs.existsSync(python)) { this.starting=null; reject(new Error('自動辨識環境尚未安裝')); return; }
      const child = spawn(python,['-u',path.join(this.directory,'auto_watch.py')],{cwd:this.directory,windowsHide:true,stdio:['pipe','pipe','pipe'],env:{...process.env,PYTHONUTF8:'1'}});
      this.child=child;
      let buffer='', settled=false;
      const timer=setTimeout(()=>{if(!settled){settled=true;reject(new Error('辨識服務啟動逾時'));child.kill();}},15000);
      const finish=(error)=>{clearTimeout(timer);if(!settled){settled=true;error?reject(error):resolve();}};
      child.stdout.setEncoding('utf8');
      child.stdout.on('data',chunk=>{
        buffer+=chunk;
        if(buffer.length>20000000){child.kill();return;}
        let newline;
        while((newline=buffer.indexOf('\n'))>=0){
          const line=buffer.slice(0,newline);buffer=buffer.slice(newline+1);
          let value;try{value=JSON.parse(line);}catch{continue;}
          if(value.event==='ready'){this.info={...this.info,ready:true,languages:value.languages,message:'辨識服務就緒'};finish();}
          else if(value.event==='fatal'){this.info.message=value.message;finish(new Error(value.message));}
          else if(value.event==='status'){const {event,...status}=value;if(status.enabled===false)this.boundHwnd=null;this.info={...this.info,...status,enabled:!!(status.enabled&&this.config.enabled)};}
          else if(value.event==='round'&&this.info.enabled){
            try{this.onRound(value.round);this.info.lastAccepted=value.label;this.info.message=`已同步：${value.label}`;this.info.acceptedAt=new Date().toISOString();}
            catch(error){this.info.message=`未同步：${error.message}`;}
          }
          else if(value.id){const request=this.pending.get(value.id);if(request){clearTimeout(request.timer);this.pending.delete(value.id);value.error?request.reject(new Error(value.error)):request.resolve(value.result);}}
        }
      });
      child.stderr.setEncoding('utf8');
      child.stderr.on('data',chunk=>{this.workerLog=chunk.slice(-1500);});
      child.on('error',error=>finish(error));
      child.on('exit',()=>{
        this.child=null;this.starting=null;this.boundHwnd=null;this.info.ready=false;this.info.enabled=false;
        if(!this.closing)this.info.message='辨識服務已停止';
        finish(new Error('辨識服務已停止'));
        for(const request of this.pending.values()){clearTimeout(request.timer);request.reject(new Error('辨識服務已停止'));}this.pending.clear();
      });
    });
    try{await this.starting;}catch(error){this.info.message=error.message;this.starting=null;throw error;}
  }
  async command(cmd,payload={}) {
    await this.ensure();
    const id=++this.counter;
    return new Promise((resolve,reject)=>{
      const timer=setTimeout(()=>{this.pending.delete(id);reject(new Error('辨識操作逾時，請確認雀魂視窗已還原'));},20000);
      this.pending.set(id,{resolve,reject,timer});
      this.child.stdin.write(JSON.stringify({id,cmd,payload})+'\n');
    });
  }
  async select(hwnd) {
    this.epoch++;this.config.enabled=false;this.info.enabled=false;
    const selected=await this.command('select',{hwnd});
    this.boundHwnd=selected.hwnd;
    this.config.window=selected;this.config.enabled=false;this.config.calibrated=false;this.lastTest=null;
    this.info.enabled=false;this.info.message='視窗已選擇，請框選中央局數';
    if(this.config.roi)await this.command('configure',{roi:this.config.roi});
    this.persist();return selected;
  }
  async configure(roi) {
    this.epoch++;this.config.enabled=false;this.info.enabled=false;
    const result=await this.command('configure',{roi});
    this.config.roi=result.roi;this.config.calibrated=false;this.config.enabled=false;this.lastTest=null;
    this.info.enabled=false;this.info.message='範圍已保存，請測試辨識';this.persist();return result;
  }
  async test() {
    this.epoch++;this.config.enabled=false;this.info.enabled=false;
    this.lastTest=await this.command('test');
    this.info.enabled=false;this.config.enabled=false;this.config.calibrated=!!this.lastTest.round;
    this.info.message=this.lastTest.round?`測試成功：${this.lastTest.label}`:this.lastTest.message;
    this.persist();return this.lastTest;
  }
  async enable() {
    this.epoch++;
    await this.command('enable');this.info.enabled=true;this.info.message='自動辨識中，等待連續 3 次一致';
    this.config.enabled=true;this.persist();return this.status();
  }
  async pause(reason='已暫停，保留最後局數') {
    this.epoch++;
    this.info.enabled=false;this.config.enabled=false;this.info.message=reason;this.persist();
    if(this.child&&this.info.ready)await this.command('pause');
    return this.status();
  }
  async restore() {
    if(this.restoring||this.closing||this.info.enabled||!this.config.enabled||!this.config.calibrated||!this.config.window||!this.config.roi)return;
    this.restoring=true;
    const epoch=this.epoch;
    const current=()=>epoch===this.epoch&&this.config.enabled&&!this.closing;
    try{
      const windows=await this.command('windows');
      if(!current())return;
      const matches=windows.filter(item=>item.process===this.config.window.process);
      if(matches.length!==1){this.boundHwnd=null;throw new Error('等待雀魂視窗，開啟牌桌後會自動恢復');}
      if(this.boundHwnd!==matches[0].hwnd){
        await this.command('select',{hwnd:matches[0].hwnd});
        if(!current())return;
        await this.command('configure',{roi:this.config.roi});
        if(!current())return;
        this.boundHwnd=matches[0].hwnd;
      }
      const result=await this.command('test');
      if(!current())return;
      this.lastTest=result;
      if(!result.round)throw new Error('等待中央局數，牌桌出現後會自動恢復');
      await this.command('enable');
      if(!current())return;
      this.config.window=matches[0];this.info.enabled=true;this.info.message='已自動恢復，等待連續 3 次一致';this.persist();
    }catch(error){if(current()){this.info.message=error.message;this.info.enabled=false;}}
    finally{this.restoring=false;}
  }
  close() { this.closing=true;if(this.child){this.child.stdin.end(JSON.stringify({cmd:'shutdown'})+'\n');setTimeout(()=>this.child?.kill(),1500).unref();} }
}
