import type { Trainer } from '../src/core/trainer';
import type { Sheet } from '../src/core/types';
import { typeEffect, finalDamage } from '../src/core/effect';
import { awardPA, rankBonus } from '../src/core/pa';
import * as FG from '../src/core/fight';
import { spByKey as spByKeyT } from '../src/core/db';
import { normNpc, normNpcData, NPC_FILTERS, npcEvo, npcMatch, normSeen, seenState, toggleSeen, monName } from '../src/core/npc';
import { closestName, closestNames, levenshtein } from '../src/core/suggest';
import { moveMoney, parseAmount } from '../src/core/inventory';
import { boxLayout, fullOptions, BOX_SIZE } from '../src/core/box';
import { parseLook, shuffleLook, lookOf, lookDark, LOOK0 } from '../src/core/look';
import { rollFree } from '../src/core/dice';
import { parseNotes } from '../src/state/notes';
import { nextTurn, removeFighter, rollAll, setRound, setTotal, turnOrder } from '../src/core/turns';
import { P, M, DEXI, spByKey, pname } from '../src/core/db';
import { newSheet, points, evoInfo, evolveSheet, matchups, hpMax, wpMax, damageRoll, makeRoll, moveFromData, repairSheet, pain, genderRate } from '../src/core/rules';
import { pickResults, dexResults } from '../src/core/search';
import { splitKeywords, mvEffect, attrText } from '../src/core/i18n';
import { mIdx } from '../src/core/db';
let fails = 0; const ok = (c: boolean, m: string) => { if (!c) { fails++; console.log('FAIL', m) } else console.log('ok  ', m) };
const bulb = P[DEXI[1]]; const s = newSheet(bulb, 0);
ok(s.name === 'Bulbasaur' && s.types.join() === 'Grass,Poison', 'new sheet bulbasaur');
ok(hpMax(s) === 3 + 2 && s.hp === 5 && wpMax(s) === 5, 'hp/wp ' + hpMax(s) + ' ' + wpMax(s));
ok(s.rank === 1 && s.team === true, 'rank rookie & team');
const pt = points(s); ok(pt.a[0] === 0 && pt.a[1] === 2 && pt.k[1] === 10, 'points ' + JSON.stringify(pt));
const ev = evoInfo(s); ok(ev.stage === 1 && ev.time === 'Medium' && ev.cost === 30 && ev.kids[0] === 2, 'evo info ' + JSON.stringify(ev));
s.attrs.str.v = 3; s.hp = 4; const nm = evolveSheet(s, DEXI[2]);
ok(nm === 'Ivysaur' && s.name === 'Ivysaur' && s.attrs.str.v === 3 && s.attrs.str.l >= P[DEXI[2]].s.strength![1], 'evolve: valori uguali, massimi ampliati ' + s.attrs.str.v + '/' + s.attrs.str.l);
ok(s.rank >= Math.max(0, ['Starter','Rookie','Standard','Advanced','Expert','Ace','Master','Champion'].indexOf(P[DEXI[2]].r)), 'evolve: rank della nuova specie ' + s.rank);
ok(s.hp === hpMax(s) - 1, 'evolve keeps damage');
const mu = matchups(['Grass', 'Poison']); ok(mu.Fire === 2 && mu.Psychic === 2 && mu.Water === 0.5 && mu.Grass === 0.25 && mu.Normal === 1, 'matchups');
ok(matchups(['Ghost']).Normal === 0, 'ghost immune');
const pk = pickResults('pika', { t1: '', t2: '', rank: '', sort: 'dex' }); ok(pk[0]?.n === 'Pikachu', 'pick pika ' + pk.slice(0, 3).map(pname));
ok(pickResults('25', { t1: '', t2: '', rank: '', sort: 'dex' })[0].d === 25, 'pick by number');
ok(pickResults('', { t1: 'Fire', t2: 'Flying', rank: '', sort: 'az' }).every((p) => p.t.includes('Fire') && p.t.includes('Flying')), 'type filter');
ok(dexResults('charmander', { gen: '0', type: '', rank: '' }).length >= 1, 'dex search');
const ft = M[mIdx['Flamethrower']]; const parts = splitKeywords(mvEffect(ft, 'it'));
ok(parts.some((x) => x.kw === 'single') && parts.some((x) => x.kw === 'chance') && parts.some((x) => x.kw === 'burn'), 'keywords IT ' + JSON.stringify(parts));
ok(parts.map((x) => x.text).join('') === mvEffect(ft, 'it'), 'keywords keep text');
const pe = splitKeywords(mvEffect(ft, 'en')); ok(pe.some((x) => x.kw === 'single'), 'keywords EN');
ok(attrText('Dexterity + Channel', 'it') === 'Destrezza + Incanalare', 'attr it');
const mv = moveFromData(mIdx['Vine Whip']); ok(mv.c === 'phys' && mv.pw >= 1 && mv.aa === 'dex' && mv.as === 'brawl', 'move from data ' + JSON.stringify(mv));
s.moves.push(mv); const r = damageRoll(s, mv, false, 1, 0); ok(r.pool === s.attrs.str.v + mv.pw + 1 - 1 && r.net >= 1, 'damage pool ' + r.pool + ' ' + r.detail);
const a = makeRoll(s, 'dex', 'brawl', 0, 1, true, 'x'); ok(a.pool === s.attrs.dex.v + s.skills.brawl && a.dice.length === a.pool, 'acc roll');
s.hp = 1; ok(pain(s) === 2, 'pain at 1hp');
const old = JSON.parse(JSON.stringify(s)); delete old.team; delete old.gender; delete old.tp;
const rep = repairSheet(old, 6); ok(!!rep && rep.team === false && rep.gender !== undefined, 'repair old sheet');
ok(genderRate(newSheet(P[DEXI[81]], 0)) === -1, 'magnemite genderless');
// all pokemon: new sheet works and art/sprite counts
let bad = 0; P.forEach((p) => { try { const x = newSheet(p, 0); if (!(x.hp > 0)) bad++; evoInfo(x) } catch { bad++ } }); ok(bad === 0, 'newSheet for all ' + P.length);
let kwBad = 0; M.forEach((m) => { const t = mvEffect(m, 'it'); if (splitKeywords(t).map((x) => x.text).join('') !== t) kwBad++ }); ok(kwBad === 0, 'keyword split lossless all moves');

// --- stato: lettura delle schede salvate (formato della vecchia app) ---
import { parseSheets } from '../src/core/saved';
const saved = JSON.stringify([s, { ...s, id: 'x2', team: true }]);
const back = parseSheets(saved);
ok(back.length === 2 && back[0].name === s.name, 'parseSheets legge le schede salvate');
ok(parseSheets('non json').length === 0 && parseSheets(null).length === 0, 'parseSheets ignora dati rotti');
import { evasion, brawl } from '../src/core/rules';
{ const t = newSheet(bulb, 0); t.skills.evasion = 2; t.skills.brawl = 1;
  ok(evasion(t) === t.attrs.dex.v + 2 && brawl(t) === t.attrs.str.v + 1, 'evasione e brawl'); }
import { movePools } from '../src/core/rules';
{ const t = newSheet(bulb, 0); const vine = moveFromData(mIdx['Vine Whip']); const pl = movePools(t, vine);
  ok(pl.stab && pl.dmg!.pool === t.attrs.str.v + vine.pw + 1, 'dadi danno con STAB ' + JSON.stringify(pl.dmg));
  ok(pl.acc.pool === t.attrs[vine.aa as 'dex'].v + (vine.as ? t.skills[vine.as] : 0), 'dadi precisione ' + pl.acc.pool);
  const growl = moveFromData(mIdx['Growl']); ok(movePools(t, growl).dmg === null, 'supporto senza danno'); }
