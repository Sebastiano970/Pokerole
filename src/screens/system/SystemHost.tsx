// Schermate speciali (fase 7): senza rete (X1), errore di salvataggio (X6), manutenzione (X5) e app da aggiornare.
// Montate sopra a tutto: compaiono da sole una volta quando serve, poi si riaprono toccando la capsula o da Roto.
import { useRollQueueFlush } from '../../state/rollReport';
import { useEffect, useRef, useState } from 'react';
import { Platform, Text, View } from 'react-native';
import NetInfo from '@react-native-community/netinfo';
import { useCloud } from '../../state/cloud';
import { useColors } from '../../state/store';
import { onSysOpen, jumpToHub, type SysKind } from '../../state/sysBus';
import { BottomSheet, useOverlay } from '../../ui/overlay';
import { copyText } from '../../ui/clip';
import { notify, NotifyType } from '../../ui/haptics';
import { F } from '../../ui/theme';
import { countdown, inMaintenance, tooOld } from '../../core/appStatus';
import { APP_VERSION, CAN_UPDATE, checkNow } from '../../core/update';
import { Heading, InfoCard, Pill, RotoStage, SpIn, sys } from './parts';

const hhmm = (t: number) => {
  const d = new Date(t);
  return String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0');
};

/** testo dell'errore, in parole, per codice */
function errText(code: string): string {
  switch (code) {
    case 'SCHEDA_NON_SALVATA':
      return 'Non sono riuscito a salvare una scheda: nel cloud ce n’era una versione diversa.';
    case 'ACCESSO_SCADUTO':
      return 'L’accesso al cloud è scaduto. Accedi di nuovo dalle Impostazioni.';
    case 'DATI_TROPPO_GRANDI':
      return 'Una scheda o una foto è troppo grande per il cloud.';
    case 'TROPPE_RICHIESTE':
      return 'Il cloud mi ha chiesto di rallentare un attimo.';
    case 'TABELLA_MANCANTE':
      return 'Nel database manca una parte del cloud: va preparato con il file SQL.';
    case 'SERVER':
      return 'Il server del cloud non ha risposto bene.';
    default:
      return 'Non sono riuscito a salvare nel cloud.';
  }
}

const OFFLINE_WAIT = 8000;
/** nel sito il guscio dice «android»: si riconosce dal documento */
const WEB = typeof (globalThis as { document?: unknown }).document !== 'undefined';
const PLAT = WEB ? 'web' : Platform.OS;

