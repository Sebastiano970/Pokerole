// Sprite animati in stile Gen 5 (Showdown «gen5ani»), come nelle bozze: negli incontri, nelle lotte e nelle
// animazioni di evoluzione, cattura e scambio. Showdown per quasi tutti; i mancanti (Gen 6–9, molte Mega e forme)
// arrivano dallo stesso stile su PokeAPI, così ogni Pokémon e forma è animato, normale e cromatico.
// Si scaricano la prima volta e restano salvati (expo-image, cachePolicy «disk»; sul sito il browser e il service worker).
// Se la forma non c'è si prova la specie base, poi lo sprite fisso dell'app (anche senza rete).
import { useEffect, useState } from 'react';
import { View } from 'react-native';
import { P } from '../core/db';
import { SPRITES } from '../data/images';
import { Image } from './Img';
import PK from '../data/pokeapiIds.json';

const SHOWDOWN = 'https://play.pokemonshowdown.com/sprites/';
/** forme nuove (Mega di Z-A, Floette Eterna): sprite animati Gen 5 dal repository di PokeAPI, indice app → id PokeAPI */
const PKAPI = 'https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/versions/generation-v/black-white/animated/';
const NEW_FORMS: Record<number, number> = {1194: 10304, 1195: 10305, 1196: 10278, 1197: 10279, 1198: 10280, 1199: 10281, 1200: 10282, 1201: 10283, 1202: 10284, 1203: 10306, 1204: 10307, 1205: 10308, 1206: 10309, 1207: 10310, 1208: 10285, 1209: 10311, 1210: 10312, 1211: 10286, 1212: 10287, 1213: 10288, 1214: 10289, 1215: 10290, 1216: 10291, 1217: 10313, 1218: 10292, 1219: 10293, 1220: 10294, 1221: 10295, 1222: 10061, 1223: 10296, 1224: 10314, 1225: 10297, 1226: 10298, 1227: 10299, 1228: 10300, 1229: 10301, 1230: 10315, 1231: 10316, 1232: 10302, 1233: 10317, 1234: 10319, 1235: 10303, 1236: 10320, 1237: 10321, 1238: 10322, 1239: 10325};
/** file che Showdown non ha in «gen5ani» (dicembre 2026): per questi si usa lo sprite animato Gen 5 di PokeAPI */
const NO_ANI = new Set('absol-megaz aerodactyl-mega aggron-mega altaria-mega annihilape appletun arboliva arcanine-hisui archaludon arctozolt armarouge aromatisse audino-mega aurorus avalugg-hisui barbaracle barbaracle-mega baxcalibur baxcalibur-mega bellibolt blastoise-mega blipbug boltund bombirdier brambleghast bramblin braviary-hisui brutebonnet bunnelby camerupt-mega capsakid carkol centiskorch ceruledge cetitan cetoddle chandelure-mega charcadet charizard-megay chesnaught-mega chespin chimecho-mega cinderace clefable-mega copperajah crabominable-mega crocalor cyclizar dachsbun darkrai-mega darmanitan-galar dartrix darumaka-galar decidueye decidueye-hisui delphox delphox-mega diancie-mega diggersby dipplin dolliv dondozo dottler doublade dragalge-mega dragonite-mega drampa-mega dudunsparce eelektross-mega electrode-hisui emboar-mega enamorus espathra espurr excadrill-mega falinks-mega farigiraf feraligatr-mega fezandipiti fidough finizen flamigo flapple flittle floette-eternal floette-mega floragato frogadier froslass-mega fuecoco furfrou gallade-mega garchomp-megaz garganacl gengar-mega glimmora glimmora-mega gogoat golisopod golisopod-mega golurk-mega gossifleur gourgeist grafaiai grapploct greavard greedent greninja-mega growlithe-hisui gyarados-mega hattrem hawlucha hawlucha-mega heatran-mega heliolisk heracross-mega houndoom-mega houndstone ironboulder ironbundle ironcrown ironjugulis ironleaves irontreads kangaskhan-mega kilowattrel kingambit klawf kleavor koraidon kubfu lechonk lokix lopunny-mega lucario-megaz mabosstiff magearna-mega malamar-mega mareanie maschiff meganium-mega meowscarada meowstic meowstic-mega metagross-mega moltres-galar morgrem mrmime-galar munkidori naclstack nickit nymble ogerpon oinkologne okidogi oranguru orbeetle oricorio orthworm palafin passimian pawmi pawmo pawmot pecharunt pidgeot-mega pinsir-mega poltchageist polteageist pumpkaboo pyroar-mega quaquaval quaxly quaxwell qwilfish-hisui rabsca ragingbolt raichu-megax raichu-megay rapidash-galar regieleki rellor revavroom rillaboom roaringmoon sableye-mega salandit salazzle sandyshocks sceptile-mega scolipede-mega scovillain scovillain-mega scrafty-mega screamtail sharpedo-mega shroodle sinistcha sinistea sirfetchd sizzlipede skarmory-mega skeledirge skrelp skwovet slitherwing slowbro-mega smoliv sneasel-hisui sneasler spectrier spidops sprigatito squawkabilly staraptor-mega starmie-mega stunfisk-galar swampert-mega tapufini tarountula tatsugiri-mega tauros-paldeaaqua tauros-paldeablaze tauros-paldeacombat thievul tinkatink tinkaton tinkatuff toedscool toedscruel torracat tsareena typhlosion-hisui guzzlord poipole urshifu varoom veluza venusaur-mega victreebel-mega walkingwake wattrel wiglett wugtrio yamask-galar zarude zeraora-mega zorua-hisui zygarde-mega zygardecorecell'.split(' '));
/** scala come appare nelle bozze */
export const G5_SCALE = 4.2;

