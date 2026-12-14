// Etichette di categoria e attributi per le mosse
import type { MoveCat, RollAttr } from '../../core/types';
import { ATTRS, SOCIAL } from '../../core/constants';

export const CAT: Record<MoveCat, string> = { phys: 'Fisica', spec: 'Speciale', sup: 'Supporto' };

export const ALL_ATTR: [RollAttr, string][] = [...ATTRS.map((a) => [a[0], a[1]] as [RollAttr, string]), ...SOCIAL, ['will', 'Volontà']];