export function SystemHost() {
  const cloud = useCloud();
  const c = useColors();
  const ov = useOverlay();
  const [open, setOpen] = useState<SysKind | null>(null);
  const [busy, setBusy] = useState(false);
  // offline: quante modifiche c'erano quando è andata via la rete (per «Ho inviato le N modifiche»)
  const [back, setBack] = useState<number | null>(null);
  const atDrop = useRef(0);
  const shownErr = useRef<Set<string>>(new Set());
  const shownMaint = useRef<number | null>(null);
  const shownOld = useRef(false);
  const [now, setNow] = useState(Date.now());
  // tiri fatti senza rete: partono da soli quando torna
  useRollQueueFlush();

  useEffect(() => onSysOpen((k) => {
    setBack(null);
    setOpen(k);
  }), []);

  // senza rete per qualche secondo (con l'account): la schermata compare una volta per ogni interruzione
  useEffect(() => {
    if (!cloud.user) return;
    if (!cloud.net) {
      atDrop.current = cloud.pending;
      const t = setTimeout(() => setOpen((o) => o ?? 'offline'), OFFLINE_WAIT);
      return () => clearTimeout(t);
    }
    // tornata la rete con la schermata aperta: appena finito l'invio, «Di nuovo in linea!»
    if (open === 'offline' && cloud.status !== 'sync') {
      setBack(Math.max(atDrop.current, 0));
      notify(NotifyType.Success);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cloud.net, cloud.user, cloud.status]);
  useEffect(() => {
    if (!cloud.net) atDrop.current = Math.max(atDrop.current, cloud.pending);
  }, [cloud.net, cloud.pending]);

  // errore di salvataggio: si mostra da solo una volta per tipo; le altre volte dalla capsula
  useEffect(() => {
    const e = cloud.errInfo;
    if (!e || shownErr.current.has(e.code)) return;
    shownErr.current.add(e.code);
    setOpen((o) => o ?? 'error');
    notify(NotifyType.Error);
  }, [cloud.errInfo]);

  // manutenzione e versione minima
  const maint = inMaintenance(cloud.appStatus, now);
  const old = tooOld(cloud.appStatus, APP_VERSION);
  useEffect(() => {
    if (maint && shownMaint.current !== cloud.appStatus.maintenanceUntil) {
      shownMaint.current = cloud.appStatus.maintenanceUntil;
      setOpen((o) => (o === 'error' || o == null ? 'maintenance' : o));
    }
    if (old && !shownOld.current) {
      shownOld.current = true;
      setOpen('outdated');
    }
  }, [maint, old, cloud.appStatus.maintenanceUntil]);
  // conto alla rovescia: un secondo alla volta solo mentre serve
  useEffect(() => {
    if (!cloud.appStatus.maintenanceUntil) return;
    const iv = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(iv);
  }, [cloud.appStatus.maintenanceUntil]);
  useEffect(() => {
    if (open === 'maintenance' && !maint && cloud.appStatus.maintenanceUntil) {
      setOpen(null);
      ov.toast('Il cloud è di nuovo attivo');
    }
  }, [open, maint, cloud.appStatus.maintenanceUntil, ov]);
  // l'errore si è risolto da solo: si chiude
  useEffect(() => {
    if (open === 'error' && !cloud.errInfo && cloud.status === 'ok') setOpen(null);
  }, [open, cloud.errInfo, cloud.status]);

  const close = () => {
    setOpen(null);
    setBusy(false);
    setTimeout(() => setBack(null), 500);
  };

  const retryNet = async () => {
    setBusy(true);
    const t0 = Date.now();
    let on = false;
    try {
      const s = await NetInfo.refresh();
      on = s.isConnected !== false && s.isInternetReachable !== false;
    } catch {
      on = false;
    }
    await new Promise((r) => setTimeout(r, Math.max(0, 1300 - (Date.now() - t0))));
    setBusy(false);
    if (on) cloud.syncNow();
    else ov.toast('Ancora niente segnale. Riprovo da solo tra poco.');
  };

  const retrySave = () => {
    setBusy(true);
    cloud.syncNow();
  };
  useEffect(() => {
    if (!busy || open !== 'error') return;
    if (cloud.status === 'ok') {
      setBusy(false);
      ov.toast('Salvato! Tutto aggiornato.');
      setOpen(null);
    } else if (cloud.status !== 'sync') {
      const t = setTimeout(() => setBusy(false), 600);
      return () => clearTimeout(t);
    }
  }, [busy, open, cloud.status, ov]);

  const e = cloud.errInfo;
  const details = e
    ? ['Tallgrass ' + APP_VERSION + ' · ' + PLAT, 'ERR · ' + e.code, 'codice ' + e.status + ' · ' + new Date(e.at).toISOString(), e.msg].join('\n')
    : '';
  const report = async () => {
    if (!e) return;
    try {
      await cloud.reportBug(e.code, { status: e.status, msg: e.msg.slice(0, 500), at: new Date(e.at).toISOString(), version: APP_VERSION, platform: PLAT });
      ov.toast('Segnalazione inviata con codice, ora e versione.');
    } catch (x) {
      ov.toast(x instanceof Error && x.message ? x.message : 'Non riesco a mandare la segnalazione');
    }
  };

  const [h, m, s] = countdown((cloud.appStatus.maintenanceUntil ?? now) - now);
  const list = cloud.pendingList;

  return (
    <BottomSheet visible={open != null} onClose={open === 'outdated' ? close : close} full>
      {open === 'offline' && back == null ? (
        <View style={sys.page}>
          <RotoStage mood="sleep" zzz />
          <Heading title="Niente segnale" text="Roto si è appisolato. Puoi continuare a giocare: squadra, schede e dadi funzionano anche offline." />
          <InfoCard label="IN ATTESA DI INVIO" count={list.length}>
            {list.length ? (
              <>
                {list.slice(0, 5).map((x, i) => (
                  <View key={i} style={sys.row}>
                    <View style={sys.dot} />
                    <Text style={[sys.rowT, { color: c.ink }]} numberOfLines={1}>
                      {x}
                    </Text>
                  </View>
                ))}
                {list.length > 5 ? <Text style={[sys.small, { color: c.muted }]}>{'e altre ' + (list.length - 5)}</Text> : null}
                <Text style={[sys.small, { color: c.muted }]}>Partono da sole appena torna la rete.</Text>
              </>
            ) : (
              <Text style={[sys.small, { color: c.muted }]}>Niente in attesa. Quello che cambi resta qui e parte da solo appena torna la rete.</Text>
            )}
          </InfoCard>
          <View style={sys.btns}>
            <Pill label={busy ? 'Cerco il segnale…' : 'Riprova ora'} busy={busy} onPress={retryNet} />
            <Pill label="Continua offline" outline onPress={close} />
          </View>
        </View>
      ) : null}
      {open === 'offline' && back != null ? (
        <SpIn style={[sys.page, { alignItems: 'stretch' }]}>
          <RotoStage mood="happy" pop />
          <Heading
            title="Di nuovo in linea!"
            text={back > 0 ? 'Ho inviato ' + (back === 1 ? 'la modifica in attesa' : 'le ' + back + ' modifiche in attesa') + '. Tutto salvato.' : 'Il cloud è di nuovo collegato. Tutto salvato.'}
          />
          <Pill
            label="Torna all’Hub"
            onPress={() => {
              close();
              jumpToHub();
            }}
          />
          <Pill label="Chiudi" outline onPress={close} />
        </SpIn>
      ) : null}

      {open === 'error' ? (
        <View style={sys.page}>
          <RotoStage mood="warning" glitch size={150} />
          <Heading title="Bzzt… qualcosa si è inceppato" size={27} text={(e ? errText(e.code) : 'Non sono riuscito a salvare nel cloud.') + ' Le modifiche sono ancora qui, non hai perso niente.'} />
          {e ? (
            <SpIn style={{ backgroundColor: c.deep, borderRadius: 16, paddingVertical: 12, paddingHorizontal: 14 }}>
              <Text style={{ fontFamily: F.mono, fontSize: 11.5, lineHeight: 18, color: '#FF8A80' }}>{'ERR · ' + e.code}</Text>
              <Text style={{ fontFamily: F.mono, fontSize: 11.5, lineHeight: 18, color: '#BFF0FF' }}>{'codice ' + e.status + ' · ' + hhmm(e.at) + ' · v' + APP_VERSION}</Text>
            </SpIn>
          ) : null}
          <View style={sys.btns}>
            <Pill label={busy ? 'Riprovo…' : 'Riprova a salvare'} busy={busy} onPress={retrySave} />
            <View style={{ flexDirection: 'row', gap: 10 }}>
              <Pill label="Segnala" outline onPress={report} style={{ flex: 1 }} disabled={!e} />
              <Pill
                label="Copia dettagli"
                outline
                style={{ flex: 1 }}
                disabled={!e}
                onPress={async () => ov.toast((await copyText(details)) ? 'Dettagli copiati.' : 'Non riesco a copiare')}
              />
            </View>
          </View>
        </View>
      ) : null}

      {open === 'maintenance' ? (
        <View style={sys.page}>
          <RotoStage mood="sleep" zzz />
          <Heading title="Server in manutenzione" size={27} text={(cloud.appStatus.message ? cloud.appStatus.message + ' ' : 'Stiamo sistemando il cloud. ') + 'Torna tutto online tra:'} />
          <SpIn style={{ alignSelf: 'center', flexDirection: 'row', gap: 6 }}>
            {[
              [h, 'ORE'],
              [m, 'MIN'],
              [s, 'SEC'],
            ].map(([v, l]) => (
              <View key={l} style={{ width: 56, height: 64, borderRadius: 16, backgroundColor: c.deep, alignItems: 'center', justifyContent: 'center' }} accessibilityLabel={v + ' ' + l}>
                <Text style={{ fontFamily: F.monoBold, fontSize: 28, color: '#BFF0FF' }}>{v}</Text>
                <Text style={{ fontFamily: F.mono, fontSize: 8.5, color: '#93A7B2' }}>{l}</Text>
              </View>
            ))}
          </SpIn>
          <InfoCard label="INTANTO FUNZIONANO">
            <Text style={[sys.line, { color: c.ink }]}>✓ Squadra e schede (salvate sul telefono)</Text>
            <Text style={[sys.line, { color: c.ink }]}>✓ Dadi e Regole</Text>
            <Text style={[sys.line, { color: c.muted }]}>✕ Lobby e chat</Text>
          </InfoCard>
          <Pill label="Continua offline" onPress={close} />
        </View>
      ) : null}

      {open === 'outdated' ? (
        <View style={sys.page}>
          <View style={{ alignSelf: 'center' }}>
            <RotoStage mood="curious" />
            <View style={{ position: 'absolute', right: 4, top: 10, height: 30, paddingHorizontal: 10, borderRadius: 15, backgroundColor: '#3FD483', justifyContent: 'center', borderWidth: 3, borderColor: c.bg }}>
              <Text style={{ fontFamily: F.monoBold, fontSize: 11, color: '#13202A' }}>{'v' + cloud.appStatus.minVersion}</Text>
            </View>
          </View>
          <Heading title="Serve la versione nuova" size={27} text={'Per salvare nel cloud ci vuole almeno la ' + cloud.appStatus.minVersion + ' (hai la ' + APP_VERSION + '). Squadra e schede restano dove sono: intanto tutto si salva su questo telefono.'} />
          <View style={sys.btns}>
            <Pill
              label="Aggiorna adesso"
              onPress={() => {
                close();
                if (WEB) (globalThis as { location?: { reload: () => void } }).location?.reload();
                else if (CAN_UPDATE) setTimeout(checkNow, 450);
                else ov.toast('Scarica la versione nuova dal link del Master');
              }}
            />
            <Pill label="Più tardi" outline onPress={close} />
          </View>
        </View>
      ) : null}
    </BottomSheet>
  );
}