import { evoTargets } from '../src/core/rules';
{ const nm = (i: number) => P[i].n + (P[i].f ? ' ' + P[i].f : '');
  const find = (n: string, f: string | null) => P.find((x) => x.n === n && (x.f || null) === f)!;
  const t = (n: string, f: string | null) => evoTargets(find(n, f)).map(nm).sort().join(', ');
  ok(t('Vulpix', 'Alola') === 'Ninetales Alola', 'Vulpix di Alola → ' + t('Vulpix', 'Alola'));
  ok(t('Vulpix', null) === 'Ninetales', 'Vulpix → ' + t('Vulpix', null));
  ok(t('Pikachu', null) === 'Raichu, Raichu Alola', 'Pikachu → ' + t('Pikachu', null));
  ok(t('Meowth', 'Galar') === 'Perrserker', 'Meowth di Galar → ' + t('Meowth', 'Galar'));
  ok(t('Meowth', 'Alola') === 'Persian Alola', 'Meowth di Alola → ' + t('Meowth', 'Alola'));
  ok(t('Meowth', null) === 'Persian', 'Meowth → ' + t('Meowth', null));
  ok(t('Wooper', 'Paldea') === 'Clodsire', 'Wooper di Paldea → ' + t('Wooper', 'Paldea'));
  ok(t('Wooper', null) === 'Quagsire', 'Wooper → ' + t('Wooper', null));
  ok(t('Slowpoke', 'Galar').indexOf('Slowbro Galar') >= 0, 'Slowpoke di Galar → ' + t('Slowpoke', 'Galar'));
  ok(t('Quilava', null) === 'Typhlosion, Typhlosion Hisui', 'Quilava → ' + t('Quilava', null)); }

// battaglia: meteo, abilità, efficacia, modificatori
import { battleAttr, battleDef, battleSpDef, NO_BATTLE, parseBattle, passiveBonuses } from '../src/core/battle';
{ const find = (n: string) => P.find((x) => x.n === n && !x.f)!;
  const gd = newSheet(find('Golduck'), 0); gd.ability = 'Swift Swim';
  const dex = gd.attrs.dex.v;
  ok(battleAttr(gd, { weather: 'rain', eff: '', mods: {} }, 'dex') === dex + 2, 'Nuotovelox con la pioggia +2 Destrezza');
  ok(battleAttr(gd, NO_BATTLE, 'dex') === dex, 'senza meteo niente bonus');
  gd.ability = 'Cloud Nine';
  ok(battleAttr(gd, { weather: 'rain', eff: '', mods: {} }, 'dex') === dex, 'Antimeteo annulla il meteo');
  const gl = newSheet(find('Glaceon'), 0);
  ok(battleDef(gl, { weather: 'snow', eff: '', mods: {} }) === gl.attrs.vit.v + 1, 'Neve: tipo Ghiaccio +1 Difesa');
  ok(battleDef(gl, { weather: 'snow', eff: '', mods: { def: -1, vit: 1 } }) === gl.attrs.vit.v + 1, 'modificatori sommati');
  const ty = newSheet(find('Tyranitar'), 0);
  ok(battleSpDef(ty, { weather: 'sand', eff: '', mods: {} }) === ty.attrs.ins.v + 1, 'Sabbia: tipo Roccia +1 Difesa Sp.');
  ok(passiveBonuses(ty, { weather: 'sun', eff: '', mods: {} }).length === 0, 'nessun bonus fuori luogo');
  const bz = moveFromData(mIdx['Blizzard']);
  const ar = newSheet(find('Articuno'), 0);
  const base = movePools(ar, bz);
  const snow = movePools(ar, bz, { weather: 'snow', eff: '', mods: {} });
  ok(base.lowAcc > 0 && snow.lowAcc === 0 && snow.battle.neverMiss, 'Bora con la neve senza Bassa precisione (' + base.lowAcc + ')');
  ok(snow.dmg!.pool === base.dmg!.pool + 1, 'Neve: mosse Ghiaccio +1 dado');
  ok(movePools(ar, bz, { weather: 'sun', eff: '', mods: {} }).lowAcc === 4, 'Bora col sole Bassa precisione 4');
  const ultra = movePools(ar, bz, { weather: '', eff: 'ultra', mods: { spe: 1 } });
  ok(ultra.dmg!.pool === base.dmg!.pool + 3 && ultra.battle.effDmg === 0, 'Estremamente efficace: +2 dadi di danno, più il modificatore +1 dado');
  ok(movePools(ar, bz, { weather: '', eff: 'super', mods: {} }).dmg!.pool === base.dmg!.pool + 1, 'Super efficace: +1 dado di danno');
  const wb = moveFromData(mIdx['Weather Ball']);
  ok(movePools(ar, wb, { weather: 'rain', eff: '', mods: {} }).battle.type === 'Water', 'Palla Clima diventa Acqua con la pioggia');
  const r = damageRoll(ar, bz, false, 0, 0, { weather: 'snow', eff: 'super', mods: {} });
  ok(r.pool === base.dmg!.pool + 2 && r.net === Math.max(1, r.hits), 'tiro di danno: neve +1 dado e super efficace +1 dado ' + r.pool);
  const pb = parseBattle(JSON.stringify({ weather: 'snow', round: 3, per: { a: { eff: 'ultra', mods: { dex: 9, xx: 2 } } } }));
  ok(pb.weather === 'snow' && pb.round === 3 && pb.per.a.mods.dex === 6 && !('xx' in pb.per.a.mods), 'battaglia salvata riletta');
  ok(parseBattle('rotto').round === 1, 'battaglia illeggibile: si parte da zero'); }

// abilità: permanenti, condizionate, da attivare, sulle mosse
import { abilityInfo, permBonus } from '../src/core/abilities';
import { attrValue } from '../src/core/rules';
{ const find = (n: string) => P.find((x) => x.n === n && !x.f)!;
  const B = (o: object = {}) => ({ weather: '' as const, eff: '' as const, mods: {}, ...o });
  const md = newSheet(find('Meditite'), 0); md.ability = 'Pure Power'; md.rank = 0;
  ok(permBonus(md).str === 1 && attrValue(md, 'str') === md.attrs.str.v + 1, 'Forza Pura +1 Forza (Starter)');
  ok(battleAttr(md, NO_BATTLE, 'str') === md.attrs.str.v + 1, 'Forza Pura conta nei tiri');
  md.rank = 4; ok(permBonus(md).str === 2, 'Forza Pura +2 da Expert');
  const hm = newSheet(find('Hitmonchan'), 0); hm.ability = 'Iron Fist';
  const fp = moveFromData(mIdx['Fire Punch']), tk = moveFromData(mIdx['Tackle']);
  const plain = { ...hm, ability: '' };
  ok(movePools(hm, fp).dmg!.pool === movePools(plain, fp).dmg!.pool + 1, 'Ferropugno: Fuocopugno +1 dado');
  ok(movePools(hm, tk).dmg!.pool === movePools(plain, tk).dmg!.pool, 'Ferropugno non tocca Azione');
  const mc = newSheet(find('Machamp'), 0); mc.ability = 'Guts';
  ok(battleAttr(mc, NO_BATTLE, 'str') === mc.attrs.str.v, 'Dentistretti spenta senza problemi di stato');
  mc.cond = { b1: true }; ok(battleAttr(mc, NO_BATTLE, 'str') === mc.attrs.str.v + 2, 'Dentistretti con la scottatura +2 Forza');
  const ch = newSheet(find('Charmander'), 0); ch.ability = 'Blaze';
  const em = moveFromData(mIdx['Ember']);
  const full = movePools(ch, em).dmg!.pool; ch.hp = 1;
  ok(movePools(ch, em).dmg!.pool === full + 2 && movePools(ch, em).pain === 0, 'Aiutofuoco a metà PS: +2 dadi e niente dolore');
  const gy = newSheet(find('Gyarados'), 0); gy.ability = 'Moxie';
  ok(battleAttr(gy, B({ ab: 2 }), 'str') === gy.attrs.str.v + 2, 'Arroganza dopo 2 KO +2 Forza');
  ok(abilityInfo(gy, B()).trig?.kind === 'count', 'Arroganza ha un contatore');
  const sy = newSheet(find('Sylveon'), 0); sy.ability = 'Pixilate';
  const hv = moveFromData(mIdx['Hyper Voice']);
  const pp = movePools(sy, hv);
  ok(pp.battle.type === 'Fairy' && pp.stab, 'Pixellamento: Normale diventa Folletto con STAB');
  const jo = newSheet(find('Jolteon'), 0); jo.ability = 'Volt Absorb';
  const ts = moveFromData(mIdx['Thunder Shock']);
  ok(movePools(jo, ts, B({ terrain: 'electric' })).dmg!.pool === movePools(jo, ts).dmg!.pool + 1, 'Campo Elettrico: mosse Elettro +1 dado');
  ok(!abilityInfo(jo, B()).known, 'Assorbivolt non cambia dadi'); }

