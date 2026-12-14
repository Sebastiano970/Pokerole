// Fa tutto in fila e si ferma al primo errore:
//   controlli (tipi e prove) → prebuild → build dell'APK → file per la release (npm run rilascio)
// Uso:  npm run apk
import { spawnSync } from 'node:child_process';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const WIN = process.platform === 'win32';
const run = (title, cmd, args, cwd = ROOT) => {
  console.log('\n=== ' + title + ' ===');
  const r = spawnSync(cmd, args, { cwd, stdio: 'inherit', shell: WIN });
  if (r.status !== 0) {
    console.error('\nFERMATO a «' + title + '»: correggi l\'errore qui sopra e rilancia  npm run apk');
    process.exit(r.status || 1);
  }
};
run('Controlli', 'npm', ['run', 'check']);
run('Prebuild', 'npx', ['expo', 'prebuild', '--platform', 'android', '--clean']);
run('Build dell\'APK', WIN ? 'gradlew.bat' : './gradlew', ['assembleRelease'], join(ROOT, 'android'));
run('File per la release', 'node', [join(ROOT, 'scripts', 'rilascio.mjs')]);
