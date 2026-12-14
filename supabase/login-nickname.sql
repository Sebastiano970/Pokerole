-- =====================================================================
-- Pokérole 4 · Accesso con il nickname (oltre che con l'email) — SOLO AGGIUNTE
-- Lo usa la Edge Function «login-nickname»: dal nickname trova l'account e fa l'accesso con la password.
-- L'email non esce mai dal server. Contro chi prova password a caso: al massimo 10 tentativi
-- ogni 15 minuti per nickname e 30 per indirizzo di rete. Si può rieseguire.
-- =====================================================================
create table if not exists public.login_attempts (
  id bigint generated always as identity primary key,
  nick text not null,
  ip text not null default '',
  at timestamptz not null default now()
);
create index if not exists login_attempts_nick_idx on public.login_attempts (nick, at desc);
create index if not exists login_attempts_ip_idx on public.login_attempts (ip, at desc);
alter table public.login_attempts enable row level security;
-- nessuna regola: dall'app nessuno la legge o la scrive, solo la funzione (con la chiave di servizio)
revoke all on public.login_attempts from public, anon, authenticated;

-- di chi è questo nickname (maiuscole e minuscole uguali); solo per la funzione, non per l'app
create or replace function public.nick_owner(n text) returns uuid
language sql stable security definer set search_path = public as $$
  select id from profiles where lower(nickname) = lower(trim(n)) limit 1;
$$;
revoke all on function public.nick_owner(text) from public, anon, authenticated;
grant execute on function public.nick_owner(text) to service_role;
-- la funzione (chiave di servizio) legge, scrive e pulisce i tentativi: sui progetti nuovi non è automatico
grant select, insert, delete on public.login_attempts to service_role;
grant usage, select on all sequences in schema public to service_role;
