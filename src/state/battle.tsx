// Stato della battaglia: meteo e round sono del campo (uguali per tutti),
// efficacia e modificatori +/− sono di ogni Pokémon. Tutto temporaneo: «Azzera round» li toglie.
import { createContext, type ReactNode, useContext, useMemo, useState } from 'react';
import { type BattleCtx, type BattleState, type Effectiveness, type ModKey, type PokeBattle, type Terrain, type Weather } from '../core/battle';
import { debouncedWriter, KEYS } from './storage';

export interface BattleApi {
  b: BattleState;
  setWeather: (w: Weather) => void;
  setTerrain: (t: Terrain) => void;
  /** livello dell'abilità attivata a mano (0 spenta) */
  setAb: (id: string, n: number) => void;
  setRound: (n: number) => void;
  /** nuovo round dall'inizio: round 1, via efficacia e modificatori di tutti */
  resetRound: () => void;
  setEff: (id: string, e: Effectiveness) => void;
  addMod: (id: string, k: ModKey, d: number) => void;
  /** contesto di calcolo per una scheda */
  ctxFor: (id: string) => BattleCtx;
}

const Ctx = createContext<BattleApi | null>(null);
const save = debouncedWriter(KEYS.battle);

const NO_POKE: PokeBattle = { eff: '', mods: {} };

export function BattleProvider({ initial, children }: { initial: BattleState; children: ReactNode }) {
  const [b, setB] = useState<BattleState>(initial);
  const api = useMemo<BattleApi>(() => {
    const set = (fn: (x: BattleState) => BattleState) =>
      setB((x) => {
        const n = fn(x);
        save(() => JSON.stringify(n));
        return n;
      });
    const poke = (x: BattleState, id: string, fn: (p: PokeBattle) => PokeBattle): BattleState => ({
      ...x, per: { ...x.per, [id]: fn(x.per[id] || NO_POKE) },
    });
    return {
      b,
      setWeather: (w) => set((x) => ({ ...x, weather: x.weather === w ? '' : w })),
      setTerrain: (t) => set((x) => ({ ...x, terrain: x.terrain === t ? '' : t })),
      setAb: (id, n) => set((x) => poke(x, id, (p) => ({ ...p, ab: Math.max(0, Math.min(3, n)) }))),
      setRound: (n) => set((x) => ({ ...x, round: Math.max(1, Math.min(99, n)) })),
      resetRound: () => set((x) => ({ ...x, round: 1, per: {} })),
      setEff: (id, e) => set((x) => poke(x, id, (p) => ({ ...p, eff: p.eff === e ? '' : e }))),
      addMod: (id, k, d) =>
        set((x) =>
          poke(x, id, (p) => {
            const v = Math.max(-6, Math.min(6, (p.mods[k] || 0) + d));
            const mods = { ...p.mods };
            if (v) mods[k] = v;
            else delete mods[k];
            return { ...p, mods };
          }),
        ),
      ctxFor: (id) => ({ weather: b.weather, terrain: b.terrain, eff: b.per[id]?.eff || '', mods: b.per[id]?.mods || {}, ab: b.per[id]?.ab || 0 }),
    };
  }, [b]);
  return <Ctx.Provider value={api}>{children}</Ctx.Provider>;
}

export function useBattle(): BattleApi {
  const v = useContext(Ctx);
  if (!v) throw new Error('BattleProvider mancante');
  return v;
}
