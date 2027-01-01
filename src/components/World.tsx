import { useState } from 'react';
import type { GameState } from '../types';
import {
  ISLANDS,
  SUPPLIES,
  SUPPLY_KEYS,
  SUPPLY_USE_FROM,
  WAVE_STAGES,
  FINAL_WAVE,
  WORLDS,
  ZONE_COLS,
  forkFor,
  isTowerWave,
  waveFoe,
  worldIndex,
  fmt,
  fmtTime,
  wavePower,
  waveStage,
  type SupplyKey,
  zoneHuntCost,
  zonePower,
  zoneScoutCost,
  zoneScoutTime,
} from '../game/data';
import {
  attackWave,
  choosePath,
  huntZone,
  pathOpen,
  isZoneReachable,
  powerOf,
  scoutJob,
  startScout,
  supplyCount,
  troopPower,
  tutorialStep,
} from '../game/engine';
import { Cost, JobRow, Note, type Act } from './common';

export default function World({ s, act }: { s: GameState; act: Act }) {
  const [sel, setSel] = useState('4:3');
  const zone = s.zones.find((z) => z.id === sel) ?? s.zones[0];
  const job = scoutJob(s);
  const mine = powerOf(s);
  const nextWave = s.wavesCleared + 1;
  const stage = waveStage(nextWave);
  const tut = tutorialStep(s);
  const canUse = nextWave >= SUPPLY_USE_FROM;
  const [use, setUse] = useState<SupplyKey[]>([]);
  const wi = worldIndex(nextWave);
  const fork = forkFor(nextWave, s.seed);
  const forkState = s.paths?.[nextWave];
  const open = pathOpen(s);
  const using = use.filter((k) => canUse && supplyCount(s, k) > 0);
  const charted = s.zones.filter((z) => z.revealed).length;
  const reachable = isZoneReachable(s, zone.id);

  return (
    <div className="stack">
      <div className="card">
        <div className="card-head">
          <h2>
            World {wi + 1} · {WORLDS[wi].name}
          </h2>
          <span className="pill">Wave {nextWave} ahead</span>
        </div>
        <div className="meta-row">
          {WORLDS.slice(Math.max(0, wi - 1), wi + 3).map((w) => {
            const i = WORLDS.indexOf(w);
            return (
              <span className={`pill ${i === wi ? 'on' : ''}`} key={w.name}>
                {i < wi ? '✓ ' : i > wi ? '🔒 ' : '▶ '}
                {i + 1}. {w.name}
              </span>
            );
          })}
          <span className="pill">
            {wi + 1} / {WORLDS.length} worlds
          </span>
        </div>
        <p className="hint">
          {isTowerWave(nextWave) ? '🏰 Tower: ' : '☠ '}
          <b>{waveFoe(nextWave)}</b>
          {nextWave === WORLDS[wi].last && WORLDS[wi + 1] ? ` guards the road to ${WORLDS[wi + 1].name}.` : ''}
        </p>
        {fork && (
          <div className="stack">
            <Note>
              The road forks before this tower. One path is safe; the others are ambushes that cost troops and a
              stored supply. Read the signs and think it through.
            </Note>
            {fork.map((f, i) => {
              const tried = forkState?.tried.includes(i);
              const passed = tried && f.safe;
              return (
                <div className="form-row" key={f.name}>
                  <button
                    className={`btn ${passed ? 'primary' : ''}`}
                    disabled={open || tried}
                    onClick={() =>
                      act((st) => {
                        choosePath(st, i);
                      })
                    }
                  >
                    {passed ? '✓ ' : tried ? '✗ ' : ''}
                    {f.name}
                  </button>
                  <span className="muted">{f.sign}</span>
                </div>
              );
            })}
          </div>
        )}
        <div className="meta-row">
          {WAVE_STAGES.map((x) => (
            <span className={`pill ${x === stage ? 'on' : ''}`} key={x.key} title={`From wave ${x.first}`}>
              {x === stage ? '▶ ' : ''}
              {x.name} {x.first}+
            </span>
          ))}
        </div>
        {tut ? (
          <Note>
            <b>
              Tutorial {nextWave}/5 {tut.done ? '✓' : '·'} {tut.task}.
            </b>{' '}
            {tut.done ? 'Done — assault the wave to continue.' : tut.how} Tutorial waves never cost troops.
          </Note>
        ) : (
          <Note>
            {stage.name} waves. Breaking a wave opens one more building plot, and the Command Center cannot outlevel your
            cleared waves.{' '}
            {stage.lossMul === 0
              ? ''
              : stage.lossMul < 1
                ? `Losing here costs only ${Math.round(stage.lossMul * 100)}% of the usual troops.`
                : 'Power is compared with a little luck — losing means troops.'}
          </Note>
        )}
        <div className="meta-row">
          <span className="pill">Cleared {s.wavesCleared}</span>
          <span className="pill">Enemy power {fmt(wavePower(nextWave))}</span>
          <span className="pill">Your power {fmt(mine * (using.includes('banner') ? 1.3 : 1))}</span>
        </div>
        <div className="form-row">
          <button
            className="btn primary"
            disabled={troopPower(s) <= 0 || (!!tut && !tut.done) || !open || nextWave > FINAL_WAVE}
            onClick={() =>
              act((st) => {
                attackWave(st, using);
              })
            }
          >
            Assault Wave {nextWave}
          </button>
          {troopPower(s) <= 0 && <span className="muted">Train troops first.</span>}
          {nextWave > FINAL_WAVE && <span className="muted">All {WORLDS.length} worlds conquered. More are coming.</span>}
        </div>
      </div>

      <div className="card">
        <div className="card-head">
          <h2>Supply cache</h2>
          <span className="pill">{canUse ? 'Ready to use' : `Saved until wave ${SUPPLY_USE_FROM}`}</span>
        </div>
        <Note>
          Tutorial, Beginner and Easy waves each drop a field supply, and hunts sometimes turn one up. They stay in your
          save, so collect them early and spend them on the harder waves from wave {SUPPLY_USE_FROM}.
        </Note>
        <div className="stack">
          {SUPPLY_KEYS.map((k) => {
            const n = supplyCount(s, k);
            return (
              <label className="supply" key={k} title={SUPPLIES[k].effect}>
                <input
                  type="checkbox"
                  disabled={!canUse || n <= 0}
                  checked={using.includes(k)}
                  onChange={(e) => setUse((u) => (e.target.checked ? [...u, k] : u.filter((x) => x !== k)))}
                />{' '}
                {SUPPLIES[k].icon} {SUPPLIES[k].name} × {n} · {SUPPLIES[k].effect}
              </label>
            );
          })}
        </div>
      </div>

      <div className="card">
        <div className="card-head">
          <h2>Frontier</h2>
          <span className="pill">
            {charted}/{s.zones.length} charted
          </span>
        </div>
        <Note>
          Scout outward from charted land. Deeper zones hide stronger monsters, and they are the only place gear comes
          from.
        </Note>
        <div className="zone-grid" style={{ gridTemplateColumns: `repeat(${ZONE_COLS}, minmax(0, 1fr))` }}>
          {s.zones.map((z) => (
            <button
              key={z.id}
              className={`zone d${z.depth} ${z.revealed ? 'revealed' : ''} ${
                isZoneReachable(s, z.id) ? 'reachable' : ''
              } ${zone.id === z.id ? 'sel' : ''}`}
              onClick={() => setSel(z.id)}
              title={`${z.name} · depth ${z.depth}`}
            >
              {z.revealed ? (z.hunts > 0 ? '⚔' : '☠') : '🌫'}
            </button>
          ))}
        </div>

        <div className="zone-panel">
          <div className="card-head">
            <h3>{zone.name}</h3>
            <span className="pill">Depth {zone.depth}</span>
          </div>
          <div className="meta-row">
            <span className="pill">Monster power {fmt(zonePower(zone.depth))}</span>
            <span className="pill">
              Gear tier {Math.min(7, 1 + zone.depth)}–{Math.min(7, 2 + zone.depth)}
            </span>
            <span className="pill">Hunts {zone.hunts}</span>
          </div>
          {!zone.revealed ? (
            <>
              <p className="hint">
                {reachable ? 'Send scouts to chart this zone.' : 'Chart an adjacent zone first.'}
              </p>
              <div className="form-row">
                <Cost cost={zoneScoutCost(zone.depth)} />
                <span className="muted">{fmtTime(zoneScoutTime(zone.depth))}</span>
                <button
                  className="btn"
                  disabled={!reachable || !!job}
                  onClick={() =>
                    act((st) => {
                      startScout(st, zone.id);
                    })
                  }
                >
                  Scout
                </button>
              </div>
              {job?.zoneId === zone.id && <JobRow job={job} />}
            </>
          ) : (
            <>
              <p className="hint">
                Hunt the monster here for loot{zone.depth > 0 ? ' and a chance at gear' : ''}. Your power {fmt(mine)}.
              </p>
              <div className="form-row">
                <Cost cost={zoneHuntCost(zone.depth)} />
                <button
                  className="btn primary"
                  disabled={troopPower(s) <= 0}
                  onClick={() =>
                    act((st) => {
                      huntZone(st, zone.id);
                    })
                  }
                >
                  Hunt
                </button>
              </div>
            </>
          )}
        </div>
      </div>

      <div className="card">
        <h2>Islands</h2>
        <div className="meta-row">
          {ISLANDS.map((isl) => (
            <span className="pill" key={isl.id}>
              {isl.name} · HQ {isl.needHq} / {isl.needWaves} waves
            </span>
          ))}
        </div>
        <Note>
          Three islands, 24 plots each. Waves unlock plots in order; islands two and three also need a stronger Command
          Center.
        </Note>
      </div>
    </div>
  );
}
