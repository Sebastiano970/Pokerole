// Test della sincronizzazione (solo calcolo, senza rete)
import { canon, EMPTY_KIND, fromItems, hash, incoming, outgoing, toItems } from '../src/core/sync';
let fails = 0;
const ok = (c: boolean, m: string) => { if (!c) { fails++; console.log('FALLITO: ' + m); } };

ok(canon({ b: 1, a: [1, { d: 2, c: 3 }] }) === canon({ a: [1, { c: 3, d: 2 }], b: 1 }), 'ordine chiavi');
ok(hash({ a: 1, x: undefined }) === hash({ a: 1 }), 'undefined ignorati');

type S = { id: string; v: number };
const A: S[] = [{ id: 'a', v: 1 }, { id: 'b', v: 2 }];
// primo invio: tutto da mandare
let st = EMPTY_KIND;
let o = outgoing(toItems(A), st);
ok(o.up.length === 2 && o.gone.length === 0, 'primo invio');
st = { ...st, sent: Object.fromEntries(o.up.map((u) => [u.item.id, u.h])) };
ok(outgoing(toItems(A), st).up.length === 0, 'niente da mandare dopo invio');
// modifica locale e cancellazione
const B = [{ id: 'a', v: 9 }];
o = outgoing(toItems(B), st);
ok(o.up.length === 1 && o.up[0].item.id === 'a' && o.gone.join() === 'b', 'modifica + cancellazione');
// ricezione: il cloud rimanda le mie stesse righe (chiavi riordinate) -> nessun cambiamento
const echo = toItems(A).map((i) => ({ id: i.id, data: JSON.parse(canon(i.data)), deleted: false, updated_at: '2026-01-01T00:00:01Z' }));
let r = incoming(toItems(A), echo, st);
ok(r.items === null && r.st.since === '2026-01-01T00:00:01Z', 'eco senza cambiamenti');
// ricezione di una modifica remota su elemento non toccato qui
r = incoming(toItems(A), [{ id: 'b', data: { id: 'b', v: 5, _pos: 1 }, deleted: false, updated_at: '2026-01-02T00:00:00Z' }], st);
ok(!!r.items && fromItems<S>(r.items!)[1].v === 5, 'modifica remota applicata');
// modifica remota su elemento cambiato qui: vince il telefono
r = incoming(toItems([{ id: 'a', v: 7 }, A[1]]), [{ id: 'a', data: { id: 'a', v: 3, _pos: 0 }, deleted: false, updated_at: '2026-01-02T00:00:00Z' }], st);
ok(r.items === null, 'conflitto: vince locale');
// cancellazione remota
r = incoming(toItems(A), [{ id: 'a', data: {}, deleted: true, updated_at: '2026-01-03T00:00:00Z' }], st);
ok(!!r.items && r.items!.length === 1 && r.items![0].id === 'b' && r.st.sent.a === undefined, 'cancellazione remota');
// nuovo elemento remoto in posizione 0
r = incoming(toItems(A), [{ id: 'z', data: { id: 'z', v: 0, _pos: 0 }, deleted: false, updated_at: '2026-01-03T00:00:00Z' }], st);
ok(!!r.items && r.items!.map((i) => i.id).join() === 'z,a,b' || r.items!.map((i) => i.id).join() === 'a,z,b', 'nuovo remoto inserito');
ok(!fromItems<Record<string, unknown>>(toItems(A))[0]._pos, 'posizione tolta');
console.log(fails ? fails + ' test falliti' : 'SYNC OK');
