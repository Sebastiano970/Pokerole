// Regole controllate sul manuale Pokérole 3.0 (Corebook): ogni prova cita la pagina.
// Se una di queste fallisce, l'app non segue più il manuale.
import { DEXI, M, mIdx, P } from '../src/core/db';
import { EVO_TP, MAX_TARGETS, RANK_POINTS, RANKUP, SKILL_LIMIT } from '../src/core/constants';
import { battleDef, battleSpDef, EFFECTS, moveBattle, NO_BATTLE } from '../src/core/battle';
import {
  attrCap, clash, damageRoll, defense, evasion, hpMax, initiative, makeRoll, moveFromData, movePools, newSheet, normalizeSheet,
  pain, painNet, scoreRoll, skillDice, spDefense, wpMax,
} from '../src/core/rules';
import type { Roll } from '../src/core/rules';

let fails = 0, n = 0;
const ok = (c: boolean, m: string) => {
  n++;
  if (!c) {
    fails++;
    console.log('FAIL', m);
  } else console.log('ok  ', m);
};
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
const bulb = () => newSheet(P[DEXI[1]], 0);

/* ---- p. 30-31: Rank ---- */
ok(same(RANK_POINTS, [[0, 0, 5], [2, 2, 10], [4, 4, 14], [6, 6, 17], [8, 8, 19], [10, 10, 20], [10, 10, 22], [14, 14, 25]]), 'p.30-31 punti di attributi, sociali e skill per Rank');
ok(same(SKILL_LIMIT, [1, 2, 3, 4, 5, 5, 5, 5]), 'p.30-31 limite delle skill per Rank');
ok(same(MAX_TARGETS, [1, 2, 3, 4, 5, 6, 8, 10]), 'p.30-31 bersagli massimi per Rank');

/* ---- p. 27-28: PS e Volontà ---- */
{
  const s = bulb();
  ok(hpMax(s) === s.baseHP + s.attrs.vit.v, 'p.27 PS = PS base + Vitalità');
  ok(wpMax(s) === s.attrs.ins.v + 3, 'p.28 Volontà = Percezione + 3');
  ok(defense(s) === s.attrs.vit.v && spDefense(s) === s.attrs.ins.v, 'p.27 Difesa = Vitalità, Difesa Sp. = Percezione');
  ok(initiative(s) === s.attrs.dex.v + s.skills.alert, 'p.56 Iniziativa = Destrezza + Allerta (+1d6 in battaglia)');
}

/* ---- p. 31: Master e Campione ---- */
{
  const s = bulb(), base = { hp: hpMax(s), wp: wpMax(s), d: defense(s), sd: spDefense(s), ini: initiative(s), ev: evasion(s), cl: clash(s) };
  s.rank = 5;
  ok(hpMax(s) === base.hp && skillDice(s, 'brawl') === s.skills.brawl, 'p.31 fino ad Asso nessun bonus di Rank');
  s.rank = 6;
  ok(hpMax(s) === base.hp + 3 && wpMax(s) === base.wp + 3, 'p.31 Master: +3 a PS e Volontà');
  ok(defense(s) === base.d + 3 && spDefense(s) === base.sd + 3 && initiative(s) === base.ini + 3, 'p.31 Master: +3 a Difesa, Difesa Sp. e Iniziativa');
  ok(battleDef(s, NO_BATTLE) === base.d + 3 && battleSpDef(s, NO_BATTLE) === base.sd + 3, 'p.31 Master: +3 alle difese anche in battaglia');
  ok(evasion(s) === base.ev + 2 && clash(s) === base.cl + 2, 'p.31 Master: 2 dadi in più nei tiri con una Skill (Elusione, Contrasto)');
  const r = makeRoll(s, 'dex', 'brawl', 0, 1, true, 'x');
  ok(r.pool === s.attrs.dex.v + s.skills.brawl + 2, 'p.31 Master: 2 dadi in più nel tiro di Precisione con una Skill');
  ok(makeRoll(s, 'dex', '', 0, 1, false, 'x').pool === s.attrs.dex.v, 'p.31 Master: nessun dado in più senza Skill');
  const mv = moveFromData(mIdx['Vine Whip']);
  ok(movePools(s, mv).acc.pool === s.attrs.dex.v + s.skills.brawl + 2, 'p.31 Master: i 2 dadi compaiono nei dadi della mossa');
  s.rank = 7;
  ok(attrCap(s, 'str') === s.attrs.str.l + 2, 'p.31 Campione: attributi fino a 2 oltre il limite');
  s.attrs.str.v = s.attrs.str.l + 2;
  normalizeSheet(s);
  ok(s.attrs.str.v === s.attrs.str.l + 2, 'p.31 Campione: il valore oltre il limite resta');
  s.rank = 6;
  normalizeSheet(s);
  ok(s.attrs.str.v === s.attrs.str.l, 'p.31 sotto il Campione il valore torna al limite');
}

/* ---- p. 62: dolore ---- */
{
  const s = bulb(); // 5 PS
  ok(pain(s) === 0, 'p.62 PS pieni: nessuna penalità');
  s.hp = 3; ok(pain(s) === 0, 'p.62 sopra la metà (3 su 5): nessuna penalità');
  s.hp = 2; ok(pain(s) === 1, 'p.62 metà PS arrotondata per difetto (2 su 5): 1 successo in meno');
  s.hp = 1; ok(pain(s) === 2, 'p.62 a 1 PS: 2 successi in meno');
  s.ignored = 1; ok(painNet(s) === 1, 'p.62 ogni punto Volontà speso ignora 1 penalità');
  s.ignored = 0;
  const v = makeRoll(s, 'vit', '', 0, 1, false, 'x'), d = makeRoll(s, 'dex', '', 0, 1, false, 'x');
  ok(!v.painApplies && d.painApplies, 'p.62 il dolore non tocca i tiri di Vitalità (e Volontà)');
  s.hp = 0; ok(pain(s) === 0, 'p.63 a 0 PS è svenuto: niente tiri');
}

