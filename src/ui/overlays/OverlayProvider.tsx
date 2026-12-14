// Monta toast, loader, menu e conferme sopra tutta l'app
import React, { useCallback, useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useColors } from '../../state/store';
import { F } from '../theme';
import { GLOSSARY } from '../../core/i18n';
import { IconCheck } from '../icons';
import { Ctx, Overlay, SelectReq } from './context';
import { BottomSheet } from './BottomSheet';
import { Dialog } from './Dialog';
import { Loader } from './Loader';
import { Toast } from './Toast';

/* ---------- provider ---------- */
export function OverlayProvider({ children }: { children: React.ReactNode }) {
  const c = useColors();
  const [toastS, setToast] = useState({ msg: '', n: 0 });
  const [until, setUntil] = useState(0);
  const [kw, setKw] = useState<string | null>(null);
  const [sel, setSel] = useState<SelectReq | null>(null);
  const [selOpen, setSelOpen] = useState(false);
  const [dlg, setDlg] = useState<{ title: string; text: string; ok: string; danger?: boolean; onOk: () => void } | null>(null);
  const [dlgOpen, setDlgOpen] = useState(false);

  const api = useMemo<Overlay>(
    () => ({
      toast: (msg) => setToast((t) => ({ msg, n: t.n + 1 })),
      showLoader: (ms = 1250) => setUntil(Date.now() + ms),
      showKeyword: (k) => setKw(k),
      select: (title, options, value, onPick) => {
        setSel({ title, options, value, onPick: onPick as (v: string | number) => void });
        setSelOpen(true);
      },
      confirm: (title, text, ok, onOk, danger) => {
        setDlg({ title, text, ok, onOk, danger });
        setDlgOpen(true);
      },
    }),
    [],
  );
  const kwData = kw ? GLOSSARY[kw] : null;
  const closeSel = useCallback(() => setSelOpen(false), []);

  return (
    <Ctx.Provider value={api}>
      {children}
      <BottomSheet visible={selOpen} onClose={closeSel} title={sel?.title}>
        {sel?.options.map((o) => {
          const on = o.value === sel.value;
          return (
            <Pressable
              key={String(o.value)}
              onPress={() => {
                setSelOpen(false);
                sel.onPick(o.value);
              }}
              style={({ pressed }) => [st.opt, { backgroundColor: on ? c.soft : pressed ? c.soft : 'transparent' }]}
            >
              <View style={{ flex: 1 }}>
                <Text style={[st.optTxt, { color: c.ink, fontFamily: on ? F.bodyBold : F.bodySemi }]}>{o.label}</Text>
                {o.sub ? <Text style={[st.optSub, { color: c.muted }]}>{o.sub}</Text> : null}
              </View>
              {on ? <IconCheck color={c.accent} size={18} /> : null}
            </Pressable>
          );
        })}
      </BottomSheet>
      <BottomSheet visible={!!kwData} onClose={() => setKw(null)} title={kwData?.[0]}>
        <Text style={[st.body, { color: c.ink, fontSize: 17, lineHeight: 25, paddingBottom: 12 }]}>{kwData?.[1]}</Text>
      </BottomSheet>
      <Dialog
        visible={dlgOpen}
        title={dlg?.title || ''}
        text={dlg?.text || ''}
        okLabel={dlg?.ok || 'OK'}
        danger={dlg?.danger}
        onOk={() => dlg?.onOk()}
        onClose={() => setDlgOpen(false)}
      />
      <Toast msg={toastS.msg} n={toastS.n} />
      <Loader until={until} />
    </Ctx.Provider>
  );
}

const st = StyleSheet.create({
  body: { fontFamily: F.body, fontSize: 16, lineHeight: 23 },
  opt: { flexDirection: 'row', alignItems: 'center', paddingVertical: 13, paddingHorizontal: 12, borderRadius: 12, marginBottom: 2 },
  optTxt: { fontSize: 17 },
  optSub: { fontFamily: F.body, fontSize: 14, marginTop: 2 },
});
