// Metro di Expo, con una sola aggiunta: i file dell'app (src/) che importano 'react-native'
// ricevono src/ui/rn, dove Text e TextInput seguono la «Dimensione del testo» delle Impostazioni.
const path = require('path');
const { getDefaultConfig } = require('expo/metro-config');

const config = getDefaultConfig(__dirname);
const SRC = path.join(__dirname, 'src') + path.sep;
const RN_DIR = path.join(__dirname, 'src', 'ui', 'rn') + path.sep;
const prev = config.resolver.resolveRequest;

config.resolver.resolveRequest = (context, moduleName, platform) => {
  const from = context.originModulePath || '';
  if (moduleName === 'react-native' && from.startsWith(SRC) && !from.startsWith(RN_DIR)) {
    return { type: 'sourceFile', filePath: path.join(RN_DIR, 'index.ts') };
  }
  return prev ? prev(context, moduleName, platform) : context.resolveRequest(context, moduleName, platform);
};

module.exports = config;
