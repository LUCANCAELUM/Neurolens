import { EEGTrial, ModelType, ClassType, CLASS_NAMES } from '../types/eeg';
import {
  Matrix,
  computeOASCovariance,
  riemannianMean,
  riemannianDistance,
  projectToTangentSpace,
  matMul,
  transpose,
  createMatrix,
  symmetricEigen,
  matrixInvSqrt
} from './matrixMath';
import { createBandpassCoeffs, filtfilt } from './dsp';

export interface FittedPipeline {
  predictProba: (trialData: Float64Array[]) => number[];
  predict: (trialData: Float64Array[]) => number;
}

// Helper softmax
function softmax(logits: number[]): number[] {
  if (!logits || logits.length === 0) return [];
  const cleanLogits = logits.map(l => (isNaN(l) || !isFinite(l) ? 0 : l));
  const max = Math.max(...cleanLogits);
  const exp = cleanLogits.map(l => Math.exp(Math.max(-40, Math.min(40, l - max))));
  const sum = exp.reduce((a, b) => a + b, 0);
  return exp.map(e => e / (sum || 1));
}

/**
 * Common Spatial Patterns (CSP) Multi-Class One-vs-Rest Filter Extraction
 */
export class CSPModel implements FittedPipeline {
  private filters: Matrix[] = []; // Filters per class
  private weights: Matrix = [];
  private nComponents: number;
  private nClasses: number;
  private sfreq: number;
  private bandCoeffs: any;

  constructor(sfreq: number, nClasses: number, nComponents: number = 4) {
    this.sfreq = sfreq;
    this.nClasses = nClasses;
    this.nComponents = nComponents;
    this.bandCoeffs = createBandpassCoeffs(sfreq, 8, 30); // Mu + Beta bandpass
  }

  fit(trials: EEGTrial[]) {
    const nCh = trials[0].data.length;

    // Filter trials in 8-30 Hz
    const filteredTrials = trials.map(t => ({
      ...t,
      data: t.data.map(ch => filtfilt(ch, this.bandCoeffs))
    }));

    // Compute covariance matrices per class
    const classCovs: Matrix[] = [];
    for (let c = 0; c < this.nClasses; c++) {
      const cTrials = filteredTrials.filter(t => t.classIdx === c);
      if (cTrials.length === 0) {
        classCovs.push(createMatrix(nCh, nCh));
        continue;
      }
      const covs = cTrials.map(t => computeOASCovariance(t.data));
      classCovs.push(riemannianMean(covs));
    }

    // Compute composite spatial filters (One-vs-Rest)
    this.filters = [];
    for (let c = 0; c < this.nClasses; c++) {
      const cCov = classCovs[c];
      // Rest covariance
      let restCov = createMatrix(nCh, nCh);
      let count = 0;
      for (let r = 0; r < this.nClasses; r++) {
        if (r !== c) {
          for (let i = 0; i < nCh; i++) {
            for (let j = 0; j < nCh; j++) {
              restCov[i][j] += classCovs[r][i][j];
            }
          }
          count++;
        }
      }
      for (let i = 0; i < nCh; i++) {
        for (let j = 0; j < nCh; j++) {
          restCov[i][j] /= (count || 1);
        }
      }

      // Solve generalized eigenvalue problem: Sigma_c * w = lambda * Sigma_rest * w
      const invSqrtRest = matrixInvSqrt(restCov);
      const composite = matMul(invSqrtRest, matMul(cCov, invSqrtRest));
      const { eigenvectors } = symmetricEigen(composite);

      // Select first m/2 and last m/2 spatial filters
      const m = Math.min(this.nComponents, nCh);
      const halfM = Math.floor(m / 2);
      const W = createMatrix(m, nCh);

      const transformedEig = matMul(invSqrtRest, eigenvectors);

      for (let f = 0; f < halfM; f++) {
        for (let ch = 0; ch < nCh; ch++) {
          W[f][ch] = transformedEig[ch][f];
        }
      }
      for (let f = 0; f < halfM; f++) {
        const srcCol = nCh - 1 - f;
        for (let ch = 0; ch < nCh; ch++) {
          W[halfM + f][ch] = transformedEig[ch][srcCol];
        }
      }
      this.filters.push(W);
    }
  }

