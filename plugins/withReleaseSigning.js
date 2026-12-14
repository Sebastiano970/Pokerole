// Firma della versione release con la TUA chiave (non quella di prova di Expo), così ogni nuovo APK
// si installa sopra il precedente senza perdere le schede.
// La chiave sta FUORI dal progetto: cartella indicata da POKEROLE_FIRMA, altrimenti C:/Progetto/firma.
// Dentro: il file .jks e firma.properties con storeFile, storePassword, keyAlias, keyPassword
// (vanno bene anche i nomi in maiuscolo: STORE_FILE, STORE_PASSWORD, KEY_ALIAS, KEY_PASSWORD).
// Se la cartella non c'è, si usa la chiave di prova e Gradle lo scrive nel registro.
const { withAppBuildGradle } = require('expo/config-plugins');

const HEAD = `
// --- firma (plugins/withReleaseSigning.js) ---
def firmaDir = new File(System.getenv("POKEROLE_FIRMA") ?: "C:/Progetto/firma")
def firmaFile = new File(firmaDir, "firma.properties")
def firmaProps = new Properties()
if (firmaFile.exists()) { firmaFile.withInputStream { firmaProps.load(it) } }
else { println("ATTENZIONE: firma non trovata in " + firmaDir + ": uso la chiave di prova") }
def firma = { String... keys -> keys.collect { firmaProps.getProperty(it) }.find { it } }
// --- fine firma ---
`;

const RELEASE_CFG = `
        release {
            if (firmaFile.exists()) {
                def sf = firma("storeFile", "STORE_FILE") ?: "portaschede.jks"
                storeFile(new File(sf).isAbsolute() ? new File(sf) : new File(firmaDir, sf))
                storePassword firma("storePassword", "STORE_PASSWORD")
                keyAlias firma("keyAlias", "KEY_ALIAS")
                keyPassword firma("keyPassword", "KEY_PASSWORD", "storePassword", "STORE_PASSWORD")
            }
        }`;

module.exports = function withReleaseSigning(config) {
  return withAppBuildGradle(config, (c) => {
    let g = c.modResults.contents;
    if (g.includes('plugins/withReleaseSigning.js')) return c;
    g = g.replace(/\nandroid \{/, HEAD + '\nandroid {');
    g = g.replace(/signingConfigs \{/, 'signingConfigs {' + RELEASE_CFG);
    // nel blocco release di buildTypes: la nostra firma se c'è, altrimenti quella di prova
    const bt = g.indexOf('buildTypes {');
    const rel = g.indexOf('release {', bt);
    const sc = g.indexOf('signingConfig signingConfigs.debug', rel);
    if (bt < 0 || rel < 0 || sc < 0) throw new Error('withReleaseSigning: build.gradle diverso dal previsto');
    g = g.slice(0, sc) + 'signingConfig firmaFile.exists() ? signingConfigs.release : signingConfigs.debug' + g.slice(sc + 'signingConfig signingConfigs.debug'.length);
    c.modResults.contents = g;
    return c;
  });
};
