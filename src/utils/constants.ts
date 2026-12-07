import {
  AnimalSpecies,
  EcoCategory,
  EcoRelationType,
  EmotionalRelationType,
  PartnerStatus,
} from '../types/case';

export const ANIMAL_SPECIES_META: Record<
  AnimalSpecies,
  { label: string; emoji: string; defaultFur: string; accent: string }
> = {
  dog: { label: 'Dog', emoji: '🐶', defaultFur: '#E9C48C', accent: '#C68E53' },
  cat: { label: 'Cat', emoji: '🐱', defaultFur: '#F4D4A7', accent: '#E69F73' },
  bear: { label: 'Bear', emoji: '🐻', defaultFur: '#B98359', accent: '#8F5D3B' },
  rabbit: { label: 'Rabbit', emoji: '🐰', defaultFur: '#FFF3E8', accent: '#F7B4C4' },
  fox: { label: 'Fox', emoji: '🦊', defaultFur: '#EC9157', accent: '#FFF4E6' },
  squirrel: { label: 'Squirrel', emoji: '🐿️', defaultFur: '#D3915B', accent: '#F3D2B3' },
  duck: { label: 'Duck', emoji: '🦆', defaultFur: '#FCE277', accent: '#F29A38' },
  deer: { label: 'Deer', emoji: '🦌', defaultFur: '#D7A376', accent: '#F8E3CE' },
  panda: { label: 'Panda', emoji: '🐼', defaultFur: '#F8F8F6', accent: '#3D3A37' },
  penguin: { label: 'Penguin', emoji: '🐧', defaultFur: '#7DA8C9', accent: '#F6F8FA' },
};

export const SHIRT_PALETTE = [
  '#68B984',
  '#F28B82',
  '#74B9E7',
  '#F7C948',
  '#B695E8',
  '#F59E6C',
  '#76C7C0',
  '#E88DB4',
  '#94A86B',
  '#8C9BAE',
];

export const PARTNER_STATUS_META: Record<PartnerStatus, { label: string; symbol: string }> = {
  married: { label: 'Married', symbol: '───' },
  cohabiting: { label: 'Cohabiting', symbol: '- - -' },
  separated: { label: 'Separated', symbol: '─ / ─' },
  divorced: { label: 'Divorced', symbol: '─ // ─' },
};

export const EMOTIONAL_RELATION_META: Record<
  EmotionalRelationType,
  { label: string; shortLabel: string; color: string; description: string; badgeBg: string }
> = {
  'very-close': {
    label: 'Very Close / Fused',
    shortLabel: 'Very Close',
    color: '#1E9E5A',
    description: 'Deep emotional bond and high attachment (triple line)',
    badgeBg: '#E3F8EC',
  },
  close: {
    label: 'Close / Supportive',
    shortLabel: 'Close',
    color: '#34B368',
    description: 'Warm and stable supportive relationship (double line)',
    badgeBg: '#E9FBF0',
  },
  normal: {
    label: 'Normal / Stable',
    shortLabel: 'Normal',
    color: '#5C768D',
    description: 'Everyday steady contact (solid line)',
    badgeBg: '#EEF3F7',
  },
  conflict: {
    label: 'Conflict / Tension',
    shortLabel: 'Conflict',
    color: '#E04F45',
    description: 'Frequent arguments, tension, or emotional strain (zigzag line)',
    badgeBg: '#FDECEB',
  },
  distant: {
    label: 'Distant / Estranged',
    shortLabel: 'Distant',
    color: '#8D847A',
    description: 'Infrequent contact and emotional distance (dashed line)',
    badgeBg: '#F2EFEA',
  },
  cutoff: {
    label: 'Cutoff',
    shortLabel: 'Cutoff',
    color: '#6C4B4B',
    description: 'No contact / severed relationship (break mark)',
    badgeBg: '#F3EAEA',
  },
};

export const ECO_CATEGORY_META: Record<
  EcoCategory,
  { label: string; emoji: string; color: string; roofColor: string; buildingName: string }
> = {
  welfare: {
    label: 'Welfare · Case Mgmt',
    emoji: '🌿',
    color: '#48A96B',
    roofColor: '#48A96B',
    buildingName: 'Community Center',
  },
  medical: {
    label: 'Medical · Health',
    emoji: '🏥',
    color: '#E36B6B',
    roofColor: '#E36B6B',
    buildingName: 'Village Clinic',
  },
  school: {
    label: 'School · Education',
    emoji: '🏫',
    color: '#E8A838',
    roofColor: '#E8A838',
    buildingName: 'Local School',
  },
  work: {
    label: 'Work · Employment',
    emoji: '💼',
    color: '#5A8CC8',
    roofColor: '#5A8CC8',
    buildingName: 'Village Workshop',
  },
  neighbor: {
    label: 'Neighbors · Friends',
    emoji: '🏡',
    color: '#8E73C8',
    roofColor: '#987CD2',
    buildingName: 'Neighbor Porch',
  },
  religion: {
    label: 'Faith · Community',
    emoji: '🕊️',
    color: '#56A9B0',
    roofColor: '#56A9B0',
    buildingName: 'Town Pavilion',
  },
  economy: {
    label: 'Benefits · Finance',
    emoji: '🏦',
    color: '#C78A3B',
    roofColor: '#C78A3B',
    buildingName: 'Benefits Office',
  },
  legal: {
    label: 'Legal · Protection',
    emoji: '⚖️',
    color: '#6E7F91',
    roofColor: '#6E7F91',
    buildingName: 'Safety Office',
  },
  custom: {
    label: 'Other System',
    emoji: '✨',
    color: '#8D8070',
    roofColor: '#9C8D7B',
    buildingName: 'Community Space',
  },
};

export const ECO_RELATION_META: Record<
  EcoRelationType,
  { label: string; color: string; description: string }
> = {
  strong: { label: 'Strong Support', color: '#2E9E5B', description: 'Thick solid line' },
  moderate: { label: 'Moderate · Stable', color: '#5A7890', description: 'Solid line' },
  weak: { label: 'Weak · Tenuous', color: '#948B80', description: 'Dashed line' },
  stressful: { label: 'Stressful · Conflict', color: '#DF4E45', description: 'Zigzag line' },
  cutoff: { label: 'Cutoff · Disconnected', color: '#755353', description: 'Broken line' },
};

export const ENERGY_FLOW_META: Record<
  'bidirectional' | 'to-family' | 'to-system' | 'none',
  { label: string; arrow: string }
> = {
  bidirectional: { label: 'Mutual Exchange', arrow: '↔' },
  'to-family': { label: 'Support Inflow (System → Family)', arrow: '←' },
  'to-system': { label: 'Energy Drain / Effort (Family → System)', arrow: '→' },
  none: { label: 'No Flow', arrow: '—' },
};
