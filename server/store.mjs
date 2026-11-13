import {seedFounder} from './founder.mjs';
import {upgradeLogistics} from './logistics.mjs';
import {DatabaseSync} from 'node:sqlite';
import {randomBytes,createHash} from 'node:crypto';
import {mkdirSync} from 'node:fs';
import {dirname} from 'node:path';
import {initialWorld} from './fixture.mjs';
import {seedEconomy} from './economy.mjs';
export const digest=s=>createHash('sha256').update(s).digest('hex');
export class Store {
 constructor(path,environment='development',scenario='foundation') {
  if(!['foundation','economy','founder'].includes(scenario))throw Error('Unknown scenario');
  if(!['development','test'].includes(environment))throw Error('Alpha/production is not enabled');
  mkdirSync(dirname(path),{recursive:true});this.db=new DatabaseSync(path);
  this.db.exec('PRAGMA journal_mode=WAL; PRAGMA synchronous=FULL; PRAGMA busy_timeout=5000;');
  const version=this.db.prepare('PRAGMA user_version').get().user_version;
  if(version>1)throw Error('Unsupported database schema; refusing reset');
  if(version===0)this.db.exec(`BEGIN IMMEDIATE;
   CREATE TABLE world(id INTEGER PRIMARY KEY CHECK(id=1), state TEXT NOT NULL);
   CREATE TABLE requests(actor TEXT, id TEXT, payload TEXT NOT NULL, result TEXT NOT NULL, PRIMARY KEY(actor,id));
   CREATE TABLE sessions(hash TEXT PRIMARY KEY, actor TEXT NOT NULL);
   CREATE TABLE metadata(key TEXT PRIMARY KEY,value TEXT NOT NULL);
   PRAGMA user_version=1; COMMIT;`);
  this.transaction(()=>{
   const env=this.db.prepare("SELECT value FROM metadata WHERE key='environment'").get();
   if(env&&env.value!==environment)throw Error('Environment mismatch; refusing cross-environment data');
   if(!env)this.db.prepare('INSERT INTO metadata VALUES (?,?)').run('environment',environment);
   const existing=this.db.prepare('SELECT id FROM world').get();
   if(existing){const world=this.read(),actual=world.expedition?'founder':world.economy?'economy':'foundation';if(actual!==scenario)throw Error('Scenario mismatch; use a separate database');if(upgradeLogistics(world)){world.version++;world.history.push({type:'schema.economy.2',version:world.version,time:Date.now()});this.save(world);}}
   else{const now=Date.now(),world=initialWorld(now);this.save(scenario==='economy'?seedEconomy(world,now):scenario==='founder'?seedFounder(world):world);}
  });
  this.read(); // Invalid JSON/schema fails visibly; never reseed a damaged world.
 }
 transaction(fn){this.db.exec('BEGIN IMMEDIATE');try{const result=fn();this.db.exec('COMMIT');return result;}catch(e){this.db.exec('ROLLBACK');throw e;}}
 read(){const w=JSON.parse(this.db.prepare('SELECT state FROM world WHERE id=1').get().state);if(w.schema!==1||!Number.isSafeInteger(w.version))throw Error('Invalid world schema');return w;}
 save(w){this.db.prepare('INSERT INTO world VALUES (1,?) ON CONFLICT(id) DO UPDATE SET state=excluded.state').run(JSON.stringify(w));}
 login(actor){const token=randomBytes(32).toString('hex');this.db.prepare('INSERT INTO sessions VALUES (?,?)').run(digest(token),actor);return token;}
 actor(token){return typeof token==='string'?this.db.prepare('SELECT actor FROM sessions WHERE hash=?').get(digest(token))?.actor:undefined;}
 close(){this.db.close();}
}
