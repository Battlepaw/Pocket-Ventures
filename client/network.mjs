const OUTBOX='pv.dev.outbox';
export class Network {
 constructor(){
  this.token=sessionStorage.getItem('pv.dev.token');this.actor=sessionStorage.getItem('pv.dev.actor');
  this.pending=null;
  try{const saved=JSON.parse(sessionStorage.getItem(OUTBOX));if(saved?.actor&&saved?.command?.requestId)this.pending=saved;}catch{sessionStorage.removeItem(OUTBOX);}
 }
 async request(path,body){
  const r=await fetch(`/api/v1/${path}`,{method:body?'POST':'GET',headers:{'Content-Type':'application/json',...(this.token?{Authorization:`Bearer ${this.token}`}:{})},body:body?JSON.stringify(body):undefined,signal:AbortSignal.timeout(8000)});
  const data=await r.json();
  if(r.status===401){this.token=null;sessionStorage.removeItem('pv.dev.token');throw Error('Session unavailable; reconnect with your key');}
  if(r.status>=500)throw Error('Server unavailable; pending action retained');
  return data;
 }
 async login(actor,key){
  if(this.pending&&this.pending.actor!==actor)throw Error(`Reconnect as ${this.pending.actor} to resolve the pending action first`);
  const r=await this.request('session',{actor,key});if(!r.token)throw Error(r.code);
  this.token=r.token;this.actor=actor;sessionStorage.setItem('pv.dev.token',r.token);sessionStorage.setItem('pv.dev.actor',actor);
 }
 async command(c){
  if(this.pending)throw Error('Resolve the pending action before issuing another');
  if(!this.actor||!this.token)throw Error('Connect before acting');
  const command={...c,protocol:1,requestId:crypto.randomUUID()};
  this.pending={actor:this.actor,command};sessionStorage.setItem(OUTBOX,JSON.stringify(this.pending));
  return this.retry();
 }
 async retry(){
  if(!this.pending)return;
  if(this.pending.actor!==this.actor||!this.token)throw Error('Pending action belongs to another or disconnected tester');
  const saved=this.pending;const r=await this.request('command',saved.command);
  if(typeof r.ok!=='boolean')throw Error('Invalid response; pending action retained');
  if(this.pending===saved){this.pending=null;sessionStorage.removeItem(OUTBOX);}return r;
 }
}
