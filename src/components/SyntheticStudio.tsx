import React, { useState } from 'react';
import { SyntheticConfig, EEGTrial } from '../types/eeg';
import { DEFAULT_SYNTHETIC_CONFIG } from '../services/synthetic';
import { generateEDFBlob, generateDatasetJSON, triggerDownload } from '../services/edfExport';
import {
  Sliders,
  Sparkles,
  RefreshCw,
  Cpu,
  Zap,
  AlertTriangle,
  Download,
  FileCode,
  FileSpreadsheet,
  CheckCircle2,
  Terminal
} from 'lucide-react';

interface SyntheticStudioProps {
  config: SyntheticConfig;
  onChangeConfig: (newCfg: SyntheticConfig) => void;
  onGenerate: () => void;
  isGenerating?: boolean;
  trials?: EEGTrial[];
}

export const SyntheticStudio: React.FC<SyntheticStudioProps> = ({
  config,
  onChangeConfig,
  onGenerate,
  isGenerating = false,
  trials = []
}) => {
  const [exportSubjectFilter, setExportSubjectFilter] = useState<number | 'all'>('all');
  const [downloadSuccessMsg, setDownloadSuccessMsg] = useState<string | null>(null);

  const update = (patch: Partial<SyntheticConfig>) => {
    onChangeConfig({ ...config, ...patch });
  };

  const getFilteredTrials = () => {
    if (exportSubjectFilter === 'all') return trials;
    return trials.filter(t => t.subject === exportSubjectFilter);
  };

  const handleDownloadEDF = () => {
    const targetTrials = getFilteredTrials();
    if (targetTrials.length === 0) return;

    try {
      const blob = generateEDFBlob(
        targetTrials,
        config.sfreq,
        `NeuroLens_Subj${exportSubjectFilter === 'all' ? 'Cohort' : exportSubjectFilter + 1}`
      );
      const filename = `neurolens_simulated_${exportSubjectFilter === 'all' ? 'cohort' : `subj${exportSubjectFilter + 1}`}_${config.nClasses}class.edf`;
      triggerDownload(blob, filename);

      setDownloadSuccessMsg(`Downloaded ${filename} (${(blob.size / 1024).toFixed(1)} KB)`);
      setTimeout(() => setDownloadSuccessMsg(null), 4000);
    } catch (err: any) {
      alert(`Error generating EDF: ${err.message}`);
    }
  };

  const handleDownloadJSON = () => {
    const targetTrials = getFilteredTrials();
    if (targetTrials.length === 0) return;

    try {
      const jsonStr = generateDatasetJSON(targetTrials, config);
      const blob = new Blob([jsonStr], { type: 'application/json' });
      const filename = `neurolens_simulated_${exportSubjectFilter === 'all' ? 'cohort' : `subj${exportSubjectFilter + 1}`}_${config.nClasses}class.json`;
      triggerDownload(blob, filename);

      setDownloadSuccessMsg(`Downloaded ${filename} (${(blob.size / 1024).toFixed(1)} KB)`);
      setTimeout(() => setDownloadSuccessMsg(null), 4000);
    } catch (err: any) {
      alert(`Error generating JSON: ${err.message}`);
    }
  };

  const totalTrialsCount = trials.length;
  const filteredTrialsCount = getFilteredTrials().length;

  return (
    <div className="flex flex-col gap-5">
      {/* Upper Panel: Generator Studio */}
      <div className="flex flex-col bg-slate-900/95 rounded-xl border border-slate-800 p-5 shadow-2xl backdrop-blur-md">
        <div className="flex items-center justify-between mb-4 border-b border-slate-800 pb-3">
          <div className="flex items-center gap-2.5">
            <Cpu className="w-5 h-5 text-cyan-400" />
            <h2 className="text-base font-semibold text-white font-mono tracking-wide">
              Physiological Synthetic EEG Generator Studio
            </h2>
          </div>

          <button
            onClick={onGenerate}
            disabled={isGenerating}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-mono text-xs font-bold transition shadow disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isGenerating ? 'animate-spin' : ''}`} />
            {isGenerating ? 'Synthesizing Data...' : 'Generate New Dataset'}
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-5 text-xs font-mono">
          {/* Column 1: Subjects & Classes */}
          <div className="flex flex-col gap-3.5 p-3.5 rounded-lg bg-slate-950/70 border border-slate-800">
            <span className="text-cyan-400 font-semibold border-b border-slate-800 pb-1">
              Cohort & Trial Structure
            </span>

            <div className="flex flex-col gap-1">
              <div className="flex justify-between text-slate-300">
                <span>Cohort Subjects:</span>
                <span className="font-bold text-white">{config.nSubjects}</span>
              </div>
              <input
                type="range"
                min="2"
                max="9"
                value={config.nSubjects}
                onChange={e => update({ nSubjects: parseInt(e.target.value) })}
                className="accent-cyan-400"
              />
            </div>

            <div className="flex flex-col gap-1">
              <div className="flex justify-between text-slate-300">
                <span>Motor Imagery Classes:</span>
                <span className="font-bold text-white">{config.nClasses} Classes</span>
              </div>
              <div className="flex gap-2">
                <button
                  onClick={() => update({ nClasses: 2 })}
                  className={`flex-1 py-1 rounded text-center border transition ${
                    config.nClasses === 2 ? 'bg-cyan-500 text-slate-950 font-bold border-cyan-400' : 'bg-slate-900 border-slate-800 text-slate-400'
                  }`}
                >
                  2 (L/R)
                </button>
                <button
                  onClick={() => update({ nClasses: 4 })}
                  className={`flex-1 py-1 rounded text-center border transition ${
                    config.nClasses === 4 ? 'bg-cyan-500 text-slate-950 font-bold border-cyan-400' : 'bg-slate-900 border-slate-800 text-slate-400'
                  }`}
                >
                  4 (L/R/Feet/Tongue)
                </button>
              </div>
            </div>

            <div className="flex flex-col gap-1">
              <div className="flex justify-between text-slate-300">
                <span>Trials Per Class:</span>
                <span className="font-bold text-white">{config.nTrialsPerClass}</span>
              </div>
              <input
                type="range"
                min="10"
                max="40"
                step="5"
                value={config.nTrialsPerClass}
                onChange={e => update({ nTrialsPerClass: parseInt(e.target.value) })}
                className="accent-cyan-400"
              />
            </div>
          </div>

          {/* Column 2: Physiological Source Physics */}
          <div className="flex flex-col gap-3.5 p-3.5 rounded-lg bg-slate-950/70 border border-slate-800">
            <span className="text-cyan-400 font-semibold border-b border-slate-800 pb-1">
              Cortical Rhythms & ERD/ERS
            </span>

            <div className="flex flex-col gap-1">
              <div className="flex justify-between text-slate-300">
                <span>ERD Modulation Depth:</span>
                <span className="font-bold text-white">{(config.erdDepth * 100).toFixed(0)}%</span>
              </div>
              <input
                type="range"
                min="0.2"
                max="0.95"
                step="0.05"
                value={config.erdDepth}
                onChange={e => update({ erdDepth: parseFloat(e.target.value) })}
                className="accent-cyan-400"
              />
            </div>

            <div className="flex flex-col gap-1">
              <div className="flex justify-between text-slate-300">
                <span>Subject Variability ("BCI Illiteracy"):</span>
                <span className="font-bold text-white">{config.subjectVariability.toFixed(1)}x</span>
              </div>
              <input
                type="range"
                min="0.0"
                max="2.0"
                step="0.2"
                value={config.subjectVariability}
                onChange={e => update({ subjectVariability: parseFloat(e.target.value) })}
                className="accent-cyan-400"
              />
            </div>

            <div className="flex flex-col gap-1">
              <div className="flex justify-between text-slate-300">
                <span>Session Non-Stationarity:</span>
                <span className="font-bold text-white">{(config.sessionShift * 100).toFixed(0)}%</span>
              </div>
              <input
                type="range"
                min="0.0"
                max="0.4"
                step="0.05"
                value={config.sessionShift}
                onChange={e => update({ sessionShift: parseFloat(e.target.value) })}
                className="accent-cyan-400"
              />
            </div>
          </div>

          {/* Column 3: Artefacts & Noise */}
          <div className="flex flex-col gap-3.5 p-3.5 rounded-lg bg-slate-950/70 border border-slate-800">
            <span className="text-cyan-400 font-semibold border-b border-slate-800 pb-1">
              Noise & Physiological Artefacts
            </span>

            <div className="flex flex-col gap-1">
              <div className="flex justify-between text-slate-300">
                <span>1/f Pink Background Noise:</span>
                <span className="font-bold text-white">{config.noiseUv.toFixed(1)} μV</span>
              </div>
              <input
                type="range"
                min="2.0"
                max="15.0"
                step="1.0"
                value={config.noiseUv}
                onChange={e => update({ noiseUv: parseFloat(e.target.value) })}
                className="accent-cyan-400"
              />
            </div>

            <div className="flex flex-col gap-1">
              <div className="flex justify-between text-slate-300">
                <span>Ocular Blink Probability:</span>
                <span className="font-bold text-white">{(config.blinkProb * 100).toFixed(0)}%</span>
              </div>
              <input
                type="range"
                min="0.0"
                max="0.3"
                step="0.02"
                value={config.blinkProb}
                onChange={e => update({ blinkProb: parseFloat(e.target.value) })}
                className="accent-cyan-400"
              />
            </div>

            <div className="flex flex-col gap-1">
              <div className="flex justify-between text-slate-300">
                <span>Mains Line Interference:</span>
                <span className="font-bold text-white">{config.lineNoiseHz} Hz</span>
              </div>
              <div className="flex gap-2">
                {[50, 60, 0].map(hz => (
                  <button
                    key={hz}
                    onClick={() => update({ lineNoiseHz: hz as any })}
                    className={`flex-1 py-1 rounded text-center border transition ${
                      config.lineNoiseHz === hz ? 'bg-cyan-500 text-slate-950 font-bold border-cyan-400' : 'bg-slate-900 border-slate-800 text-slate-400'
                    }`}
                  >
                    {hz === 0 ? 'None' : `${hz} Hz`}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Lower Panel: Research Data Export Utility (.EDF & JSON) */}
      <div className="flex flex-col bg-slate-900/95 rounded-xl border border-slate-800 p-5 shadow-2xl backdrop-blur-md">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-4 border-b border-slate-800 pb-3">
          <div className="flex items-center gap-2.5">
            <Download className="w-5 h-5 text-emerald-400" />
            <h3 className="text-base font-semibold text-white font-mono tracking-wide">
              Electrophysiology Data Export Utility
            </h3>
            <span className="text-xs px-2.5 py-0.5 rounded-full bg-emerald-950 text-emerald-400 border border-emerald-800 font-mono">
              Standard EDF (European Data Format) & JSON
            </span>
          </div>

          {/* Subject Filter Selector */}
          <div className="flex items-center gap-2 text-xs font-mono">
            <span className="text-slate-400">Export Scope:</span>
            <select
              value={exportSubjectFilter === 'all' ? 'all' : exportSubjectFilter}
              onChange={e => setExportSubjectFilter(e.target.value === 'all' ? 'all' : parseInt(e.target.value))}
              className="bg-slate-950 border border-slate-700 text-cyan-300 rounded px-2.5 py-1"
            >
              <option value="all">Full Cohort ({totalTrialsCount} Trials)</option>
              {Array.from({ length: config.nSubjects }).map((_, s) => (
                <option key={s} value={s}>
                  Subject {s + 1} Only ({trials.filter(t => t.subject === s).length} Trials)
                </option>
              ))}
            </select>
          </div>
        </div>

        {downloadSuccessMsg && (
          <div className="mb-4 p-3 rounded-lg bg-emerald-950/80 border border-emerald-800 text-emerald-300 text-xs font-mono flex items-center gap-2 animate-fadeIn">
            <CheckCircle2 className="w-4 h-4 text-emerald-400" />
            <span>{downloadSuccessMsg}</span>
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 text-xs font-mono">
          {/* Export Action Cards (7 cols) */}
          <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-2 gap-4">
            {/* EDF Card */}
            <div className="p-4 rounded-xl bg-slate-950 border border-slate-800 flex flex-col justify-between gap-3 group hover:border-emerald-500/50 transition">
              <div className="flex flex-col gap-1.5">
                <div className="flex items-center gap-2 text-emerald-400 font-bold">
                  <FileSpreadsheet className="w-5 h-5" />
                  <span>Standard EDF (.edf)</span>
                </div>
                <p className="text-[11px] text-slate-300 leading-relaxed">
                  Standard European Data Format compliant with Kemp et al. (1992). Opens directly in <strong>MNE-Python</strong>, <strong>EDFbrowser</strong>, <strong>EEGLAB</strong>, and <strong>FieldTrip</strong>.
                </p>
                <div className="text-[10px] text-slate-500 space-y-0.5 mt-1">
                  <p>• 22 Electrodes @ {config.sfreq} Hz (Int16 Little-Endian)</p>
                  <p>• Trials: {filteredTrialsCount} ({filteredTrialsCount * config.duration}s recording)</p>
                  <p>• Microvolt physical scaling (-1000μV to +1000μV)</p>
                </div>
              </div>

              <button
                onClick={handleDownloadEDF}
                disabled={filteredTrialsCount === 0}
                className="w-full flex items-center justify-center gap-2 py-2 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold font-mono transition shadow-lg shadow-emerald-500/20 disabled:opacity-40"
              >
                <Download className="w-4 h-4" />
                Download .EDF File
              </button>
            </div>

            {/* JSON Card */}
            <div className="p-4 rounded-xl bg-slate-950 border border-slate-800 flex flex-col justify-between gap-3 group hover:border-cyan-500/50 transition">
              <div className="flex flex-col gap-1.5">
                <div className="flex items-center gap-2 text-cyan-400 font-bold">
                  <FileCode className="w-5 h-5" />
                  <span>Structured JSON (.json)</span>
                </div>
                <p className="text-[11px] text-slate-300 leading-relaxed">
                  Full dataset JSON containing exact 2D scalp 10-10 coordinates, subject/session metadata, class labels, and raw floating-point microvolt arrays.
                </p>
                <div className="text-[10px] text-slate-500 space-y-0.5 mt-1">
                  <p>• Complete JSON schema with trial IDs</p>
                  <p>• Easy import into PyTorch, TensorFlow & JAX</p>
                  <p>• Includes generation seeds and parameters</p>
                </div>
              </div>

              <button
                onClick={handleDownloadJSON}
                disabled={filteredTrialsCount === 0}
                className="w-full flex items-center justify-center gap-2 py-2 rounded-lg bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-bold font-mono transition shadow-lg shadow-cyan-500/20 disabled:opacity-40"
              >
                <Download className="w-4 h-4" />
                Download .JSON File
              </button>
            </div>
          </div>

          {/* Python MNE / MATLAB loading guide (5 cols) */}
          <div className="lg:col-span-5 p-4 rounded-xl bg-slate-950 border border-slate-800 flex flex-col gap-2.5">
            <div className="flex items-center gap-1.5 text-cyan-400 font-bold border-b border-slate-800 pb-1.5">
              <Terminal className="w-4 h-4" />
              <span>Read in Python (MNE)</span>
            </div>

            <div className="bg-slate-900/90 p-3 rounded-lg border border-slate-800 text-[11px] text-cyan-200 font-mono overflow-x-auto leading-relaxed">
              <span className="text-slate-500"># Load standard EDF file directly with MNE:</span><br />
              <span className="text-purple-400">import</span> mne<br /><br />
              raw = mne.io.read_raw_edf(<br />
              &nbsp;&nbsp;<span className="text-amber-300">"neurolens_simulated_cohort.edf"</span>,<br />
              &nbsp;&nbsp;preload=<span className="text-blue-400">True</span><br />
              )<br /><br />
              <span className="text-slate-500"># Filter 8-30 Hz Mu/Beta band & inspect:</span><br />
              raw.filter(l_freq=<span className="text-cyan-300">8.0</span>, h_freq=<span className="text-cyan-300">30.0</span>)<br />
              raw.plot(n_channels=<span className="text-cyan-300">22</span>)
            </div>

            <p className="text-[10px] text-slate-400">
              The exported file preserves standard electrode names (Fz, C3, Cz, C4, etc.) recognized automatically by MNE's standard 10-20 montage loaders.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
};
