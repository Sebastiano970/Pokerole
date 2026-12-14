// Costruisce il sito (web app) dalla stessa app di src/.
// Uso:  npm run sito      ->  la cartella web/dist è pronta da trascinare su Netlify (Deploys)
//
// Cosa fa:
//  1. impacchetta l'app in un solo file (dist/app.js), mettendo al posto dei pezzi solo-Android
//     i sostituti per il browser che stanno in web/shims (memoria, file, foto, vibrazione…);
//  2. copia la pagina, le immagini grandi dei Pokémon, le icone;
//  3. scrive manifest (installabile come app), service worker (funziona offline),
//     regole di sicurezza per Netlify (_headers) e robots.txt (niente Google).
import { build } from 'esbuild';
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const S = join(HERE, 'shims');
const OUT = join(HERE, 'dist');
const SUPABASE = 'hbywfovvdnuazfslghqu.supabase.co';
// sito dei versi (lo stesso indirizzo di CLOUD.cries in src/core/cloudConfig.ts)
const CRIES_URL = /cries:\s*'([^']+)'/.exec(readFileSync(join(HERE, '..', 'src', 'core', 'cloudConfig.ts'), 'utf8'))[1];
const CRIES = new URL(CRIES_URL).hostname;
// versi dentro il sito (cr/) finché CLOUD.cries punta al sito stesso; altrimenti sito dei versi a parte
const SITE_URL = /site:\s*'([^']+)'/.exec(readFileSync(join(HERE, '..', 'src', 'core', 'cloudConfig.ts'), 'utf8'))[1];
const CRIES_IN_SITE = CRIES_URL.startsWith(SITE_URL);

rmSync(OUT, { recursive: true, force: true });
mkdirSync(OUT, { recursive: true });

// 1. app.js
const shim = (f) => join(S, f);
const alias = {
  'react-native': shim('react-native.tsx'),
  'expo-image': shim('expo-image.tsx'),
  'expo-linear-gradient': shim('expo-linear-gradient.tsx'),
  'react-native-svg': shim('svg.tsx'),
  'expo-image-picker': shim('picker.tsx'),
  'expo-audio': shim('expo-audio.tsx'),
  'expo-image-manipulator': shim('manipulator.tsx'),
  'expo-clipboard': shim('clipboard.ts'),
  '@react-native-community/netinfo': shim('netinfo.ts'),
};
for (const m of ['expo', 'expo-status-bar', 'expo-splash-screen', 'expo-system-ui', 'expo-haptics', 'react-native-safe-area-context', 'expo-file-system', 'expo-intent-launcher', 'react-native-view-shot', 'expo-sharing', 'expo-document-picker', '@react-native-async-storage/async-storage', 'expo-secure-store'])
  alias[m] = shim('misc.tsx');
// le immagini dell'app (require di file) nel browser sono incluse direttamente
const images = { name: 'immagini', setup: (b) => b.onResolve({ filter: /data\/images$/ }, () => ({ path: shim('images.web.ts') })) };
// i versi dei Pokémon nel browser: uno per file (cr/N.mp3, gli stessi che scarica il telefono)
const cries = { name: 'versi', setup: (b) => b.onResolve({ filter: /data\/cries$/ }, () => ({ path: shim('cries.web.ts') })) };

await build({
  entryPoints: [join(HERE, 'entry.tsx')],
  bundle: true,
  minify: true,
  charset: 'ascii',
  outfile: join(OUT, 'app.js'),
  alias,
  jsx: 'automatic',
  plugins: [images, cries],
  // musica dell'evoluzione (anche negli scambi): file a parte in dist/sound, scaricati solo quando suonano
  loader: { '.webp': 'dataurl', '.png': 'dataurl', '.ttf': 'dataurl', '.mp3': 'file', '.wav': 'file' },
  assetNames: 'sound/[name]-[hash]',
  publicPath: './',
  define: { 'process.env.NODE_ENV': '"production"' },
  logLevel: 'error',
});
console.log('app.js:', (statSync(join(OUT, 'app.js')).size / 1e6).toFixed(1), 'MB');

// 2. pagina, immagini, icone
cpSync(join(HERE, 'static'), OUT, { recursive: true });
// versi (uno per file): li usa il sito e li scarica il telefono la prima volta che servono (src/data/cries.ts)
// i versi NON vanno più nel sito: si prepara a parte web/versi (1025 file, da caricare una volta sola)
const VERSI = join(HERE, 'versi');
rmSync(VERSI, { recursive: true, force: true });
if (CRIES_IN_SITE) {
  cpSync(join(HERE, '..', 'assets', 'cries'), join(OUT, 'cr'), { recursive: true });
} else {
  cpSync(join(HERE, '..', 'assets', 'cries'), VERSI, { recursive: true });
  writeFileSync(join(VERSI, '_headers'), '/*\n  Access-Control-Allow-Origin: *\n  Cache-Control: public, max-age=31536000, immutable\n  X-Robots-Tag: noindex, nofollow\n');
  writeFileSync(join(VERSI, 'index.html'), '<!doctype html><meta charset="utf-8"><title>Tallgrass · versi</title><p>Versi dei Pokémon per Tallgrass.</p>');
  writeFileSync(join(VERSI, 'robots.txt'), 'User-agent: *\nDisallow: /\n');
}