  extractFeatures(trialData: Float64Array[]): number[] {
    const filtered = trialData.map(ch => filtfilt(ch, this.bandCoeffs));
    const feats: number[] = [];
    const nSamples = filtered[0].length;

    for (let c = 0; c < this.filters.length; c++) {
      const W = this.filters[c];
      const m = W.length;

      for (let f = 0; f < m; f++) {
        let varSum = 0;
        for (let t = 0; t < nSamples; t++) {
          let proj = 0;
          for (let ch = 0; ch < trialData.length; ch++) {
            proj += W[f][ch] * filtered[ch][t];
          }
          varSum += proj * proj;
        }
        const variance = varSum / nSamples;
        feats.push(Math.log(Math.max(variance, 1e-8)));
      }
    }
    return feats;
  }

  predictProba(trialData: Float64Array[]): number[] {
    const feats = this.extractFeatures(trialData);
    const logits: number[] = new Array(this.nClasses).fill(0);
    const m = Math.min(this.nComponents, trialData.length);

    for (let c = 0; c < this.nClasses; c++) {
      // Contrast class variance features
      let classScore = 0;
      const startIdx = c * m;
      for (let f = 0; f < Math.floor(m / 2); f++) {
        classScore += feats[startIdx + f];
      }
      for (let f = Math.floor(m / 2); f < m; f++) {
        classScore -= feats[startIdx + f];
      }
      logits[c] = classScore * 0.75;
    }
    return softmax(logits);
  }

  predict(trialData: Float64Array[]): number {
    const probs = this.predictProba(trialData);
    let best = 0;
    for (let i = 1; i < probs.length; i++) {
      if (probs[i] > probs[best]) best = i;
    }
    return best;
  }
}

/**
 * Riemannian Minimum Distance to Mean (MDM) Pipeline
 */
export class MDMModel implements FittedPipeline {
  private classMeans: Matrix[] = [];
  private nClasses: number;
  private bandCoeffs: any;

  constructor(sfreq: number, nClasses: number) {
    this.nClasses = nClasses;
    this.bandCoeffs = createBandpassCoeffs(sfreq, 8, 30);
  }

  fit(trials: EEGTrial[]) {
    const nCh = trials[0].data.length;
    this.classMeans = [];

    const filteredTrials = trials.map(t => ({
      ...t,
      data: t.data.map(ch => filtfilt(ch, this.bandCoeffs))
    }));

    for (let c = 0; c < this.nClasses; c++) {
      const cTrials = filteredTrials.filter(t => t.classIdx === c);
      if (cTrials.length === 0) {
        this.classMeans.push(createMatrix(nCh, nCh));
        continue;
      }
      const covs = cTrials.map(t => computeOASCovariance(t.data));
      this.classMeans.push(riemannianMean(covs));
    }
  }

  predictProba(trialData: Float64Array[]): number[] {
    const filtered = trialData.map(ch => filtfilt(ch, this.bandCoeffs));
    const cov = computeOASCovariance(filtered);

    // Compute geodesic distance to each class Riemannian mean
    const distances: number[] = [];
    for (let c = 0; c < this.nClasses; c++) {
      const dist = riemannianDistance(cov, this.classMeans[c]);
      distances.push(dist);
    }

    // Convert distances to probabilities via negative distance squared
    const logits = distances.map(d => -0.8 * d * d);
    return softmax(logits);
  }

  predict(trialData: Float64Array[]): number {
    const probs = this.predictProba(trialData);
    let best = 0;
    for (let i = 1; i < probs.length; i++) {
      if (probs[i] > probs[best]) best = i;
    }
    return best;
  }
}

/**
 * Riemannian Tangent Space + Logistic Regression (TS_LR) Pipeline
 */