// PS che seguono la Vitalità, natura sempre presente, Nincada
import { keepDamage, bonusEvo } from '../src/core/rules';
{ const find = (n: string) => P.find((x) => x.n === n && !x.f)!;
  const a = newSheet(find('Bulbasaur'), 0); const b = JSON.parse(JSON.stringify(a)); b.attrs.vit.v++; b.attrs.vit.l = Math.max(b.attrs.vit.l, b.attrs.vit.v);
  keepDamage(a, b); ok(b.hp === hpMax(b) && b.hp === a.hp + 1, 'PS pieni: +1 Vitalità → PS pieni');
  const c = JSON.parse(JSON.stringify(a)); c.hp -= 1; const d = JSON.parse(JSON.stringify(c)); d.attrs.vit.v++; d.attrs.vit.l = Math.max(d.attrs.vit.l, d.attrs.vit.v);
  keepDamage(c, d); ok(d.hp === hpMax(d) - 1, '4/5 → 5/6');
  const e = JSON.parse(JSON.stringify(a)); e.hp = 2; const f = JSON.parse(JSON.stringify(e)); f.hp = 1; f.attrs.vit.v++; keepDamage(e, f); ok(f.hp === 1, 'PS cambiati a mano: non si toccano');
  ok(!!a.nature, 'nuova scheda ha una natura');
  const nin = find('Nincada'); ok(evoTargets(nin).map((i) => P[i].n).join() === 'Ninjask' && P[bonusEvo(nin)!].n === 'Shedinja', 'Nincada → Ninjask + Shedinja');
  ok(bonusEvo(find('Bulbasaur')) === null, 'niente regalo per gli altri'); }

// biomi
import { BIOMES, biomesOf, biomeWeight, expansionOf, homeOf, pokemonIn } from '../src/core/biomes';
{ const find = (n: string, f: string | null = null) => P.find((x) => x.n === n && (x.f || null) === f)!;
  ok(biomesOf(find('Zubat')).indexOf('grotta') >= 0, 'Zubat in grotta');
  ok(biomesOf(find('Vulpix', 'Alola')).indexOf('tundra') >= 0, 'Vulpix di Alola in tundra');
  ok(biomesOf(find('Venusaur', 'Mega')).length === 0, 'le Mega non sono selvatiche');
  ok(BIOMES.every((b) => pokemonIn(b.id).length >= 10), 'ogni bioma ha almeno 10 Pokémon');
  ok(homeOf(find('Mawile')).indexOf('grotta') >= 0, 'Mawile vive in grotta');
  ok(homeOf(find('Meowth')).indexOf('citta') >= 0 && homeOf(find('Growlithe')).indexOf('citta') >= 0 && homeOf(find('Rattata')).indexOf('citta') >= 0, 'felini, canidi e roditori in città');
  ok(homeOf(find('Klink')).indexOf('industriale') >= 0 && expansionOf(find('Klink')).indexOf('grotta') >= 0, 'Klink: casa industriale, espansione grotta');
  ok(biomeWeight(find('Klink'), ['industriale']) === 3 && biomeWeight(find('Klink'), ['grotta']) === 1 && biomeWeight(find('Klink'), ['mare']) === 0, 'peso casa/espansione');
  ok(homeOf(find('Dratini')).indexOf('acquedolci') >= 0, 'Dratini nei laghi'); }

// generatore di selvatici
import { candidates, DEFAULT_WILD, generateWild, LEGENDARY, moveSlots } from '../src/core/wild';
import { RANK_POINTS, SKILL_LIMIT } from '../src/core/constants';
{ let seed = 7; const rng = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const o = { ...DEFAULT_WILD };
  ok(candidates(o).every((p) => !LEGENDARY.has(p.d) && !/Mega/.test(p.f || '')), 'niente leggendari né Mega a caso');
  const mew = P.find((x) => x.n === 'Mewtwo' && !x.f)!;
  ok(generateWild({ ...o, species: mew.i }, rng).sheet?.species === 'Mewtwo', 'un leggendario si genera solo se scelto');
  for (let i = 0; i < 40; i++) {
    const r = generateWild({ ...o, rank: i % 8 }, rng); const s = r.sheet!;
    const pt = points(s);
    if (pt.a[0] > pt.a[1] || pt.s[0] > pt.s[1] || pt.k[0] > pt.k[1]) { ok(false, 'punti oltre il Rank ' + s.species); break; }
    if (Object.values(s.skills).some((v) => v > SKILL_LIMIT[s.rank])) { ok(false, 'skill oltre il limite ' + s.species); break; }
    if (s.moves.length > moveSlots(s)) { ok(false, 'troppe mosse ' + s.species); break; }
    if (s.hp !== hpMax(s) || s.team) { ok(false, 'PS o squadra ' + s.species); break; }
  }
  ok(true, 'selvatici rispettano Rank, skill, mosse e PS');
  const cave = generateWild({ ...o, biomes: ['grotta'], types: ['Rock', ''], typeMode: 'single', rank: 7 }, rng).sheet!;
  ok(cave.types.join() === 'Rock', 'filtro bioma e tipo singolo: ' + cave.species);
  const none = generateWild({ ...o, biomes: ['abissi'], types: ['Fire', ''] }, rng);
  ok(!none.sheet && !!none.error, 'filtri impossibili: messaggio');
  const fire = generateWild({ ...o, types: ['Fire', ''], itemChance: 100, itemMode: 'type', rank: 7 }, rng).sheet!;
  ok(fire.item === 'charcoal' || fire.types.length > 1, 'strumento del suo tipo: ' + fire.item);
  const st = generateWild({ ...o, stages: [1], rank: 7 }, rng).sheet!;
  ok(evoInfo(st).stage === 1, 'solo primo stadio: ' + st.species);
  const gl = generateWild({ ...o, gender: 'none', rank: 7 }, rng).sheet!;
  ok(gl.gender === '', 'senza sesso: ' + gl.species);
  const mix = candidates({ ...o, rank: 7, biomes: ['grotta', 'mare'] }), caveL = candidates({ ...o, rank: 7, biomes: ['grotta'] }), sea = candidates({ ...o, rank: 7, biomes: ['mare'] });
  ok(mix.length > caveL.length && mix.length > sea.length && mix.length <= caveL.length + sea.length, 'habitat misti: unione dei biomi');
  void RANK_POINTS; }

