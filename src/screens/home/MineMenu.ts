// Azioni sulle miniature della lista Squadra e Box: menu col tasto destro (o tenendo premuto su PC)
// e «Cura la squadra» del Centro Pokémon
import { useSheetActions, useMySheets } from '../../state/store';
import { useNav } from '../../state/nav';
import { useOverlay } from '../../ui/overlay';
import { type MenuItem, useContextMenu } from '../../ui/contextMenu';
import { exportSheets } from '../../core/backup';
import { hpMax, rid, wpMax } from '../../core/rules';
import type { Sheet } from '../../core/types';

export function useTileActions({ picking, teamTotal, nTrainers, setMoving }: { picking: boolean; teamTotal: number; nTrainers: number; setMoving: (ids: string[]) => void }) {
  const menu = useContextMenu();
  const nav = useNav();
  const ov = useOverlay();
  const sheets = useMySheets();
  const { updateSheet, addSheets, deleteSheet } = useSheetActions();
  const tileMenu = (s: Sheet, e: { nativeEvent: { pageX: number; pageY: number } }) => {
    if (!menu || picking) return;
    const items: MenuItem[] = [{ label: 'Apri', onPress: () => nav.push({ name: 'sheet', id: s.id }) }];
    if (nav.pane) items.push({ label: 'Apri accanto', onPress: () => nav.openBeside({ name: 'sheet', id: s.id }) });
    if (s.wild) {
      items.push(
        {
          label: 'Catturato',
          sep: true,
          onPress: () => {
            const tm = teamTotal < 6;
            updateSheet(s.id, (x) => {
              x.wild = false;
              x.team = tm;
            });
            ov.toast(s.name + ' è stato catturato! ' + (tm ? 'È in squadra.' : 'La squadra è piena: è nel PC.'));
          },
        },
        { label: 'Scappato', onPress: () => ov.confirm(s.name + ' è scappato?', "L'incontro finisce e la sua scheda viene cancellata.", 'È scappato', () => deleteSheet(s.id)) },
        { label: 'Sconfitto', danger: true, onPress: () => ov.confirm(s.name + ' è stato sconfitto?', "L'incontro finisce e la sua scheda viene cancellata.", 'È stato sconfitto', () => deleteSheet(s.id), true) },
      );
    } else {
      items.push({
        label: s.team ? 'Manda nel Box' : 'Metti in squadra',
        sep: true,
        onPress: () => {
          if (!s.team && teamTotal >= 6) return ov.toast('La squadra ha già 6 Pokémon: mandane prima uno nel PC.');
          updateSheet(s.id, (x) => (x.team = !s.team));
          ov.toast(s.team ? s.name + ' è stato mandato nel PC.' : s.name + ' è ora in squadra.');
        },
      });
      if (nTrainers > 1) items.push({ label: 'Sposta a un altro allenatore', onPress: () => setMoving([s.id]) });
    }
    items.push(
      {
        label: 'Esporta',
        sep: !!s.wild,
        onPress: async () => {
          try {
            if (await exportSheets([s])) ov.toast('Scheda di ' + s.name + ' esportata');
          } catch (err) {
            ov.toast('Esportazione non riuscita: ' + (err instanceof Error ? err.message : String(err)));
          }
        },
      },
      {
        label: 'Duplica',
        onPress: () => {
          addSheets([{ ...JSON.parse(JSON.stringify(s)), id: rid(), name: s.name + ' (copia)', team: false }]);
          ov.toast('Copia di ' + s.name + ' creata nel PC.');
        },
      },
      { label: 'Elimina', danger: true, sep: true, onPress: () => ov.confirm('Eliminare ' + s.name + '?', 'La scheda viene cancellata definitivamente.', 'Elimina', () => deleteSheet(s.id), true) },
    );
    menu(e, items);
  };

  const heal = () =>
    ov.confirm('Centro Pokémon', 'Curare tutta la squadra? PS e Volontà tornano al massimo e vengono tolte tutte le condizioni.', 'Cura la squadra', () => {
      const tm = sheets.filter((s) => s.team);
      tm.forEach((s) =>
        updateSheet(s.id, (x) => {
          x.hp = hpMax(x);
          x.wp = wpMax(x);
          x.cond = {};
          x.ignored = 0;
        }),
      );
      ov.toast('La squadra è in perfetta forma! (' + tm.length + ' Pokémon curati)');
    });
  return { tileMenu, heal };
}
