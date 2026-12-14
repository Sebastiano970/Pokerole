// Impostazioni: lingua, tema e modalità Master. Cambiano di rado, quindi stanno in un contesto a parte
import { createContext, useEffect, useRef, type ReactNode, useContext, useMemo, useState } from 'react';
import { AccessibilityInfo, useColorScheme } from 'react-native';
import type { Lang } from '../core/i18n';
import { DARK, LIGHT, type Palette } from '../ui/theme';
import { KEYS, write } from './storage';
import { parsePrefs, type Prefs, setLivePrefs, shellOf } from '../core/prefs';

export type ThemeMode = 'light' | 'dark' | 'system';
/** «app»: l'app tira e conta i successi · «live»: si tirano i dadi veri al tavolo */
export type RollMode = 'app' | 'live';
/** ingressi e uscite delle app: completi, ridotti (dissolvenza veloce) o saltati */
export type MotionMode = 'full' | 'reduced' | 'off';
/** quando si vede l'accensione */
export type BootMode = 'always' | 'daily' | 'never';

export interface Settings {
  lang: Lang;
  setLang: (l: Lang) => void;
  mode: ThemeMode;
  setMode: (m: ThemeMode) => void;
  /** modalità Master (Master): vede anche il generatore di selvatici e gli incontri */
  master: boolean;
  setMaster: (v: boolean) => void;
  /** l'interruttore del Master nel menu è nascosto: compare dopo 5 cambi di tema di fila */
  masterShown: boolean;
  revealMaster: () => void;
  /** modalità dei tiri (si sceglie solo in Impostazioni → Tiri) */
  rollMode: RollMode;
  setRollMode: (m: RollMode) => void;
  /** scelta dell'utente; se il telefono chiede meno movimento vale «ridotte» */
  motion: MotionMode;
  setMotion: (m: MotionMode) => void;
  /** animazioni da usare davvero (scelta + impostazione del telefono) */
  motionNow: MotionMode;
  boot: BootMode;
  setBoot: (m: BootMode) => void;
  /** giorno (AAAA-MM-GG) dell'ultima accensione mostrata */
  bootDay: string;
  /** il tema segue il telefono (Impostazioni → Aspetto → Automatico) */
  autoTheme: boolean;
  setAutoTheme: (v: boolean) => void;
  /** preferenze del telefono: suoni, volume, vibrazione, tocco per saltare, qualità foto */
  prefs: Prefs;
  setPref: <K extends keyof Prefs>(k: K, v: Prefs[K]) => void;
  /** colori del tema attivo */
  c: Palette;
}

const Ctx = createContext<Settings | null>(null);

export interface InitialSettings {
  lang: string | null;
  theme: string | null;
  master?: string | null;
  rolls?: string | null;
  motion?: string | null;
  boot?: string | null;
  bootDay?: string | null;
  prefs?: string | null;
}