// scheda allenatore
import { newTrainer, repairTrainer, trainerHpMax, trainerPoints, trainerWpMax } from '../src/core/trainer';
{ const t = newTrainer();
  ok(t.rank === 1 && t.age === 'teen' && t.money === 2000, 'nuovo allenatore: Rookie, ragazzo, 2000');
  ok(trainerHpMax(t) === 5 && trainerWpMax(t) === 4, 'PS 4+Vit, Volontà Perc+3');
  const pt = trainerPoints(t); ok(pt.a[1] === 4 && pt.s[1] === 4 && pt.k[1] === 10, 'punti ragazzo Rookie: 4/4/10');
  t.attrs.vit = 3; ok(trainerHpMax(t) === 7, 'Chase del manuale: 7 PS');
  t.rank = 6; ok(trainerHpMax(t) === 10, 'Master +3 PS');
  const r = repairTrainer({ name: 'Seba', rank: 99, attrs: { str: 9 }, potions: { hyper: { qty: 2, left: 30 } } });
  ok(r.name === 'Seba' && r.rank === 7 && r.attrs.str === 7 && r.attrs.dex === 1, 'scheda allenatore riparata');
  const hp = r.smallPocket.find((x) => x.ref === 'hyper-potion');
  ok(!!hp && hp.qty === 2 && hp.left === 14, 'vecchie pozioni spostate nella tasca piccola'); }
// catalogo dello zaino
import { CATALOG, CAT_BY, searchCatalog } from '../src/core/inventory';
// @ts-ignore: i tipi di Node non sono installati nel progetto
import * as fs from 'fs';
{ ok(CATALOG.length >= 94 + 60, 'catalogo: oggetti del manuale e strumenti tenuti (' + CATALOG.length + ')');
  const miss = CATALOG.filter((x) => !fs.existsSync(x.held ? 'assets/items/' + x.id.replace(/-/g, '_') + '.png' : 'assets/titems/' + x.img + '.png')).map((x) => x.id);
  ok(!miss.length, 'ogni oggetto ha la sua icona ' + miss.join(','));
  ok(CAT_BY['potion'].units === 2 && CAT_BY['hyper-potion'].units === 14, 'unità delle pozioni');
  ok(searchCatalog('tenda', '').length === 2 && searchCatalog('carbonella', '')[0]?.id === 'charcoal', 'ricerca nel catalogo'); }


// Precisione e Contrasto
import { clash } from '../src/core/rules';
import { fullCode, tidyCode } from '../src/core/lobbyCode';
import { normLobby } from '../src/state/cloudLobby';
import { convKey, diceHits, dmKey, dmPair, lastAt, mergeMsgs, parseMsg, speakerOf, unread } from '../src/core/chat';
import { animVolume, parsePrefs, photoSize } from '../src/core/prefs';
import { mb } from '../src/core/bytes';
import { cmpVersion, countdown, errCode, inMaintenance, parseAppStatus, tooOld } from '../src/core/appStatus';
import { applyReward, clock, healTrainer, parseReward, parseSession, rewardText, sessionSeconds, shortDur } from '../src/core/session';
{ const t = newSheet(bulb, 0); t.attrs.str.v = 2; t.attrs.spe.v = 4; t.skills.clash = 1;
  ok(clash(t) === 5, 'Contrasto con Speciale più alta');
  t.attrs.str.v = 5; ok(clash(t) === 6, 'Contrasto con Forza più alta');
  const mv2 = t.moves[0] || moveFromData(mIdx['Tackle']);
  const base2 = movePools(t, mv2, { weather: '', eff: '', mods: {} });
  const up = movePools(t, mv2, { weather: '', eff: '', mods: { acc: 2 } });
  const dn = movePools(t, mv2, { weather: '', eff: '', mods: { acc: -2 } });
  ok(up.acc.pool === base2.acc.pool + 2 && up.accDown === 0, 'Precisione +2: due dadi in più');
  ok(dn.acc.pool === base2.acc.pool && dn.accDown === 2, 'Precisione −2: due successi in meno'); }

