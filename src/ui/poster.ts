// Stile «Poster» (3.0): sfumature dei tipi, colori delle targhette. Un solo posto per cambiarli.

/** sfumatura del tipo: [colore in alto, colore in basso, colore scuro per testi e accenti] */
const GRAD: Record<string, [string, string, string]> = {
  Normal: ['#EDEDF2', '#CFCFDB', '#3A3A46'], Fire: ['#FFD27F', '#FF9A86', '#A53A08'], Water: ['#A8E4FF', '#7FA8FF', '#123E96'],
  Electric: ['#FFF183', '#FFC063', '#6E5200'], Grass: ['#CDF29F', '#7FDCC4', '#1F6A2E'], Ice: ['#D2F6F2', '#9FD3F2', '#145E66'],
  Fight: ['#FFC2A8', '#F28B82', '#8E1F1A'], Poison: ['#E7B8F2', '#B79AEB', '#6A1F78'], Ground: ['#F5DFA6', '#E3B98A', '#6B4A12'],
  Flying: ['#D5E3FF', '#B5B8F7', '#2E3F96'], Psychic: ['#FFB3D1', '#C4A4F7', '#8E1F5C'], Bug: ['#E3F29A', '#B5DC8A', '#4A5A0A'],
  Rock: ['#EADFB0', '#CDBB8E', '#5A4A16'], Ghost: ['#D3C2F2', '#A99AD8', '#46307A'], Dragon: ['#C7B3FF', '#8CC4FF', '#4423B0'],
  Dark: ['#C6C0F2', '#8B84CC', '#2E2A57'], Steel: ['#E1E6F0', '#B9C2D8', '#3A4560'], Fairy: ['#FFD0E4', '#F2B0D8', '#8E2A62'],
};
/** di notte: sfumatura scura e accento chiaro */
const GRAD_DARK: Record<string, [string, string, string]> = {
  Normal: ['#4A4A58', '#2A2A34', '#E0E0EA'], Fire: ['#8C4A14', '#7A2B2B', '#FFC98F'], Water: ['#1F5A8C', '#1F2F7A', '#A8D8FF'],
  Electric: ['#7A6412', '#6B4712', '#FFE98A'], Grass: ['#2F6B3A', '#1C5656', '#BDF2A0'], Ice: ['#1F6A70', '#1F4A7A', '#BFF2EE'],
  Fight: ['#8A3A24', '#6E2222', '#FFC2A8'], Poison: ['#6A2A78', '#3F2A7A', '#E7B8F2'], Ground: ['#7A5A1E', '#5E3F1E', '#F5DFA6'],
  Flying: ['#34478C', '#3A347A', '#D5E3FF'], Psychic: ['#7A2A5E', '#3B2A7A', '#FF9FD0'], Bug: ['#55661A', '#2F5A2A', '#E3F29A'],
  Rock: ['#6A5A22', '#4E4222', '#EADFB0'], Ghost: ['#4A367A', '#2A2456', '#D3C2F2'], Dragon: ['#4B3B9C', '#27488A', '#D3C7FF'],
  Dark: ['#3F3A78', '#1F1C44', '#CFC9FF'], Steel: ['#46526E', '#2C3448', '#E1E6F0'], Fairy: ['#8A3566', '#5E2A6A', '#FFD0E4'],
};
/** targhetta del tipo: [sfondo, testo] */
const PILL: Record<string, [string, string]> = {
  Normal: ['#74757D', '#FFFFFF'], Fire: ['#D9601A', '#FFFFFF'], Water: ['#3F74D8', '#FFFFFF'], Electric: ['#F2C417', '#2A2100'],
  Grass: ['#3F8F2B', '#FFFFFF'], Ice: ['#2F8F8B', '#FFFFFF'], Fight: ['#B5261F', '#FFFFFF'], Poison: ['#8E3A8C', '#FFFFFF'],
  Ground: ['#9A6B22', '#FFFFFF'], Flying: ['#5674CC', '#FFFFFF'], Psychic: ['#D93D74', '#FFFFFF'], Bug: ['#75840F', '#FFFFFF'],
  Rock: ['#7F6D2F', '#FFFFFF'], Ghost: ['#62478A', '#FFFFFF'], Dragon: ['#5B2BE0', '#FFFFFF'], Dark: ['#4F4338', '#FFFFFF'],
  Steel: ['#676C8A', '#FFFFFF'], Fairy: ['#B9508A', '#FFFFFF'],
};

export function typeGrad(t: string | undefined, dark: boolean): [string, string, string] {
  return (dark ? GRAD_DARK : GRAD)[t || 'Normal'] || (dark ? GRAD_DARK : GRAD).Normal;
}
/** colore d'accento della scheda: scuro di giorno, chiaro di notte */
export const typeDeep = (t: string | undefined, dark: boolean) => typeGrad(t, dark)[2];
export const typePill = (t: string) => PILL[t] || PILL.Normal;
/** il colore scuro del tipo anche di notte (per la sfera della fascia) */
export const typeDeepDay = (t: string | undefined) => (GRAD[t || 'Normal'] || GRAD.Normal)[2];
/** colore della barra della Vita */
export const hpColor = (hp: number, max: number) => (hp / Math.max(1, max) > 0.5 ? '#2FA866' : hp / Math.max(1, max) > 0.25 ? '#D99A00' : '#D9434E');
