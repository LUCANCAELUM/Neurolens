import { ClassType, EEGTrial, SyntheticConfig, CLASS_NAMES } from '../types/eeg';
import { STANDARD_22_CHANNELS, ALL_ELECTRODE_POSITIONS } from './montage';
import { createBandpassCoeffs, filtfilt } from './dsp';

// Leadfield positions for primary neural sources in 2D head space [-1, 1]
const SOURCE_LOCATIONS = {
  leftMotor: [-0.5, 0.0],  // near C3
  rightMotor: [0.5, 0.0],  // near C4
  footMotor: [0.0, 0.1],   // near Cz
  occipitalAlpha: [0.0, -0.85] // near Oz/POz
};

// ERD depth for [leftMotor, rightMotor, footMotor] sources
const CLASS_ERD_PROFILES: Record<ClassType, [number, number, number]> = {
  left_hand: [0.10, 1.00, 0.05],  // Right hemisphere suppressed
  right_hand: [1.00, 0.10, 0.05], // Left hemisphere suppressed
  feet: [0.20, 0.20, 1.00],       // Vertex midline suppressed
  tongue: [0.40, 0.40, 0.50]      // Bilateral modulation
};

export const DEFAULT_SYNTHETIC_CONFIG: SyntheticConfig = {
  nSubjects: 6,
  nClasses: 4,
  nTrialsPerClass: 20,
  sfreq: 250,
  duration: 4.0,
  cueS: 1.0,
  imageryS: 2.25,
  erdDepth: 0.70,
  subjectVariability: 1.0,
  sessionShift: 0.15,
  noiseUv: 7.0,
  blinkProb: 0.12,
  emgProb: 0.06,
  lineNoiseHz: 50,
  seed: 42
};

// Deterministic Pseudo-Random Number Generator (Mulberry32)
export class PRNG {
  private s: number;

  constructor(seed: number) {
    this.s = seed | 0;
  }