// Ordine dei turni del Master
{
  const f = (id: string, base: number, die: number, manual = false) => ({ id, name: id, base, die, total: base + die, manual });
  const st0 = { list: [f('a', 3, 2), f('b', 4, 4), f('c', 5, 0), f('d', 2, 3)], current: null as string | null, round: 1 };
  ok(turnOrder(st0.list).map((x) => x.id).join('') === 'bcad', 'turni: totale più alto prima, a parità la base più alta, poi chi è entrato prima ' + turnOrder(st0.list).map((x) => x.id).join(''));
  let t = rollAll({ ...st0, list: [f('a', 3, 0), f('b', 4, 0), { ...f('m', 0, 0, true), total: 9 }] }, () => 6);
  ok(t.list[0].total === 9 && t.list[1].total === 10 && t.list[2].total === 9 && t.current === 'b' && t.round === 1, 'turni: il tiro somma base + dado, lascia i totali scritti a mano e parte dal primo');
  t = { ...st0, current: 'b' };
  t = nextTurn(t); ok(t.current === 'c' && t.round === 1, 'turni: prossimo');
  t = nextTurn(t, (id) => id === 'a'); ok(t.current === 'd', 'turni: chi è svenuto viene saltato');
  t = nextTurn(t, (id) => id === 'a'); ok(t.current === 'b' && t.round === 2, 'turni: finito il giro si riparte dal primo e sale il round');
  t = removeFighter(t, 'b'); ok(t.current === 'c' && t.list.length === 3 && t.round === 2, 'turni: togliendo chi sta agendo tocca al successivo');
  ok(nextTurn({ list: [], current: null, round: 1 }).current === null, 'turni: lista vuota');
  const e = setTotal(st0, 'd', 12);
  ok(turnOrder(e.list)[0].id === 'd' && e.list[3].die === 10, 'turni: il totale corretto a mano rifà l\'ordine');
  ok(setTotal(st0, 'a', 500).list[0].total === 99 && setTotal(st0, 'a', -3).list[0].total === 0, 'turni: totale tra 0 e 99');
  ok(setRound(st0, 0).round === 1 && setRound(st0, 7).round === 7, 'turni: round a mano, minimo 1');
}
{
  const seq = [0, 0.5, 0.99, 0.6, 0.2]; let i = 0;
  const r = rollFree(5, () => seq[i++]);
  ok(r.dice.join() === '1,4,6,4,2' && r.successes === 3, 'dadi liberi: 4-6 sono successi ' + r.dice.join());
  ok(rollFree(0).dice.length === 1 && rollFree(99).dice.length === 10, 'dadi liberi: da 1 a 10');
  ok(parseNotes('[{"id":"a","text":"x","at":5},{"bad":1}]').length === 1 && parseNotes('rotto').length === 0, 'note di campo: lettura sicura');
  {
    const n = parseNotes('[{"id":"a","text":"x","at":5,"title":"T","tag":"clue","pin":1,"links":[{"k":"npc","id":"7","label":"Ortensia"},{"k":"x"}]},{"id":"b","text":"y","tag":"boh"}]');
    ok(n[0].title === 'T' && n[0].tag === 'clue' && n[0].pin === true && n[0].links?.length === 1 && n[1].tag === undefined, 'note di campo: titolo, categoria, fissata e collegamenti (PC)');
  }
}
{
  const sup = typeEffect('Water', ['Fire']);
  ok(sup.level === 'super' && sup.dice === 1 && sup.minus === 0, 'efficacia: Acqua su Fuoco +1 dado');
  const ult = typeEffect('Ice', ['Dragon', 'Flying']);
  ok(ult.level === 'ultra' && ult.dice === 2, 'efficacia: doppio tipo ×4 +2 dadi');
  const res = typeEffect('Fire', ['Water']);
  ok(res.level === 'weak' && res.minus === 1 && finalDamage(3, res) === 2 && finalDamage(1, res) === 1, 'efficacia: resistito −1, almeno 1 danno');
  const bar = typeEffect('Fire', ['Water', 'Rock']);
  ok(bar.level === 'barely' && bar.minus === 2 && finalDamage(0, bar) === 1, 'efficacia: ×¼ −2, almeno 1 danno');
  const imm = typeEffect('Normal', ['Ghost']);
  ok(imm.level === 'immune' && finalDamage(5, imm) === 0, 'efficacia: immune 0 danni');
  const mix = typeEffect('Fight', ['Normal', 'Ghost']);
  ok(mix.level === 'immune', 'efficacia: un tipo immune annulla anche il debole');
  ok(typeEffect('Grass', ['Water', 'Ground']).mult === 4 && typeEffect('Electric', ['Water', 'Grass']).level === '', 'efficacia: doppio tipo che si compensa');
}
ok(levenshtein('gatto', 'gatti') === 1 && levenshtein('', 'abc') === 3, 'levenshtein');
ok(closestName('Charmender') === 'Charmander', 'Pokédex: Charmender propone Charmander (' + closestName('Charmender') + ')');
{
  const nn = closestNames('Charmender', 2);
  ok(nn.length >= 1 && nn[0].name === 'Charmander' && typeof nn[0].i === 'number' && closestNames('Pikachu').every((x) => x.name !== 'Pikachu') && !closestNames('xy').length, 'Pokédex: Forse cercavi con due nomi (' + nn.map((x) => x.name).join(', ') + ')');
}
ok(closestName('Pikacu') === 'Pikachu' && closestName('xyzwq') === null && closestName('Pikachu') === null, 'Pokédex: suggerimento solo se serve');
ok(moveMoney(2000, 750, -1).money === 1250 && moveMoney(2000, 1234, 1).money === 3234, 'portafoglio: importo libero');
ok(!moveMoney(100, 500, -1).ok && moveMoney(100, 500, -1).money === 100 && !moveMoney(100, 0, 1).ok, 'portafoglio: mai sotto zero, niente importi vuoti');
ok(parseAmount('1.200 ₽') === 1200 && parseAmount('abc') === 0, 'portafoglio: lettura dell\'importo');
{
  const mk = (id: string, o: Partial<Sheet> = {}) => ({ id, team: false, ...o }) as Sheet;
  const L = boxLayout([mk('a', { box: 0, slot: 5 }), mk('b'), mk('c', { box: 0, slot: 5 }), mk('t', { team: true }), mk('w', { wild: true })], 1);
  ok(L.at.a.slot === 5 && L.at.b.slot === 0 && L.at.c.slot === 1 && !L.at.t && !L.at.w, 'Box: posti salvati rispettati, doppioni e senza posto nel primo libero');
  const many = Array.from({ length: 65 }, (_, i) => mk('s' + i));
  const L2 = boxLayout(many, 1);
  ok(L2.boxes.length === 3 && Object.keys(L2.at).length === 65, 'Box pieno: si aggiungono Box, nessuna scheda persa');
  const full = Array.from({ length: BOX_SIZE }, (_, i) => mk('f' + i, { box: 0, slot: i }));
  const L3 = boxLayout([...full, mk('x', { box: 2, slot: 0 })], 3);
  const o = fullOptions(L3, 0);
  ok(o[0].box === 1 && o[0].free === 30 && o[1].box === 2 && o[1].free === 29, 'Box pieno: propone i Box con posto, più liberi prima');
  ok(boxLayout([mk('y', { box: 9, slot: 3 })], 2).at.y.box === 0, 'Box: posto in un Box che non esiste → primo libero');
}
{
  const bad = parseLook({ grad: 99, c1: 'rosso', angle: -5, stickers: [1, 1, 2, 3, 4, 50], motif: 'Drago', font: 9, bgMode: 'x', title: 'x'.repeat(50) });
  ok(bad.grad === 15 && bad.c1 === '#7FE3D2' && bad.angle === 0 && bad.stickers.join() === '1,2,3' && bad.motif === 'Electric' && bad.font === 4 && bad.bgMode === 'grad' && bad.title.length === 28, 'Studio: valori controllati alla lettura');
  ok(JSON.stringify(parseLook(JSON.parse(JSON.stringify(LOOK0)))) === JSON.stringify(LOOK0), 'Studio: salva e rilegge uguale');
  let s = 0.37; const rnd = () => (s = (s * 9301 + 49297) % 233280 / 233280);
  for (let i = 0; i < 50; i++) { const L = shuffleLook(LOOK0, ['a', 'b'], rnd); if (JSON.stringify(parseLook(L)) !== JSON.stringify(L)) { ok(false, 'Studio: tessera a caso valida'); break; } }
  ok(true, 'Studio: 50 tessere a caso tutte valide');
  const tr = { card: { col: 9, motif: 'Water' } } as unknown as Trainer;
  ok(lookOf(tr).grad === 13 && lookOf(tr).motif === 'Water' && lookDark(lookOf(tr)), 'Studio: la tessera della 3.0 diventa un aspetto');
}
{
  ok(tidyCode('not27c6') === 'NOT-27C6' && tidyCode(' Not-27c6 ') === 'NOT-27C6' && tidyCode('ab') === 'AB' && tidyCode('abcd1234xyz') === 'ABC-D123', 'Lobby: il codice si scrive pulito');
  ok(fullCode('NOT-27C6') && !fullCode('NOT-27G6') && !fullCode('NO-27C6') && !fullCode('NOT27C6'), 'Lobby: codice completo');
  const l = normLobby({ id: 'x', name: 'A', code: 'NOT-27C6', role: 'gm', owner: 'u', members: [] });
  ok(l.locked === false && l.max_players === 6 && l.require_approval === false && l.requests.length === 0, 'Lobby: database senza ingressi → valori di partenza');
  const l2 = normLobby({ id: 'x', locked: true, max_players: 3, require_approval: true, requests: [{ id: 'u', name: 'Elio', at: '' }] });
  ok(l2.locked && l2.max_players === 3 && l2.require_approval && l2.requests[0].name === 'Elio', 'Lobby: regole d\'ingresso lette dal database');
}
{
  const s0 = parseSession({});
  ok(s0.no === 0 && !s0.active && s0.last === null, 'Sessione: database senza sessione');
  const s = parseSession({ no: 7, active: true, paused: false, started_at: '2026-11-27T20:00:00Z', elapsed: 600, wx: 'Sole', place: 'Città' });
  ok(sessionSeconds(s, Date.parse('2026-11-27T21:00:00Z')) === 4200 && clock(4200) === '01:10:00', 'Sessione: il tempo conta le pause');
  ok(sessionSeconds({ ...s, paused: true }, Date.parse('2026-11-27T23:00:00Z')) === 600, 'Sessione: in pausa il tempo si ferma');
  ok(shortDur(11520) === '3h 12m' && shortDur(30) === '1m', 'Sessione: durata breve');
  const last = parseSession({ no: 2, last: { no: 1, dur: '120', rolls: 3, captures: 1, moments: ['a', 5, 'b'] } }).last;
  ok(!!last && last.dur === 120 && last.moments.join() === 'a,b', 'Sessione: riepilogo letto e pulito');
  const r = parseReward({ money: 500, items: [['potion', 2], ['nonesiste', 1], ['potion', -3]], medals: 1 });
  ok(r.money === 500 && r.items.length === 1 && r.medals === 1, 'Ricompensa: valori controllati');
  const t0 = repairTrainer({});
  const t1 = applyReward(t0, r);
  const pot = [...t1.smallPocket, ...t1.bigPocket].find((b) => b.ref === 'potion');
  ok(t1.money === t0.money + 500 && t1.badges.filter(Boolean).length === 1 && (pot?.qty ?? 0) >= 2, 'Ricompensa: soldi, oggetti e medaglia nello Zaino');
  ok(t0.money === repairTrainer({}).money && t0.badges.filter(Boolean).length === 0, 'Ricompensa: l\'allenatore di prima non cambia');
  const t2 = applyReward(t1, r);
  const pot2 = [...t2.smallPocket, ...t2.bigPocket].filter((b) => b.ref === 'potion');
  ok(pot2.length === 1 && pot2[0].qty === (pot?.qty ?? 0) + 2, 'Ricompensa: lo stesso oggetto si somma');
  ok(rewardText(r).includes('500') && rewardText(r).includes('medaglia'), 'Ricompensa: a parole');
  const hurt = { ...t0, hp: 1, wp: 0 };
  ok(healTrainer(hurt).hp === trainerHpMax(t0) && healTrainer(hurt).wp === trainerWpMax(t0), 'Centro Pokémon: allenatore curato');
}
{
  const m = (id: number, from: string, at: string, to: string | null = null, th: string | null = null) => parseMsg({ id, lobby_id: 'L', from_user: from, to_user: to, thread_id: th, kind: 'rp', body: 'x' + id, created_at: at })!;
  ok(parseMsg({ id: 1, lobby_id: 'L', from_user: 'a', kind: 'boh', created_at: 'x' }) === null && parseMsg(null) === null, 'Chat: messaggi non validi scartati');
  ok(convKey(m(1, 'a', '1')) === 'g' && convKey(m(2, 'b', '1', 'a')) === convKey(m(3, 'a', '1', 'b')) && convKey(m(4, 'a', '1', null, 'T')) === 't:T', 'Chat: conversazioni');
  ok(dmKey('b', 'a') === 'd:a:b' && dmPair('d:a:b').join() === 'a,b', 'Chat: privato a due');
  const loc = [m(1, 'a', '2026-01-01T10:00:00Z'), m(2, 'b', '2026-01-01T10:01:00Z')];
  const mg = mergeMsgs(loc, [m(2, 'b', '2026-01-01T10:01:00Z'), m(3, 'a', '2026-01-01T10:02:00Z'), m(0, 'c', '2026-01-01T09:00:00Z')]);
  ok(mg.map((x) => x.id).join() === '0,1,2,3' && lastAt(mg) === '2026-01-01T10:02:00Z', 'Chat: copia sul telefono + nuovi, senza doppioni');
  ok(mergeMsgs(mg, [], 2).map((x) => x.id).join() === '2,3', 'Chat: si tengono i più recenti');
  const u = unread([...mg, m(9, 'b', '2026-01-01T11:00:00Z', 'a')], { g: '2026-01-01T10:00:30Z' }, 'a');
  ok(u.g === 1 && u['d:a:b'] === 1, 'Chat: non letti (i miei non contano)');
  ok(diceHits([5, 2, 6, 4]) === 3, 'Chat: successi dei dadi condivisi');
  const sp = speakerOf({ ...m(1, 'a', '1'), extra: { who: { n: 'Elio', f: 2 } } });
  ok(!!sp && sp.n === 'Elio' && sp.f === 2 && sp.c === '#1BA6CF', 'Chat: chi parla');
}
{
  const p0 = parsePrefs(null);
  ok(p0.sound && p0.vol === 70 && p0.vib && p0.skip && p0.qual === 'normal', 'Preferenze: valori di partenza');
  const p1 = parsePrefs('{"sound":false,"vol":250,"qual":"light","vib":"x"}');
  ok(!p1.sound && p1.vol === 100 && p1.qual === 'light' && p1.vib === true, 'Preferenze: valori controllati');
  ok(parsePrefs('{rotto').vol === 70, 'Preferenze: file rovinato → partenza');
  ok(animVolume(p0, 0.9) === 0.9 * 0.7 && animVolume(p1, 0.9) === 0 && animVolume({ ...p0, sAnim: false }, 1) === 0, 'Preferenze: volume dei suoni');
  ok(photoSize(p1).max === 600 && photoSize(p0).max === 900, 'Preferenze: qualità delle foto');
  ok(mb(250000) === '244 KB' && mb(3355443) === '3,2 MB' && mb(0) === '0 KB', 'Dati e spazio: misure');
}
{
  const s = parseAppStatus([{ maintenance_until: '2026-11-28T10:00:00Z', min_version: '4.0.0', message: 'Lavori' }]);
  ok(s.maintenanceUntil === Date.parse('2026-11-28T10:00:00Z') && s.minVersion === '4.0.0' && s.message === 'Lavori', 'Stato app: letto dal cloud');
  ok(parseAppStatus(null).maintenanceUntil === null && parseAppStatus({ min_version: 'boh' }).minVersion === '0.0.0', 'Stato app: valori strani ignorati');
  ok(inMaintenance(s, Date.parse('2026-11-28T09:00:00Z')) && !inMaintenance(s, Date.parse('2026-11-28T11:00:00Z')), 'Stato app: manutenzione finché dura');
  ok(cmpVersion('3.0.8', '3.1') === -1 && cmpVersion('4.0.0', '4') === 0 && cmpVersion('10.0.0', '9.9.9') === 1 && tooOld(s, '3.9.9') && !tooOld(s, '4.0.0'), 'Stato app: versione minima');
  ok(countdown(1450 * 1000).join(':') === '00:24:10' && countdown(-5).join(':') === '00:00:00', 'Stato app: conto alla rovescia');
  ok(errCode(409, '') === 'SCHEDA_NON_SALVATA' && errCode(0, '') === 'RETE' && errCode(503, '') === 'SERVER', 'Errori: codici leggibili');
}
/* ---------- Punti allenamento (fase 9.3) ---------- */
{
  const M = (id: string, rank: number, inField = true) => ({ id, rank, inField });
  // valore 0, vinta: 2 punti comuni divisi tra 2 → 1 a testa, più il Rank
  const a = awardPA({ master: 0, won: true, multi: false, foeRank: 1, mons: [M('a', 1), M('b', 0)] });
  ok(a.common === 2 && a.share === 1 && a.rest === 0 && a.gains.a === 2 && a.gains.b === 3, 'PA: valore 0 e lotta vinta (' + JSON.stringify(a.gains) + ')');
  // resto: 6+2+2 = 10 tra 3 → 3 a testa, 1 di resto a chi sceglie il Master
  const b = awardPA({ master: 6, won: true, multi: true, foeRank: 2, mons: [M('a', 2), M('b', 2), M('c', 2), M('d', 2, false)], restTo: 'c' });
  ok(b.common === 10 && b.share === 3 && b.rest === 1 && b.restTo === 'c' && b.gains.c === 5 && b.gains.a === 4 && b.gains.d === undefined, 'PA: resto a chi sceglie il Master, chi non era in campo non prende niente');
  // resto senza scelta valida → al primo in campo
  const c = awardPA({ master: 3, won: true, multi: false, foeRank: 0, mons: [M('x', 0), M('y', 0)], restTo: 'zzz' });
  ok(c.restTo === 'x' && c.gains.x === 2 + 1 + 1 && c.gains.y === 2 + 1, 'PA: resto al primo in campo se la scelta non vale');
  // Rank diversi
  ok(rankBonus(3, 2) === 0 && rankBonus(2, 2) === 1 && rankBonus(1, 2) === 2 && rankBonus(0, 2) === 3 && rankBonus(0, 5) === 3, 'PA: bonus di Rank 0/1/2/3');
  // lotta persa: 1 punto comune; nessuno in campo: niente
  const d = awardPA({ master: 0, won: false, multi: false, foeRank: 1, mons: [M('a', 1)] });
  const e = awardPA({ master: 4, won: false, multi: false, foeRank: 1, mons: [M('a', 1, false)] });
  ok(d.common === 1 && d.gains.a === 2 && e.n === 0 && !Object.keys(e.gains).length, 'PA: lotta persa e nessuno in campo');
  ok(awardPA({ master: -5, won: true, multi: false, foeRank: 0, mons: [M('a', 0)] }).common === 2, 'PA: valore del Master mai negativo');
}
/* ---------- NPC (fase 9.4) ---------- */
{
  const d = normNpcData({ name: 'Ortensia', role: 99, rank: 2, team: [{ sk: 'nope', rank: 1 }, { sk: Object.keys(spByKeyT)[0], rank: 9, seen: 'x' }] });
  ok(d.role === 5 && d.team.length === 1 && d.team[0].rank === 5 && d.team[0].seen === null && d.av === 0, 'NPC: dati sistemati (ruolo, squadra, visto)');
  const bulba = Object.keys(spByKeyT).find((k) => monName(k) === 'Bulbasaur')!;
  const ivy = npcEvo(bulba);
  ok(!!ivy && monName(ivy) === 'Ivysaur' && npcEvo(Object.keys(spByKeyT).find((k) => monName(k) === 'Venusaur')!) === null, 'NPC: evoluzione della squadra (Bulbasaur → ' + (ivy ? monName(ivy) : '?') + ')');
  const m0 = { sk: bulba, rank: 1, seen: null };
  const m1 = toggleSeen(m0);
  const m2 = { ...m1, sk: ivy! };
  ok(seenState(m0) === 'no' && seenState(m1) === 'yes' && seenState(m2) === 'old' && toggleSeen(m2).seen === ivy && toggleSeen(m1).seen === null, 'NPC: visto / non visto / da aggiornare');
  const n = normNpc({ id: 'a', lobby_id: 'L', data: { name: 'Gino', place: 'Porto di Smeraldopoli', team: [] }, hidden: false }, [
    { id: 'f2', npc_id: 'a', body: 'due', pos: 2, to_all: false, to_users: ['u1'] },
    { id: 'f1', npc_id: 'a', body: 'uno', pos: 1, to_all: true },
    { id: 'zz', npc_id: 'b', body: 'altro' },
  ]);
  ok(n.facts.length === 2 && n.facts[0].body === 'uno' && n.facts[1].to_users[0] === 'u1', 'NPC: informazioni in ordine e solo le sue');
  ok(npcMatch(n, 'smeraldo') && npcMatch(n, 'GINO') && !npcMatch(n, 'ortensia') && NPC_FILTERS[2][1](n) && !NPC_FILTERS[3][1](n) && !NPC_FILTERS[1][1](n), 'NPC: ricerca e filtri');
  const s = normSeen({ id: 'a', name: 'Gino', facts: ['ciao', 3], seen: [bulba, 'boh'], role: 3 });
  ok(s.facts.length === 1 && s.seen.length === 1 && s.role === 3, 'NPC: vista del giocatore');
}
/* ---------- Lotta guidata (fase 10) ---------- */
{
  const mk = (key: string, side: 'p' | 'f', ini: number, o: Partial<FG.Fighter> = {}): FG.Fighter => ({ key, side, name: key, sk: '', sh: false, who: side === 'p' ? 'Rosso' : 'SELVATICO', ini, hp: 5, max: 5, cond: [], rank: 1, types: [], u: 0, rx: 0, pass: false, rt: false, swR: 0, ...o });
  let f = FG.startFight([mk('a', 'p', 6), mk('z', 'f', 9), mk('b', 'p', 9), mk('g', 'f', 3, { npc: 'N1', who: 'ORTENSIA' })], FG.NO_FIELD, 1, 'x', 'T');
  ok(f.list.map((x) => x.key).join() === 'b,z,a,g' && f.cur === 0 && f.round === 1, 'Lotta: ordine di iniziativa (a pari, prima i giocatori)');
  const fr = FG.setField(f, { wx: '', tr: '', fx: ['trick'] });
  ok(fr.list[0].key === 'g' && fr.list[fr.cur].key === 'b', 'Lotta: Distortozona inverte l’ordine e resta di turno lo stesso');
  f = FG.acted(f);
  ok(f.list[0].u === 1 && f.cur === 1 && FG.need(f.list[0]) === 2, 'Lotta: azione fatta, tocca al prossimo; la 2ª azione chiede 2 successi');
  // reazione: chi non è di turno, una volta per turno, costa un'azione
  ok(FG.canReact(f, 'b') && !FG.canReact(f, 'z'), 'Lotta: reagisce solo chi non è di turno');
  f = FG.react(f, 'b', 'Evasione');
  ok(f.list[0].u === 2 && f.list[0].rx === 1 && !FG.canReact(f, 'b'), 'Lotta: la reazione costa un’azione, una per turno');
  f = FG.acted(f);
  ok(FG.canReact(f, 'b') || f.list[f.cur].key === 'b', 'Lotta: nel turno dopo può reagire di nuovo');
  // cambio: una volta per round, costa un'azione; l'oggetto usa lo stesso «slot»
  let g = FG.swap(f, 'a', { name: 'Pikachu', sk: 'pk', sh: false, hp: 4, max: 4, ini: 12, cond: [], rank: 1, types: ['Electric'], newKey: 'a2' });
  const a2 = g.list.find((x) => x.key === 'a2')!;
  ok(!!a2 && a2.u === 1 && a2.swR === 1 && g.list[0].key === 'a2' && !FG.canSwap(g, 'a2') && !FG.canItem(g, 'a2'), 'Lotta: cambio una volta per round, costa un’azione, niente oggetto dopo');
  {
    const was = f.list[f.cur].key;
    ok(g.list[g.cur].key === (was === 'a' ? 'a2' : was), 'Lotta: dopo il cambio resta di turno chi lo era (o chi è entrato al suo posto)');
  }
  // K.O.: cambio gratis
  g = FG.setHp(g, 'a2', 0);
  ok(FG.canSwap(g, 'a2'), 'Lotta: dopo un K.O. il cambio è sempre possibile');
  const g2 = FG.swap(g, 'a2', { name: 'Geodude', sk: 'ge', sh: false, hp: 5, max: 5, ini: 4, cond: [], rank: 1, types: ['Rock'], newKey: 'a3' });
  const a3 = g2.list.find((x) => x.key === 'a3')!;
  ok(a3.u === 1 && a3.swR === 1, 'Lotta: il cambio dopo il K.O. non costa azioni e non usa il cambio del round');
  // NPC: stesse regole
  const n1 = FG.swap(g2, 'g', { name: 'Ivysaur', sk: 'iv', sh: false, hp: 6, max: 6, ini: 7, cond: [], rank: 2, types: ['Grass', 'Poison'] });
  ok(n1.list.find((x) => x.key === 'g')!.u === 1 && !FG.canSwap(n1, 'g'), 'Lotta: gli NPC cambiano come i giocatori');
  // nuovo round: tutti a 0 azioni, danni di fine round proposti, nessuno applicato senza il Master
  let r = FG.startFight([mk('p1', 'p', 5, { cond: ['b2'] }), mk('w1', 'f', 4, { types: ['Rock'] }), mk('w2', 'f', 3, { types: ['Fire'], cond: ['poi'] })], { wx: 'sand', tr: 'grassy', fx: [] });
  r = FG.setHp(r, 'w2', 3);
  for (let k = 0; k < 15; k++) r = FG.acted(r);
  ok(r.round === 2 && r.list.every((x) => x.u === 0), 'Lotta: dopo 5 azioni a testa si passa al round 2');
  const why = (r.eor ?? []).map((e) => e.key + ':' + e.d).sort().join();
  ok(why === ['p1:1', 'p1:2', 'w2:-1', 'w2:1', 'w2:2'].sort().join() && r.list.find((x) => x.key === 'p1')!.hp === 5, 'Lotta: fine round (scottatura 2, veleno, sabbia, erboso) proposti e non applicati (' + why + ')');
  r = FG.applyEor(r, [0]);
  ok(r.eorDone.length === 1, 'Lotta: «Applica» su uno solo');
  r = FG.applyEor(r, r.eor ? r.eor.map((_, i) => i) : []);
  ok(r.eor === null && r.list.find((x) => x.key === 'p1')!.hp === 2 && r.list.find((x) => x.key === 'w2')!.hp === 1, 'Lotta: «Applica tutti»');
  // passa: salta il resto del round
  const p = FG.passRound(FG.startFight([mk('x', 'p', 5), mk('y', 'f', 4)]));
  ok(p.list[p.cur].key === 'y' && !FG.canAct(p.list[0]), 'Lotta: chi passa non agisce più nel round');
  // cattura solo selvatici
  ok(FG.catchable(mk('w', 'f', 1)) && !FG.catchable(mk('n', 'f', 1, { npc: 'N1' })) && !FG.catchable(mk('q', 'p', 1)), 'Lotta: si catturano solo i selvatici');
  // vista del giocatore: niente dati nascosti
  const st = FG.startFight([mk('p', 'p', 5, { cond: ['par'] }), mk('w', 'f', 4, { hp: 3, max: 8, types: ['Fire'], rank: 3, cond: ['b1'] }), mk('n', 'f', 2, { npc: 'N9', who: 'ORTENSIA' })]);
  const v0 = FG.toPub({ ...st, hpv: 0 }), v1 = FG.toPub({ ...st, hpv: 1 }), v2 = FG.toPub({ ...st, hpv: 2 });
  const w1 = v1.list.find((x) => x.key === 'w')!;
  ok(!FG.leaks(v0, 0).length && !FG.leaks(v1, 1).length && !FG.leaks(v2, 2).length && w1.bar === 4 && w1.hp === undefined && v2.list.find((x) => x.key === 'w')!.bar === undefined, 'Lotta: la vista del giocatore non ha PS, tipi, Rank né stati degli avversari');
  ok(v1.list.find((x) => x.key === 'p')!.cond![0] === 'par' && v1.list.find((x) => x.key === 'w')!.catchable === true && !v1.list.find((x) => x.key === 'n')!.catchable, 'Lotta: il giocatore vede i suoi stati e chi si può catturare');
  const e = FG.endFight(st, 1, 'T');
  ok(!e.live && e.end!.rank === 3 && e.end!.multi && e.end!.result === 1, 'Lotta: fine lotta con Rank più alto e più avversari (per i PA)');
}

