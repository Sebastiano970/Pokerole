// Prepara i due file da caricare nella release di GitHub, dopo aver creato l'APK:
//   rilascio/tallgrass.apk    l'app
//   rilascio/versione.json    numero di versione, novità e grandezza (le legge l'app per proporre l'aggiornamento)
// Uso:  npm run rilascio      (le novità si scrivono prima in NOVITA.txt, una per riga)
//
// Prima di copiare controlla che l'APK sia davvero quello di questa versione: se la build è fallita o è vecchia
// si ferma, invece di mettere il numero nuovo accanto a un APK vecchio (l'app continuerebbe a proporre l'aggiornamento).
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const app = JSON.parse(readFileSync(join(ROOT, 'app.json'), 'utf8')).expo;
const relDir = join(ROOT, 'android', 'app', 'build', 'outputs', 'apk', 'release');
const apk = join(relDir, 'app-release.apk');
const stop = (msg) => {
  console.error('\nRILASCIO FERMATO: ' + msg + '\nRifai la build:  npm run apk\n');
  process.exit(1);
};

if (!existsSync(apk)) stop("non trovo l'APK (" + apk + ').');

/* 1. il numero dentro l'APK è quello di app.json? (Gradle lo scrive in output-metadata.json) */
const meta = join(relDir, 'output-metadata.json');
if (existsSync(meta)) {
  const el = (JSON.parse(readFileSync(meta, 'utf8')).elements || [])[0] || {};
  if (el.versionCode !== app.android.versionCode || el.versionName !== app.version)
    stop("l'APK è la versione " + el.versionName + ' (codice ' + el.versionCode + '), ma app.json dice ' + app.version + ' (codice ' + app.android.versionCode + ').\nDopo aver cambiato app.json serve anche il prebuild: «npm run apk» lo fa da solo.');
} else console.warn('Avviso: non trovo output-metadata.json, non posso controllare il numero dentro l\'APK.');

/* 2. l'APK è più recente del codice? (se la build è fallita resta quello vecchio) */
const newest = (dir) => {
  let t = 0, f = '';
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    const p = join(dir, e.name);
    if (e.isDirectory()) {
      const r = newest(p);
      if (r.t > t) ({ t, f } = r);
    } else {
      const m = statSync(p).mtimeMs;
      if (m > t) (t = m), (f = p);
    }
  }
  return { t, f };
};
const apkTime = statSync(apk).mtimeMs;
let src = newest(join(ROOT, 'src'));
for (const f of ['app.json', 'index.ts', 'App.tsx'].map((x) => join(ROOT, x)).filter(existsSync)) {
  const m = statSync(f).mtimeMs;
  if (m > src.t) src = { t: m, f };
}
if (src.t > apkTime + 1000)
  stop("l'APK è più vecchio del codice: «" + src.f.replace(ROOT, '.') + '» è stato cambiato dopo l\'ultima build riuscita.\nProbabilmente la build è fallita o non è stata rifatta.');

/* 3. è firmato con la tua chiave e non con quella di prova? (serve keytool, che arriva con Java) */
const kt = spawnSync('keytool', ['-printcert', '-jarfile', apk], { encoding: 'utf8', shell: process.platform === 'win32' });
if (kt.status === 0 && kt.stdout) {
  if (/CN=Android Debug/i.test(kt.stdout)) stop("l'APK è firmato con la chiave di prova: non si installerebbe sopra la versione che hanno gli altri.\nControlla che la cartella della firma (C:\\Progetto\\firma) ci sia.");
} else console.warn('Avviso: non riesco a controllare la firma (keytool non trovato). Guarda che la build non abbia scritto «firma non trovata».');

const out = join(ROOT, 'rilascio');
mkdirSync(out, { recursive: true });
copyFileSync(apk, join(out, 'tallgrass.apk'));
const notesFile = join(ROOT, 'NOVITA.txt');
const notes = existsSync(notesFile) ? readFileSync(notesFile, 'utf8').trim() : '';
const size = statSync(apk).size;
writeFileSync(join(out, 'versione.json'), JSON.stringify({ version: app.version, code: app.android.versionCode, notes, apk: 'tallgrass.apk', size }, null, 1));
console.log('Pronto in ' + out + ': versione ' + app.version + ' (codice ' + app.android.versionCode + '), ' + (size / 1048576).toFixed(1) + ' MB.');
console.log('Su GitHub: Releases -> Draft a new release -> tag v' + app.version + ' -> trascina tallgrass.apk e versione.json -> Publish release.');
