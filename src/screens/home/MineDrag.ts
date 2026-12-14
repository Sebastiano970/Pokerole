// Trascinamento delle miniature nella lista Squadra e Box: la miniatura segue il dito, le altre le fanno posto,
// la lista scorre da sola ai bordi e al rilascio si salva il nuovo ordine (e l'eventuale passaggio squadra ↔ Box).
import { type ComponentRef, useEffect, useRef, useState } from 'react';
import { Animated, type GestureResponderEvent, ScrollView } from 'react-native';
import { impact, ImpactStyle } from '../../ui/haptics';
import { useSheetActions } from '../../state/store';
import { swipeGuard } from '../../ui/swipeGuard';
import { useNav } from '../../state/nav';
import { useOverlay } from '../../ui/overlay';
import { EASE_OUT } from '../../ui/motion';
import type { Sheet } from '../../core/types';
import { TILE_H } from './SheetTile';
import { GAP } from './MineParts';

export type Sec = 'team' | 'pc';

export function useTileDrag({ q, filtered, sheets, byId, teamTotal, COLS, tw, W, WH, bottom }: {
  /** testo cercato: con un filtro attivo non si riordina */
  q: string;
  filtered: Sheet[];
  sheets: Sheet[];
  byId: Record<string, Sheet>;
  teamTotal: number;
  /** colonne e larghezza delle miniature */
  COLS: number;
  tw: number;
  /** larghezza e altezza dell'elenco */
  W: number;
  WH: number;
  /** spazio coperto dalla barra in basso */
  bottom: number;
}) {
  const nav = useNav();
  const ov = useOverlay();
  const { reorder } = useSheetActions();
  const lastDragEnd = useRef(0);
  /* ordine locale durante il trascinamento */
  const [drag, setDrag] = useState<{ id: string; order: Record<Sec, string[]> } | null>(null);
  const order: Record<Sec, string[]> = drag
    ? drag.order
    : { team: filtered.filter((s) => s.team).map((s) => s.id), pc: filtered.filter((s) => !s.team).map((s) => s.id) };

  const scrollRef = useRef<ComponentRef<typeof ScrollView>>(null);
  const scrollY = useRef(0);
  const scrollMax = useRef({ content: 0, view: 0 });
  const gridY = useRef<Record<Sec, number>>({ team: 0, pc: 0 });
  const ghost = useRef(new Animated.ValueXY()).current;
  const ghostScale = useRef(new Animated.Value(1)).current;
  const dragRef = useRef(drag);
  dragRef.current = drag;
  /*
   * Geometria del trascinamento, fissata all'inizio: dove parte la squadra, quanto spazio c'è tra la squadra e il Box.
   * Durante il trascinamento la posizione del Box si CALCOLA dal numero di schede in squadra invece di aspettare
   * il ridisegno: così una scheda che cambia sezione non rimbalza avanti e indietro.
   */
  const geo = useRef({ teamY: 0, gap: 0 });
  const finger = useRef({ x: 0, y: 0 });
  const auto = useRef<ReturnType<typeof setInterval> | null>(null);
  const ROW = TILE_H + GAP;
  const gridH = (n: number) => (n ? Math.ceil(n / COLS) * ROW - GAP : 70);
  const secY = (sec: Sec, teamLen: number) => (sec === 'team' ? geo.current.teamY : geo.current.teamY + gridH(teamLen) + geo.current.gap);
  useEffect(() => () => {
    if (auto.current) clearInterval(auto.current);
  }, []);

  /*
   * La miniatura si muove dello STESSO spostamento del dito dall'inizio del trascinamento (differenze, non posizioni
   * assolute): così non conta come Android misura lo schermo (barra di stato, bordi), resta sempre sotto il dito.
   */
  const start = useRef({ px: 0, py: 0, gx: 0, gy: 0 });
  const startDrag = (id: string, e: GestureResponderEvent) => {
    if (q) return; // con un filtro attivo l'ordine non è completo
    const { pageX, pageY } = e.nativeEvent;
    const ord = { team: order.team.slice(), pc: order.pc.slice() };
    geo.current = { teamY: gridY.current.team, gap: Math.max(0, gridY.current.pc - gridY.current.team - gridH(ord.team.length)) };
    const sec: Sec = ord.team.includes(id) ? 'team' : 'pc';
    const idx = ord[sec].indexOf(id);
    // posizione della miniatura dentro l'elenco visibile (la lista parte dal bordo alto di questo componente)
    const gx = 16 + (idx % COLS) * (tw + GAP);
    const gy = secY(sec, ord.team.length) + Math.floor(idx / COLS) * ROW - scrollY.current;
    start.current = { px: pageX, py: pageY, gx, gy };
    finger.current = { x: pageX, y: pageY };
    ghost.setValue({ x: gx, y: gy });
    swipeGuard.block = true; // niente cambio di pagina mentre trascini
    impact(ImpactStyle.Medium);
    ghostScale.setValue(1);
    Animated.spring(ghostScale, { toValue: 1.06, useNativeDriver: true, speed: 30 }).start();
    dragRef.current = { id, order: ord };
    setDrag(dragRef.current);
    // scorrimento automatico: continua anche col dito fermo vicino ai bordi
    if (auto.current) clearInterval(auto.current);
    auto.current = setInterval(autoScroll, 16);
    // nel browser il mouse può uscire dall'elenco (verso il pannello di destra): lo seguiamo su tutta la finestra
    const w = globalThis as unknown as { addEventListener?: Function; removeEventListener?: Function };
    if (w.addEventListener && w.removeEventListener && (globalThis as { document?: unknown }).document) {
      const mv = (ev: { clientX: number; clientY: number }) => update(ev.clientX, ev.clientY);
      // col dito (telefono e tablet nel browser) il browser vorrebbe scorrere la pagina: lo blocchiamo finché trascini
      const noScroll = (ev: { cancelable?: boolean; preventDefault: () => void }) => ev.cancelable && ev.preventDefault();
      const up = () => {
        w.removeEventListener!('pointermove', mv);
        w.removeEventListener!('pointerup', up);
        w.removeEventListener!('pointercancel', up);
        w.removeEventListener!('touchmove', noScroll);
        onDropRef.current();
      };
      w.addEventListener('pointermove', mv);
      w.addEventListener('pointerup', up);
      w.addEventListener('pointercancel', up);
      w.addEventListener('touchmove', noScroll, { passive: false });
    }
  };

  /** posizione della miniatura nell'elenco visibile */
  const ghostAt = () => ({ x: start.current.gx + finger.current.x - start.current.px, y: start.current.gy + finger.current.y - start.current.py });

  /** dove cadrebbe la miniatura: si guarda il suo centro, non il dito */
  const slotAt = (d: { id: string; order: Record<Sec, string[]> }): { sec: Sec; idx: number } => {
    const g0 = ghostAt();
    const cx = g0.x + tw / 2;
    const cy = g0.y + TILE_H / 2 + scrollY.current;
    const from: Sec = d.order.team.includes(d.id) ? 'team' : 'pc';
    // confine tra le due sezioni a metà dello spazio tra loro, con un margine per non scattare avanti e indietro
    const border = geo.current.teamY + gridH(d.order.team.length) + geo.current.gap / 2;
    const sec: Sec = from === 'team' ? (cy > border + 24 ? 'pc' : 'team') : cy < border - 24 ? 'team' : 'pc';
    const len = d.order.team.length - (from === 'team' && sec === 'pc' ? 1 : 0);
    const row = Math.max(0, Math.floor((cy - secY(sec, len)) / ROW));
    const col = Math.max(0, Math.min(COLS - 1, Math.floor((cx - 16 + GAP / 2) / (tw + GAP))));
    return { sec, idx: row * COLS + col };
  };

  const update = (pageX: number, pageY: number) => {
    const d = dragRef.current;
    if (!d) return;
    finger.current = { x: pageX, y: pageY };
    ghost.setValue(ghostAt());
    const { sec, idx } = slotAt(d);
    const from: Sec = d.order.team.includes(d.id) ? 'team' : 'pc';
    const curIdx = d.order[from].indexOf(d.id);
    const n = { team: d.order.team.filter((x) => x !== d.id), pc: d.order.pc.filter((x) => x !== d.id) };
    const at = Math.min(idx, n[sec].length);
    if (sec === from && at === curIdx) return;
    n[sec].splice(at, 0, d.id);
    dragRef.current = { id: d.id, order: n };
    setDrag(dragRef.current);
  };

  const onMove = (e: GestureResponderEvent) => update(e.nativeEvent.pageX, e.nativeEvent.pageY);

  /** se la miniatura arriva al bordo alto o sopra la barra in basso, la lista scorre da sola (più veloce quanto più sei vicino) */
  function autoScroll() {
    if (!dragRef.current) return;
    const g0 = ghostAt();
    const viewH = scrollMax.current.view || WH;
    // si scorre solo dopo che il dito si è mosso davvero verso il bordo (non appena parte il trascinamento)
    const moved = Math.abs(finger.current.y - start.current.py);
    if (moved < 24) return;
    const upEdge = 30;
    const downEdge = viewH - (bottom); // la barra in basso copre la fine della lista
    let v = 0;
    if (g0.y < upEdge) v = -Math.min(18, (upEdge - g0.y) / 6 + 3);
    else if (g0.y + TILE_H > downEdge) v = Math.min(18, (g0.y + TILE_H - downEdge) / 6 + 3);
    if (!v) return;
    const max = Math.max(0, scrollMax.current.content - viewH);
    const ny = Math.max(0, Math.min(max, scrollY.current + v));
    if (ny === scrollY.current) return;
    scrollY.current = ny;
    scrollRef.current?.scrollTo({ y: ny, animated: false });
    update(finger.current.x, finger.current.y);
  }

  const onDrop = () => {
    const d = dragRef.current;
    if (!d) return;
    dragRef.current = null; // evita doppie chiamate (rilascio + fine tocco)
    if (auto.current) clearInterval(auto.current);
    auto.current = null;
    swipeGuard.block = false;
    lastDragEnd.current = Date.now();
    // su PC: lasciata a destra dell'elenco, la scheda si apre nel pannello (accanto se ce n'è già una aperta)
    if (nav.desk && ghostAt().x > W - tw * 0.35) {
      setDrag(null);
      if (nav.pane) nav.openBeside({ name: 'sheet', id: d.id });
      else nav.push({ name: 'sheet', id: d.id });
      return;
    }
    // la miniatura "atterra" nel suo posto, poi si salva il nuovo ordine
    const sec: Sec = d.order.team.includes(d.id) ? 'team' : 'pc';
    const idx = d.order[sec].indexOf(d.id);
    const tx = 16 + (idx % COLS) * (tw + GAP);
    const ty = secY(sec, d.order.team.length) + Math.floor(idx / COLS) * ROW - scrollY.current;
    Animated.parallel([
      Animated.timing(ghost, { toValue: { x: tx, y: ty }, duration: 200, easing: EASE_OUT, useNativeDriver: true }),
      Animated.timing(ghostScale, { toValue: 1, duration: 200, easing: EASE_OUT, useNativeDriver: true }),
    ]).start(() => commit(d));
  };

  const onDropRef = useRef(onDrop);
  onDropRef.current = onDrop;

  const commit = (d: { id: string; order: Record<Sec, string[]> }) => {
    setDrag(null);
    const s = byId[d.id];
    const wantTeam = d.order.team.includes(d.id);
    let team = new Set(d.order.team);
    if (s && wantTeam && !s.team && teamTotal >= 6) {
      ov.toast('La squadra ha già 6 Pokémon: mandane prima uno nel PC.');
      team = new Set(sheets.filter((x) => x.team).map((x) => x.id));
    } else if (s && wantTeam !== !!s.team) {
      ov.toast(wantTeam ? s.name + ' è ora in squadra (' + (teamTotal + 1) + '/6).' : s.name + ' è stato mandato nel PC.');
    }
    reorder([...d.order.team, ...d.order.pc], team);
  };

  return { drag, dragRef, order, ghost, ghostScale, scrollRef, scrollY, scrollMax, gridY, startDrag, onMove, onDrop, lastDragEnd };
}
