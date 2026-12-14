// APK solo per i processori a 64 bit dei telefoni (arm64-v8a): praticamente tutti i telefoni degli ultimi 7–8 anni.
// Niente versioni a 32 bit (armeabi-v7a), per emulatori o PC: l'APK pesa molto meno, la compilazione dura circa
// la metà e i percorsi dei file restano corti (su Windows superavano il limite di 260 caratteri). Sta qui, e non in android/gradle.properties, perché quella cartella
// viene rifatta a ogni «expo prebuild --clean».
const { withGradleProperties } = require('expo/config-plugins');

const KEY = 'reactNativeArchitectures';
const VALUE = 'arm64-v8a';

module.exports = function withPhoneArchs(config) {
  return withGradleProperties(config, (c) => {
    const p = c.modResults.find((x) => x.type === 'property' && x.key === KEY);
    if (p) p.value = VALUE;
    else c.modResults.push({ type: 'property', key: KEY, value: VALUE });
    return c;
  });
};
