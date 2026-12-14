import { createPortal } from 'react-dom';
// Piccola imitazione di React Native nel browser, solo per provare l'app qui (non fa parte del progetto)
import React, { createContext, useContext, useEffect, useLayoutEffect, useReducer, useRef, useState, useSyncExternalStore } from 'react';
import { subscribeText, textScale } from '../../src/core/prefs';

/* ---------------- stili ---------------- */
const UNITLESS = new Set(['flex', 'flexGrow', 'flexShrink', 'opacity', 'zIndex', 'fontWeight', 'lineHeightUnitless', 'aspectRatio']);
export function flatten(s: any): any {
  if (!s) return {};
  if (Array.isArray(s)) return s.reduce((a, x) => Object.assign(a, flatten(x)), {});
  return s;
}
function val(v: any): any {
  if (v && typeof v === 'object' && typeof v.__get === 'function') return v.__get();
  return v;
}
function toCss(st: any): React.CSSProperties {
  const s = flatten(st);
  const o: any = {};
  for (const k0 in s) {
    let k = k0;
    let v = val(s[k0]);
    if (v === undefined || v === null) continue;
    if (k === 'paddingHorizontal') { o.paddingLeft = o.paddingRight = px(v); continue; }
    if (k === 'paddingVertical') { o.paddingTop = o.paddingBottom = px(v); continue; }
    if (k === 'marginHorizontal') { o.marginLeft = o.marginRight = px(v); continue; }
    if (k === 'marginVertical') { o.marginTop = o.marginBottom = px(v); continue; }
    if (k === 'flex') { if (typeof v === 'number') { o.flexGrow = v; o.flexShrink = v > 0 ? 1 : 0; o.flexBasis = v > 0 ? '0%' : 'auto'; } continue; }
    if (k === 'transform') { o.transform = (v as any[]).map((t) => { const [tk, tv0] = Object.entries(t)[0]; const tv = val(tv0); return tk + '(' + (typeof tv === 'number' && /translate|perspective/.test(tk) ? tv + 'px' : tv) + ')'; }).join(' '); continue; }
    if (k === 'transformOrigin') { o.transformOrigin = v; continue; }
    if (/^(shadow|elevation|textAlignVertical|includeFontPadding)/.test(k)) continue;
    if (k === 'borderStyle') { o.borderStyle = v; continue; }
    if (k === 'fontFamily') { o.fontFamily = `'${v}'`; continue; }
    if (k === 'lineHeight') { o.lineHeight = px(v); continue; }
    if (k === 'textDecorationStyle' || k === 'textDecorationColor') { o[k] = v; continue; }
    if (typeof v === 'number' && !UNITLESS.has(k)) v = px(v);
    o[k] = v;
  }
  if (s.shadowOpacity && s.shadowRadius && s.shadowColor && /^#[0-9a-f]{6}$/i.test(s.shadowColor)) {
    const h = s.shadowColor.slice(1); const rgb = [0, 2, 4].map((i: number) => parseInt(h.slice(i, i + 2), 16)).join(',');
    const off = s.shadowOffset || { width: 0, height: 0 };
    o.boxShadow = `${off.width}px ${off.height}px ${s.shadowRadius * 1.4}px rgba(${rgb},${s.shadowOpacity})`;
  }
  if (o.borderWidth != null || o.borderTopWidth != null || o.borderBottomWidth != null || o.borderLeftWidth != null) o.borderStyle = o.borderStyle || 'solid';
  return o;
}
const px = (v: any) => (typeof v === 'number' ? v + 'px' : v);
const BASE_VIEW: React.CSSProperties = { display: 'flex', flexDirection: 'column', position: 'relative', boxSizing: 'border-box', flexShrink: 0, minWidth: 0, minHeight: 0, borderWidth: 0, borderStyle: 'solid', margin: 0, padding: 0 };

export const StyleSheet = {
  create: <T,>(x: T) => x,
  flatten,
  absoluteFill: { position: 'absolute', left: 0, right: 0, top: 0, bottom: 0 },
  absoluteFillObject: { position: 'absolute', left: 0, right: 0, top: 0, bottom: 0 },
  hairlineWidth: 1,
};

