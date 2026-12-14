// Sincronizzazione col cloud, la parte di calcolo (senza rete): cosa mandare e cosa ricevere.
// Regola: ogni elemento (scheda o allenatore) ha un'impronta. Ricordiamo l'impronta dell'ultima versione
// già allineata col cloud ("sent"): se quella sul telefono è diversa, è una modifica da mandare.
// Se un elemento cambia in entrambi i posti, vince la modifica fatta su questo dispositivo.

export interface Item {
  id: string;
  /** dati da salvare (con la posizione nell'elenco in _pos) */
  data: Record<string, unknown>;
}
export interface Row {
  id: string;
  data: Record<string, unknown>;
  deleted: boolean;
  updated_at: string;
}
export interface KindState {
  /** data dell'ultima modifica ricevuta dal cloud */
  since: string;
  /** impronta di ogni elemento allineato col cloud */
  sent: Record<string, string>;
}
export const EMPTY_KIND: KindState = { since: '1970-01-01T00:00:00Z', sent: {} };

/** JSON con le chiavi in ordine: il database riordina le chiavi, l'impronta deve restare uguale */
export function canon(v: unknown): string {
  if (v === null || typeof v !== 'object') return JSON.stringify(v) ?? 'null';
  if (Array.isArray(v)) return '[' + v.map((x) => (x === undefined ? 'null' : canon(x))).join(',') + ']';
  const o = v as Record<string, unknown>;
  return (
    '{' +
    Object.keys(o)
      .filter((k) => o[k] !== undefined)
      .sort()
      .map((k) => JSON.stringify(k) + ':' + canon(o[k]))
      .join(',') +
    '}'
  );
}
/** impronta breve (non serve sicurezza, solo accorgersi dei cambiamenti) */
export function hash(v: unknown): string {
  const s = canon(v);
  let a = 5381,
    b = 52711;
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i);
    a = (a * 33) ^ c;
    b = (b * 33) ^ c;
  }
  return (a >>> 0).toString(36) + (b >>> 0).toString(36) + s.length.toString(36);
}

/** cosa mandare: elementi nuovi o cambiati, ed elementi cancellati sul telefono */
export function outgoing(items: Item[], st: KindState) {
  const up: { item: Item; h: string }[] = [];
  const here = new Set<string>();
  items.forEach((item) => {
    here.add(item.id);
    const h = hash(item.data);
    if (st.sent[item.id] !== h) up.push({ item, h });
  });
  const gone = Object.keys(st.sent).filter((id) => !here.has(id));
  return { up, gone };
}

/** applica le modifiche ricevute: restituisce il nuovo elenco (o null se non cambia nulla) e lo stato aggiornato */
export function incoming(items: Item[], rows: Row[], st: KindState): { items: Item[] | null; st: KindState } {
  const sent = { ...st.sent };
  let since = st.since;
  const by = new Map(items.map((i) => [i.id, i]));
  let changed = false;
  for (const r of rows) {
    if (r.updated_at > since) since = r.updated_at;
    const local = by.get(r.id);
    // modificato qui e non ancora mandato: vince il telefono (verrà mandato dopo)
    // (cancellato qui ma non ancora mandato: vince la cancellazione)
    const dirty = local ? hash(local.data) !== sent[r.id] : sent[r.id] !== undefined;
    if (dirty) {
      if (!local && r.deleted) delete sent[r.id];
      continue;
    }
    if (r.deleted) {
      delete sent[r.id];
      if (local) {
        by.delete(r.id);
        changed = true;
      }
      continue;
    }
    const h = hash(r.data);
    sent[r.id] = h;
    if (!local || hash(local.data) !== h) {
      by.set(r.id, { id: r.id, data: r.data });
      changed = true;
    }
  }
  if (!changed) return { items: null, st: { since, sent } };
  const pos = (i: Item) => (typeof i.data._pos === 'number' ? i.data._pos : 1e9);
  const out = [...by.values()].map((x, k) => ({ x, k })).sort((p, q) => pos(p.x) - pos(q.x) || p.k - q.k).map((p) => p.x);
  return { items: out, st: { since, sent } };
}

/** prepara gli elementi da un elenco dell'app, con la posizione (e campi in più, che non tornano nell'app) */
export function toItems<T extends { id: string }>(list: T[], extra?: (x: T) => Record<string, unknown>): Item[] {
  return list.map((x, i) => ({ id: x.id, data: { ...(JSON.parse(JSON.stringify(x)) as Record<string, unknown>), _pos: i, ...(extra ? extra(x) : {}) } }));
}
/** riporta gli elementi nel formato dell'app (senza la posizione) */
export function fromItems<T>(items: Item[]): T[] {
  return items.map((i) => {
    const { _pos, _lobby, ...rest } = i.data;
    void _pos;
    void _lobby;
    return rest as T;
  });
}
