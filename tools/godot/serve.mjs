import {once} from 'node:events';
import {mkdirSync, existsSync, readFileSync, writeFileSync} from 'node:fs';
import {resolve, dirname} from 'node:path';
import {randomBytes} from 'node:crypto';
import {fileURLToPath} from 'node:url';
import {startServer} from '../../server/main.mjs';
import {prepareTrial} from './fixture.mjs';

const repo = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const dataDir = resolve(repo, 'data/godot-trial');
mkdirSync(dataDir, {recursive: true});
const keyPath = resolve(dataDir, 'access-keys.json');
const keys = existsSync(keyPath) ? JSON.parse(readFileSync(keyPath, 'utf8')) :
  Object.fromEntries(['alice','bob','visitor'].map(actor => [actor, randomBytes(24).toString('hex')]));
if (!existsSync(keyPath)) writeFileSync(keyPath, JSON.stringify(keys), {mode: 0o600});
const app = startServer({dbPath: resolve(dataDir, 'world.sqlite'), port: Number(process.env.PV_GODOT_PORT ?? 8094),
  host: '127.0.0.1', keys, quiet: true});
prepareTrial(app.store);
await once(app.server, 'listening');
const configPath = resolve(dataDir, 'local-session.json');
writeFileSync(configPath, JSON.stringify({server: `http://127.0.0.1:${app.server.address().port}`, keys,
  state_dir: dataDir, status: 'LOCAL DEVELOPMENT ONLY'}), {mode: 0o600});
console.log(`Pocket Ventures trial server ready. Local session: ${configPath}`);
console.log(`Godot: godot --path godot -- --config=${configPath} --actor=alice`);
console.log('Second client: use --actor=bob. The original browser client remains available at the server URL.');
for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, async () => {await app.close(); process.exit();});