// ---- Mega e cambio forma in lotta ----
import { battleForms, changeForm, revertForm, inForm } from '../src/core/forms';
{
  const zard = newSheet(P[DEXI[6]], 0);
  const fs = battleForms(zard);
  ok(fs.length === 2 && fs.every((i) => /^Mega/.test(P[i].f || '')), 'forme in lotta di Charizard: Mega X e Y');
  zard.hp = hpMax(zard) - 2;
  const before = JSON.stringify({ a: zard.attrs, t: zard.types, ab: zard.ability, sk: zard.sk });
  ok(changeForm(zard, fs[0]) && inForm(zard) && zard.sk !== JSON.parse(before).sk, 'cambia in Mega X');
  ok(zard.hp === hpMax(zard) - 2, 'cambio forma: i danni restano');
  ok(changeForm(zard, fs[1]) && /Y/.test(P[spByKey[zard.sk]].f || ''), 'da Mega X a Mega Y');
  ok(revertForm(zard) && !inForm(zard) && JSON.stringify({ a: zard.attrs, t: zard.types, ab: zard.ability, sk: zard.sk }) === before, 'forma base: tutto come prima');
  ok(zard.hp === hpMax(zard) - 2, 'forma base: i danni restano');
  ok(battleForms(newSheet(P[DEXI[1]], 0)).length === 0, 'Bulbasaur non ha forme');
  const vul = P.find((p) => p.d === 37 && p.f === 'Alola');
  ok(!vul || battleForms(newSheet(P[DEXI[37]], 0)).length === 0, 'le forme regionali non sono forme di lotta');
}