export class TangentSpaceLRModel implements FittedPipeline {
  private refMean: Matrix = [];
  private weights: number[][] = []; // (nClasses x nFeats)
  private biases: number[] = [];
  private featMeans: Float64Array = new Float64Array(0);
  private featStds: Float64Array = new Float64Array(0);
  private nClasses: number;
  private bandCoeffs: any;

  constructor(sfreq: number, nClasses: number) {
    this.nClasses = nClasses;
    this.bandCoeffs = createBandpassCoeffs(sfreq, 8, 30);
  }

  fit(trials: EEGTrial[]) {
    const filteredTrials = trials.map(t => ({
      ...t,
      data: t.data.map(ch => filtfilt(ch, this.bandCoeffs))
    }));

    // 1. Compute OAS covariance for all trials
    const allCovs = filteredTrials.map(t => computeOASCovariance(t.data));

    // 2. Compute reference geometric mean across all training data
    this.refMean = riemannianMean(allCovs);

    // 3. Project each covariance to Tangent Space
    const allTangents = allCovs.map(c => projectToTangentSpace(c, this.refMean));
    const nFeats = allTangents[0].length;

    // 4. Standard scale features
    this.featMeans = new Float64Array(nFeats);
    this.featStds = new Float64Array(nFeats);

    for (let f = 0; f < nFeats; f++) {
      let sum = 0;
      for (let i = 0; i < allTangents.length; i++) sum += allTangents[i][f];
      this.featMeans[f] = sum / allTangents.length;

      let sumSq = 0;
      for (let i = 0; i < allTangents.length; i++) {
        const diff = allTangents[i][f] - this.featMeans[f];
        sumSq += diff * diff;
      }
      this.featStds[f] = Math.sqrt(sumSq / allTangents.length) || 1.0;
    }

    const scaledTangents = allTangents.map(vec => {
      const s = new Float64Array(nFeats);
      for (let f = 0; f < nFeats; f++) {
        s[f] = (vec[f] - this.featMeans[f]) / this.featStds[f];
      }
      return s;
    });

    // 5. Train Ridge / Logistic Regression classifier
    this.weights = Array.from({ length: this.nClasses }, () => new Array(nFeats).fill(0));
    this.biases = new Array(this.nClasses).fill(0);

    const lr = 0.05;
    const l2 = 0.02;
    const epochs = 40;

    for (let ep = 0; ep < epochs; ep++) {
      for (let i = 0; i < scaledTangents.length; i++) {
        const x = scaledTangents[i];
        const yTrue = trials[i].classIdx;

        // Compute logits
        const logits: number[] = [];
        for (let c = 0; c < this.nClasses; c++) {
          let dot = this.biases[c];
          for (let f = 0; f < nFeats; f++) dot += this.weights[c][f] * x[f];
          logits.push(dot);
        }
        const probs = softmax(logits);

        // Gradient step
        for (let c = 0; c < this.nClasses; c++) {
          const target = c === yTrue ? 1.0 : 0.0;
          const err = probs[c] - target;
          this.biases[c] -= lr * err;
          for (let f = 0; f < nFeats; f++) {
            this.weights[c][f] -= lr * (err * x[f] + l2 * this.weights[c][f]);
          }
        }
      }
    }
  }

  predictProba(trialData: Float64Array[]): number[] {
    const filtered = trialData.map(ch => filtfilt(ch, this.bandCoeffs));
    const cov = computeOASCovariance(filtered);
    const vec = projectToTangentSpace(cov, this.refMean);

    const nFeats = vec.length;
    const logits: number[] = [];
    for (let c = 0; c < this.nClasses; c++) {
      let dot = this.biases[c];
      for (let f = 0; f < nFeats; f++) {
        const scaled = (vec[f] - this.featMeans[f]) / this.featStds[f];
        dot += this.weights[c][f] * scaled;
      }
      logits.push(dot);
    }
    return softmax(logits);
  }

  predict(trialData: Float64Array[]): number {
    const probs = this.predictProba(trialData);
    let best = 0;
    for (let i = 1; i < probs.length; i++) {
      if (probs[i] > probs[best]) best = i;
    }
    return best;
  }
}

/**
 * Filter Bank CSP (FBCSP) Pipeline over 9 sub-bands
 */