// 3. manifest, service worker, sicurezza
const man = {
  name: 'Tallgrass', short_name: 'Tallgrass', description: 'Tallgrass: schede di Pokémon, allenatori, lobby con il Master e Pokédex per il gioco di ruolo Pokérole.',
  lang: 'it', start_url: '.', scope: '.', display: 'standalone', orientation: 'any',
  background_color: '#063F32', theme_color: '#063F32',
  icons: [
    { src: 'icons/tg-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
    { src: 'icons/tg-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
    { src: 'icons/tg-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    { src: 'tallgrass.svg', sizes: 'any', type: 'image/svg+xml', purpose: 'any' },
  ],
};
writeFileSync(join(OUT, 'manifest.webmanifest'), JSON.stringify(man, null, 1));
writeFileSync(join(OUT, 'reg.js'), 'if("serviceWorker" in navigator&&location.protocol.startsWith("http"))addEventListener("load",function(){navigator.serviceWorker.register("sw.js").catch(function(){})});\n');

const d = new Date();
const ver = [d.getFullYear(), d.getMonth() + 1, d.getDate(), d.getHours(), d.getMinutes()].map((x) => String(x).padStart(2, '0')).join('');
const list = (dir) => (existsSync(join(OUT, dir)) ? readdirSync(join(OUT, dir)).sort().map((f) => dir + '/' + f) : []);
// subito: solo pagina, app e icone; le immagini grandi (hi/) si salvano la prima volta che servono
const files = ['./', 'index.html', 'app.js', 'reg.js', 'manifest.webmanifest', 'favicon.ico', 'favicon-tg.ico', 'tallgrass.svg', ...list('icons')];
writeFileSync(
  join(OUT, 'sw.js'),
  `// Funziona anche senza connessione: i file dell'app restano salvati nel browser.
// Pagina e app.js: prima la rete (così arrivano gli aggiornamenti), se manca la rete la copia salvata.
const CACHE = 'pokerole-${ver}';
const FILES = ${JSON.stringify(files)};
self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET') return;
  // sprite animati (Showdown): la prima volta dalla rete, poi restano salvati anche offline
  if (u.hostname === 'play.pokemonshowdown.com' || u.hostname === 'raw.githubusercontent.com' || u.hostname === '${CRIES}') {
    e.respondWith(caches.match(e.request).then((m) => m || fetch(e.request).then((r) => { if (r.ok || r.type === 'opaque') { const c = r.clone(); caches.open(CACHE).then((x) => x.put(e.request, c)); } return r; })));
    return;
  }
  if (u.origin !== location.origin) return;
  const fresh = u.pathname.endsWith('/') || u.pathname.endsWith('.html') || u.pathname.endsWith('app.js');
  if (fresh) {
    e.respondWith(fetch(e.request).then((r) => { const c = r.clone(); caches.open(CACHE).then((x) => x.put(e.request, c)); return r; }).catch(() => caches.match(e.request, { ignoreSearch: true })));
  } else {
    e.respondWith(caches.match(e.request, { ignoreSearch: true }).then((m) => m || fetch(e.request).then((r) => { if (r.ok) { const c = r.clone(); caches.open(CACHE).then((x) => x.put(e.request, c)); } return r; })));
  }
});
`,
);

const csp = [
  "default-src 'self'", "script-src 'self'", "style-src 'self' 'unsafe-inline'", "img-src 'self' data: blob: https://play.pokemonshowdown.com https://raw.githubusercontent.com", `media-src 'self' data: blob: https://${CRIES}`,
  "font-src 'self' data:", `connect-src 'self' https://${SUPABASE} wss://${SUPABASE} https://play.pokemonshowdown.com https://raw.githubusercontent.com https://${CRIES}`, "worker-src 'self'", "manifest-src 'self'", "object-src 'none'",
  "base-uri 'none'", "form-action 'none'", "frame-ancestors 'none'", 'upgrade-insecure-requests',
].join('; ');
writeFileSync(
  join(OUT, '_headers'),
  `# Regole di sicurezza lette da Netlify
/*
  Content-Security-Policy: ${csp}
  X-Frame-Options: DENY
  X-Content-Type-Options: nosniff
  Referrer-Policy: no-referrer
  Permissions-Policy: camera=(), microphone=(), geolocation=(), payment=(), usb=(), interest-cohort=()
  Cross-Origin-Opener-Policy: same-origin
  Strict-Transport-Security: max-age=31536000; includeSubDomains
  X-Robots-Tag: noindex, nofollow

/sw.js
  Cache-Control: no-cache
`,
);
writeFileSync(join(OUT, 'robots.txt'), 'User-agent: *\nDisallow: /\n');
console.log('Sito pronto in web/dist (versione ' + ver + '): carica la cartella dist su Cloudflare Pages (Create deployment).');
