import { EEGTrial, SyntheticConfig } from '../types/eeg';
import { STANDARD_22_CHANNELS, ALL_ELECTRODE_POSITIONS } from './montage';

function padRight(str: string, length: number): string {
  if (str.length >= length) return str.slice(0, length);
  return str + ' '.repeat(length - str.length);
}

/**
 * Generates standard European Data Format (.EDF) binary Blob from EEG trials
 * Complies with official EDF specification (Kemp et al. 1992, IEEE TBME 40:640-643)
 */
export function generateEDFBlob(
  trials: EEGTrial[],
  sfreq: number = 250,
  recordingNote: string = 'NeuroLens Synthetic BCI'
): Blob {
  if (trials.length === 0) {
    throw new Error('No trials to export');
  }

  const channels = STANDARD_22_CHANNELS;
  const ns = channels.length; // Number of signals (22)
  const trialDurationS = trials[0].data[0].length / sfreq; // e.g. 4.0s
  const recordDurationS = 1; // 1 second per data record
  const samplesPerRecord = sfreq * recordDurationS; // 250 samples per channel per record

  // Total seconds of continuous recording across all trials
  const totalDurationS = Math.round(trials.length * trialDurationS);
  const numRecords = totalDurationS; // Since each record is 1s

  // Compute header size: 256 + 256 * ns
  const headerBytesCount = 256 + 256 * ns;

  // Physical limits for EEG (microvolts)
  const physMin = -1000.0;
  const physMax = 1000.0;
  const digMin = -32768;
  const digMax = 32767;

  // 1. Build Main Header (256 ASCII bytes)
  let headerStr = '';
  headerStr += padRight('0', 8); // Version
  headerStr += padRight('X X X X', 80); // Patient ID
  headerStr += padRight(`Startdate 21-DEC-2026 ${recordingNote}`, 80); // Recording ID
  headerStr += padRight('21.12.26', 8); // Startdate (dd.mm.yy)
  headerStr += padRight('12.00.00', 8); // Starttime (hh.mm.ss)
  headerStr += padRight(headerBytesCount.toString(), 8); // Header bytes
  headerStr += padRight('', 44); // Reserved
  headerStr += padRight(numRecords.toString(), 8); // Number of data records
  headerStr += padRight(recordDurationS.toString(), 8); // Record duration
  headerStr += padRight(ns.toString(), 4); // Number of signals

  // 2. Build Signal Headers (ns * 256 bytes)
  // Labels (ns * 16)
  for (let i = 0; i < ns; i++) {
    headerStr += padRight(`EEG ${channels[i]}`, 16);
  }
  // Transducer type (ns * 80)
  for (let i = 0; i < ns; i++) {
    headerStr += padRight('Ag-AgCl electrode', 80);
  }
  // Physical dimension (ns * 8)
  for (let i = 0; i < ns; i++) {
    headerStr += padRight('uV', 8);
  }
  // Physical minimum (ns * 8)
  for (let i = 0; i < ns; i++) {
    headerStr += padRight(physMin.toString(), 8);
  }
  // Physical maximum (ns * 8)
  for (let i = 0; i < ns; i++) {
    headerStr += padRight(physMax.toString(), 8);
  }
  // Digital minimum (ns * 8)
  for (let i = 0; i < ns; i++) {
    headerStr += padRight(digMin.toString(), 8);
  }
  // Digital maximum (ns * 8)
  for (let i = 0; i < ns; i++) {
    headerStr += padRight(digMax.toString(), 8);
  }
  // Prefiltering (ns * 80)
  for (let i = 0; i < ns; i++) {
    headerStr += padRight('HP:0.1Hz LP:100Hz Notch:50Hz', 80);
  }
  // Samples per record (ns * 8)
  for (let i = 0; i < ns; i++) {
    headerStr += padRight(samplesPerRecord.toString(), 8);
  }
  // Reserved (ns * 32)
  for (let i = 0; i < ns; i++) {
    headerStr += padRight('', 32);
  }

  // Convert Header String to Uint8Array
  const headerBuf = new Uint8Array(headerBytesCount);
  for (let i = 0; i < headerStr.length; i++) {
    headerBuf[i] = headerStr.charCodeAt(i) & 0x7f;
  }

  // 3. Build Continuous Data Records (Int16)
  // Flatten trials into continuous signal per channel
  const totalSamples = numRecords * samplesPerRecord;
  const channelSignals: Float64Array[] = [];

  for (let ch = 0; ch < ns; ch++) {
    const fullSig = new Float64Array(totalSamples);
    let sampleOffset = 0;
    for (const trial of trials) {
      const trialCh = trial.data[ch];
      for (let s = 0; s < trialCh.length && sampleOffset + s < totalSamples; s++) {
        fullSig[sampleOffset + s] = trialCh[s];
      }
      sampleOffset += trialCh.length;
    }
    channelSignals.push(fullSig);
  }

  // Allocate Int16 buffer for data records
  // Total samples = numRecords * ns * samplesPerRecord
  const totalInt16s = numRecords * ns * samplesPerRecord;
  const dataBuf = new Int16Array(totalInt16s);

  let dataIdx = 0;
  for (let rec = 0; rec < numRecords; rec++) {
    const recStart = rec * samplesPerRecord;
    for (let ch = 0; ch < ns; ch++) {
      const sig = channelSignals[ch];
      for (let s = 0; s < samplesPerRecord; s++) {
        const uV = sig[recStart + s];
        // Scale to 16-bit int
        const norm = (uV - physMin) / (physMax - physMin);
        const dig = Math.round(norm * (digMax - digMin) + digMin);
        dataBuf[dataIdx++] = Math.max(digMin, Math.min(digMax, dig));
      }
    }
  }

  return new Blob([headerBuf, dataBuf], { type: 'application/octet-stream' });
}

/**
 * Generates JSON Export format with full metadata and trial data
 */
export function generateDatasetJSON(
  trials: EEGTrial[],
  config: SyntheticConfig,
  channels: string[] = STANDARD_22_CHANNELS
): string {
  const exportData = {
    metadata: {
      format: 'NeuroLens-EEG-v1',
      version: '2.0',
      exportedAt: new Date().toISOString(),
      samplingRateHz: config.sfreq,
      trialDurationS: config.duration,
      channelCount: channels.length,
      channels: channels.map(name => ({
        name,
        position: ALL_ELECTRODE_POSITIONS[name] || [0, 0]
      })),
      cohort: {
        nSubjects: config.nSubjects,
        nClasses: config.nClasses,
        trialsPerClass: config.nTrialsPerClass,
        totalTrials: trials.length
      },
      synthesisConfig: config
    },
    trials: trials.map(t => ({
      id: t.id,
      subjectId: t.subject + 1,
      sessionId: t.session + 1,
      classIndex: t.classIdx,
      classLabel: t.className,
      // Array of channel signals in microvolts
      eegMicrovolts: t.data.map(ch => Array.from(ch))
    }))
  };

  return JSON.stringify(exportData, null, 2);
}

/**
 * Triggers browser file download for Blob
 */
export function triggerDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
