// Edge Function «login-nickname»: accesso con nickname e password (oltre all'accesso con l'email).
// Dal nickname trova l'account (funzione nick_owner, solo con la chiave di servizio), legge la sua email
// e fa l'accesso con la password, come farebbe l'app con l'email. L'email non viene mai mandata a chi prova:
// con nickname o password sbagliati la risposta è sempre la stessa. Tentativi limitati (tabella login_attempts).
// La chiave di servizio esiste SOLO qui, nelle variabili di Supabase: mai nel codice dell'app.
// Non scrive log con dati personali. Richiede login-nickname.sql. Da pubblicare con «Verify JWT» spento.
import { createClient } from 'npm:@supabase/supabase-js@2';

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...CORS, 'Content-Type': 'application/json' } });
const WRONG = { error: 'Nickname o password non corretti' };

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  if (req.method !== 'POST') return json({ error: 'metodo non valido' }, 405);
  let body: { nick?: string; password?: string } = {};
  try {
    body = await req.json();
  } catch {
    body = {};
  }
  const nick = String(body.nick ?? '').trim();
  const password = String(body.password ?? '');
  if (!/^[A-Za-z0-9_.-]{3,20}$/.test(nick) || !password || password.length > 200) return json(WRONG, 400);

  const url = Deno.env.get('SUPABASE_URL') ?? '';
  const anon = Deno.env.get('SUPABASE_ANON_KEY') ?? '';
  const service = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';
  if (!url || !anon || !service) return json({ error: 'funzione non configurata' }, 500);
  const admin = createClient(url, service, { auth: { persistSession: false } });

  // tentativi: 10 ogni 15 minuti per nickname, 30 per indirizzo di rete
  const key = nick.toLowerCase();
  const ip = (req.headers.get('x-forwarded-for') ?? '').split(',')[0].trim().slice(0, 64);
  const since = new Date(Date.now() - 15 * 60_000).toISOString();
  const byNick = await admin.from('login_attempts').select('id', { count: 'exact', head: true }).eq('nick', key).gte('at', since);
  if (byNick.error) return json({ error: 'manca login-nickname.sql nel database' }, 500);
  if ((byNick.count ?? 0) >= 10) return json({ error: 'Troppi tentativi: aspetta qualche minuto e riprova' }, 429);
  if (ip) {
    const byIp = await admin.from('login_attempts').select('id', { count: 'exact', head: true }).eq('ip', ip).gte('at', since);
    if ((byIp.count ?? 0) >= 30) return json({ error: 'Troppi tentativi: aspetta qualche minuto e riprova' }, 429);
  }
  await admin.from('login_attempts').insert({ nick: key, ip });
  // pulizia: i tentativi più vecchi di un giorno non servono più
  if (Math.random() < 0.05) await admin.from('login_attempts').delete().lt('at', new Date(Date.now() - 86_400_000).toISOString());

  const owner = await admin.rpc('nick_owner', { n: nick });
  const id = typeof owner.data === 'string' ? owner.data : null;
  if (!id) return json(WRONG, 400);
  const u = await admin.auth.admin.getUserById(id);
  const email = u.data?.user?.email;
  if (!email) return json(WRONG, 400);

  const pub = createClient(url, anon, { auth: { persistSession: false } });
  const { data, error } = await pub.auth.signInWithPassword({ email, password });
  if (error || !data.session) {
    if (error && /not confirmed/i.test(error.message)) return json({ error: "Account non ancora confermato: apri il link nell'email" }, 400);
    return json(WRONG, 400);
  }
  // accesso riuscito: i tentativi di questo nickname si azzerano
  await admin.from('login_attempts').delete().eq('nick', key);
  const s = data.session;
  return json({
    access_token: s.access_token,
    refresh_token: s.refresh_token,
    expires_in: s.expires_in,
    user: { id: s.user.id, email: s.user.email, user_metadata: s.user.user_metadata },
  });
});