/* ---------------- layout ---------------- */
function useLayout(ref: React.RefObject<HTMLElement | null>, onLayout?: (e: any) => void) {
  // come in React Native: si usa sempre l'ultima funzione onLayout passata, non quella del primo render.
  // Si avvisa anche quando l'elemento si SPOSTA (non solo quando cambia dimensione), come fa il telefono.
  const cb = useRef(onLayout);
  cb.current = onLayout;
  const last = useRef('');
  const fire = () => {
    const el = ref.current;
    if (!el || !cb.current) return;
    const l = { x: el.offsetLeft, y: el.offsetTop, width: el.offsetWidth, height: el.offsetHeight };
    const k = l.x + ',' + l.y + ',' + l.width + ',' + l.height;
    if (k === last.current) return;
    last.current = k;
    cb.current({ nativeEvent: { layout: l } });
  };
  useLayoutEffect(() => {
    fire();
  });
  useLayoutEffect(() => {
    if (!onLayout || !ref.current) return;
    const el = ref.current;
    const ro = new ResizeObserver(fire);
    ro.observe(el);
    if (el.parentElement) ro.observe(el.parentElement);
    const sib = el.previousElementSibling;
    if (sib) ro.observe(sib);
    return () => ro.disconnect();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
}

/* ---------------- componenti ---------------- */
const TextCtx = createContext(false);
function rootOff() {
  const r = document.getElementById('root')?.getBoundingClientRect();
  return { x: r ? r.left : 0, y: r ? r.top : 0 };
}
function evt(e: any) {
  const o = rootOff();
  return { nativeEvent: { locationX: e.nativeEvent?.offsetX ?? 0, locationY: e.nativeEvent?.offsetY ?? 0, pageX: e.clientX - o.x, pageY: e.clientY - o.y, ctrlKey: !!(e.ctrlKey || e.metaKey), shiftKey: !!e.shiftKey, button: e.button } };
}
export const View = React.forwardRef(function View(p: any, ref: any) {
  const r = useRef<HTMLDivElement>(null);
  useLayout(r, p.onLayout);
  const { style, children, pointerEvents, accessibilityLabel } = p;
  const css = { ...BASE_VIEW, ...toCss(style) } as any;
  if (pointerEvents === 'none' || pointerEvents === 'box-none') css.pointerEvents = pointerEvents === 'none' ? 'none' : 'none';
  return (
    <div
      ref={(el) => {
        (r as any).current = el;
        if (typeof ref === 'function') ref(el);
        else if (ref) ref.current = el ? { measureInWindow: (cb: any) => { const b = el.getBoundingClientRect(); const o = rootOff(); cb(b.left - o.x, b.top - o.y, b.width, b.height); } } : null;
      }}
      style={css}
      aria-label={accessibilityLabel}
      onPointerDownCapture={p.onTouchStart ? (e) => p.onTouchStart(evt(e)) : undefined}
      onPointerMove={p.onTouchMove ? (e) => p.onTouchMove(evt(e)) : undefined}
      onPointerUp={p.onTouchEnd ? (e) => p.onTouchEnd(evt(e)) : undefined}
      onPointerCancel={p.onTouchCancel ? (e) => p.onTouchCancel(evt(e)) : undefined}
      onWheel={p.onWheel}
      onContextMenu={p.onContextMenu ? (e) => { e.preventDefault(); p.onContextMenu(evt(e)); } : undefined}
      {...panProps(p.__pan)}
      {...(p.__pan ? { 'data-pan': '1' } : {})}
    >
      {pointerEvents === 'box-none' ? <div style={{ ...BASE_VIEW, ...toCss(style), position: 'static', pointerEvents: 'auto', background: 'transparent', padding: 0, margin: 0, border: 0 } as any}>{children}</div> : children}
    </div>
  );
});
// «Dimensione del testo» delle Impostazioni (come src/ui/rn sul telefono)
const useTextK = () => useSyncExternalStore(subscribeText, () => textScale());
const scaleCss = (css: any, k: number) => {
  if (k === 1) return css;
  if (css.fontSize != null) css.fontSize = parseFloat(String(css.fontSize)) * k + 'px';
  if (css.lineHeight != null && String(css.lineHeight).endsWith('px')) css.lineHeight = parseFloat(String(css.lineHeight)) * k + 'px';
  return css;
};

export function Text(p: any) {
  const inText = useContext(TextCtx);
  const tk = useTextK();
  const tr = useRef<HTMLSpanElement>(null);
  useLayout(tr as any, p.onLayout);
  useLayoutEffect(() => {
    const el = tr.current;
    if (!el || !p.adjustsFontSizeToFit) return;
    const fit = () => {
      const base = (toCss(p.style) as any).fontSize ? parseFloat((toCss(p.style) as any).fontSize) : 14;
      el.style.fontSize = base + 'px';
      let k = 1;
      while (el.scrollWidth > el.clientWidth + 0.5 && k > (p.minimumFontScale || 0.5)) {
        k -= 0.03;
        el.style.fontSize = base * k + 'px';
      }
    };
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(el.parentElement || el);
    return () => ro.disconnect();
  });
  const css: any = scaleCss({ ...toCss(p.style) }, tk);
  if (!inText) Object.assign(css, { display: 'block', boxSizing: 'border-box', whiteSpace: 'pre-wrap', flexShrink: css.flexShrink ?? 0 });
  if (p.numberOfLines === 1) Object.assign(css, { whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' });
  else if (p.numberOfLines > 1) Object.assign(css, { display: '-webkit-box', WebkitLineClamp: p.numberOfLines, WebkitBoxOrient: 'vertical', overflow: 'hidden' });
  return (
    <TextCtx.Provider value>
      <span ref={tr} style={css} onClick={p.onPress ? (e) => { e.stopPropagation(); p.onPress(evt(e)); } : undefined}>
        {p.children}
      </span>
    </TextCtx.Provider>
  );
}
import HI from './hiindex.json';
import HS from '../../src/data/shinyIndex.json';
// illustrazioni grandi in pacchetti accanto alla pagina: hi/ normali, hs/ cromatiche ✦
const hiCache: Record<string, Promise<string | null>> = {};
const packs: Record<string, Promise<ArrayBuffer>> = {};
function loadHi(i: number, dir: 'hi' | 'hs' = 'hi'): Promise<string | null> {
  const e = ((dir === 'hs' ? HS : HI) as any)[i];
  if (!e) return Promise.resolve(null);
  const key = dir + i;
  if (!hiCache[key]) {
    const pkey = dir + e[0];
    const pk = packs[pkey] || (packs[pkey] = fetch(dir + '/p' + e[0] + '.webp').then((r) => r.arrayBuffer()));
    hiCache[key] = pk.then((b) => URL.createObjectURL(new Blob([b.slice(e[1], e[1] + e[2])], { type: 'image/webp' }))).catch(() => null);
  }
  return hiCache[key];
}
export function Image(p: any) {
  const src = p.source;
  const [u, setU] = useState<string | null>(null);
  useEffect(() => {
    if (src && typeof src === 'object' && 'hi' in src) loadHi(src.hi).then(setU);
    else if (src && typeof src === 'object' && 'hs' in src) loadHi(src.hs, 'hs').then((x) => (x ? setU(x) : loadHi(src.hs).then(setU)));
  }, [src]);
  const url = src && typeof src === 'object' ? ('hi' in src || 'hs' in src ? u : src.uri) : src;
  if (!url) return <div style={{ ...toCss(p.style) } as any} />;
  // tintColor: la sagoma dell'immagine riempita con quel colore (maschera CSS)
  if (p.tintColor) {
    const fit = p.contentFit === 'cover' ? 'cover' : 'contain';
    const m = { WebkitMaskImage: 'url("' + url + '")', maskImage: 'url("' + url + '")', WebkitMaskSize: fit, maskSize: fit, WebkitMaskRepeat: 'no-repeat', maskRepeat: 'no-repeat', WebkitMaskPosition: 'center', maskPosition: 'center' };
    return <div style={{ ...toCss(p.style), backgroundColor: p.tintColor, ...m } as any} />;
  }
  // sprite animati Gen 5: pixel netti come nelle bozze (.g5 { image-rendering: pixelated })
  const px = typeof url === 'string' && /\.gif$/.test(url) ? { imageRendering: 'pixelated' } : null;
  // un <img> posizionato con left/right/top/bottom non si allarga da solo (come fa una View): misure esplicite,
  // altrimenti resta alla sua grandezza vera in alto a sinistra (le immagini piccole in chat, StyleSheet.absoluteFill)
  const css: any = toCss(p.style);
  const len = (v: unknown) => (typeof v === 'number' ? v + 'px' : String(v));
  if (css.position === 'absolute') {
    if (css.width == null && css.left != null && css.right != null) css.width = 'calc(100% - ' + len(css.left) + ' - ' + len(css.right) + ')';
    if (css.height == null && css.top != null && css.bottom != null) css.height = 'calc(100% - ' + len(css.top) + ' - ' + len(css.bottom) + ')';
  }
  return (
    <img
      src={url}
      draggable={false}
      style={{ ...css, objectFit: p.contentFit || p.resizeMode || 'contain', ...px } as any}
      alt=""
      onLoad={p.onLoad ? (e: any) => p.onLoad({ source: { width: e.currentTarget.naturalWidth, height: e.currentTarget.naturalHeight } }) : undefined}
      onError={p.onError ? () => p.onError() : undefined}
    />
  );
}
/** misure naturali di un'immagine (come Image.getSize di React Native) */
Image.getSize = (uri: string, ok: (w: number, h: number) => void, fail?: (e: unknown) => void) => {
  const im = new window.Image();
  im.onload = () => ok(im.naturalWidth, im.naturalHeight);
  im.onerror = (e) => fail?.(e);
  im.src = uri;
};
export function TextInput(p: any) {
  const css = scaleCss({ backgroundColor: 'transparent', ...toCss(p.style), border: 0, outline: 0, boxSizing: 'border-box' }, useTextK()) as any;
  const type = p.secureTextEntry ? 'password' : p.keyboardType === 'email-address' ? 'email' : undefined;
  const props = { value: p.value, placeholder: p.placeholder, readOnly: p.editable === false, type, autoComplete: p.autoComplete, autoCapitalize: p.autoCapitalize, onChange: (e: any) => p.onChangeText?.(e.target.value), onKeyDown: (e: any) => { if (e.key === 'Enter' && !p.multiline) p.onSubmitEditing?.(); }, onBlur: () => { p.onBlur?.(); p.onEndEditing?.(); }, style: css, 'aria-label': p.accessibilityLabel };
  return p.multiline ? <textarea {...props} style={{ ...css, resize: 'none' }} /> : <input {...props} />;
}
function usePress(p: any) {
  const [pressed, setPressed] = useState(false);
  const t = useRef<any>(null);
  const long = useRef(false);
  const t0 = useRef<{ x: number; y: number } | null>(null);
  return {
    pressed,
    handlers: {
      onPointerMove: (e: any) => { const o = t0.current; if (o && Math.abs(e.clientX - o.x) + Math.abs(e.clientY - o.y) > (e.pointerType === 'touch' ? 14 : 6) && !long.current) { clearTimeout(t.current); setPressed(false); } },
      onPointerDown: (e: any) => { t0.current = { x: e.clientX, y: e.clientY }; setPressed(true); p.onPressIn?.(evt(e)); long.current = false; if (p.onLongPress) { const ev = evt(e); t.current = setTimeout(() => { long.current = true; p.onLongPress(ev); }, p.delayLongPress || 500); } },
      onPointerUp: (e: any) => { setPressed(false); clearTimeout(t.current); p.onPressOut?.(evt(e)); },
      onPointerLeave: () => { setPressed(false); clearTimeout(t.current); },
      onClick: (e: any) => { e.stopPropagation(); if (!p.disabled && !long.current) p.onPress?.(evt(e)); },
      onContextMenu: p.onContextMenu ? (e: any) => { e.preventDefault(); e.stopPropagation(); clearTimeout(t.current); setPressed(false); p.onContextMenu(evt(e)); } : undefined,
    },
  };
}
/** ruoli di accessibilità dell'app portati nel sito (lettori di schermo e prove automatiche) */
const WEB_ROLES: Record<string, string> = { tab: 'tab', radio: 'radio', switch: 'switch', checkbox: 'checkbox', link: 'link' };

export function Pressable(p: any) {
  const { pressed, handlers } = usePress(p);
  const r = useRef<HTMLDivElement>(null);
  useLayout(r, p.onLayout);
  const [hovered, setHovered] = useState(false);
  const style = typeof p.style === 'function' ? p.style({ pressed, hovered }) : p.style;
  const children = typeof p.children === 'function' ? p.children({ pressed, hovered }) : p.children;
  return (
    <div ref={r} role={WEB_ROLES[p.accessibilityRole as string] || "button"} aria-selected={p.accessibilityState?.selected} aria-checked={p.accessibilityState?.checked} aria-label={p.accessibilityLabel} {...handlers} onPointerEnter={() => setHovered(true)} onPointerLeave={() => setHovered(false)} style={{ ...BASE_VIEW, cursor: 'pointer', ...toCss(style) } as any}>
      {children}
    </div>
  );
}
export const TouchableOpacity = Pressable;
export const KeyboardAvoidingView = (p: any) => <View style={p.style}>{p.children}</View>;
export const ScrollView = React.forwardRef(function ScrollView(p: any, ref: any) {
  const el = useRef<HTMLDivElement>(null);
  React.useImperativeHandle(ref, () => ({ scrollTo: ({ x, y }: any) => { if (!el.current) return; if (x != null) el.current.scrollLeft = x; if (y != null || x == null) el.current.scrollTop = y ?? 0; }, scrollToEnd: () => el.current && el.current.scrollTo({ top: el.current.scrollHeight, behavior: "smooth" }) }));
  const horiz = !!p.horizontal;
  const inner = useRef<HTMLDivElement>(null);
  const cb = useRef(p);
  cb.current = p;
  React.useEffect(() => {
    const o = el.current, i = inner.current;
    if (!o || !i || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(() => {
      cb.current.onLayout?.({ nativeEvent: { layout: { x: o.offsetLeft, y: o.offsetTop, width: o.clientWidth, height: o.clientHeight } } });
      cb.current.onContentSizeChange?.(i.scrollWidth, i.scrollHeight);
    });
    ro.observe(o);
    ro.observe(i);
    return () => ro.disconnect();
  }, []);
  // guardTouch: chi parte da qui (es. una fila che scorre di lato) blocca lo scorrimento che cambia pagina/scheda
  const touchStart = p.onTouchStart
    ? (e: any) => {
        cb.current.onTouchStart?.(evt(e));
        const up = () => {
          cb.current.onTouchEnd?.();
          window.removeEventListener('pointerup', up, true);
          window.removeEventListener('pointercancel', up, true);
        };
        window.addEventListener('pointerup', up, true);
        window.addEventListener('pointercancel', up, true);
      }
    : undefined;
  return (
    <div
      ref={el}
      onPointerDownCapture={touchStart}
      data-hscroll={horiz ? '1' : undefined}
      onScroll={(e: any) => {
        const t = e.target;
        // snapToInterval (fila che si ferma su una carta): sul sito lo fa questo, a scorrimento finito
        if (horiz && p.snapToInterval) {
          clearTimeout((t as any).__snap);
          (t as any).__snap = setTimeout(() => {
            const k = Math.round(t.scrollLeft / p.snapToInterval);
            if (Math.abs(t.scrollLeft - k * p.snapToInterval) > 1) t.scrollTo({ left: k * p.snapToInterval, behavior: 'smooth' });
          }, 120);
        }
        p.onScroll?.({ nativeEvent: { contentOffset: { y: t.scrollTop, x: t.scrollLeft }, layoutMeasurement: { height: t.clientHeight, width: t.clientWidth }, contentSize: { height: t.scrollHeight, width: t.scrollWidth } } });
        if (p.__onEnd && t.scrollTop + t.clientHeight > t.scrollHeight - 600) p.__onEnd();
      }}
      style={{ ...BASE_VIEW, flexGrow: horiz ? 0 : 1, flexShrink: 1, overflowY: horiz || p.scrollEnabled === false ? 'hidden' : 'auto', scrollbarGutter: horiz ? undefined : 'stable', overflowX: horiz && p.scrollEnabled !== false ? 'auto' : 'hidden', ...toCss(p.style) } as any}
    >
      <div ref={inner} style={{ ...BASE_VIEW, flexDirection: horiz ? 'row' : 'column', ...toCss(p.contentContainerStyle) } as any}>{p.stickyHeaderIndices ? React.Children.toArray(p.children).map((ch: any, i: number) => (p.stickyHeaderIndices.includes(i) ? <div key={'st' + i} style={{ ...BASE_VIEW, position: 'sticky', top: 0, zIndex: 5 } as any}>{ch}</div> : ch)) : p.children}</div>
    </div>
  );
});
export function FlatList(p: any) {
  const H = p.ListHeaderComponent, E = p.ListEmptyComponent;
  const [n, setN] = useState(30);
  useEffect(() => setN(30), [p.data]);
  const data = (p.data || []).slice(0, n);
  return (
    <ScrollView
      style={p.style}
      contentContainerStyle={p.contentContainerStyle}
      onScroll={(e: any) => { p.onScroll?.(e); }}
      onLayout={p.onLayout}
      onContentSizeChange={p.onContentSizeChange}
      __onEnd={() => n < (p.data || []).length && setN(n + 40)}
    >
      {H ? (React.isValidElement(H) ? H : <H />) : null}
      {data.length ? data.map((item: any, index: number) => <React.Fragment key={p.keyExtractor ? p.keyExtractor(item, index) : index}>{p.renderItem({ item, index })}</React.Fragment>) : E ? (React.isValidElement(E) ? E : <E />) : null}
    </ScrollView>
  );
}
export function Modal(p: any) {
  if (!p.visible) return null;
  const el = <div style={{ position: 'absolute', left: 0, top: 0, right: 0, bottom: 0, zIndex: 1000, display: 'flex', flexDirection: 'column' }}>{p.children}</div>;
  const root = typeof document !== 'undefined' ? document.getElementById('root') : null;
  return root ? createPortal(el, root) : el;
}
export function ActivityIndicator() {
  return <span>…</span>;
}

/* ---------------- Animated ---------------- */
type L = () => void;
class AVal {
  v: number;
  ls = new Set<L>();
  constructor(v: number) { this.v = v; }
  __get() { return this.v; }
  setValue(v: number) { this.v = v; this.ls.forEach((f) => f()); }
  addListener(f: (x: { value: number }) => void) { const g = () => f({ value: this.v }); this.ls.add(g); return g as any; }
  removeListener(g: any) { this.ls.delete(g); }
  stopAnimation() {}
  interpolate(c: { inputRange: number[]; outputRange: (number | string)[] }) { return new AInterp(this, c); }
  __subs(): AVal[] { return [this]; }
}
class AInterp {
  constructor(public src: any, public c: { inputRange: number[]; outputRange: (number | string)[] }) {}
  __subs(): AVal[] { return this.src.__subs(); }
  __get() {
    const x = this.src.__get();
    const { inputRange: I, outputRange: O } = this.c;
    let i = 0;
    while (i < I.length - 2 && x > I[i + 1]) i++;
    const t = I[i + 1] === I[i] ? 0 : Math.max(0, Math.min(1, (x - I[i]) / (I[i + 1] - I[i])));
    const a = O[i], b = O[i + 1];
    if (typeof a === 'number' && typeof b === 'number') return a + (b - a) * t;
    const na = parseFloat(String(a)), nb = parseFloat(String(b)), unit = String(a).replace(/^[-\d.]+/, '');
    return na + (nb - na) * t + unit;
  }
  interpolate(c: any) { return new AInterp(this, c); }
}
/** un numero semplice dentro add / multiply / divide (come in React Native) */
const lift = (x: any) => (typeof x === 'number' ? { __subs: (): AVal[] => [], __get: () => x } : x);
class ADiv {
  constructor(public a: any, public b: any) {}
  __subs(): AVal[] { return [...this.a.__subs(), ...this.b.__subs()]; }
  __get() { const d = this.b.__get(); return d === 0 ? 0 : this.a.__get() / d; }
  interpolate(c: any) { return new AInterp(this, c); }
}
class AAdd {
  constructor(public a: any, public b: any) {}
  __subs(): AVal[] { return [...this.a.__subs(), ...this.b.__subs()]; }
  __get() { return this.a.__get() + this.b.__get(); }
  interpolate(c: any) { return new AInterp(this, c); }
}
class AMul {
  constructor(public a: any, public b: any) {}
  __subs(): AVal[] { return [...this.a.__subs(), ...this.b.__subs()]; }
  __get() { return this.a.__get() * this.b.__get(); }
  interpolate(c: any) { return new AInterp(this, c); }
}
class AXY {
  x: AVal; y: AVal;
  constructor(v?: { x: number; y: number }) { this.x = new AVal(v?.x || 0); this.y = new AVal(v?.y || 0); }
  setValue(v: { x: number; y: number }) { this.x.setValue(v.x); this.y.setValue(v.y); }
}
type Anim = { start: (cb?: (r: { finished: boolean }) => void) => void; stop: () => void; __reset?: () => void };
function bezier(x1: number, y1: number, x2: number, y2: number) {
  const cx = 3 * x1, bx = 3 * (x2 - x1) - cx, ax = 1 - cx - bx, cy = 3 * y1, by = 3 * (y2 - y1) - cy, ay = 1 - cy - by;
  const sx = (t: number) => ((ax * t + bx) * t + cx) * t, sy = (t: number) => ((ay * t + by) * t + cy) * t, dx = (t: number) => (3 * ax * t + 2 * bx) * t + cx;
  return (x: number) => { let t = x; for (let i = 0; i < 8; i++) { const e = sx(t) - x; if (Math.abs(e) < 1e-4) break; const d = dx(t); if (Math.abs(d) < 1e-6) break; t -= e / d; } return sy(Math.max(0, Math.min(1, t))); };
}
function tween(v: AVal, to: number, dur: number, delay: number, ease: (t: number) => number): Anim {
  let raf = 0, tm: any = 0, stopped = false, first: number | null = null;
  return {
    __reset: () => { if (first !== null) v.setValue(first); },
    start: (cb) => {
      const go = () => {
        if (first === null) first = v.v;
        const from = v.v, t0 = performance.now();
        if (dur <= 0) { v.setValue(to); cb?.({ finished: true }); return; }
        const step = (now: number) => {
          if (stopped) return;
          const k = Math.min(1, (now - t0) / dur);
          v.setValue(from + (to - from) * ease(k));
          if (k < 1) raf = requestAnimationFrame(step); else cb?.({ finished: true });
        };
        raf = requestAnimationFrame(step);
      };
      if (delay) tm = setTimeout(go, delay); else go();
    },
    stop: () => { stopped = true; cancelAnimationFrame(raf); clearTimeout(tm); },
  };
}
const overshoot = (k: number) => { const c1 = 1.2, c3 = c1 + 1; return 1 + c3 * Math.pow(k - 1, 3) + c1 * Math.pow(k - 1, 2); };
function seqA(list: Anim[]): Anim { let st = false; return { start: (cb) => { let i = 0; const nx = () => { if (st) return; if (i >= list.length) { cb?.({ finished: true }); return; } list[i++].start(nx); }; nx(); }, stop: () => { st = true; list.forEach((a) => a.stop()); } }; }
function parA(list: Anim[]): Anim { return { start: (cb) => { let n = list.length; if (!n) { cb?.({ finished: true }); return; } list.forEach((a) => a.start(() => { if (--n === 0) cb?.({ finished: true }); })); }, stop: () => list.forEach((a) => a.stop()) }; }
function collect(st: any, out: AVal[]) {
  if (!st) return;
  if (Array.isArray(st)) st.forEach((x) => collect(x, out));
  else if (typeof st === 'object') {
    if (typeof st.__subs === 'function') out.push(...st.__subs());
    else Object.values(st).forEach((x) => collect(x, out));
  }
}
function animated(C: any) {
  return React.forwardRef(function AnimatedComp(p: any, ref: any) {
    const [, force] = useReducer((x: number) => x + 1, 0);
    const subs: AVal[] = [];
    collect(p.style, subs);
    useEffect(() => {
      const fs = subs.map((s) => { const f = () => force(); s.ls.add(f); return [s, f] as const; });
      return () => fs.forEach(([s, f]) => s.ls.delete(f));
    });
    return <C {...p} ref={ref} />;
  });
}
export const Animated = {
  Value: AVal,
  ValueXY: AXY,
  View: animated(View),
  Text: animated(Text),
  ScrollView: animated(ScrollView),
  timing: (v: AVal, c: { toValue: number; duration?: number; delay?: number; easing?: (t: number) => number }) => tween(v, c.toValue, c.duration ?? 300, c.delay ?? 0, c.easing || ((t: number) => t)),
  spring: (v: AVal, c: { toValue: number; bounciness?: number }) => tween(v, c.toValue, 420, 0, (c.bounciness ?? 8) > 4 ? overshoot : bezier(0.22, 0.9, 0.25, 1)),
  parallel: (a: Anim[]) => parA(a),
  sequence: (a: Anim[]) => seqA(a),
  loop: (a: Anim, o?: { iterations?: number }) => {
    let st = false;
    return {
      start: (cb?: (r: { finished: boolean }) => void) => {
        let n = 0;
        const run = () => {
          if (st) return;
          if (o?.iterations != null && o.iterations > 0 && n >= o.iterations) { cb?.({ finished: true }); return; }
          n++;
          (a as any).__reset?.();
          a.start(run);
        };
        run();
      },
      stop: () => { st = true; a.stop(); },
    };
  },
  add: (a: any, b: any) => new AAdd(lift(a), lift(b)),
  multiply: (a: any, b: any) => new AMul(lift(a), lift(b)),
  divide: (a: any, b: any) => new ADiv(lift(a), lift(b)),
  delay: (ms: number): Anim => { let tm: any = 0; return { start: (cb) => { tm = setTimeout(() => cb?.({ finished: true }), ms); }, stop: () => clearTimeout(tm) }; },
  // Animated.event: copia contentOffset (o altri valori) dentro gli Animated.Value, poi chiama listener
  event: (map: any[], cfg?: { listener?: (e: any) => void }) => (e: any) => {
    const put = (m: any, v: any) => {
      if (!m || v == null) return;
      if (m instanceof AVal) return m.setValue(v);
      if (typeof m === 'object') Object.keys(m).forEach((k) => put(m[k], v[k]));
    };
    put(map[0], e);
    cfg?.listener?.(e);
  },
};
const _sin = (t: number) => 1 - Math.cos((t * Math.PI) / 2);
const _quad = (t: number) => t * t;
export const Easing = {
  bezier, linear: (t: number) => t, ease: bezier(0.25, 0.1, 0.25, 1), sin: _sin, quad: _quad, cubic: (t: number) => t * t * t,
  in: (f: (t: number) => number) => f,
  out: (f: (t: number) => number) => (t: number) => 1 - f(1 - t),
  inOut: (f: (t: number) => number) => (t: number) => (t < 0.5 ? f(2 * t) / 2 : 1 - f(2 * (1 - t)) / 2),
  back: (s = 1.70158) => (t: number) => t * t * ((s + 1) * t - s),
};

/* ---------------- varie ---------------- */
// PanResponder minimo per l'anteprima: un dito (puntatore) con dx/dy e locationX/Y
export const PanResponder = { create: (cfg: any) => ({ panHandlers: { __pan: cfg } }) };
function panProps(cfg: any) {
  if (!cfg) return {};
  // lo stato del gesto vive sull'oggetto del PanResponder (che resta lo stesso), non in questa funzione:
  // se il componente si ridisegna durante il trascinamento (es. una finestra che si sposta) il gesto continua
  const S = (cfg.__s ||= { start: null, on: false, el: null, off: null } as { start: { x: number; y: number } | null; on: boolean; el: HTMLElement | null; off: (() => void) | null });
  const ne = (e: any) => {
    const b = (S.el || e.currentTarget).getBoundingClientRect();
    return { nativeEvent: { locationX: e.clientX - b.left, locationY: e.clientY - b.top, pageX: e.clientX, pageY: e.clientY, touches: [] } };
  };
  const g = (e: any) => ({ dx: e.clientX - S.start!.x, dy: e.clientY - S.start!.y });
  const W_ = window as any;
  const reset = () => {
    if (W_.__panOwner === cfg) W_.__panOwner = null;
    S.off?.();
    S.off = null;
    S.start = null;
    S.on = false;
    S.el = null;
    document.body.style.userSelect = '';
  };
  const move = (e: any, doc = false) => {
    if (!S.start) return false;
    // fuori dall'elemento: se un altro trascinamento ha già preso il gesto, è suo
    if (doc && W_.__panOwner && W_.__panOwner !== cfg) return false;
    if (!S.on && cfg.onMoveShouldSetPanResponder(ne(e), g(e))) {
      S.on = true;
      W_.__panOwner = cfg;
      // niente testo selezionato mentre si trascina col mouse
      window.getSelection?.()?.removeAllRanges();
      document.body.style.userSelect = 'none';
      cfg.onPanResponderGrant?.(ne(e), g(e));
    }
    if (!S.on) return false;
    W_.__panOwner = cfg;
    cfg.onPanResponderMove?.(ne(e), g(e));
    return true;
  };
  const up = (e: any) => {
    if (!S.start) return false;
    const was = S.on;
    // se il trascinamento col mouse ha fatto scorrere una lista, il gesto era suo
    if (was && !W_.__dsUsed) cfg.onPanResponderRelease?.(ne(e), g(e));
    reset();
    return was;
  };
  return {
    onPointerDown: (e: any) => {
      S.off?.();
      S.start = { x: e.clientX, y: e.clientY };
      S.el = e.currentTarget;
      // come su telefono: chi ha onMoveShouldSetPanResponder prende il gesto solo quando la condizione è vera
      S.on = !cfg.onMoveShouldSetPanResponder;
      if (S.on) {
        if (!W_.__panOwner) W_.__panOwner = cfg;
        cfg.onPanResponderGrant?.(ne(e), { dx: 0, dy: 0 });
      }
      // il mouse può uscire dall'elemento prima che il gesto parta (o andare più veloce del ridisegno):
      // i movimenti fuori dall'elemento arrivano dal documento; quelli dentro li gestisce l'elemento stesso
      const el = e.currentTarget as HTMLElement;
      const dm = (ev: PointerEvent) => {
        if (!el.contains(ev.target as Node)) move(ev, true);
      };
      // il rilascio arriva qui dopo l'elemento: se nessuno l'ha chiuso (fuori dall'elemento, o fermato da uno più interno) lo chiude ora
      const du = (ev: PointerEvent) => {
        if (!S.start) S.off?.();
        else if (el.contains(ev.target as Node)) reset(); // il gesto l'ha preso uno più interno: qui si chiude e basta
        else up(ev);
      };
      const dc = () => {
        if (S.on) cfg.onPanResponderTerminate?.({ nativeEvent: {} }, { dx: 0, dy: 0 });
        reset();
      };
      document.addEventListener('pointermove', dm);
      document.addEventListener('pointerup', du);
      document.addEventListener('pointercancel', dc);
      S.off = () => {
        document.removeEventListener('pointermove', dm);
        document.removeEventListener('pointerup', du);
        document.removeEventListener('pointercancel', dc);
      };
    },
    onPointerMove: (e: any) => {
      // come su telefono: il gesto è di chi l'ha preso per primo (il più interno), i contenitori non lo vedono
      if (move(e)) e.stopPropagation();
    },
    onPointerUp: (e: any) => {
      if (up(e)) e.stopPropagation();
    },
    onPointerCancel: () => {
      if (S.on) cfg.onPanResponderTerminate?.({ nativeEvent: {} }, { dx: 0, dy: 0 });
      reset();
    },
  };
}
export const AccessibilityInfo = {
  isReduceMotionEnabled: async () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches,
  addEventListener: () => ({ remove: () => {} }),
};
export const BackHandler = { addEventListener: () => ({ remove: () => {} }) };
export const Platform = { OS: 'android', select: (o: any) => o.android ?? o.default };
const W = () => { const r = document.getElementById('root'); return { width: r ? r.clientWidth : window.innerWidth, height: r ? r.clientHeight : window.innerHeight, scale: 2, fontScale: 1 }; };
export const Dimensions = { get: () => W() };
export function useWindowDimensions() {
  // si aggiorna quando la finestra cambia dimensione (come su telefono quando si ruota)
  const [, setT] = useState(0);
  React.useEffect(() => {
    let raf = 0;
    const on = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => setT((n) => n + 1));
    };
    window.addEventListener('resize', on);
    return () => {
      window.removeEventListener('resize', on);
      cancelAnimationFrame(raf);
    };
  }, []);
  return W();
}
export function useColorScheme() {
  // tema del telefono/PC: segue l'impostazione di sistema e cambia insieme a lei
  const forced = (window as any).__scheme;
  const mq = typeof matchMedia === 'function' ? matchMedia('(prefers-color-scheme: dark)') : null;
  const [dark, setDark] = useState(mq ? mq.matches : false);
  React.useEffect(() => {
    if (!mq) return;
    const on = () => setDark(mq.matches);
    mq.addEventListener ? mq.addEventListener('change', on) : mq.addListener(on);
    return () => (mq.removeEventListener ? mq.removeEventListener('change', on) : mq.removeListener(on));
  }, []);
  return forced || (dark ? 'dark' : 'light');
}
export const Keyboard = { dismiss: () => { (document.activeElement as any)?.blur?.(); }, addListener: () => ({ remove: () => {} }) };
export type LayoutChangeEvent = any;
export type GestureResponderEvent = any;
export type NativeSyntheticEvent<T> = { nativeEvent: T };
export type NativeScrollEvent = any;
export type StyleProp<T> = T;
export type ViewStyle = any;
export type TextStyle = any;
export type ImageStyle = any;
export type TextProps = any;
export type PressableProps = any;

/** AppState nel browser: "active" quando la scheda è visibile */
export const AppState = {
  get currentState() {
    return document.visibilityState === 'visible' ? 'active' : 'background';
  },
  addEventListener: (_e: string, fn: (s: string) => void) => {
    const h = () => fn(document.visibilityState === 'visible' ? 'active' : 'background');
    document.addEventListener('visibilitychange', h);
    window.addEventListener('focus', h);
    return { remove: () => { document.removeEventListener('visibilitychange', h); window.removeEventListener('focus', h); } };
  },
};

// apre un link in una nuova scheda (nel sito serve poco: gli aggiornamenti dell'app non ci sono)
export const Linking = { openURL: async (u: string) => { window.open(u, '_blank', 'noopener'); } };
/** condivisione: il foglio del sistema se il browser lo ha, altrimenti negli appunti */
export const Share = {
  share: async (c: { message?: string; title?: string }) => {
    const n = navigator as any;
    if (n.share) {
      try {
        await n.share({ text: c.message, title: c.title });
        return { action: 'sharedAction' };
      } catch {
        return { action: 'dismissedAction' };
      }
    }
    await n.clipboard?.writeText?.(c.message ?? '');
    return { action: 'copied' };
  },
  sharedAction: 'sharedAction',
  dismissedAction: 'dismissedAction',
};