  next(): number {
    this.s = (this.s + 0x6D2B79F5) | 0;
    let t = Math.imul(this.s ^ (this.s >>> 15), 1 | this.s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  gaussian(): number {
    let u = 0, v = 0;
    while (u === 0) u = this.next();
    while (v === 0) v = this.next();
    return Math.sqrt(-2.0 * Math.log(u)) * Math.cos(2.0 * Math.PI * v);
  }
}

/**
 * Generates synthetic pink noise (1/f) array of specified length
 */
export function generatePinkNoise(prng: PRNG, length: number): Float64Array {
  // Paul Kellet's filter method for 1/f pink noise
  const out = new Float64Array(length);
  let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;

  for (let i = 0; i < length; i++) {
    const white = prng.gaussian();
    b0 = 0.99886 * b0 + white * 0.0555179;
    b1 = 0.99332 * b1 + white * 0.0750759;
    b2 = 0.96900 * b2 + white * 0.1538520;
    b3 = 0.86650 * b3 + white * 0.3104856;
    b4 = 0.55000 * b4 + white * 0.5329522;
    b5 = -0.7616 * b5 - white * 0.0168980;
    out[i] = b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362;
    b6 = white * 0.115926;
  }

  // Normalize variance
  let sumSq = 0;
  for (let i = 0; i < length; i++) sumSq += out[i] * out[i];
  const std = Math.sqrt(sumSq / length) || 1.0;
  for (let i = 0; i < length; i++) out[i] /= std;

  return out;
}

/**
 * Computes forward leadfield mixing matrix from neural source dipoles to 22 scalp electrodes
 */
export function computeLeadfield(jitter: number = 0, prng?: PRNG): number[][] {
  const sources = [
    SOURCE_LOCATIONS.leftMotor,
    SOURCE_LOCATIONS.rightMotor,
    SOURCE_LOCATIONS.footMotor,
    SOURCE_LOCATIONS.occipitalAlpha
  ];

  const leadfield: number[][] = [];
  const channels = STANDARD_22_CHANNELS;

  for (let ch = 0; ch < channels.length; ch++) {
    const chName = channels[ch];
    const chPos = ALL_ELECTRODE_POSITIONS[chName] || [0, 0];
    const row: number[] = [];

    for (let s = 0; s < sources.length; s++) {
      let srcX = sources[s][0];
      let srcY = sources[s][1];

      if (jitter > 0 && prng) {
        srcX += prng.gaussian() * 0.06 * jitter;
        srcY += prng.gaussian() * 0.06 * jitter;
      }

      const dx = chPos[0] - srcX;
      const dy = chPos[1] - srcY;
      const dist = Math.sqrt(dx * dx + dy * dy) + 0.25; // 0.25 simulates skull conduction distance
      const weight = 1.0 / (dist * dist);
      row.push(weight);
    }
    leadfield.push(row);
  }

  return leadfield;
}

/**
 * Generates an end-to-end synthetic motor imagery dataset
 */
export function generateSyntheticDataset(
  cfg: SyntheticConfig = DEFAULT_SYNTHETIC_CONFIG
): { trials: EEGTrial[]; channels: string[]; config: SyntheticConfig } {
  const prng = new PRNG(cfg.seed);
  const nSamples = Math.round(cfg.duration * cfg.sfreq);
  const timeVector = new Float64Array(nSamples);
  for (let i = 0; i < nSamples; i++) {
    timeVector[i] = i / cfg.sfreq;
  }

  const activeClasses = CLASS_NAMES.slice(0, cfg.nClasses);
  const channels = STANDARD_22_CHANNELS;
  const nCh = channels.length;
  const trials: EEGTrial[] = [];

  const muFilter = createBandpassCoeffs(cfg.sfreq, 9, 13);
  const betaFilter = createBandpassCoeffs(cfg.sfreq, 18, 26);
  const alphaFilter = createBandpassCoeffs(cfg.sfreq, 9, 12);

  for (let s = 0; s < cfg.nSubjects; s++) {
    // Subject specific traits
    const subjVariability = cfg.subjectVariability;
    const subjSnr = 1.0 + (prng.gaussian() * 0.25 * subjVariability);
    const subjErdDepth = Math.max(0.2, Math.min(0.95, cfg.erdDepth + prng.gaussian() * 0.15 * subjVariability));
    const leadfield = computeLeadfield(subjVariability, prng);

    const nSessions = 2;
    for (let ses = 0; ses < nSessions; ses++) {
      const sessionShift = ses * cfg.sessionShift;

      for (let c = 0; c < activeClasses.length; c++) {
        const className = activeClasses[c];
        const erdTarget = CLASS_ERD_PROFILES[className];

        for (let tr = 0; tr < cfg.nTrialsPerClass; tr++) {
          const trialId = `sub${s + 1}_ses${ses + 1}_${className}_tr${tr + 1}`;

          // Generate 4 neural source signals
          const sourceRaw: Float64Array[] = [];
          for (let srcIdx = 0; srcIdx < 4; srcIdx++) {
            sourceRaw.push(generatePinkNoise(prng, nSamples));
          }

          // Source 0 (Left Motor), Source 1 (Right Motor), Source 2 (Foot Motor)
          const sources: Float64Array[] = [];
          for (let m = 0; m < 3; m++) {
            const mu = filtfilt(sourceRaw[m], muFilter);
            const beta = filtfilt(sourceRaw[m], betaFilter);
            const combined = new Float64Array(nSamples);

            const erdSuppression = erdTarget[m] * subjErdDepth;
            const imageryStart = cfg.cueS + 0.25;
            const imageryEnd = imageryStart + cfg.imageryS;
            const reboundEnd = imageryEnd + 0.8;

            for (let i = 0; i < nSamples; i++) {
              const t = timeVector[i];
              let ampMod = 1.0;

              if (t >= imageryStart && t <= imageryEnd) {
                // ERD: Desynchronization / suppression
                const rampIn = Math.min((t - imageryStart) / 0.3, 1.0);
                ampMod = 1.0 - (erdSuppression * rampIn);
              } else if (t > imageryEnd && t <= reboundEnd) {
                // ERS: Beta rebound
                const rampOut = 1.0 - (t - imageryEnd) / (reboundEnd - imageryEnd);
                ampMod = 1.0 + (0.25 * erdSuppression * rampOut);
              }

              combined[i] = (mu[i] * 4.0 + beta[i] * 2.5) * ampMod;
            }
            sources.push(combined);
          }

          // Source 3: Occipital Alpha distractor
          const alphaSignal = filtfilt(sourceRaw[3], alphaFilter);
          const alphaScaled = new Float64Array(nSamples);
          for (let i = 0; i < nSamples; i++) {
            alphaScaled[i] = alphaSignal[i] * 5.0; // Strong alpha distractor
          }
          sources.push(alphaScaled);

          // Project to 22 scalp electrodes + add sensor noise & artefacts
          const trialData: Float64Array[] = [];

          // Random blink / EMG artefact occurrence
          const hasBlink = prng.next() < cfg.blinkProb;
          const hasEmg = prng.next() < cfg.emgProb;
          const blinkCenterT = cfg.cueS + prng.next() * 2.0;
          const emgCenterT = cfg.cueS + prng.next() * 2.0;

          for (let ch = 0; ch < nCh; ch++) {
            const chName = channels[ch];
            const chPos = ALL_ELECTRODE_POSITIONS[chName] || [0, 0];
            const chSignal = new Float64Array(nSamples);

            // Leadfield source mixing
            for (let i = 0; i < nSamples; i++) {
              let val = 0;
              for (let sIdx = 0; sIdx < 4; sIdx++) {
                val += leadfield[ch][sIdx] * sources[sIdx][i];
              }
              chSignal[i] = val * subjSnr;
            }

            // Add 1/f background noise per channel
            const chNoise = generatePinkNoise(prng, nSamples);
            for (let i = 0; i < nSamples; i++) {
              chSignal[i] += chNoise[i] * cfg.noiseUv * (1.0 + sessionShift);
            }

            // Powerline 50Hz/60Hz interference
            if (cfg.lineNoiseHz > 0) {
              const omega = 2 * Math.PI * cfg.lineNoiseHz;
              const linePhase = prng.next() * 2 * Math.PI;
              for (let i = 0; i < nSamples; i++) {
                chSignal[i] += Math.sin(omega * timeVector[i] + linePhase) * 1.5;
              }
            }

            // Eye blink artifact (frontal electrodes high, decaying backwards)
            if (hasBlink) {
              const frontalDist = Math.max(0, chPos[1] + 0.3); // higher near frontal (+y)
              const blinkAmp = 45.0 * frontalDist; // up to 45 uV spike
              for (let i = 0; i < nSamples; i++) {
                const dt = timeVector[i] - blinkCenterT;
                // Gaussian pulse width ~0.25s
                const pulse = Math.exp(-(dt * dt) / (2 * 0.08 * 0.08));
                chSignal[i] += blinkAmp * pulse;
              }
            }

            // EMG burst artifact (jaw / temporal clench)
            if (hasEmg) {
              const temporalDist = Math.abs(chPos[0]); // higher near temporal (±x)
              const emgAmp = 25.0 * temporalDist;
              for (let i = 0; i < nSamples; i++) {
                const dt = timeVector[i] - emgCenterT;
                if (Math.abs(dt) < 0.2) {
                  chSignal[i] += prng.gaussian() * emgAmp;
                }
              }
            }

            trialData.push(chSignal);
          }

          trials.push({
            id: trialId,
            subject: s,
            session: ses,
            classIdx: c,
            className,
            data: trialData,
            timeVector
          });
        }
      }
    }
  }

  return { trials, channels, config: cfg };
}
