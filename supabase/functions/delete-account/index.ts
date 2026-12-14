// Edge Function «delete-account» (fase 5.4): elimina l'account di chi la chiama.
// Il client non può farlo da solo: serve la chiave di servizio, che esiste SOLO qui, nelle variabili
// d'ambiente di Supabase (SUPABASE_SERVICE_ROLE_KEY). Non va mai messa nel codice dell'app né in questo file.
// Cancellando l'utente il database toglie da solo (on delete cascade) profilo, schede, allenatori, foto,
// lobby di cui era Master, iscrizioni, messaggi, richieste, avvisi e ricevute.
// Non scrive log con dati personali. Si pubblica con:  supabase functions deploy delete-account
import { createClient } from 'npm:@supabase/supabase-js@2';

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...CORS, 'Content-Type': 'application/json' } });

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  if (req.method !== 'POST') return json({ error: 'metodo non valido' }, 405);
  const auth = req.headers.get('Authorization') ?? '';
  if (!auth.startsWith('Bearer ')) return json({ error: 'accesso richiesto' }, 401);
  let body: { confirm?: string } = {};
  try {
    body = await req.json();
  } catch {
    body = {};
  }
  // la stessa parola che l'utente ha scritto nell'app
  if (body.confirm !== 'ELIMINA') return json({ error: 'conferma mancante' }, 400);

  const url = Deno.env.get('SUPABASE_URL') ?? '';
  const anon = Deno.env.get('SUPABASE_ANON_KEY') ?? '';
  const service = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';
  if (!url || !anon || !service) return json({ error: 'funzione non configurata' }, 500);

  // chi sta chiamando: lo dice il suo token, non un parametro
  const asUser = createClient(url, anon, { global: { headers: { Authorization: auth } }, auth: { persistSession: false } });
  const { data: who, error: whoErr } = await asUser.auth.getUser();
  if (whoErr || !who?.user) return json({ error: 'accesso scaduto: rientra e riprova' }, 401);

  const admin = createClient(url, service, { auth: { persistSession: false } });
  const { error } = await admin.auth.admin.deleteUser(who.user.id);
  if (error) return json({ error: 'eliminazione non riuscita: riprova' }, 500);
  return json({ ok: true });
});
