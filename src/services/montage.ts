import { Electrode } from '../types/eeg';

export const ALL_ELECTRODE_POSITIONS: Record<string, [number, number]> = {
  // Frontal Polar
  Fp1: [-0.31, 0.95],
  Fpz: [0.0, 0.95],
  Fp2: [0.31, 0.95],

  // Anterior Frontal
  AF7: [-0.55, 0.80],
  AF3: [-0.28, 0.80],
  AFz: [0.0, 0.80],
  AF4: [0.28, 0.80],
  AF8: [0.55, 0.80],

  // Frontal
  F7: [-0.81, 0.59],
  F5: [-0.66, 0.59],
  F3: [-0.45, 0.59],
  F1: [-0.22, 0.59],
  Fz: [0.0, 0.59],
  F2: [0.22, 0.59],
  F4: [0.45, 0.59],
  F6: [0.66, 0.59],
  F8: [0.81, 0.59],

  // Fronto-Central
  FT7: [-0.95, 0.30],
  FC5: [-0.70, 0.30],
  FC3: [-0.47, 0.30],
  FC1: [-0.23, 0.30],
  FCz: [0.0, 0.30],
  FC2: [0.23, 0.30],
  FC4: [0.47, 0.30],
  FC6: [0.70, 0.30],
  FT8: [0.95, 0.30],

  // Central
  T7: [-1.0, 0.0],
  C5: [-0.75, 0.0],
  C3: [-0.50, 0.0],
  C1: [-0.25, 0.0],
  Cz: [0.0, 0.0],
  C2: [0.25, 0.0],
  C4: [0.50, 0.0],
  C6: [0.75, 0.0],
  T8: [1.0, 0.0],

  // Centro-Parietal
  TP7: [-0.95, -0.30],
  CP5: [-0.70, -0.30],
  CP3: [-0.47, -0.30],
  CP1: [-0.23, -0.30],
  CPz: [0.0, -0.30],
  CP2: [0.23, -0.30],
  CP4: [0.47, -0.30],
  CP6: [0.70, -0.30],
  TP8: [0.95, -0.30],

  // Parietal
  P7: [-0.81, -0.59],
  P5: [-0.66, -0.59],
  P3: [-0.45, -0.59],
  P1: [-0.22, -0.59],
  Pz: [0.0, -0.59],
  P2: [0.22, -0.59],
  P4: [0.45, -0.59],
  P6: [0.66, -0.59],
  P8: [0.81, -0.59],

  // Parieto-Occipital
  PO7: [-0.55, -0.80],
  PO3: [-0.28, -0.80],
  POz: [0.0, -0.80],
  PO4: [0.28, -0.80],
  PO8: [0.55, -0.80],

  // Occipital
  O1: [-0.31, -0.95],
  Oz: [0.0, -0.95],
  O2: [0.31, -0.95],
};

// Standard 22 Motor Imagery Montage (BCI IV 2a standard)
export const STANDARD_22_CHANNELS = [
  'Fz', 'FC3', 'FC1', 'FCz', 'FC2', 'FC4',
  'C5', 'C3', 'C1', 'Cz', 'C2', 'C4', 'C6',
  'CP3', 'CP1', 'CPz', 'CP2', 'CP4',
  'P1', 'Pz', 'P2', 'POz'
];

export function getElectrodeRegion(name: string): Electrode['region'] {
  if (name.startsWith('Fp') || name.startsWith('AF') || name.startsWith('F')) return 'Frontal';
  if (name.startsWith('FC') || name.startsWith('C') || name.startsWith('CP')) return 'Central';
  if (name.startsWith('P') || name.startsWith('PO')) return 'Parietal';
  if (name.startsWith('O')) return 'Occipital';
  return 'Temporal';
}

export function getStandardMontage(): Electrode[] {
  return STANDARD_22_CHANNELS.map(name => {
    const pos = ALL_ELECTRODE_POSITIONS[name] || [0, 0];
    return {
      name,
      x: pos[0],
      y: pos[1],
      region: getElectrodeRegion(name)
    };
  });
}
