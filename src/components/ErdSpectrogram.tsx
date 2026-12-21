import React, { useMemo, useState } from 'react';
import { EEGTrial } from '../types/eeg';
import { STANDARD_22_CHANNELS } from '../services/montage';
import { computeERDTimeFrequency } from '../services/dsp';
import { BarChart3, Info } from 'lucide-react';

interface ErdSpectrogramProps {
  trial: EEGTrial | null;
  sfreq?: number;
}

export const ErdSpectrogram: React.FC<ErdSpectrogramProps> = ({
  trial,
  sfreq = 250
}) => {
  const [selectedChannel, setSelectedChannel] = useState<string>('C3');

  const comparisonChannels = ['C3', 'Cz', 'C4', 'FCz', 'POz'];

  const erdData = useMemo(() => {
    if (!trial) return null;
    const chIdx = STANDARD_22_CHANNELS.indexOf(selectedChannel);
    if (chIdx < 0) return null;

    return computeERDTimeFrequency(
      trial.data[chIdx],
      sfreq,
      trial.timeVector,
      [
        { name: 'Beta (18-28 Hz)', low: 18, high: 28 },
        { name: 'Mu (9-13 Hz)', low: 9, high: 13 },
        { name: 'Theta (4-8 Hz)', low: 4, high: 8 },
      ]
    );
  }, [trial, selectedChannel, sfreq]);

  return (
    <div className="flex flex-col bg-slate-900/90 rounded-xl border border-slate-800 p-4 shadow-xl backdrop-blur-md">
      <div className="flex items-center justify-between mb-3 border-b border-slate-800 pb-2.5">
        <div className="flex items-center gap-2">
          <BarChart3 className="w-5 h-5 text-cyan-400" />
          <h3 className="text-sm font-semibold text-slate-100 font-mono tracking-wide">
            ERD/ERS Time-Frequency Map (% Power Change)
          </h3>
        </div>

        {/* Channel comparison buttons */}
        <div className="flex items-center gap-1.5 bg-slate-950 p-1 rounded-lg border border-slate-800">
          <span className="text-[11px] font-mono text-slate-400 px-1.5">Electrode:</span>
          {comparisonChannels.map(ch => (
            <button
              key={ch}
              onClick={() => setSelectedChannel(ch)}
              className={`px-2 py-0.5 rounded text-xs font-mono transition ${
                selectedChannel === ch
                  ? 'bg-cyan-500 text-slate-950 font-bold'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              {ch}
            </button>
          ))}
        </div>
      </div>

      <div className="text-xs text-slate-400 mb-2 flex items-center gap-1.5 font-mono">
        <Info className="w-4 h-4 text-cyan-400 shrink-0" />
        <span>
          <strong className="text-blue-400">Blue (-ERD)</strong> = Desynchronization during mental imagery •{' '}
          <strong className="text-red-400">Red (+ERS)</strong> = Beta rebound upon task completion.
        </span>
      </div>

      {erdData && (
        <div className="flex flex-col gap-2 mt-1">
          {erdData.bandNames.map((bandName, bIdx) => {
            const values = erdData.erdValues[bIdx];

            const minVal = values.length > 0 ? Math.min(...values) : -50;
            const maxVal = values.length > 0 ? Math.max(...values) : 50;

            return (
              <div key={bandName} className="flex flex-col gap-1">
                <div className="flex items-center justify-between text-xs font-mono text-slate-300">
                  <span className="font-semibold">{bandName}</span>
                  <span className="text-[11px] text-slate-400">
                    Min ERD: {minVal.toFixed(0)}% • Max ERS: +{maxVal.toFixed(0)}%
                  </span>
                </div>

                {/* Heatmap ribbon */}
                <div className="h-8 w-full flex rounded-md overflow-hidden border border-slate-800 bg-slate-950 relative">
                  {/* Cue Marker line */}
                  <div className="absolute top-0 bottom-0 left-[25%] w-0.5 bg-amber-400 z-10 shadow-sm" />
                  <div className="absolute top-0 bottom-0 left-[31%] right-[12%] bg-cyan-400/5 pointer-events-none" />

                  {values.map((v, i) => {
                    // Normalize -70% to +70%
                    const clamped = Math.max(-70, Math.min(70, v));
                    const isNeg = clamped < 0;
                    const intensity = Math.abs(clamped) / 70;

                    let bg = '#1e293b'; // neutral slate
                    if (isNeg) {
                      // Blue desynchronization
                      bg = `rgba(6, 182, 212, ${0.15 + intensity * 0.85})`;
                    } else {
                      // Red synchronization
                      bg = `rgba(239, 68, 68, ${0.15 + intensity * 0.85})`;
                    }

                    return (
                      <div
                        key={i}
                        style={{ backgroundColor: bg }}
                        className="flex-1 h-full group relative transition-colors"
                      >
                        <div className="absolute -top-7 hidden group-hover:flex bg-slate-900 border border-slate-700 text-cyan-300 text-[10px] font-mono px-1.5 py-0.5 rounded shadow z-20 whitespace-nowrap">
                          {erdData.timePoints[i].toFixed(2)}s: {v > 0 ? `+${v.toFixed(0)}%` : `${v.toFixed(0)}%`}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })}

          {/* Time axis */}
          <div className="flex justify-between text-[10px] font-mono text-slate-400 mt-1 px-1">
            <span>0.0s (Baseline)</span>
            <span className="text-amber-400 font-bold">1.0s (Cue)</span>
            <span className="text-cyan-400 font-bold">2.5s (Motor Imagery Peak)</span>
            <span className="text-red-400 font-bold">3.5s (Rebound)</span>
            <span>4.0s</span>
          </div>
        </div>
      )}
    </div>
  );
};
