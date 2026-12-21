export type ClassType = 'left_hand' | 'right_hand' | 'feet' | 'tongue';

export const CLASS_NAMES: ClassType[] = ['left_hand', 'right_hand', 'feet', 'tongue'];

export const CLASS_LABELS: Record<ClassType, string> = {
  left_hand: 'Left Hand',
  right_hand: 'Right Hand',
  feet: 'Feet',
  tongue: 'Tongue',
};

export const CLASS_COLORS: Record<ClassType, string> = {
  left_hand: '#06b6d4', // Cyan
  right_hand: '#3b82f6', // Blue
  feet: '#10b981',      // Emerald
  tongue: '#f59e0b',    // Amber
};

export type ModelType = 
  | 'csp_lda' 
  | 'fbcsp_lr' 
  | 'ts_lr' 
  | 'fbts_lr' 
  | 'mdm' 
  | 'bandpower_lda' 
  | 'ensemble'
  | 'neurolens_fm';

export interface ModelInfo {
  id: ModelType;
  name: string;
  category: 'Classical' | 'Riemannian' | 'Spectral' | 'Deep' | 'Ensemble';
  description: string;
  complexity: 'Low' | 'Medium' | 'High';
  inferenceSpeed: string;
}

export const MODEL_REGISTRY: Record<ModelType, ModelInfo> = {
  csp_lda: {
    id: 'csp_lda',
    name: 'CSP + LDA',
    category: 'Classical',
    description: 'Band-pass (8-30 Hz) -> multi-class Common Spatial Patterns (OvR) -> Shrinkage LDA.',
    complexity: 'Low',
    inferenceSpeed: '~0.4 ms / trial'
  },
  fbcsp_lr: {
    id: 'fbcsp_lr',
    name: 'Filter Bank CSP',
    category: 'Classical',
    description: 'Filter-bank over 9 sub-bands (4-40 Hz) -> Mutual Information selection -> Logistic Regression.',
    complexity: 'Medium',
    inferenceSpeed: '~3.6 ms / trial'
  },
  ts_lr: {
    id: 'ts_lr',
    name: 'Tangent Space + LR',
    category: 'Riemannian',
    description: 'OAS Covariance -> Riemannian Manifold geometric mean -> Tangent Space projection -> Logistic Regression.',
    complexity: 'Medium',
    inferenceSpeed: '~0.45 ms / trial'
  },
  fbts_lr: {
    id: 'fbts_lr',
    name: 'Filter Bank Tangent Space',
    category: 'Riemannian',
    description: '5-band covariance decomposition -> Multi-manifold tangent space concatenation -> Regularized LR.',
    complexity: 'High',
    inferenceSpeed: '~2.8 ms / trial'
  },
  mdm: {
    id: 'mdm',
    name: 'Riemannian MDM',
    category: 'Riemannian',
    description: 'Minimum Distance to Mean directly on the Riemannian manifold using affine-invariant geodesic metric.',
    complexity: 'Low',
    inferenceSpeed: '~0.6 ms / trial'
  },
  bandpower_lda: {
    id: 'bandpower_lda',
    name: 'Band Power + LDA',
    category: 'Spectral',
    description: 'Welch PSD power across Theta, Mu, Beta, Gamma sub-bands -> Linear Discriminant Analysis.',
    complexity: 'Low',
    inferenceSpeed: '~0.5 ms / trial'
  },
  ensemble: {
    id: 'ensemble',
    name: 'NeuroLens Ensemble',
    category: 'Ensemble',
    description: 'Soft-voting meta-ensemble fusing FBCSP, Riemannian Tangent Space, and CSP+LDA probabilities.',
    complexity: 'High',
    inferenceSpeed: '~4.3 ms / trial'
  },
  neurolens_fm: {
    id: 'neurolens_fm',
    name: 'NeuroLens-FM (Foundation Model)',
    category: 'Deep',
    description: 'Factorized Channel x Time Transformer with 2D Fourier scalp positional encodings & temporal patch attention.',
    complexity: 'High',
    inferenceSpeed: '~8.5 ms / trial'
  }
};

export interface Electrode {
  name: string;
  x: number; // 2D projection [-1, 1]
  y: number; // 2D projection [-1, 1]
  region: 'Frontal' | 'Central' | 'Parietal' | 'Occipital' | 'Temporal';
}

export interface SyntheticConfig {
  nSubjects: number;
  nClasses: 2 | 3 | 4;
  nTrialsPerClass: number;
  sfreq: number;
  duration: number; // in seconds
  cueS: number;
  imageryS: number;
  erdDepth: number; // 0.1 to 1.0
  subjectVariability: number; // 0.0 to 2.0
  sessionShift: number; // 0.0 to 0.5
  noiseUv: number; // in microvolts
  blinkProb: number;
  emgProb: number;
  lineNoiseHz: 50 | 60 | 0;
  seed: number;
}

export interface EEGTrial {
  id: string;
  subject: number;
  session: number;
  classIdx: number;
  className: ClassType;
  // data: channels x time samples (in microvolts)
  data: Float64Array[];
  timeVector: Float64Array;
}

export interface DatasetSummary {
  nTrials: number;
  nChannels: number;
  nSamples: number;
  sfreq: number;
  duration: number;
  nSubjects: number;
  nClasses: number;
  classCounts: Record<string, number>;
}

export interface BenchmarkMetrics {
  model: ModelType;
  scheme: 'within_holdout' | 'cross_session' | 'loso';
  bacc: number; // Balanced Accuracy %
  ciLow: number;
  ciHigh: number;
  kappa: number;
  auroc: number;
  ece: number; // Expected Calibration Error
  itr: number; // bits / min
  fitTimeS: number;
  inferenceMs: number;
}

export interface OnlineDecision {
  tEnd: number;
  probs: number[];
  rawProbs: number[];
  command: number | null; // class index if fired
  commandName: ClassType | null;
  inferenceMs: number;
  confidence: number;
  isRest: boolean;
}

export interface OnlineScore {
  totalWindows: number;
  commandsIssued: number;
  correctCommands: number;
  responseRate: number; // %
  accuracy: number; // %
  medianLatencyS: number;
  falseAlarmsPerMin: number;
  wolpawItrBitsPerMin: number;
}
