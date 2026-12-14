// @react-native-community/netinfo nel browser: online / offline del navigatore
type State = { isConnected: boolean; isInternetReachable: boolean | null; type: string };
const now = (): State => ({ isConnected: navigator.onLine, isInternetReachable: navigator.onLine, type: navigator.onLine ? 'unknown' : 'none' });
const NetInfo = {
  addEventListener(cb: (s: State) => void) {
    const f = () => cb(now());
    window.addEventListener('online', f);
    window.addEventListener('offline', f);
    setTimeout(f, 0);
    return () => {
      window.removeEventListener('online', f);
      window.removeEventListener('offline', f);
    };
  },
  fetch: async () => now(),
};
export default NetInfo;
