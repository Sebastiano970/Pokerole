// Telefono: «È disponibile una nuova versione». Controllo all'avvio, quando torni sull'app (al massimo ogni 6 ore)
// e a mano dal menu. «Scarica e installa» scarica l'APK dentro l'app e apre l'installazione di Android;
// se non ci riesce apre il link nel browser, come si faceva prima.
import { useCallback, useEffect, useRef, useState } from 'react';
import { Animated, AppState, Linking, StyleSheet, Text, View } from 'react-native';
import { useSettings } from '../../state/store';
import { BottomSheet, useOverlay } from '../../ui/overlay';
import { Heading, InfoCard, Pill, RotoStage, SpPop, sys } from '../system/parts';
import { F } from '../../ui/theme';
import { APP_VERSION, CAN_UPDATE, findUpdate, type NewVersion, onCheckRequest } from '../../core/update';
import { downloadAndInstall } from '../../core/installApk';

const EVERY = 6 * 3600_000;

export function UpdatePrompt() {
  const { c } = useSettings();
  const ov = useOverlay();
  const [nv, setNv] = useState<NewVersion | null>(null);
  const last = useRef(0);
  // «Più tardi»: per quella versione non si chiede più fino al prossimo avvio
  const skip = useRef(0);
  // download in corso: null = fermo, −1 = in corso senza percentuale, 0…1 = avanzamento
  const [prog, setProg] = useState<number | null>(null);

  const install = async (v: NewVersion) => {
    setProg(-1);
    try {
      await downloadAndInstall(v.apk, v.size, setProg);
      setNv(null);
    } catch {
      // riserva: il browser scarica il file e Android chiede di installarlo
      ov.toast('Scarico dal browser');
      Linking.openURL(v.apk).catch(() => ov.toast('Non riesco ad aprire il link'));
      setNv(null);
    } finally {
      setProg(null);
    }
  };

  const check = useCallback(
    async (manual: boolean) => {
      last.current = Date.now();
      try {
        const v = await findUpdate();
        if (v && (manual || v.code !== skip.current)) setNv(v);
        else if (manual) ov.toast('Hai già l’ultima versione (' + APP_VERSION + ')');
      } catch (e) {
        if (manual) ov.toast(e instanceof Error && e.message ? 'Non riesco a controllare: ' + e.message : 'Non riesco a controllare: sei connesso?');
      }
    },
    [ov],
  );

  useEffect(() => {
    if (!CAN_UPDATE) return;
    const t = setTimeout(() => check(false), 4000);
    const sub = AppState.addEventListener('change', (s: string) => {
      if (s === 'active' && Date.now() - last.current > EVERY) check(false);
    });
    const off = onCheckRequest(() => check(true));
    return () => {
      clearTimeout(t);
      sub.remove();
      off();
    };
  }, [check]);

  const later = () => {
    if (prog != null) return; // durante il download non si chiude
    if (nv) skip.current = nv.code;
    setNv(null);
  };
  const notes = (nv?.notes ?? '')
    .split(/\n+/)
    .map((x) => x.replace(/^[-*•✦\s]+/, '').trim())
    .filter(Boolean)
    .slice(0, 6);
  const pct = prog == null ? 0 : prog < 0 ? 0.08 : Math.max(0.08, prog);

  return (
    <BottomSheet visible={!!nv} onClose={later} full>
      {nv ? (
        <View style={sys.page}>
          <View style={{ alignSelf: 'center' }}>
            <RotoStage mood="happy" />
            <SpPop style={[st.chip, { borderColor: c.bg }]}>
              <Text style={st.chipT}>{'v' + nv.version}</Text>
            </SpPop>
          </View>
          <Heading title="Nuova versione pronta" size={27} text={'Hai la ' + APP_VERSION + '. Ci mette meno di un minuto: squadra e schede restano dove sono.'} />
          {notes.length ? (
            <InfoCard label="COSA C’È DI NUOVO">
              {notes.map((n, k) => (
                <Text key={k} style={[sys.line, { color: c.ink }]}>
                  {'✦ ' + n}
                </Text>
              ))}
            </InfoCard>
          ) : null}
          {prog != null ? (
            <View style={{ gap: 6 }}>
              <View style={[st.track, { backgroundColor: c.line }]}>
                <Animated.View style={[st.fill, { width: pct * 100 + '%' }]} />
              </View>
              <Text style={[st.pT, { color: c.muted }]}>{prog >= 1 ? 'FATTO · APRO L’INSTALLAZIONE…' : prog < 0 ? 'SCARICO…' : 'SCARICO ' + Math.round(prog * 100) + '%'}</Text>
            </View>
          ) : (
            <Text style={[sys.small, { color: c.muted, textAlign: 'center' }]}>
              La prima volta Android chiede di permettere l’installazione da questa app (Installa app sconosciute): accetta e torna indietro.
            </Text>
          )}
          <View style={sys.btns}>
            <Pill label={prog != null ? 'Aggiorno…' : 'Aggiorna adesso'} busy={prog != null && prog < 1} onPress={() => install(nv)} />
            <Pill
              label="Più tardi"
              outline
              disabled={prog != null}
              onPress={() => {
                later();
                ov.toast('Te lo ricordo più tardi. Lo trovi anche nelle Impostazioni.');
              }}
            />
          </View>
        </View>
      ) : null}
    </BottomSheet>
  );
}

const st = StyleSheet.create({
  track: { height: 10, borderRadius: 5, overflow: 'hidden' },
  fill: { height: 10, backgroundColor: '#3FD483' },
  pT: { fontFamily: F.mono, fontSize: 11, textAlign: 'right' },
  chip: { position: 'absolute', right: 4, top: 10, height: 30, paddingHorizontal: 10, borderRadius: 15, backgroundColor: '#3FD483', justifyContent: 'center', borderWidth: 3 },
  chipT: { fontFamily: F.monoBold, fontSize: 11, color: '#13202A' },
});