export function SettingsProvider({ initial, children }: { initial: InitialSettings; children: ReactNode }) {
  const scheme = useColorScheme();
  const [lang, setLangS] = useState<Lang>(initial.lang === 'en' ? 'en' : 'it');
  /*
   * Tema: di base segue il telefono (modalità notte di sistema → notte).
   * Con «Automatico» segue il telefono; cambiandolo a mano (capsula) l'automatico si spegne e la scelta resta.
   * Le scelte vecchie ("light@dark") valgono finché il telefono non cambia modalità.
   * Si salva come "scelta@tema del telefono in quel momento" (es. "light@dark").
   */
  // con «Automatico» spento la scelta resta fissa: si salva come "light!" o "dark!"
  const [pinned, setPinned] = useState(() => /^(light|dark)!$/.test(initial.theme || ''));
  const [mode, setModeS] = useState<ThemeMode>(() => {
    const th = initial.theme || '';
    if (/^(light|dark)!$/.test(th)) return th.slice(0, -1) as ThemeMode;
    const [m, sys] = th.split('@');
    return (m === 'light' || m === 'dark') && sys && sys === (scheme === 'dark' ? 'dark' : 'light') ? m : 'system';
  });
  const sysNow = scheme === 'dark' ? 'dark' : 'light';
  const lastSys = useRef(sysNow);
  useEffect(() => {
    if (lastSys.current === sysNow) return;
    lastSys.current = sysNow;
    if (pinned) return;
    setModeS('system');
    write(KEYS.theme, 'system');
  }, [sysNow, pinned]);

  const [master, setMasterS] = useState(initial.master === '1');
  const [shown, setShown] = useState(false);
  const [rollMode, setRollModeS] = useState<RollMode>(initial.rolls === 'live' ? 'live' : 'app');
  const [motion, setMotionS] = useState<MotionMode>(initial.motion === 'reduced' || initial.motion === 'off' ? initial.motion : 'full');
  const [boot, setBootS] = useState<BootMode>(initial.boot === 'daily' || initial.boot === 'never' ? initial.boot : 'always');
  const [prefs, setPrefsS] = useState<Prefs>(() => parsePrefs(initial.prefs));
  useEffect(() => setLivePrefs(prefs), [prefs]);
  const [lessMotion, setLessMotion] = useState(false);
  useEffect(() => {
    AccessibilityInfo.isReduceMotionEnabled().then(setLessMotion).catch(() => {});
    const sub = AccessibilityInfo.addEventListener('reduceMotionChanged', setLessMotion);
    return () => sub.remove();
  }, []);
  const value = useMemo<Settings>(() => {
    const dark = mode === 'system' ? scheme === 'dark' : mode === 'dark';
    return {
      lang, mode, master, rollMode, motion, boot,
      bootDay: initial.bootDay || '',
      motionNow: motion === 'full' && lessMotion ? 'reduced' : motion,
      setMotion: (m) => {
        setMotionS(m);
        write(KEYS.motion, m);
      },
      setBoot: (m) => {
        setBootS(m);
        write(KEYS.boot, m);
      },
      setRollMode: (m) => {
        setRollModeS(m);
        write(KEYS.rolls, m);
      },
      masterShown: shown || master,
      revealMaster: () => setShown(true),
      setMaster: (v) => {
        setMasterS(v);
        write(KEYS.master, v ? '1' : '0');
      },
      c: dark ? DARK : LIGHT,
      setLang: (l) => {
        setLangS(l);
        write(KEYS.lang, l);
      },
      // cambiando a mano l'automatico si spegne (la scelta resta finché non lo riaccendi)
      setMode: (m) => {
        setModeS(m);
        setPinned(m !== 'system');
        write(KEYS.theme, m === 'system' ? 'system' : m + '!');
      },
      autoTheme: mode === 'system',
      setAutoTheme: (v) => {
        if (v) {
          setPinned(false);
          setModeS('system');
          write(KEYS.theme, 'system');
        } else {
          const m: ThemeMode = scheme === 'dark' ? 'dark' : 'light';
          setPinned(true);
          setModeS(m);
          write(KEYS.theme, m + '!');
        }
      },
      prefs,
      setPref: (k, v) =>
        setPrefsS((p) => {
          const n = { ...p, [k]: v };
          write(KEYS.prefs, JSON.stringify(n));
          setLivePrefs(n);
          return n;
        }),
    };
  }, [lang, mode, scheme, master, shown, rollMode, motion, boot, lessMotion, initial.bootDay, pinned, prefs]);

  // nel browser: dice al browser quale tema sta usando l'app, così non la scurisce da solo
  // (Samsung Internet e Chrome con il "tema scuro per i siti" scuriscono le pagine che non lo dichiarano)
  const isDark = mode === 'system' ? scheme === 'dark' : mode === 'dark';
  useEffect(() => {
    const doc = (globalThis as unknown as { document?: { documentElement: { style: Record<string, string>; dataset: Record<string, string> }; querySelector: (s: string) => { setAttribute: (k: string, v: string) => void } | null; head: { appendChild: (n: unknown) => void }; createElement: (t: string) => { setAttribute: (k: string, v: string) => void } } }).document;
    if (!doc) return;
    const v = isDark ? 'dark' : 'light';
    doc.documentElement.dataset.theme = v;
    doc.documentElement.style.colorScheme = 'only ' + v;
    let m = doc.querySelector('meta[name="color-scheme"]');
    if (!m) {
      m = doc.createElement('meta');
      m.setAttribute('name', 'color-scheme');
      doc.head.appendChild(m);
    }
    m.setAttribute('content', 'only ' + v);
    const tc = doc.querySelector('meta[name="theme-color"]');
    if (tc) tc.setAttribute('content', isDark ? '#0B1620' : '#EEF5F8');
  }, [isDark]);

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useSettings(): Settings {
  const s = useContext(Ctx);
  if (!s) throw new Error('SettingsProvider mancante');
  return s;
}
/** solo i colori del tema: il modo più leggero per colorare un componente */
export const useColors = () => useSettings().c;

/** la scocca scelta in Impostazioni → Aspetto: { name, main (guscio), roto, hi, lo } */
export function useScocca() {
  const { prefs } = useSettings();
  const [name, main, roto, hi, lo] = shellOf(prefs);
  return { name, main, roto, hi, lo };
}
