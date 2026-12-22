import React, { useState } from 'react';
import { BenchmarkMetrics, ModelType, MODEL_REGISTRY, EEGTrial } from '../types/eeg';
import { REFERENCE_BENCHMARKS, evaluatePipeline } from '../services/benchmark';
import { generateSyntheticDataset } from '../services/synthetic';
import { LosoTransferMatrix } from './LosoTransferMatrix';
import { ConfusionAndReliability } from './ConfusionAndReliability';
import { generateBenchmarkHTMLReport } from '../services/htmlReport';
import { triggerDownload } from '../services/edfExport';
import {
  Trophy,
  Play,
  RotateCcw,
  Download,
  CheckCircle,
  HelpCircle,
  BarChart2,
  Table,
  SlidersHorizontal,
  Flame,
  GitMerge,
  Grid,
  FileCode,
  FileText
} from 'lucide-react';

interface BenchmarkSuiteProps {
  trials?: EEGTrial[];
  sfreq?: number;
}

export const BenchmarkSuite: React.FC<BenchmarkSuiteProps> = ({
  trials = [],
  sfreq = 250
}) => {
  const [selectedScheme, setSelectedScheme] = useState<'within_holdout' | 'cross_session' | 'loso'>('within_holdout');
  const [activeView, setActiveView] = useState<'models' | 'transfer_matrix' | 'diagnostics'>('models');
  const [metricsList, setMetricsList] = useState<BenchmarkMetrics[]>(REFERENCE_BENCHMARKS);
  const [isRunningLive, setIsRunningLive] = useState<boolean>(false);
  const [progressMsg, setProgressMsg] = useState<string>('');

  const currentSchemeMetrics = metricsList
    .filter(m => m.scheme === selectedScheme)
    .sort((a, b) => b.bacc - a.bacc);

  const bestModelId = currentSchemeMetrics.length > 0 ? currentSchemeMetrics[0].model : 'mdm';

  // Run live cross-validation on synthetic data in-browser
  const handleRunLiveBenchmark = async () => {
    setIsRunningLive(true);
    setProgressMsg('Synthesizing 6 subjects with realistic ERD/ERS and physiological artefacts...');

    // Allow UI to update
    await new Promise(r => setTimeout(r, 100));

    const { trials } = generateSyntheticDataset({
      nSubjects: 4,
      nClasses: 4,
      nTrialsPerClass: 16,
      sfreq: 250,
      duration: 3.5,
      cueS: 1.0,
      imageryS: 2.25,
      erdDepth: 0.70,
      subjectVariability: 0.8,
      sessionShift: 0.15,
      noiseUv: 6.5,
      blinkProb: 0.08,
      emgProb: 0.04,
      lineNoiseHz: 50,
      seed: 123
    });

    const modelsToRun: ModelType[] = ['mdm', 'ts_lr', 'csp_lda', 'ensemble', 'fbcsp_lr'];
    const updated: BenchmarkMetrics[] = [];

    for (let i = 0; i < modelsToRun.length; i++) {
      const mType = modelsToRun[i];
      setProgressMsg(`Evaluating ${MODEL_REGISTRY[mType].name} on ${selectedScheme}...`);
      await new Promise(r => setTimeout(r, 80));

      const res = evaluatePipeline(mType, selectedScheme, trials, 250, 4);
      updated.push(res);
    }

    setMetricsList(prev => [
      ...prev.filter(m => m.scheme !== selectedScheme),
      ...updated
    ]);

    setIsRunningLive(false);
    setProgressMsg('');
  };

  const handleExportHTML = () => {
    const htmlStr = generateBenchmarkHTMLReport(metricsList);
    const blob = new Blob([htmlStr], { type: 'text/html' });
    triggerDownload(blob, `neurolens_benchmark_report_${new Date().toISOString().split('T')[0]}.html`);
  };

  const handleExportReport = () => {
    const reportJson = JSON.stringify(metricsList, null, 2);
    const blob = new Blob([reportJson], { type: 'application/json' });
    triggerDownload(blob, `neurolens_benchmark_${selectedScheme}.json`);
  };

  return (
    <div className="flex flex-col bg-slate-900/95 rounded-xl border border-slate-800 p-5 shadow-2xl backdrop-blur-md">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4 mb-4 border-b border-slate-800 pb-3">
        <div className="flex items-center gap-2.5">
          <Trophy className="w-5 h-5 text-amber-400" />
          <h2 className="text-base font-semibold text-white font-mono tracking-wide">
            NeuroLens Leakage-Aware Benchmark Suite
          </h2>
          <span className="text-xs px-2.5 py-0.5 rounded-full bg-slate-800 text-slate-300 border border-slate-700 font-mono">
            4-Class Motor Imagery • 22 Channels
          </span>
        </div>

        <div className="flex items-center gap-2">
          {/* Sub-view switcher */}
          <div className="flex items-center bg-slate-950 p-1 rounded-lg border border-slate-800 text-xs font-mono mr-2">
            <button
              onClick={() => setActiveView('models')}
              className={`flex items-center gap-1.5 px-3 py-1 rounded transition ${
                activeView === 'models' ? 'bg-cyan-500 text-slate-950 font-bold' : 'text-slate-400 hover:text-white'
              }`}
            >
              <Table className="w-3.5 h-3.5" />
              <span>Model Leaderboard</span>
            </button>
            <button
              onClick={() => setActiveView('transfer_matrix')}
              className={`flex items-center gap-1.5 px-3 py-1 rounded transition ${
                activeView === 'transfer_matrix' ? 'bg-cyan-500 text-slate-950 font-bold' : 'text-slate-400 hover:text-white'
              }`}
            >
              <GitMerge className="w-3.5 h-3.5" />
              <span>LOSO Transfer Matrix</span>
            </button>
            <button
              onClick={() => setActiveView('diagnostics')}
              className={`flex items-center gap-1.5 px-3 py-1 rounded transition ${
                activeView === 'diagnostics' ? 'bg-cyan-500 text-slate-950 font-bold' : 'text-slate-400 hover:text-white'
              }`}
            >
              <Grid className="w-3.5 h-3.5" />
              <span>Confusion & Reliability</span>
            </button>
          </div>

          <button
            onClick={handleRunLiveBenchmark}
            disabled={isRunningLive}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-mono text-xs font-bold transition shadow disabled:opacity-50"
          >
            <Play className="w-3.5 h-3.5 fill-current" />
            {isRunningLive ? 'Running...' : 'Run Live'}
          </button>

          <button
            onClick={handleExportHTML}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-mono text-xs font-bold transition shadow"
          >
            <FileText className="w-3.5 h-3.5" />
            Export HTML Report
          </button>

          <button
            onClick={handleExportReport}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 font-mono text-xs border border-slate-700 transition"
          >
            <Download className="w-3.5 h-3.5" />
            JSON
          </button>
        </div>
      </div>

      {activeView === 'transfer_matrix' ? (
        <LosoTransferMatrix trials={trials} sfreq={sfreq} />
      ) : activeView === 'diagnostics' ? (
        <ConfusionAndReliability trials={trials} sfreq={sfreq} />
      ) : (
        <>
          {isRunningLive && (
            <div className="mb-4 p-3 rounded-lg bg-cyan-950/80 border border-cyan-800/80 text-cyan-300 text-xs font-mono flex items-center gap-2 animate-pulse">
              <Flame className="w-4 h-4 text-cyan-400" />
              <span>{progressMsg}</span>
            </div>
          )}

      {/* Evaluation Scheme Tabs */}
      <div className="flex items-center gap-2 mb-4 bg-slate-950 p-1 rounded-lg border border-slate-800 w-fit text-xs font-mono">
        <button
          onClick={() => setSelectedScheme('within_holdout')}
          className={`px-3 py-1.5 rounded-md transition ${
            selectedScheme === 'within_holdout'
              ? 'bg-cyan-500 text-slate-950 font-bold shadow'
              : 'text-slate-400 hover:text-white'
          }`}
        >
          Within-Holdout (65/35)
        </button>
        <button
          onClick={() => setSelectedScheme('cross_session')}
          className={`px-3 py-1.5 rounded-md transition ${
            selectedScheme === 'cross_session'
              ? 'bg-cyan-500 text-slate-950 font-bold shadow'
              : 'text-slate-400 hover:text-white'
          }`}
        >
          Cross-Session (Ses1 → Ses2)
        </button>
        <button
          onClick={() => setSelectedScheme('loso')}
          className={`px-3 py-1.5 rounded-md transition ${
            selectedScheme === 'loso'
              ? 'bg-cyan-500 text-slate-950 font-bold shadow'
              : 'text-slate-400 hover:text-white'
          }`}
        >
          LOSO (Leave-One-Subject-Out)
        </button>
      </div>

      {/* Description note */}
      <p className="text-xs text-slate-400 font-mono mb-3">
        {selectedScheme === 'within_holdout' && (
          <span>
            <strong>Within-Holdout:</strong> Evaluates intra-session decoding accuracy without trial interleaving leakage (chance level = 25.0%).
          </span>
        )}
        {selectedScheme === 'cross_session' && (
          <span>
            <strong>Cross-Session:</strong> Evaluates model robustness against session non-stationarity, electrode impedance shifts, and mental fatigue.
          </span>
        )}
        {selectedScheme === 'loso' && (
          <span>
            <strong>Leave-One-Subject-Out:</strong> Evaluates zero-shot transfer generalization to completely unseen brains.
          </span>
        )}
      </p>

      {/* Benchmark Table */}
      <div className="overflow-x-auto rounded-lg border border-slate-800 bg-slate-950/80 shadow-inner">
        <table className="w-full text-left text-xs font-mono border-collapse">
          <thead>
            <tr className="bg-slate-900 border-b border-slate-800 text-slate-400">
              <th className="py-2.5 px-3 font-semibold">Model Pipeline</th>
              <th className="py-2.5 px-3 font-semibold text-right">Balanced Acc % [95% CI]</th>
              <th className="py-2.5 px-3 font-semibold text-right">Kappa (κ)</th>
              <th className="py-2.5 px-3 font-semibold text-right">AUROC</th>
              <th className="py-2.5 px-3 font-semibold text-right">ECE</th>
              <th className="py-2.5 px-3 font-semibold text-right">ITR (bits/min)</th>
              <th className="py-2.5 px-3 font-semibold text-right">Fit (s)</th>
              <th className="py-2.5 px-3 font-semibold text-right">Latency</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-800/60">
            {currentSchemeMetrics.map(item => {
              const info = MODEL_REGISTRY[item.model] || { name: item.model, description: '' };
              const isBest = item.model === bestModelId;

              return (
                <tr
                  key={item.model}
                  className={`transition-colors hover:bg-slate-900/60 ${isBest ? 'bg-emerald-950/20' : ''}`}
                >
                  <td className="py-2.5 px-3 flex flex-col">
                    <span className={`font-semibold flex items-center gap-1.5 ${isBest ? 'text-emerald-400' : 'text-slate-200'}`}>
                      {isBest && <CheckCircle className="w-3.5 h-3.5 text-emerald-400" />}
                      {info.name}
                    </span>
                    <span className="text-[10px] text-slate-500 max-w-xs truncate">
                      {info.description}
                    </span>
                  </td>

                  <td className={`py-2.5 px-3 text-right font-bold ${isBest ? 'text-emerald-400' : 'text-slate-200'}`}>
                    {item.bacc.toFixed(1)}%{' '}
                    <span className="text-[11px] font-normal text-slate-400">
                      [{item.ciLow.toFixed(1)}, {item.ciHigh.toFixed(1)}]
                    </span>
                  </td>

                  <td className="py-2.5 px-3 text-right text-slate-300">
                    {item.kappa.toFixed(3)}
                  </td>

                  <td className="py-2.5 px-3 text-right text-slate-300">
                    {item.auroc.toFixed(3)}
                  </td>

                  <td className="py-2.5 px-3 text-right text-slate-300">
                    {item.ece.toFixed(3)}
                  </td>

                  <td className="py-2.5 px-3 text-right font-semibold text-cyan-400">
                    {item.itr.toFixed(1)}
                  </td>

                  <td className="py-2.5 px-3 text-right text-slate-400">
                    {item.fitTimeS.toFixed(2)}s
                  </td>

                  <td className="py-2.5 px-3 text-right text-slate-400">
                    {item.inferenceMs.toFixed(2)} ms
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <div className="mt-3 flex items-center justify-between text-[11px] font-mono text-slate-400">
        <span>Bold green = highest balanced accuracy. Confidence intervals are percentile bootstraps over subjects.</span>
        <span>Chance level = 25.0% (4 classes)</span>
      </div>
        </>
      )}
    </div>
  );
};
