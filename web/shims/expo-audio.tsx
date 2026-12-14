// anteprima web: expo-audio con l'elemento <audio> del browser
export interface AudioPlayer { volume: number; loop: boolean; play(): void; pause(): void; remove(): void; seekTo(s: number): void }
export function createAudioPlayer(src: any): AudioPlayer {
  const url: string = typeof src === 'string' ? src : src?.uri || src?.default || '';
  const a = new Audio(url);
  // pezzo di un file (versi dei Pokémon: «cries.mp3#t=inizio,fine»): se il browser non segue il frammento lo fa qui
  const fr = /#t=([\d.]+),([\d.]+)$/.exec(url);
  if (fr) {
    const t0 = +fr[1], t1 = +fr[2];
    a.addEventListener('loadedmetadata', () => { if (Math.abs(a.currentTime - t0) > 0.3) a.currentTime = t0; });
    a.addEventListener('timeupdate', () => { if (a.currentTime >= t1) a.pause(); });
  }
  return {
    get volume() { return a.volume; },
    set volume(v: number) { a.volume = Math.max(0, Math.min(1, v)); },
    get loop() { return a.loop; },
    set loop(v: boolean) { a.loop = v; },
    play: () => { a.play().catch(() => {}); },
    pause: () => a.pause(),
    remove: () => { a.pause(); a.src = ''; },
    seekTo: (s: number) => { a.currentTime = s; },
  };
}
export async function setAudioModeAsync() {}
