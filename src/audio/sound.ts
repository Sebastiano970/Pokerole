// Suoni dell'app. Tutto l'audio passa da qui, così se cambia la libreria si modifica un solo file.
import { type AudioPlayer, createAudioPlayer, setAudioModeAsync } from 'expo-audio';
import { animVolume, cryVolume, livePrefs } from '../core/prefs';
import { cryLoad, cryNow } from '../data/cries';

export const SOUNDS = {
  /** evoluzione (Diamante/Perla) accorciata: colpo iniziale, ripresa, silenzio, trombe (≈10,5 s) */
  evolution: require('../../assets/sound/evolution.mp3'),
  /** due battute del tema dell'evoluzione che si ripetono senza stacchi, dopo le trombe */
  evolutionLoop: require('../../assets/sound/evolution_loop.wav'),
  /** cattura (bozza V3): lancio, rimbalzo, scossone, «click», fanfara, colpo della sfera rotta */
  throw: require('../../assets/sound/battle_throw.mp3'),
  drop: require('../../assets/sound/battle_ball_drop.mp3'),
  shake: require('../../assets/sound/battle_ball_shake.mp3'),
  confirmed: require('../../assets/sound/se_ball_catch_confirmed.mp3'),
  success: require('../../assets/sound/success.mp3'),
  hit: require('../../assets/sound/hit.mp3'),
  /** schivata (bozza V1) */
  dodge: require('../../assets/sound/dodge.mp3'),
  /** musica dopo la cattura riuscita, in ripetizione finché si chiude (bozza V3) */
  after: require('../../assets/sound/after.mp3'),
} as const;

/** secondi del brano montato: servono per sincronizzare le animazioni */
export const EVOLUTION_CUE = {
  /** inizio del silenzio prima della fanfara: qui va il lampo */
  flash: 5.6,
  /** partono le trombe: qui appare il nuovo Pokémon */
  fanfare: 6.0,
  /** finiscono le trombe: da qui riparte il tema in ripetizione */
  end: 9.9,
} as const;

let modeSet = false;

export interface Sound {
  /** ferma (con una breve dissolvenza se fadeMs > 0) */
  stop: (fadeMs?: number) => void;
  seek: (seconds: number) => void;
}

/** riproduce un suono; se l'audio non è disponibile non fa niente */
export function play(asset: number | string, opt: { volume?: number; loop?: boolean; fadeInMs?: number; /** secondo da cui partire */ startAt?: number; /** è un verso: segue «Versi dei Pokémon» */ cry?: boolean } = {}): Sound {
  // Impostazioni → Suoni e vibrazione: suoni spenti o volume
  const vol = (opt.cry ? cryVolume : animVolume)(livePrefs(), opt.volume ?? 0.9);
  if (vol <= 0) return { stop: () => {}, seek: () => {} };
  let p: AudioPlayer | null = null;
  let fadeT: ReturnType<typeof setInterval> | null = null;
  /** salto chiesto prima che il file fosse pronto */
  let pendingSeek: number | null = opt.startAt ?? null;
  const ramp = (from: number, to: number, ms: number, done?: () => void) => {
    if (fadeT) clearInterval(fadeT);
    const steps = Math.max(1, Math.round(ms / 30));
    let k = 0;
    fadeT = setInterval(() => {
      k++;
      if (p) p.volume = from + ((to - from) * k) / steps;
      if (k >= steps) {
        if (fadeT) clearInterval(fadeT);
        fadeT = null;
        done?.();
      }
    }, 30);
  };
  try {
    if (!modeSet) {
      modeSet = true;
      setAudioModeAsync({ playsInSilentMode: true, shouldRouteThroughEarpiece: false, interruptionMode: 'duckOthers' }).catch(() => {});
    }
    p = createAudioPlayer(asset);
    p.loop = !!opt.loop;
    p.volume = opt.fadeInMs ? 0 : vol;
    const pl = p;
    const start = () => {
      if (p !== pl) return; // già fermato
      // prima il salto e poi il via, così non si sente l'inizio del brano
      if (pendingSeek != null) pl.seekTo(pendingSeek);
      pendingSeek = null;
      pl.play();
      if (opt.fadeInMs) ramp(0, vol, opt.fadeInMs);
    };
    // su Android play() chiamato prima che il file sia caricato a volte non parte:
    // si aspetta che sia pronto (la prima volta il caricamento dura pochi millesimi)
    if (pl.isLoaded === false && typeof pl.addListener === 'function') {
      const sub = pl.addListener('playbackStatusUpdate', (st) => {
        if (!st.isLoaded) return;
        sub.remove();
        start();
      });
    } else start();
  } catch {
    p = null;
  }
  const kill = () => {
    try {
      p?.pause();
      p?.remove();
    } catch {
      // già fermato
    }
    p = null;
  };
  return {
    stop: (fadeMs = 0) => {
      if (!p) return;
      if (fadeMs > 0) ramp(p.volume, 0, fadeMs, kill);
      else kill();
    },
    seek: (s) => {
      try {
        if (p && p.isLoaded === false) pendingSeek = s;
        else p?.seekTo(s);
      } catch {
        // niente
      }
    },
  };
}

/** solo le trombe dell'evoluzione (≈4 s): per la cattura riuscita e la salita di Rank */
export function playFanfare(): Sound {
  const s = play(SOUNDS.evolution, { startAt: EVOLUTION_CUE.fanfare });
  const t = setTimeout(() => s.stop(300), (EVOLUTION_CUE.end - EVOLUTION_CUE.fanfare) * 1000);
  return {
    stop: (ms) => {
      clearTimeout(t);
      s.stop(ms);
    },
    seek: s.seek,
  };
}

/** verso del Pokémon con quel numero del Pokédex (1–1025); niente se non c'è */
export function playCry(dex: number | null | undefined, volume = 0.85): Sound {
  if (dex == null || dex < 1 || dex > 1025) return { stop: () => {}, seek: () => {} };
  const now = cryNow(dex);
  if (now) return play(now, { volume, cry: true });
  // la prima volta il verso si scarica dal sito: suona solo se arriva in fretta, altrimenti resta salvato per la prossima
  let inner: Sound | null = null;
  let off = false;
  const t0 = Date.now();
  cryLoad(dex).then((u) => {
    if (u && !off && Date.now() - t0 < 2500) inner = play(u, { volume, cry: true });
  });
  return {
    stop: (ms) => {
      off = true;
      inner?.stop(ms);
    },
    seek: (s) => inner?.seek(s),
  };
}

/** scarica in anticipo i versi (es. quando inizia una lotta), così poi suonano subito */
export function prefetchCries(list: (number | null | undefined)[]) {
  list.forEach((n) => {
    if (n != null && n >= 1 && n <= 1025 && !cryNow(n)) cryLoad(n);
  });
}