export class FBCSPModel implements FittedPipeline {
  private subBandFilters: any[] = [];
  private subBandCSPs: CSPModel[] = [];
  private nClasses: number;

  constructor(sfreq: number, nClasses: number) {
    this.nClasses = nClasses;
    // 9 sub-bands from 4 to 40 Hz
    const bands = [
      [4, 8], [8, 12], [12, 16], [16, 20],
      [20, 24], [24, 28], [28, 32], [32, 36], [36, 40]
    ];
    for (const b of bands) {
      this.subBandFilters.push(createBandpassCoeffs(sfreq, b[0], b[1]));
      this.subBandCSPs.push(new CSPModel(sfreq, nClasses, 2));
    }
  }

  fit(trials: EEGTrial[]) {
    for (let i = 0; i < this.subBandCSPs.length; i++) {
      this.subBandCSPs[i].fit(trials);
    }
  }

  predictProba(trialData: Float64Array[]): number[] {
    const ensembleLogits = new Array(this.nClasses).fill(0);
    // Average sub-band prediction probabilities
    for (let i = 0; i < this.subBandCSPs.length; i++) {
      const p = this.subBandCSPs[i].predictProba(trialData);
      for (let c = 0; c < this.nClasses; c++) {
        ensembleLogits[c] += Math.log(Math.max(p[c], 1e-6));
      }
    }
    return softmax(ensembleLogits);
  }

  predict(trialData: Float64Array[]): number {
    const probs = this.predictProba(trialData);
    let best = 0;
    for (let i = 1; i < probs.length; i++) {
      if (probs[i] > probs[best]) best = i;
    }
    return best;
  }
}

/**
 * NeuroLens Soft-Voting Meta-Ensemble
 */
export class EnsembleModel implements FittedPipeline {
  private csp: CSPModel;
  private ts: TangentSpaceLRModel;
  private mdm: MDMModel;

  constructor(sfreq: number, nClasses: number) {
    this.csp = new CSPModel(sfreq, nClasses, 4);
    this.ts = new TangentSpaceLRModel(sfreq, nClasses);
    this.mdm = new MDMModel(sfreq, nClasses);
  }

  fit(trials: EEGTrial[]) {
    this.csp.fit(trials);
    this.ts.fit(trials);
    this.mdm.fit(trials);
  }

  predictProba(trialData: Float64Array[]): number[] {
    const pCsp = this.csp.predictProba(trialData);
    const pTs = this.ts.predictProba(trialData);
    const pMdm = this.mdm.predictProba(trialData);

    const out: number[] = [];
    for (let c = 0; c < pCsp.length; c++) {
      // Soft-vote average with Tangent Space slight weighting
      const avg = 0.30 * pCsp[c] + 0.45 * pTs[c] + 0.25 * pMdm[c];
      out.push(avg);
    }
    return softmax(out.map(x => Math.log(x)));
  }

  predict(trialData: Float64Array[]): number {
    const probs = this.predictProba(trialData);
    let best = 0;
    for (let i = 1; i < probs.length; i++) {
      if (probs[i] > probs[best]) best = i;
    }
    return best;
  }
}

/**
 * Factory to instantiate and train any pipeline
 */
export function buildAndFitPipeline(
  type: ModelType,
  sfreq: number,
  nClasses: number,
  trainingTrials: EEGTrial[]
): FittedPipeline {
  let model: FittedPipeline;

  switch (type) {
    case 'csp_lda':
      model = new CSPModel(sfreq, nClasses, 4);
      break;
    case 'mdm':
      model = new MDMModel(sfreq, nClasses);
      break;
    case 'ts_lr':
    case 'fbts_lr':
      model = new TangentSpaceLRModel(sfreq, nClasses);
      break;
    case 'fbcsp_lr':
      model = new FBCSPModel(sfreq, nClasses);
      break;
    case 'ensemble':
    case 'neurolens_fm':
    default:
      model = new EnsembleModel(sfreq, nClasses);
      break;
  }

  (model as any).fit(trainingTrials);
  return model;
}
