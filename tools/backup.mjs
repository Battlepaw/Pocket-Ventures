import {DatabaseSync} from 'node:sqlite';import {existsSync,mkdirSync} from 'node:fs';import {dirname,resolve} from 'node:path';
const [, ,source,target]=process.argv;if(!source||!target)throw Error('Usage: node tools/backup.mjs source.sqlite NEW-backup.sqlite');
if(!existsSync(source)||existsSync(target))throw Error('Source must exist; backup target must be new');
mkdirSync(dirname(resolve(target)),{recursive:true});const db=new DatabaseSync(resolve(source),{readOnly:true});try{db.prepare('VACUUM INTO ?').run(resolve(target));}finally{db.close();}
const check=new DatabaseSync(resolve(target),{readOnly:true});try{if(check.prepare('PRAGMA integrity_check').get().integrity_check!=='ok')throw Error('Backup integrity failed');console.log('Verified SQLite backup:',resolve(target));}finally{check.close();}
