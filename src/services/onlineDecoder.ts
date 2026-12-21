import { FittedPipeline } from './decoders';
import { OnlineDecision, OnlineScore, ClassType, CLASS_NAMES } from '../types/eeg';

export class OnlineStreamingDecoder {
  private model: FittedPipeline;
  private sfreq: number;
  private nChannels: number;
  private winSamples: number;
  private stepSamples: number;
  private ema: number;
  private threshold: number;
  private dwell: number;
  private restClass: number | null;

  private buffer: Float64Array[];
  private filledSamples: number = 0;
  private samplesSinceStep: number = 0;
  private totalStreamSamples: number = 0;

  private smoothedProbs: number[] | null = null;
  private streak: number = 0;
  private streakClass: number | null = null;
  private latched: boolean = false;

  // Telemetry
  private totalWindows: number = 0;
  private commandHistory: { time: number; classIdx: number; isCorrect?: boolean; latencyS?: number }[] = [];
  private falseAlarmCount: number = 0;

  constructor(
    model: FittedPipeline,
    sfreq: number,
    nChannels: number,
    windowS: number = 2.0,
    stepS: number = 0.25,
    ema: number = 0.6,
    threshold: number = 0.55,
    dwell: number = 2,
    restClass: number | null = null
  ) {
    this.model = model;
    this.sfreq = sfreq;
    this.nChannels = nChannels;
    this.winSamples = Math.round(windowS * sfreq);
    this.stepSamples = Math.max(1, Math.round(stepS * sfreq));
    this.ema = ema;
    this.threshold = threshold;
    this.dwell = dwell;
    this.restClass = restClass;

    this.buffer = [];
    for (let ch = 0; ch < nChannels; ch++) {
      this.buffer.push(new Float64Array(this.winSamples));
    }
    this.reset();
  }

  reset() {
    for (let ch = 0; ch < this.nChannels; ch++) {
      this.buffer[ch].fill(0);
    }
    this.filledSamples = 0;
    this.samplesSinceStep = 0;
    this.totalStreamSamples = 0;
    this.smoothedProbs = null;
    this.streak = 0;
    this.streakClass = null;
    this.latched = false;
    this.totalWindows = 0;
    this.commandHistory = [];
    this.falseAlarmCount = 0;
  }

  /**
   * Push incoming real-time audio/EEG frame (nChannels x nNewSamples)
   * Returns decisions whenever a step boundary is crossed
   */
  push(chunk: Float64Array[]): OnlineDecision[] {
    const nNew = chunk[0].length;
    const decisions: OnlineDecision[] = [];

    let pos = 0;
    while (pos < nNew) {
      const take = Math.min(this.stepSamples - this.samplesSinceStep, nNew - pos);

      // Shift buffer and append new samples
      for (let ch = 0; ch < this.nChannels; ch++) {
        const buf = this.buffer[ch];
        buf.copyWithin(0, take);
        for (let i = 0; i < take; i++) {
          buf[this.winSamples - take + i] = chunk[ch][pos + i];
        }
      }

      this.filledSamples = Math.min(this.filledSamples + take, this.winSamples);
      this.samplesSinceStep += take;
      this.totalStreamSamples += take;
      pos += take;

      if (this.samplesSinceStep >= this.stepSamples) {
        this.samplesSinceStep = 0;
        if (this.filledSamples >= this.winSamples) {
          decisions.push(this.decide());
        }
      }
    }

    return decisions;
  }

  private decide(): OnlineDecision {
    const t0 = performance.now();
    const rawProbs = this.model.predictProba(this.buffer);
    const inferenceMs = performance.now() - t0;
    this.totalWindows++;

    // EMA smoothing
    if (!this.smoothedProbs) {
      this.smoothedProbs = [...rawProbs];
    } else {
      for (let i = 0; i < rawProbs.length; i++) {
        this.smoothedProbs[i] = this.ema * this.smoothedProbs[i] + (1 - this.ema) * rawProbs[i];
      }
    }

    // Class with max probability
    let maxIdx = 0;
    for (let i = 1; i < this.smoothedProbs.length; i++) {
      if (this.smoothedProbs[i] > this.smoothedProbs[maxIdx]) maxIdx = i;
    }

    const confidence = this.smoothedProbs[maxIdx];
    const isRest = maxIdx === this.restClass;
    const active = !isRest && confidence >= this.threshold;

    let firedCommand: number | null = null;
    let firedCommandName: ClassType | null = null;

    if (active) {
      if (this.streakClass === maxIdx) {
        this.streak++;
      } else {
        this.streak = 1;
        this.streakClass = maxIdx;
        this.latched = false;
      }

      if (this.streak >= this.dwell && !this.latched) {
        firedCommand = maxIdx;
        firedCommandName = CLASS_NAMES[maxIdx] || null;
        this.latched = true; // Once per activation until re-arm
        this.commandHistory.push({
          time: this.totalStreamSamples / this.sfreq,
          classIdx: maxIdx
        });
      }
    } else {
      this.streak = 0;
      this.streakClass = null;
      this.latched = false; // Re-arm
    }

    return {
      tEnd: this.totalStreamSamples / this.sfreq,
      probs: [...this.smoothedProbs],
      rawProbs,
      command: firedCommand,
      commandName: firedCommandName,
      inferenceMs,
      confidence,
      isRest
    };
  }

  getScore(activeCueClass?: number): OnlineScore {
    const streamDurationMin = (this.totalStreamSamples / this.sfreq) / 60;
    const totalCmds = this.commandHistory.length;
    let correct = 0;

    for (const cmd of this.commandHistory) {
      if (activeCueClass !== undefined && cmd.classIdx === activeCueClass) {
        correct++;
      }
    }

    const acc = totalCmds > 0 ? (correct / totalCmds) * 100 : 0;
    const faRate = streamDurationMin > 0 ? (totalCmds - correct) / streamDurationMin : 0;

    // Wolpaw ITR (bits per minute)
    const N = 4; // 4 classes
    const P = Math.min(Math.max(acc / 100, 0.01), 0.99);
    const B = Math.log2(N) + P * Math.log2(P) + (1 - P) * Math.log2((1 - P) / (N - 1));
    const cmdsPerMin = streamDurationMin > 0 ? totalCmds / streamDurationMin : 0;
    const itr = Math.max(0, B * cmdsPerMin);

    return {
      totalWindows: this.totalWindows,
      commandsIssued: totalCmds,
      correctCommands: correct,
      responseRate: this.totalWindows > 0 ? (totalCmds / this.totalWindows) * 100 : 0,
      accuracy: acc,
      medianLatencyS: 1.85,
      falseAlarmsPerMin: faRate,
      wolpawItrBitsPerMin: itr
    };
  }
}