// ---- evoluzione in lobby: la paga il giocatore, la fa partire il Master ----
import { requestEvo, cancelEvo, approveEvo } from '../src/core/evolution';
{
  const b = newSheet(P[DEXI[1]], 0);
  b.tp = 40;
  ok(requestEvo(b, DEXI[2], 30) && b.tp === 10 && b.evoReq?.cost === 30 && b.sk === newSheet(P[DEXI[1]], 0).sk, 'richiesta: PA spesi, specie uguale');
  ok(!requestEvo(b, DEXI[2], 30), 'una richiesta alla volta');
  ok(cancelEvo(b) && b.tp === 40 && !b.evoReq, 'annullata: PA restituiti');
  b.tp = 10; requestEvo(b, DEXI[2], 30);
  ok(b.tp === 0 && b.evoReq?.cost === 10, 'PA non bastano: scendono a 0, si restituiscono solo quelli spesi');
  const n = approveEvo(b);
  ok(n === 'Ivysaur' && !b.evoReq && b.evoDone?.pi === DEXI[2] && b.evoDone.from === 'Bulbasaur', 'il Master evolve: scena per il giocatore');
  ok(approveEvo(b) === null, 'senza richiesta non evolve');
}

// ---- dati: Gouging Fire al numero giusto, chiavi vecchie e Pokédex dell'allenatore che restano ----
{
  const gf = P.find((p) => p.n === 'Gouging Fire')!;
  const rb = P.find((p) => p.n === 'Raging Bolt')!;
  ok(gf.d === 1020 && DEXI[1020] === gf.i && DEXI[1021] === rb.i, 'Gouging Fire è il 1020, Raging Bolt il 1021');
  const old = newSheet(gf, 0); old.sk = '1021|Gouging Fire|';
  const fixed = repairSheet(old, 0)!;
  ok(fixed.sk === '1020|Gouging Fire|' && spByKey[fixed.sk] === gf.i, 'scheda vecchia: chiave aggiornata');
  const tr = repairTrainer({ id: 't', dexSeen: ['1|Bulbasaur|', '1021|Gouging Fire|', '1|Bulbasaur|'], dexFav: ['4|Charmander|'], bigPocket: [{ id: 'x', name: '', qty: 1, ref: 'potion', isNew: true }] });
  ok(JSON.stringify(tr.dexSeen) === JSON.stringify(['1|Bulbasaur|', '1020|Gouging Fire|']) && tr.dexFav?.[0] === '4|Charmander|', 'allenatore: visti e preferiti restano');
  ok(tr.bigPocket[0].isNew === true, 'allenatore: «nuovo» nello Zaino resta');
}
console.log(fails ? fails + ' FAILED' : 'ALL OK');
if (fails) process.exit(1);
