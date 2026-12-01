// Additive, isolated engineering fixture. Never used by npm start or alpha saves.
import {edgeKey, surface, TILE, SIZE} from '../../shared/geometry.mjs';

export function prepareTrial(store) {
  const world = store.read();
  if (world.godotTrial) return world;
  world.godotTrial = {schema: 1, status: 'ENGINEERING FIXTURE; NOT GAME CANON', seed: 41};
  for (let y = 0; y <= SIZE; y++) for (let x = 0; x <= SIZE; x++) {
    const h = Math.round((Math.sin((x + world.seed) / 9) + Math.cos((y - world.seed) / 12)) * 3) * 100;
    world.terrain[`${x},${y}`] = x >= 28 && x <= 35 && y >= 28 && y <= 35 ? 0 : h;
  }
  // A level, one-cell building assembled from named modules, with a closed door.
  world.previewAssets = [
    {id: 'test.blender.building', kind: 'building', tx: 29, ty: 31, x: 116, y: 124, orientation: 0},
    {id: 'test.blender.tree', kind: 'tree', tx: 33, ty: 30, x: 134, y: 122, orientation: 0},
  ];
  world.foundations.push({x: 29, y: 31, status: 'supplied trial fixture'});
  world.obstacles.push('33,30');
  for (const [a,b] of [[[29,31],[30,31]],[[30,31],[30,32]],[[30,32],[29,32]],[[29,32],[29,31]]])
    world.walls.push({id: edgeKey(a,b),a,b,fixture: 'test.blender.building'});
  for (const person of Object.values(world.characters)) person.z = surface(world.terrain, person.x, person.y);
  store.transaction(() => store.save(world));
  return world;
}