/* ---- p. 60-61: danni ---- */
const fixed = (r: Roll, dice: number[]): Roll => ({ ...r, dice });
{
  const s = bulb();
  const mv = moveFromData(mIdx['Vine Whip']); // Erba, fisica: STAB
  const p = movePools(s, mv);
  ok(p.stab && p.dmg!.pool === s.attrs.str.v + mv.pw + 1, 'p.60 danno = attributo + Potenza, +1 dado con lo STAB');
  const tk = moveFromData(mIdx['Tackle']);
  ok(!movePools(s, tk).stab && movePools(s, tk).dmg!.pool === s.attrs.str.v + tk.pw, 'p.60 senza STAB nessun dado in più');
  ok(damageRoll(s, tk, false, 99, 0).pool === 1, 'p.60 la difesa non porta mai i dadi sotto 1');
  ok(damageRoll(s, tk, true, 0, 0).pool === s.attrs.str.v + tk.pw + 2, 'p.61 colpo critico: 2 dadi in più al danno');
  for (let i = 0; i < 30; i++) ok(damageRoll(s, tk, false, 99, 0).net >= 1, 'p.61 almeno 1 danno anche senza successi #' + i), n--;
  n++;
}
/* ---- p. 61: critico ---- */
{
  const s = bulb();
  const r = makeRoll(s, 'dex', '', 0, 1, true, 'x');
  ok(scoreRoll(s, fixed(r, [6, 6, 6, 6])).crit, 'p.61 critico con 3 successi oltre il richiesto');
  ok(!scoreRoll(s, fixed(r, [6, 6, 6, 1])).crit, 'p.61 con 2 successi in più non è critico');
  ok(scoreRoll(s, { ...fixed(r, [6, 6, 6, 1]), critAt: 2 }).crit, 'p.61 Alto tasso di critico: bastano 2 successi in più');
  const hc = Object.keys(mIdx).find((k) => /High Critical/i.test(M[mIdx[k]].e) && !/^Sup/.test(M[mIdx[k]].c))!;
  ok(moveBattle(s, moveFromData(mIdx[hc]), NO_BATTLE).critAt === 2, 'p.61 le mosse «High Critical» (' + hc + ') chiedono 2 successi in più');
  ok(moveBattle(s, moveFromData(mIdx['Tackle']), NO_BATTLE).critAt === 3, 'p.61 le altre mosse ne chiedono 3');
  s.ability = 'Super Luck';
  ok(moveBattle(s, moveFromData(mIdx['Tackle']), NO_BATTLE).critAt === 2 && moveBattle(s, moveFromData(mIdx[hc]), NO_BATTLE).critAt === 1, 'Fortunello: Alto tasso di critico a tutte le mosse, 1 solo successo se lo avevano già');
  ok(scoreRoll(s, fixed({ ...r, req: 4 }, [6, 1, 1, 1])).out === 'Fallimento critico', 'p.35 3 successi sotto il richiesto: fallimento critico');
}
/* ---- efficacia: regola del gruppo al posto del manuale p. 46 (debolezze = dadi, resistenze = danni in meno, minimo 1) ---- */
{
  const s = bulb();
  const tk = moveFromData(mIdx['Tackle']);
  ok(same(EFFECTS.map((e) => e.dmg), [1, 2, -1, -2]), 'efficacia: super +1, estremamente +2, non molto −1, quasi per niente −2');
  const plain = movePools(s, tk).dmg!.pool;
  ok(movePools(s, tk, { weather: '', eff: 'super', mods: {} }).dmg!.pool === plain + 1, 'super efficace: +1 dado di danno');
  ok(movePools(s, tk, { weather: '', eff: 'ultra', mods: {} }).dmg!.pool === plain + 2, 'estremamente efficace: +2 dadi di danno');
  ok(movePools(s, tk, { weather: '', eff: 'weak', mods: {} }).dmg!.pool === plain && movePools(s, tk, { weather: '', eff: 'barely', mods: {} }).dmg!.pool === plain, 'le resistenze non cambiano i dadi');
  let min1 = true, minus = true;
  for (let i = 0; i < 400; i++) {
    const b = damageRoll(s, tk, false, 99, 0, { weather: '', eff: 'barely', mods: {} });
    if (b.net < 1) min1 = false;
    const w = damageRoll(s, tk, false, 0, 0, { weather: '', eff: 'weak', mods: {} });
    if (w.net !== Math.max(1, Math.max(1, w.hits) - 1)) minus = false;
  }
  ok(minus, 'non molto efficace: 1 danno in meno dal totale');
  ok(min1, 'con le resistenze arriva sempre almeno 1 danno');
}
/* ---- p. 107-108: punti allenamento ---- */
ok(same(RANKUP, [5, 15, 25, 30, 35, 40, 50]), 'p.107 PA per salire di Rank');
ok(same(EVO_TP, { Fast: 10, Medium: 30, Slow: 50 }), 'p.108 PA per evolversi: 10, 30, 50');

console.log(fails ? fails + ' FALLITE su ' + n : 'MANUALE: tutte e ' + n + ' le regole corrispondono');
if (fails) process.exit(1);
