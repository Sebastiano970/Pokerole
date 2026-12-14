// Stato dell'app: carica i dati salvati e monta impostazioni e schede.
// useStore() unisce tutto per comodità; nei componenti nuovi preferisci gli hook mirati:
// useColors / useSettings (tema, lingua) e useSheets / useSheetActions (schede).
import { createContext, type ReactNode, useContext, useEffect, useState } from 'react';
import type { Sheet } from '../core/types';
import { type InitialSettings, type Settings, SettingsProvider, useSettings } from './settings';
import { parseSheets } from '../core/saved';
import { type SheetActions, SheetsProvider, useSheetActions, useSheets } from './sheets';
import { KEYS, readAll, write } from './storage';
import { BattleProvider } from './battle';
import { CloudProvider } from './cloud';
import { freshTrainers, parseTrainers, TrainerProvider, type TrainersState, useTrainer } from './trainer';
import { type BattleState, EMPTY_BATTLE, parseBattle } from '../core/battle';

export { useColors, useSettings, useScocca, type ThemeMode } from './settings';
export { useEncounters, useGroupOf, useMySheets, useSheet, useSheetActions, useSheets } from './sheets';
export { useBattle } from './battle';
export { useCloud } from './cloud';
export { useTrainer } from './trainer';

export type Store = Settings & SheetActions & { ready: boolean; sheets: Sheet[] };

export function StoreProvider({ children }: { children: ReactNode }) {
  const [boot, setBoot] = useState<{ settings: InitialSettings; sheets: Sheet[]; battle: BattleState; trainer: TrainersState } | null>(null);
  useEffect(() => {
    readAll()
      .then((d) => {
        const trainer = parseTrainers(d.trainer);
        // primo avvio: l'allenatore nuovo si salva subito, così al prossimo avvio è lo stesso (stesso id anche nel cloud)
        if (!d.trainer) write(KEYS.trainer, JSON.stringify({ v: 2, ...trainer }));
        setBoot({ settings: d, sheets: parseSheets(d.sheets), battle: parseBattle(d.battle), trainer });
      })
      // primo avvio o dati illeggibili: si parte da zero
      .catch(() => setBoot({ settings: { lang: null, theme: null, master: null }, sheets: [], battle: EMPTY_BATTLE, trainer: freshTrainers() }));
  }, []);
  const settings = boot?.settings ?? { lang: null, theme: null, master: null };
  return (
    <SettingsProvider key={boot ? 'ready' : 'boot'} initial={settings}>
      <TrainerProvider key={boot ? 'ready' : 'boot'} initial={boot?.trainer ?? freshTrainers()}>
        <OwnedSheets key={boot ? 'ready' : 'boot'} initial={boot?.sheets ?? []}>
          <BattleProvider key={boot ? 'ready' : 'boot'} initial={boot?.battle ?? EMPTY_BATTLE}>
            {/* il cloud parte solo coi dati già caricati (mai confrontarlo con un elenco vuoto) */}
            {boot ? (
              <CloudProvider>
                <Ready.Provider value>{children}</Ready.Provider>
              </CloudProvider>
            ) : (
              <Ready.Provider value={false}>{children}</Ready.Provider>
            )}
          </BattleProvider>
        </OwnedSheets>
      </TrainerProvider>
    </SettingsProvider>
  );
}

const Ready = createContext(false);

/** le schede sanno chi è l'allenatore in gioco: ognuno ha i suoi Pokémon */
function OwnedSheets({ initial, children }: { initial: Sheet[]; children: ReactNode }) {
  const { t, list } = useTrainer();
  return (
    <SheetsProvider initial={initial} owner={t.id} owners={list.map((x) => x.id).join(',')}>
      {children}
    </SheetsProvider>
  );
}

/** tutto insieme: impostazioni, schede e azioni */
export function useStore(): Store {
  const settings = useSettings();
  const sheets = useSheets();
  const actions = useSheetActions();
  const ready = useContext(Ready);
  return { ...settings, ...actions, sheets, ready };
}