/** forme del Pokédex → suffisso di Showdown (le «Forma N» senza nome usano la specie base) */
const FORM: Record<string, string> = { Mega: 'mega', 'Mega X': 'megax', 'Mega Y': 'megay', Alola: 'alola', Galar: 'galar', Hisui: 'hisui', Paldea: 'paldea', 'Mega Z': 'megaz', Eterna: 'eternal' };
const TAUROS = ['paldeacombat', 'paldeablaze', 'paldeaaqua'];
/** stesso nome nel Pokédex, file diversi su Showdown */
const BY_DEX: Record<number, string> = { 29: 'nidoranf', 32: 'nidoranm' };
/** nomi del Pokédex scritti diversamente da Showdown (refusi, Ultracreature col nome in codice, forme nel nome) */
const ALIAS: Record<string, string> = {
  flaafy: 'flaaffy', manetric: 'manectric', purgugly: 'purugly', pykumuku: 'pyukumuku', whirlpede: 'whirlipede', wishcash: 'whiscash', quaxley: 'quaxly',
  hoopaunbound: 'hoopa-unbound', origingiratina: 'giratina-origin', primalgroudon: 'groudon-primal', primalkyogre: 'kyogre-primal',
  rotomdex: 'rotom', rotomfan: 'rotom-fan', rotomfrost: 'rotom-frost', rotomheat: 'rotom-heat', rotommow: 'rotom-mow', rotomwash: 'rotom-wash',
  ub01symbiont: 'nihilego', ub02absorption: 'buzzwole', ub02beauty: 'pheromosa', ub03lightning: 'xurkitree', bladeub04: 'kartana', ub04blaster: 'celesteela',
  ub05glutton: 'guzzlord', ub06adhesive: 'poipole', ub07stinger: 'naganadel', ubassembly: 'stakataka', ubburst: 'blacephalon',
};

/** nome del file su Showdown: minuscolo, senza spazi né simboli (♀ → f, ♂ → m), forma dopo un trattino */
export function showdownId(name: string, form?: string | null): string {
  const clean = (s: string) =>
    s
      .replace(/♀/g, 'f')
      .replace(/♂/g, 'm')
      .normalize('NFD')
      .replace(/[̀-ͯ]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]/g, '');
  const base = ALIAS[clean(name)] ?? clean(name);
  if (!form) return base;
  const tm = /^Paldea Forma (\d)$/.exec(form);
  if (tm) return base + '-' + (TAUROS[+tm[1] - 1] ?? 'paldea');
  if (form === 'Galar Forma 2') return base + '-galarzen';
  if (form === 'Galar Forma 1') return base + '-galar';
  if (base === 'basculin' && form === 'Hisui') return 'basculin-whitestriped';
  const f = FORM[form];
  return f ? base + '-' + f : base;
}

