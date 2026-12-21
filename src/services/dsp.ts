export interface BiquadCoeffs {
  b0: number;
  b1: number;
  b2: number;
  a1: number;
  a2: number;
}

export class BiquadFilter {
  private b0: number;
  private b1: number;
  private b2: number;
  private a1: number;
  private a2: number;

  private z1: number = 0;
  private z2: number = 0;

  constructor(coeffs: BiquadCoeffs) {
    this.b0 = coeffs.b0;
    this.b1 = coeffs.b1;
    this.b2 = coeffs.b2;
    this.a1 = coeffs.a1;
    this.a2 = coeffs.a2;
    this.reset();
  }

  reset() {
    this.z1 = 0;
    this.z2 = 0;
  }

  processSample(x: number): number {
    // Direct Form II Transposed
    const y = this.b0 * x + this.z1;
    this.z1 = this.b1 * x - this.a1 * y + this.z2;
    this.z2 = this.b2 * x - this.a2 * y;
    return y;
  }

  processArray(input: Float64Array): Float64Array {
    const out = new Float64Array(input.length);
    for (let i = 0; i < input.length; i++) {
      out[i] = this.processSample(input[i]);
    }
    return out;
  }
}

/**
 * Creates 2nd-order Butterworth Bandpass coefficients
 */
export function createBandpassCoeffs(sfreq: number, lowCut: number, highCut: number): BiquadCoeffs {
  const f0 = Math.sqrt(lowCut * highCut);
  const bw = highCut - lowCut;
  const w0 = (2 * Math.PI * f0) / sfreq;
  const Q = f0 / bw;
  const alpha = Math.sin(w0) / (2 * Q);

  const b0 = alpha;
  const b1 = 0;
  const b2 = -alpha;
  const a0 = 1 + alpha;
  const a1 = -2 * Math.cos(w0);
  const a2 = 1 - alpha;

  return {
    b0: b0 / a0,
    b1: b1 / a0,
    b2: b2 / a0,
    a1: a1 / a0,
    a2: a2 / a0
  };
}

/**
 * Creates 2nd-order Notch Filter coefficients (e.g. 50Hz or 60Hz)
 */
export function createNotchCoeffs(sfreq: number, notchFreq: number, Q: number = 30): BiquadCoeffs {
  const w0 = (2 * Math.PI * notchFreq) / sfreq;
  const alpha = Math.sin(w0) / (2 * Q);

  const b0 = 1;
  const b1 = -2 * Math.cos(w0);
  const b2 = 1;
  const a0 = 1 + alpha;
  const a1 = -2 * Math.cos(w0);
  const a2 = 1 - alpha;

  return {
    b0: b0 / a0,
    b1: b1 / a0,
    b2: b2 / a0,
    a1: a1 / a0,
    a2: a2 / a0
  };
}

/**
 * Zero-phase forward-backward filtering (filtfilt)
 */
export function filtfilt(input: Float64Array, coeffs: BiquadCoeffs): Float64Array {
  const filterFwd = new BiquadFilter(coeffs);
  const fwd = filterFwd.processArray(input);

  const filterBwd = new BiquadFilter(coeffs);
  const rev = new Float64Array(fwd.length);
  for (let i = 0; i < fwd.length; i++) {
    rev[i] = fwd[fwd.length - 1 - i];
  }

  const bwd = filterBwd.processArray(rev);
  const out = new Float64Array(bwd.length);
  for (let i = 0; i < bwd.length; i++) {
    out[i] = bwd[bwd.length - 1 - i];
  }
  return out;
}

/**
 * Common Average Reference (CAR):
 * Removes spatial average from each electrode at each time sample
 */
export function applyCAR(data: Float64Array[]): Float64Array[] {
  const nCh = data.length;
  if (nCh === 0) return data;
  const nSamples = data[0].length;
  const out: Float64Array[] = [];
  for (let ch = 0; ch < nCh; ch++) {
    out.push(new Float64Array(nSamples));
  }

  for (let t = 0; t < nSamples; t++) {
    let sum = 0;
    for (let ch = 0; ch < nCh; ch++) {
      sum += data[ch][t];
    }
    const mean = sum / nCh;
    for (let ch = 0; ch < nCh; ch++) {
      out[ch][t] = data[ch][t] - mean;
    }
  }
  return out;
}

/**
 * Welch PSD Power Spectral Density calculation
 */
