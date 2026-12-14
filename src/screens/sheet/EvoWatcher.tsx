// Evoluzione fatta dal Master (bozza S7): sul dispositivo del giocatore arriva prima l'avviso «Cosa? … si sta evolvendo!»;
// quando lo apre parte la scena (una volta sola), poi si toglie il segno.
import { useMemo, useState } from 'react';
import { useMySheets, useSheetActions } from '../../state/store';
import { P, spByKey } from '../../core/db';
import { bonusEvo, newSheet, teamCount } from '../../core/rules';
import { useOverlay } from '../../ui/overlay';
import { EvoAnim } from '../../ui/fx/EvoAnim';
import { TrainAnim } from '../../ui/fx/TrainAnim';
import { canOpenSheet, requestOpenSheet } from '../../state/openSheet';
import { evoNewMoves } from './TrainSec';
import { EvoNotice } from './EvoNotice';

export function EvoWatcher() {
  const sheets = useMySheets();
  const { updateSheet, insertSheetAfter } = useSheetActions();
  const ov = useOverlay();
  const s = useMemo(() => sheets.find((x) => x.evoDone && P[x.evoDone.pi]), [sheets]);
  const r = useMemo(() => sheets.find((x) => x.rankDone), [sheets]);
  const [closing, setClosing] = useState<string | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  // salita di Rank decisa dal Master: avviso, poi la scena (il Rank è già cambiato)
  if ((!s || !s.evoDone) && r && r.rankDone && closing !== r.id) {
    const rd = r.rankDone;
    const ri = spByKey[r.sk];
    const end = () => {
      setClosing(r.id);
      updateSheet(r.id, (x) => void delete x.rankDone);
      setTimeout(() => {
        setClosing(null);
        setOpen(null);
      }, 600);
    };
    if (open !== r.id) return <EvoNotice key={'r' + r.id} name={r.name || r.species} fromIdx={ri} title={(r.name || r.species) + ' sta diventando più forte!'} onOpen={() => setOpen(r.id)} />;
    return <TrainAnim visible name={r.name || r.species} idx={ri} from={rd.from} cost={rd.cost} left={rd.left} onRankUp={() => {}} onClose={end} />;
  }
  if (!s || !s.evoDone || closing === s.id) return null;
  const d = s.evoDone;
  const fi = spByKey[d.fromSk];
  const done = () => {
    setClosing(s.id);
    updateSheet(s.id, (x) => void delete x.evoDone);
    // Nincada: con un posto libero in squadra arriva anche Shedinja
    const fromP = fi != null ? P[fi] : null;
    const gift = fromP ? bonusEvo(fromP) : null;
    if (gift != null && teamCount(sheets) < 6) {
      insertSheetAfter(s.id, newSheet(P[gift], teamCount(sheets)));
      ov.toast(P[gift].n + ' si è unito alla squadra!');
    }
    setTimeout(() => {
      setClosing(null);
      setOpen(null);
    }, 600);
  };
  if (open !== s.id) return <EvoNotice key={s.id} name={d.from} fromIdx={fi} onOpen={() => setOpen(s.id)} />;
  return (
    <EvoAnim
      visible
      fromName={d.from}
      toName={P[d.pi].n}
      fromIdx={fi}
      toIdx={d.pi}
      cost={s.evoDone.cost}
      newMoves={evoNewMoves(s, fi, d.pi)}
      newEntry={!sheets.some((x) => x.id !== s.id && x.owner === s.owner && spByKey[x.sk] === d.pi)}
      onEvolve={() => {}}
      onClose={done}
      onOpen={
        canOpenSheet()
          ? () => {
              done();
              requestOpenSheet(s.id);
            }
          : undefined
      }
    />
  );
}
