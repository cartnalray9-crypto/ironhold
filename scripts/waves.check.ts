// Self-check for the wave stages, tutorial gates and supply cache: npx esbuild scripts/waves.check.ts --bundle --platform=node | node
import assert from 'node:assert';
import { FINAL_WAVE, WAVE_STAGES, WORLDS, forkFor, isTowerWave, waveFoe, wavePower, waveStage, SUPPLY_USE_FROM } from '../src/game/data';
import { attackWave, choosePath, upgradeBlocker, build, mergeBuilding, newGame, startGather, supplyCount, tutorialStep } from '../src/game/engine';

for (let n = 2; n < 90; n++) {
  // a tower is tougher than the waves around it; otherwise every wave is harder than the last
  const prev = isTowerWave(n - 1) ? n - 2 : n - 1;
  assert(wavePower(n) > wavePower(prev), `wave ${n} should be harder than ${prev}`);
}
assert.equal(WORLDS.length, 500);
assert.equal(new Set(WORLDS.map((w) => w.name)).size, 500, 'every world has its own name');
assert.equal(waveFoe(20), `${WORLDS[0].name} Gate`);
assert.equal(waveFoe(35), `${WORLDS[1].name} Gate`);
for (let k = 1; k < 500; k++) assert.equal(WORLDS[k].first, WORLDS[k - 1].last + 1, `world ${k + 1} follows ${k}`);
assert(Number.isFinite(wavePower(FINAL_WAVE)), 'late waves stay finite');
assert.equal(FINAL_WAVE, WORLDS[499].last);
{
  const end = newGame('End');
  end.wavesCleared = FINAL_WAVE;
  end.troops.army = { '40': 1e9 };
  assert(!attackWave(end), 'nothing past the last world');
}
assert(!forkFor(3, 1) && forkFor(10, 1), 'forks only before towers, never in the tutorial');
for (let seed = 0; seed < 200; seed++) {
  const f = forkFor(15, seed)!;
  assert.equal(f.filter((x) => x.safe).length, 1, 'exactly one safe path');
}
assert.equal(WORLDS[0].last + 1, WORLDS[1].first);
assert.equal(waveStage(1).key, 'tutorial');
assert.equal(waveStage(6).key, 'beginner');
assert.equal(waveStage(13).key, 'easy');
assert.equal(WAVE_STAGES.length, 8);

const s = newGame('Test');
const free = () => {
  const used = new Set(s.buildings.map((b) => b.plot));
  for (let p = 0; p < 24; p++) if (!used.has(p) && p < s.unlockedPlots + 10 && build(structuredClone(s), 'decor', 0, p)) return p;
  return -1;
};
assert(attackWave(s), 'wave 1 wins with starting troops');
assert(!attackWave(s), 'wave 2 is locked until a gather run');
assert(startGather(s, 'gold', 60));
assert(attackWave(s), 'wave 2');
assert(!tutorialStep(s)!.done);
assert(build(s, 'goldmine', 0, free()), 'can afford a second gold mine');
assert(attackWave(s), 'wave 3');
const mine = s.buildings.find((b) => b.kind === 'goldmine')!;
assert(mergeBuilding(s, mine.uid), 'merge the gold mines');
assert(attackWave(s), 'wave 4');
assert(build(s, 'research', 0, free()), 'can afford a research center');
const troops = JSON.stringify(s.troops);
assert(attackWave(s), 'wave 5');
assert.equal(JSON.stringify(s.troops), troops, 'tutorial costs no troops');
assert.equal(tutorialStep(s), null, 'tutorial over after 5 waves');
assert.equal(supplyCount(s, 'banner') + supplyCount(s, 'medic'), 5, 'one supply per tutorial wave');

// Fork before tower 10: the assault is locked until the safe path is found; a trap costs troops.
s.wavesCleared = 9;
s.troops.army = { '1': 100 };
assert(!attackWave(s), 'locked until a path is chosen');
const fork = forkFor(10, s.seed)!;
const trap = fork.findIndex((f) => !f.safe);
const supBefore = supplyCount(s, 'banner') + supplyCount(s, 'medic');
assert(!choosePath(s, trap));
assert.equal(s.troops.army['1'], 90, 'first-world trap costs 10% of troops');
assert.equal(supplyCount(s, 'banner') + supplyCount(s, 'medic'), supBefore - 1, 'and one supply');
assert(choosePath(s, fork.findIndex((f) => f.safe)));
assert(attackWave(s), 'tower 10 falls to 90 infantry');

// Supplies are kept, not spent, before the Normal stage.
s.wavesCleared = 11;
const before = supplyCount(s, 'banner');
attackWave(s, ['banner']);
assert(supplyCount(s, 'banner') >= before, 'no spending before wave ' + SUPPLY_USE_FROM);
s.wavesCleared = SUPPLY_USE_FROM; // wave 22: no fork
s.troops.army = { '1': 1 };
const b = supplyCount(s, 'banner'), m = supplyCount(s, 'medic');
assert(!attackWave(s, ['banner', 'medic']), 'one infantry loses');
assert.equal(supplyCount(s, 'banner'), b - 1);
assert.equal(supplyCount(s, 'medic'), m - 1);
assert.equal(s.troops.army['1'], 1, 'medics prevent losses');
console.log('waves check ok', WORLDS[1].name, WORLDS[499].name, [1, 5, 6, 12, 13, 20, 21, 35, 171, 771, 7505].map((n) => `${n}:${Math.round(wavePower(n))}`).join(' '));

// Command Center upgrades say why they are blocked.
{
  const g = newGame('CC');
  const cc = g.buildings.find((x) => x.kind === 'command')!;
  assert.match(upgradeBlocker(g, cc)!, /Clear 2 campaign waves/);
  g.wavesCleared = 2;
  assert.equal(upgradeBlocker(g, cc), null, 'CC 2 is affordable at the start');
  g.resources.stone = 0;
  assert.match(upgradeBlocker(g, cc)!, /Stone/);
}