/** indirizzi da provare in ordine: forma, specie base */
export function g5Urls(idx: number | null | undefined, sh = false): string[] {
  const p = idx != null ? P[idx] : undefined;
  if (!p) return [];
  const dir = SHOWDOWN + 'gen5ani' + (sh ? '-shiny' : '') + '/';
  const name = BY_DEX[p.d] ?? p.n;
  const a = dir + showdownId(name, p.f) + '.gif';
  const b = dir + showdownId(name) + '.gif';
  const nf = NEW_FORMS[idx as number];
  if (nf) return [PKAPI + (sh ? 'shiny/' : '') + nf + '.gif', a, b];
  const pid = (PK as Record<string, number>)[String(idx)];
  const pk = pid ? PKAPI + (sh ? 'shiny/' : '') + pid + '.gif' : null;
  const fa = showdownId(name, p.f), fb = showdownId(name);
  const out: string[] = [];
  // la forma giusta prima di tutto: Showdown se c'è, altrimenti PokeAPI; la specie base solo come ultima scelta
  if (!NO_ANI.has(fa)) out.push(a);
  if (pk) out.push(pk);
  if (b !== a && !NO_ANI.has(fb)) out.push(b);
  return out;
}

/** misure naturali già viste (per non saltare quando si rimonta) */
const WH: Record<string, [number, number]> = {};

/**
 * Sprite animato del Pokémon.
 * - `box`: dentro un riquadro (come «contain»), in basso al centro;
 * - senza `box`: grandezza naturale ×`scale` (come nelle bozze), al massimo `max` px di lato.
 * `tint` (es. bianco) fa la sagoma. Se lo sprite animato non c'è, quello fisso dell'app (`still` px).
 */
export function G5Img({ idx, sh = false, box, scale = G5_SCALE, tint, still, max = 280 }: { idx: number | null | undefined; sh?: boolean; box?: number; scale?: number; tint?: string; still?: number; max?: number }) {
  const urls = g5Urls(idx, sh);
  const key = urls.join('|');
  const [k, setK] = useState(0);
  const [wh, setWh] = useState<[number, number] | null>(null);
  useEffect(() => {
    setK(0);
  }, [key]);
  const uri = urls[k];
  useEffect(() => {
    setWh(uri ? WH[uri] ?? null : null);
  }, [uri]);
  if (!uri) {
    const s = box ?? still ?? 140;
    return <Image source={idx != null ? SPRITES[idx] : undefined} style={{ width: s, height: s }} contentFit="contain" tintColor={tint} />;
  }
  const onLoad = (e: { source?: { width: number; height: number } }) => {
    const s = e?.source;
    if (s && s.width && s.height) {
      WH[uri] = [s.width, s.height];
      setWh([s.width, s.height]);
    }
  };
  const onError = () => setK((x) => x + 1);
  // finché non si conoscono le misure: un riquadro fisso, lo sprite «contain»
  const fb = box ?? still ?? 140;
  const kk = wh ? (box ? Math.min(box / wh[0], box / wh[1]) : Math.min(scale, max / wh[0], max / wh[1])) : 0;
  const w = wh ? Math.round(wh[0] * kk) : fb;
  const h = wh ? Math.round(wh[1] * kk) : fb;
  const src = { uri };
  const img = (
    <View style={{ width: w, height: h }}>
      {tint ? (
        <>
          {/* invisibile: serve solo a leggere le misure e a sapere se il file c'è */}
          <Image source={src} style={{ position: 'absolute', width: w, height: h, opacity: 0 }} contentFit="contain" cachePolicy="disk" onLoad={onLoad} onError={onError} />
          <Image source={src} style={{ width: w, height: h }} contentFit="contain" cachePolicy="disk" tintColor={tint} />
        </>
      ) : (
        <Image source={src} style={{ width: w, height: h }} contentFit="contain" cachePolicy="disk" onLoad={onLoad} onError={onError} />
      )}
    </View>
  );
  return box ? <View style={{ width: box, height: box, alignItems: 'center', justifyContent: 'flex-end' }}>{img}</View> : img;
}
