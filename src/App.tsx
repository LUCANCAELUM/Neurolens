import React, { useState, useEffect, useMemo } from 'react';
import { EEGTrial, SyntheticConfig, ModelType, CLASS_NAMES, CLASS_LABELS } from './types/eeg';
import { DEFAULT_SYNTHETIC_CONFIG, generateSyntheticDataset } from './services/synthetic';
import { STANDARD_22_CHANNELS } from './services/montage';
import { Oscilloscope } from './components/Oscilloscope';
import { ScalpTopomap } from './components/ScalpTopomap';
import { ErdSpectrogram } from './components/ErdSpectrogram';
import { RiemannianManifoldView } from './components/RiemannianManifoldView';
import { StreamingBCISimulator } from './components/StreamingBCISimulator';
import { BenchmarkSuite } from './components/BenchmarkSuite';
import { SyntheticStudio } from './components/SyntheticStudio';
import { FoundationModelInspector } from './components/FoundationModelInspector';
import {
  Brain,
  Activity,
  Network,
  Radio,
  Trophy,
  Sliders,
  Cpu,
  Layers,
  ChevronRight,
  Sparkles,
  Info
} from 'lucide-react';

export function App() {
  const [activeTab, setActiveTab] = useState<
    'studio' | 'riemann' | 'streaming' | 'benchmark' | 'foundation' | 'generator'
  >('studio');

  // Synthetic dataset state initialized synchronously with full cohort
  const [syntheticConfig, setSyntheticConfig] = useState<SyntheticConfig>(DEFAULT_SYNTHETIC_CONFIG);
  const [datasetTrials, setDatasetTrials] = useState<EEGTrial[]>(() => {
    try {
      const { trials } = generateSyntheticDataset(DEFAULT_SYNTHETIC_CONFIG);
      return trials;
    } catch {
      return [];
    }
  });
  const [selectedTrialIdx, setSelectedTrialIdx] = useState<number>(0);
  const [activeChannel, setActiveChannel] = useState<string>('C3');
  const [isGenerating, setIsGenerating] = useState<boolean>(false);

  const handleGenerateData = () => {
    setIsGenerating(true);
    setTimeout(() => {
      try {
        const { trials } = generateSyntheticDataset(syntheticConfig);
        setDatasetTrials(trials);
        setSelectedTrialIdx(0);
      } finally {
        setIsGenerating(false);
      }
    }, 50);
  };

  const currentTrial = datasetTrials[selectedTrialIdx] || null;

  // Compute average voltages across trial for the Topomap
  const topomapChannelValues = useMemo(() => {
    if (!currentTrial) return {};
    const values: Record<string, number> = {};

    const sfreq = syntheticConfig.sfreq;
    // Calculate mean power during motor imagery window (1.25s - 3.5s)
    const startIdx = Math.round(1.25 * sfreq);
    const endIdx = Math.round(3.5 * sfreq);

    for (let ch = 0; ch < currentTrial.data.length; ch++) {
      const chName = STANDARD_22_CHANNELS[ch];
      const trace = currentTrial.data[ch];
      let sumSq = 0;
      let count = 0;
      for (let i = startIdx; i < Math.min(trace.length, endIdx); i++) {
        sumSq += trace[i] * trace[i];
        count++;
      }
      const rms = Math.sqrt(sumSq / (count || 1));
      // Display relative amplitude in microvolts
      values[chName] = rms;
    }
    return values;
  }, [currentTrial, syntheticConfig.sfreq]);

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col font-sans">
      {/* Top Navigation Bar */}
      <header className="border-b border-slate-800/90 bg-slate-900/80 backdrop-blur-md sticky top-0 z-50 px-5 py-3">
        <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-4">
          {/* Logo & Platform Info */}
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-cyan-600 to-blue-500 flex items-center justify-center shadow-lg shadow-cyan-500/20 border border-cyan-400/30">
              <Brain className="w-6 h-6 text-white" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-lg font-bold text-white tracking-tight font-mono">
                  Neuro<span className="text-cyan-400">Lens</span>
                </h1>
                <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-cyan-950 text-cyan-400 border border-cyan-800">
                  v2.0 Pro BCI
                </span>
              </div>
              <p className="text-[11px] text-slate-400 font-mono">
                End-to-End EEG Decoding, Riemannian Geometry & Streaming Suite
              </p>
            </div>
          </div>

          {/* Navigation Tabs */}
          <nav className="flex items-center gap-1 bg-slate-950 p-1 rounded-xl border border-slate-800 text-xs font-mono">
            <button
              onClick={() => setActiveTab('studio')}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg transition ${
                activeTab === 'studio'
                  ? 'bg-cyan-500 text-slate-950 font-bold shadow-md shadow-cyan-500/20'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              <Activity className="w-4 h-4" />
              <span>Studio & Topo</span>
            </button>

            <button
              onClick={() => setActiveTab('riemann')}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg transition ${
                activeTab === 'riemann'
                  ? 'bg-cyan-500 text-slate-950 font-bold shadow-md shadow-cyan-500/20'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              <Network className="w-4 h-4" />
              <span>Riemannian Lab</span>
            </button>

            <button
              onClick={() => setActiveTab('streaming')}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg transition ${
                activeTab === 'streaming'
                  ? 'bg-cyan-500 text-slate-950 font-bold shadow-md shadow-cyan-500/20'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              <Radio className="w-4 h-4" />
              <span>Streaming BCI</span>
            </button>

            <button
              onClick={() => setActiveTab('benchmark')}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg transition ${
                activeTab === 'benchmark'
                  ? 'bg-cyan-500 text-slate-950 font-bold shadow-md shadow-cyan-500/20'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              <Trophy className="w-4 h-4" />
              <span>Benchmark Suite</span>
            </button>

            <button
              onClick={() => setActiveTab('foundation')}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg transition ${
                activeTab === 'foundation'
                  ? 'bg-cyan-500 text-slate-950 font-bold shadow-md shadow-cyan-500/20'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              <Brain className="w-4 h-4" />
              <span>NeuroLens-FM</span>
            </button>

            <button
              onClick={() => setActiveTab('generator')}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg transition ${
                activeTab === 'generator'
                  ? 'bg-cyan-500 text-slate-950 font-bold shadow-md shadow-cyan-500/20'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              <Cpu className="w-4 h-4" />
              <span>Synthesis</span>
            </button>
          </nav>
        </div>
      </header>

      {/* Main Content Area */}
      <main className="flex-1 max-w-7xl w-full mx-auto p-5 flex flex-col gap-5">
        {/* TAB 1: STUDIO & TOPOGRAPHY */}
        {activeTab === 'studio' && (
          <div className="flex flex-col gap-5">
            {/* Trial Browser Toolbar */}
            <div className="flex flex-wrap items-center justify-between gap-3 p-3 bg-slate-900/80 rounded-xl border border-slate-800 text-xs font-mono">
              <div className="flex items-center gap-2">
                <span className="text-slate-400">Trial Selector:</span>
                <select
                  value={selectedTrialIdx}
                  onChange={e => setSelectedTrialIdx(parseInt(e.target.value))}
                  className="bg-slate-950 border border-slate-700 text-cyan-300 rounded px-2.5 py-1"
                >
                  {datasetTrials.slice(0, 60).map((t, idx) => (
                    <option key={t.id} value={idx}>
                      #{idx + 1}: Subject {t.subject + 1} • {CLASS_LABELS[t.className]} ({t.id})
                    </option>
                  ))}
                </select>

                <div className="flex gap-1">
                  <button
                    onClick={() => setSelectedTrialIdx(Math.max(0, selectedTrialIdx - 1))}
                    disabled={selectedTrialIdx === 0}
                    className="px-2 py-1 bg-slate-800 hover:bg-slate-700 rounded text-slate-300 disabled:opacity-40"
                  >
                    Prev
                  </button>
                  <button
                    onClick={() => setSelectedTrialIdx(Math.min(datasetTrials.length - 1, selectedTrialIdx + 1))}
                    disabled={selectedTrialIdx >= datasetTrials.length - 1}
                    className="px-2 py-1 bg-slate-800 hover:bg-slate-700 rounded text-slate-300 disabled:opacity-40"
                  >
                    Next
                  </button>
                </div>
              </div>

              {currentTrial && (
                <div className="flex items-center gap-2">
                  <span className="text-slate-400">Active Electrode:</span>
                  <span className="px-2 py-0.5 rounded bg-cyan-950 text-cyan-400 border border-cyan-800 font-bold">
                    {activeChannel}
                  </span>
                  <span className="text-slate-500">•</span>
                  <span className="text-slate-400">Class:</span>
                  <span className="px-2 py-0.5 rounded bg-slate-800 text-slate-200 font-bold">
                    {CLASS_LABELS[currentTrial.className]}
                  </span>
                </div>
              )}
            </div>

            {/* Oscilloscope + Scalp Topomap Row */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
              {/* Oscilloscope (8 cols) */}
              <div className="lg:col-span-8">
                <Oscilloscope
                  trial={currentTrial}
                  activeChannel={activeChannel}
                  onChannelSelect={setActiveChannel}
                  sfreq={syntheticConfig.sfreq}
                />
              </div>

              {/* Scalp Topography (4 cols) */}
              <div className="lg:col-span-4 flex flex-col gap-4">
                <ScalpTopomap
                  channelValues={topomapChannelValues}
                  title={`Scalp Topography (Trial #${selectedTrialIdx + 1})`}
                  size={320}
                  highlightChannels={[activeChannel, 'C3', 'Cz', 'C4']}
                  onSelectChannel={setActiveChannel}
                />
              </div>
            </div>

            {/* Time-Frequency ERD/ERS Spectrogram */}
            <ErdSpectrogram
              trial={currentTrial}
              sfreq={syntheticConfig.sfreq}
            />
          </div>
        )}

        {/* TAB 2: RIEMANNIAN LAB */}
        {activeTab === 'riemann' && (
          <div className="flex flex-col gap-5">
            <RiemannianManifoldView trials={datasetTrials} />

            {/* Comparison of Covariance Estimators and Spatial Filters */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-5 text-xs font-mono">
              <div className="p-4 rounded-xl bg-slate-900/90 border border-slate-800 flex flex-col gap-2.5">
                <span className="text-cyan-400 font-bold flex items-center gap-1.5">
                  <Sparkles className="w-4 h-4" />
                  Oracle Approximating Shrinkage (OAS)
                </span>
                <p className="text-slate-300 leading-relaxed text-[11px]">
                  Traditional empirical sample covariance S = (1/N) X X^T becomes severely ill-conditioned when the number of channels (P = 22) approaches the sample window size. OAS calculates the optimal shrinkage intensity towards the scaled identity target F = (Tr(S)/P) I, ensuring strictly positive definite eigenvalues for stable matrix logarithm computation on the Riemannian manifold.
                </p>
              </div>

              <div className="p-4 rounded-xl bg-slate-900/90 border border-slate-800 flex flex-col gap-2.5">
                <span className="text-cyan-400 font-bold flex items-center gap-1.5">
                  <Layers className="w-4 h-4" />
                  Affine-Invariant Geodesic Distance
                </span>
                <p className="text-slate-300 leading-relaxed text-[11px]">
                  The space of symmetric positive definite (SPD) covariance matrices forms a Riemannian differentiable manifold with non-positive curvature. The affine-invariant metric δ_R(A, B) = || Logm(A^(-1/2) B A^(-1/2)) ||_F remains invariant under any linear change of coordinates (such as electrode montage re-referencing or head rotation), providing robust cross-session stability.
                </p>
              </div>
            </div>
          </div>
        )}

        {/* TAB 3: STREAMING BCI SIMULATOR */}
        {activeTab === 'streaming' && (
          <StreamingBCISimulator
            modelType="ts_lr"
            sfreq={syntheticConfig.sfreq}
          />
        )}

        {/* TAB 4: BENCHMARK SUITE */}
        {activeTab === 'benchmark' && (
          <BenchmarkSuite
            trials={datasetTrials}
            sfreq={syntheticConfig.sfreq}
          />
        )}

        {/* TAB 5: FOUNDATION MODEL */}
        {activeTab === 'foundation' && (
          <FoundationModelInspector />
        )}

        {/* TAB 6: SYNTHESIS STUDIO */}
        {activeTab === 'generator' && (
          <SyntheticStudio
            config={syntheticConfig}
            onChangeConfig={setSyntheticConfig}
            onGenerate={handleGenerateData}
            isGenerating={isGenerating}
            trials={datasetTrials}
          />
        )}
      </main>

      {/* Footer */}
      <footer className="border-t border-slate-800/80 bg-slate-950 py-4 px-5 text-center text-xs font-mono text-slate-500">
        NeuroLens BCI Laboratory • Continuous 250 Hz Physiological EEG Simulation & Riemannian Decoding Suite
      </footer>
    </div>
  );
}
export default App;
