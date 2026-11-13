// Run a JSON test card against a fresh temporary authoritative economy world.
import {readFileSync, mkdtempSync, rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {Store} from '../server/store.mjs';
import {coordinate} from '../server/commands.mjs';
import {advance} from '../server/simulation.mjs';
import {economyLedger} from '../server/economy.mjs';

function requireValue(condition, message) {
  if (!condition) throw new Error(message);
}
function run(card) {
  requireValue(card.schema === 1 && typeof card.name === 'string' && Array.isArray(card.steps) && card.steps.length > 0 && card.steps.length <= 50, 'Expected 1–50 steps in a schema 1 card');
  const directory = mkdtempSync(join(tmpdir(), 'pv-chat-card-'));
  let store;
  try {
    store = new Store(join(directory, 'world.sqlite'), 'test', 'economy');
    const epoch = store.read().clock.epoch;
    const receipts = [];
    let previousTime = 0;
    let checks = 0;
    for (const [index, step] of card.steps.entries()) {
      requireValue(Number.isSafeInteger(step.ms) && step.ms >= previousTime && step.ms <= 60000, 'Times must increase or stay equal within 60 seconds');
      previousTime = step.ms;
      advance(store, epoch + step.ms);
      if (step.command) {
        requireValue(['alice','bob','visitor'].includes(step.actor) && typeof step.expect === 'string', 'Command requires tester and expected outcome');
        const result = coordinate(store, step.actor, {...step.command, protocol:1}, epoch + step.ms);
        const outcome = result.ok ? 'OK' : result.code;
        receipts.push({step:index + 1, ms:step.ms, command:step.command.type, outcome, replayed:!!result.replayed});
        requireValue(outcome === step.expect, 'Step '+(index+1)+' expected '+step.expect+' but received '+outcome);
        checks++;
      }
      if (step.check) {
        const {path,equals} = step.check;
        requireValue(Array.isArray(path) && path.length > 0 && Object.hasOwn(step.check,'equals') && ['number','boolean','string'].includes(typeof equals), 'Check needs a path and scalar expected value');
        let value = store.read();
        for (const key of path) {
          requireValue(typeof key === 'string' && value != null && Object.hasOwn(value,key), 'Unknown record path '+path.join('.'));
          value = value[key];
        }
        requireValue(value === equals, 'Step '+(index+1)+' '+path.join('.')+' expected '+equals+' but received '+value);
        checks++;
      }
      requireValue(step.command || step.check, 'Empty step');
    }
    return {status:'PASS',scenario:card.name,checks,receipts,ledger:economyLedger(store.read())};
  } finally {
    store?.close();
    rmSync(directory,{recursive:true,force:true});
  }
}
try {
  console.log(JSON.stringify(run(JSON.parse(readFileSync(process.argv[2],'utf8'))),null,2));
} catch (error) {
  console.log(JSON.stringify({status:'FAIL',reason:error.message},null,2));
  process.exitCode=1;
}