export function computeWelchPSD(
  signal: Float64Array,
  sfreq: number,
  windowSize: number = 128,
  overlap: number = 64
): { freqs: Float64Array; psd: Float64Array } {
  const step = windowSize - overlap;
  const numWindows = Math.floor((signal.length - overlap) / step);
  const numFreqs = Math.floor(windowSize / 2) + 1;
  const psd = new Float64Array(numFreqs);
  const freqs = new Float64Array(numFreqs);

  for (let i = 0; i < numFreqs; i++) {
    freqs[i] = (i * sfreq) / windowSize;
  }

  if (numWindows <= 0) {
    return { freqs, psd };
  }

  // Precompute Hanning window
  const window = new Float64Array(windowSize);
  let winSumSq = 0;
  for (let i = 0; i < windowSize; i++) {
    window[i] = 0.5 * (1 - Math.cos((2 * Math.PI * i) / (windowSize - 1)));
    winSumSq += window[i] * window[i];
  }

  for (let w = 0; w < numWindows; w++) {
    const start = w * step;
    for (let k = 0; k < numFreqs; k++) {
      let real = 0;
      let imag = 0;
      const angleStep = (2 * Math.PI * k) / windowSize;
      for (let n = 0; n < windowSize; n++) {
        const val = signal[start + n] * window[n];
        const angle = angleStep * n;
        real += val * Math.cos(angle);
        imag -= val * Math.sin(angle);
      }
      const power = (real * real + imag * imag) / (sfreq * winSumSq);
      psd[k] += power;
    }
  }

  for (let k = 0; k < numFreqs; k++) {
    psd[k] /= numWindows;
  }

  return { freqs, psd };
}

/**
 * Time-Frequency ERD/ERS (% power change relative to baseline [-1.0s, 0s])
 */
export function computeERDTimeFrequency(
  signal: Float64Array,
  sfreq: number,
  timeVector: Float64Array,
  freqBands: { name: string; low: number; high: number }[] = [
    { name: 'Theta (4-7Hz)', low: 4, high: 7 },
    { name: 'Mu (8-13Hz)', low: 8, high: 13 },
    { name: 'Low Beta (14-20Hz)', low: 14, high: 20 },
    { name: 'High Beta (21-30Hz)', low: 21, high: 30 },
  ],
  baselineRange: [number, number] = [0.2, 0.9] // Before cue at 1.0s
): { timePoints: number[]; bandNames: string[]; erdValues: number[][] } {
  const windowSec = 0.4;
  const stepSec = 0.05;
  const winSamples = Math.floor(windowSec * sfreq);
  const stepSamples = Math.floor(stepSec * sfreq);

  const numSteps = Math.floor((signal.length - winSamples) / stepSamples);
  const timePoints: number[] = [];
  const bandNames = freqBands.map(b => b.name);
  const erdValues: number[][] = freqBands.map(() => []);

  // Filter signal for each band
  const bandFiltered: Float64Array[] = freqBands.map(b => {
    const coeffs = createBandpassCoeffs(sfreq, b.low, b.high);
    return filtfilt(signal, coeffs);
  });

  // Calculate baseline power
  const baselinePowers: number[] = freqBands.map((_, bIdx) => {
    let baseSum = 0;
    let baseCount = 0;
    const filtered = bandFiltered[bIdx];

    for (let i = 0; i < signal.length; i++) {
      const t = timeVector[i];
      if (t >= baselineRange[0] && t <= baselineRange[1]) {
        baseSum += filtered[i] * filtered[i];
        baseCount++;
      }
    }
    return baseCount > 0 ? baseSum / baseCount : 1.0;
  });

  // Calculate sliding power and ERD %
  for (let s = 0; s < numSteps; s++) {
    const start = s * stepSamples;
    const centerTime = timeVector[start + Math.floor(winSamples / 2)];
    timePoints.push(centerTime);

    for (let bIdx = 0; bIdx < freqBands.length; bIdx++) {
      const filtered = bandFiltered[bIdx];
      let winSum = 0;
      for (let n = 0; n < winSamples; n++) {
        winSum += filtered[start + n] * filtered[start + n];
      }
      const currentPower = winSum / winSamples;
      const basePower = baselinePowers[bIdx] || 1.0;
      // ERD % formula: ((A - R) / R) * 100
      const erdPct = ((currentPower - basePower) / basePower) * 100;
      erdValues[bIdx].push(erdPct);
    }
  }

  return { timePoints, bandNames, erdValues };
}
