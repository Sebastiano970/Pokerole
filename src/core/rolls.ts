// Tiri di dado della scheda: preparazione, conteggio dei successi, dadi di mosse e danni (calcoli puri)
import type { AttrKey, RollAttr, Sheet, SheetMove, SkillKey } from './types';
import { battleAttr, type BattleCtx, moveBattle, type MoveBattle, NO_BATTLE } from './battle';
import { AMAP, NO_PAIN } from './constants';
import { M, mIdx } from './db';
import { attrLabel, attrValue, d6, painNet, skillDice, skillLabel, skillRankDice } from './sheetRules';

/* ---------- tiri di dado ---------- */
export interface Roll {
  label: string;
  dice: number[];
  pool: number;
  req: number;
  isAcc: boolean;
  isDmg: boolean;
  auto: number;
  /** successi tolti oltre al dolore (Bassa precisione, Precisione ridotta) */
  minus?: number;
  /** successi oltre il richiesto per il critico (3; 2 con Alto tasso di critico) */
  critAt?: number;
  painApplies: boolean;
  rerolled: boolean;
  detail?: string;
  hits: number;
  removed: number;
  net: number;
  out: string;
  ok: boolean;
  crit: boolean;
}

export function makeRoll(s: Sheet, attr: RollAttr, skill: SkillKey | '', extra: number, req: number, isAcc: boolean, label: string): Roll {
  const pool = Math.max(0, attrValue(s, attr) + skillDice(s, skill) + extra);
  return scoreRoll(s, {
    label, dice: d6(pool), pool, req, isAcc, isDmg: false, auto: 0, painApplies: !NO_PAIN[attr], rerolled: false,
    hits: 0, removed: 0, net: 0, out: '', ok: false, crit: false,
  });
}
export function scoreRoll(s: Sheet, r: Roll): Roll {
  if (r.isDmg) return r;
  const hits = r.dice.filter((x) => x >= 4).length;
  const removed = (r.painApplies ? painNet(s) : 0) + (r.minus || 0);
  const net = Math.max(0, hits - removed) + r.auto;
  let out: string, ok: boolean;
  if (net >= r.req) {
    ok = true;
    out = r.isAcc && net >= r.req + (r.critAt ?? 3) ? 'Colpo critico' : 'Successo';
  } else {
    ok = false;
    out = r.req - net >= 3 ? 'Fallimento critico' : 'Fallito';
  }
  return { ...r, hits, removed, net, out, ok, crit: r.isAcc && net >= r.req + (r.critAt ?? 3) };
}
/** attributo del danno di una mossa: dal Movedex («Strength + 2» → Forza), altrimenti dalla categoria */
export function damageAttr(m: SheetMove): AttrKey {
  const k = mIdx[m.n];
  const dm = k != null ? String(M[k].dm || '') : '';
  const a = AMAP[dm.split('+')[0].toLowerCase().split('/')[0].trim()];
  if (a === 'str' || a === 'dex' || a === 'vit' || a === 'spe' || a === 'ins') return a;
  return m.c === 'phys' ? 'str' : 'spe';
}

export interface MovePools {
  /** dadi di Precisione e da cosa vengono */
  acc: { pool: number; parts: [string, number][] };
  /** dadi di Danno (null per le mosse di supporto) */
  dmg: { pool: number; parts: [string, number][] } | null;
  stab: boolean;
  /** successi da togliere al tiro di Precisione (Bassa precisione N) */
  lowAcc: number;
  /** successi tolti dal modificatore di Precisione negativo */
  accDown: number;
  /** successi tolti dal dolore (a tutti i tiri tranne Vitalità e Volontà) */
  pain: number;
  /** effetti di meteo ed efficacia sulla mossa */
  battle: MoveBattle;
}

/** valore di un attributo per un tiro, con i bonus temporanei della battaglia */
function rollAttrValue(s: Sheet, k: RollAttr, ctx: BattleCtx): number {
  return k === 'str' || k === 'dex' || k === 'vit' || k === 'spe' || k === 'ins' ? battleAttr(s, ctx, k) : attrValue(s, k);
}

/** quanti dadi tirare per una mossa, già sommati (per giocare anche con i dadi veri) */
export function movePools(s: Sheet, m: SheetMove, ctx: BattleCtx = NO_BATTLE, abilityName?: (n: string) => string): MovePools {
  const bt = moveBattle(s, m, ctx, abilityName);
  const accParts: [string, number][] = [[attrLabel(m.aa), rollAttrValue(s, m.aa, ctx)]];
  if (m.as) accParts.push([skillLabel(m.as), s.skills[m.as] || 0]);
  if (m.as && skillRankDice(s)) accParts.push(['Rank Master', skillRankDice(s)]);
  accParts.push(...bt.accDice);
  const stab = bt.stab;
  let dmg: MovePools['dmg'] = null;
  if (m.c !== 'sup') {
    const a = damageAttr(m);
    const parts: [string, number][] = [[attrLabel(a), battleAttr(s, ctx, a)], ['Potenza', m.pw]];
    if (stab) parts.push(['STAB', 1]);
    if (bt.alwaysCrit) parts.push(['Critico', bt.critDice]);
    parts.push(...bt.dmgDice);
    dmg = { pool: Math.max(1, parts.reduce((t, x) => t + x[1], 0)), parts };
  }
  return {
    acc: { pool: Math.max(0, accParts.reduce((t, x) => t + x[1], 0)), parts: accParts },
    dmg, stab,
    lowAcc: bt.lowAcc,
    accDown: bt.accDown,
    pain: NO_PAIN[m.aa] || bt.noPain ? 0 : painNet(s),
    battle: bt,
  };
}

export function damageRoll(s: Sheet, m: SheetMove, crit: boolean, foeDef: number, extra: number, ctx: BattleCtx = NO_BATTLE, abilityName?: (n: string) => string): Roll {
  const p = movePools(s, m, ctx, abilityName);
  const base = p.dmg ? p.dmg.pool : 1;
  const critN = crit && !p.battle.alwaysCrit ? p.battle.critDice : 0;
  const pool = Math.max(1, base + critN + extra - foeDef);
  const dice = d6(pool);
  const hits = dice.filter((x) => x >= 4).length;
  const removed = p.battle.noPain ? 0 : painNet(s);
  const net = hits - removed;
  let dmg = Math.max(1, net - p.battle.dmgMinus + p.battle.dmgPlus);
  // resistenze: tolgono danni dal totale, ma almeno 1 danno arriva sempre (regola del gruppo)
  const eff = p.battle.effDmg;
  if (eff < 0) dmg = Math.max(1, dmg + eff);
  return {
    label: m.n + ' (danno)', dice, pool, req: 0, isAcc: false, isDmg: true, auto: 0, painApplies: !p.battle.noPain, rerolled: false,
    hits, removed, net: dmg, out: dmg + (dmg === 1 ? ' danno' : ' danni'), ok: true, crit: false,
    detail: (p.dmg ? p.dmg.parts.map(([l, v]) => l + ' ' + v).join(' + ') : '') +
      (critN ? ' + critico ' + critN : '') + (extra ? ' + extra ' + extra : '') + (foeDef ? ' − difesa ' + foeDef : '') +
      (p.battle.dmgMinus ? ' · −' + p.battle.dmgMinus + ' al totale (meteo)' : '') +
      (p.battle.dmgPlus ? ' · +' + p.battle.dmgPlus + ' al totale' : '') +
      (eff < 0 ? ' · −' + -eff + ' al totale (resistenza, minimo 1)' : ''),
  };
}
