import React, { useRef, useEffect, useState, useMemo } from 'react';
import { EEGTrial } from '../types/eeg';
import { STANDARD_22_CHANNELS } from '../services/montage';
import { applyCAR, createBandpassCoeffs, createNotchCoeffs, filtfilt, computeWelchPSD } from '../services/dsp';
import { Activity, Sliders, Eye, Sparkles } from 'lucide-react';

interface OscilloscopeProps {
  trial: EEGTrial | null;
  activeChannel?: string;
  onChannelSelect?: (channelName: string) => void;
  sfreq?: number;
}

export const Oscilloscope: React.FC<OscilloscopeProps> = ({
  trial,
  activeChannel = 'C3',
  onChannelSelect,
  sfreq = 250
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [filterMode, setFilterMode] = useState<'raw' | 'car' | 'bandpass' | 'full'>('bandpass');
  const [showKeyOnly, setShowKeyOnly] = useState<boolean>(true);
  const [voltageGain, setVoltageGain] = useState<number>(1.2);
  const [hoveredTimeS, setHoveredTimeS] = useState<number | null>(null);

  // Key Motor Imagery Electrodes to display by default
  const keyChannels = ['Fz', 'FC3', 'FC1', 'FCz', 'FC2', 'FC4', 'C5', 'C3', 'Cz', 'C4', 'C6', 'CPz', 'Pz', 'POz'];
  const displayChannelNames = showKeyOnly ? keyChannels : STANDARD_22_CHANNELS;

  // Process data based on selected filter mode
  const processedData = useMemo(() => {
    if (!trial) return [];
    let data = trial.data;

    if (filterMode === 'car' || filterMode === 'full') {
      data = applyCAR(data);
    }

    if (filterMode === 'bandpass' || filterMode === 'full') {
      const bp = createBandpassCoeffs(sfreq, 8, 30);
      data = data.map(ch => filtfilt(ch, bp));
    }

    return data;
  }, [trial, filterMode, sfreq]);

  // Selected channel PSD spectrum
  const selectedChannelPSD = useMemo(() => {
    if (!trial || !processedData.length) return null;
    const chIdx = STANDARD_22_CHANNELS.indexOf(activeChannel);
    if (chIdx < 0 || chIdx >= processedData.length) return null;
    return computeWelchPSD(processedData[chIdx], sfreq, 128, 64);
  }, [trial, processedData, activeChannel, sfreq]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !trial || processedData.length === 0) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const width = canvas.width;
    const height = canvas.height;
    ctx.clearRect(0, 0, width, height);

    const nSamples = trial.timeVector.length;
    const duration = trial.timeVector[nSamples - 1] || 4.0;
    const nChToRender = displayChannelNames.length;
    const rowHeight = height / nChToRender;

    const cueTime = 1.0;
    const imageryStart = 1.25;
    const imageryEnd = 3.5;

    const cueX = (cueTime / duration) * width;
    const imgStartX = (imageryStart / duration) * width;
    const imgEndX = (imageryEnd / duration) * width;

    // 1. Draw Cue & Motor Imagery Background Shading
    ctx.fillStyle = 'rgba(6, 182, 212, 0.08)';
    ctx.fillRect(imgStartX, 0, imgEndX - imgStartX, height);

    // Cue line
    ctx.strokeStyle = '#f59e0b';
    ctx.lineWidth = 1.5;
    ctx.setLineDash([4, 4]);
    ctx.beginPath();
    ctx.moveTo(cueX, 0);
    ctx.lineTo(cueX, height);
    ctx.stroke();
    ctx.setLineDash([]);

    // Cue label
    ctx.fillStyle = '#f59e0b';
    ctx.font = '10px JetBrains Mono';
    ctx.fillText('CUE [1.0s]', cueX + 4, 14);

    ctx.fillStyle = '#38bdf8';
    ctx.fillText('IMAGERY WINDOW [1.25s - 3.5s]', imgStartX + 6, 14);

    // 2. Draw channel baselines and labels
    for (let i = 0; i < nChToRender; i++) {
      const chName = displayChannelNames[i];
      const baselineY = (i + 0.5) * rowHeight;
      const isSelected = chName === activeChannel;

      // Baseline grid
      ctx.strokeStyle = isSelected ? 'rgba(56, 189, 248, 0.25)' : 'rgba(51, 65, 85, 0.4)';
      ctx.lineWidth = 0.8;
      ctx.beginPath();
      ctx.moveTo(0, baselineY);
      ctx.lineTo(width, baselineY);
      ctx.stroke();

      // Channel label
      ctx.fillStyle = isSelected ? '#38bdf8' : '#94a3b8';
      ctx.font = isSelected ? 'bold 11px JetBrains Mono' : '10px JetBrains Mono';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText(chName, 8, baselineY - 8);

      // 3. Draw EEG Waveform Trace
      const origChIdx = STANDARD_22_CHANNELS.indexOf(chName);
      if (origChIdx >= 0 && origChIdx < processedData.length) {
        const trace = processedData[origChIdx];
        ctx.beginPath();
        ctx.strokeStyle = isSelected ? '#38bdf8' : (chName === 'C3' || chName === 'C4' || chName === 'Cz') ? '#22d3ee' : '#cbd5e1';
        ctx.lineWidth = isSelected ? 1.8 : 1.1;

        for (let s = 0; s < nSamples; s++) {
          const x = (s / nSamples) * width;
          // Scale: 1 uV = voltageGain * (rowHeight / 60)
          const y = baselineY - (trace[s] * voltageGain * (rowHeight / 55.0));
          if (s === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.stroke();
      }
    }

    // 4. Voltage Scale Bar (50 uV)
    const scaleBarX = width - 45;
    const scaleBarY = height - 35;
    const scaleHeight = 50 * voltageGain * (rowHeight / 55.0);
    ctx.strokeStyle = '#e2e8f0';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(scaleBarX, scaleBarY);
    ctx.lineTo(scaleBarX, scaleBarY - scaleHeight);
    ctx.stroke();
    ctx.fillStyle = '#e2e8f0';
    ctx.font = '9px JetBrains Mono';
    ctx.fillText('50 μV', scaleBarX - 32, scaleBarY - scaleHeight / 2);

    // 5. Time scrubber marker if mouse hovered
    if (hoveredTimeS !== null) {
      const scrubX = (hoveredTimeS / duration) * width;
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.4)';
      ctx.lineWidth = 1;
      ctx.setLineDash([2, 2]);
      ctx.beginPath();
      ctx.moveTo(scrubX, 0);
      ctx.lineTo(scrubX, height);
      ctx.stroke();
      ctx.setLineDash([]);
    }
  }, [trial, processedData, displayChannelNames, activeChannel, voltageGain, hoveredTimeS]);

  const handleCanvasMouseMove = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas || !trial) return;
    const rect = canvas.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const duration = trial.timeVector[trial.timeVector.length - 1] || 4.0;
    setHoveredTimeS((x / canvas.width) * duration);
  };

  const handleCanvasClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas || !onChannelSelect) return;
    const rect = canvas.getBoundingClientRect();
    const y = e.clientY - rect.top;
    const nChToRender = displayChannelNames.length;
    const rowHeight = rect.height / nChToRender;
    const chIdx = Math.floor(y / rowHeight);
    if (chIdx >= 0 && chIdx < nChToRender) {
      onChannelSelect(displayChannelNames[chIdx]);
    }
  };

  return (
    <div className="flex flex-col bg-slate-900/90 rounded-xl border border-slate-800 p-4 shadow-xl backdrop-blur-md">
      {/* Header & Controls */}
      <div className="flex flex-wrap items-center justify-between gap-3 mb-3 border-b border-slate-800 pb-3">
        <div className="flex items-center gap-2">
          <Activity className="w-5 h-5 text-cyan-400" />
          <h3 className="text-sm font-semibold text-slate-100 font-mono tracking-wide">
            Multichannel EEG Oscilloscope ({displayChannelNames.length} Ch)
          </h3>
          {trial && (
            <span className="text-xs px-2.5 py-0.5 rounded-full bg-cyan-950 text-cyan-300 border border-cyan-800/60 font-mono">
              {trial.className.toUpperCase()} • Trial #{trial.id.split('_').pop()}
            </span>
          )}
        </div>

        {/* Filter & View Mode Toggles */}
        <div className="flex items-center gap-2 text-xs">
          <div className="flex items-center bg-slate-800/80 rounded-lg p-0.5 border border-slate-700/60">
            <button
              onClick={() => setFilterMode('raw')}
              className={`px-2.5 py-1 rounded-md transition font-mono ${filterMode === 'raw' ? 'bg-cyan-500 text-slate-950 font-bold' : 'text-slate-300 hover:text-white'}`}
            >
              Raw
            </button>
            <button
              onClick={() => setFilterMode('car')}
              className={`px-2.5 py-1 rounded-md transition font-mono ${filterMode === 'car' ? 'bg-cyan-500 text-slate-950 font-bold' : 'text-slate-300 hover:text-white'}`}
            >
              CAR
            </button>
            <button
              onClick={() => setFilterMode('bandpass')}
              className={`px-2.5 py-1 rounded-md transition font-mono ${filterMode === 'bandpass' ? 'bg-cyan-500 text-slate-950 font-bold' : 'text-slate-300 hover:text-white'}`}
            >
              8-30Hz
            </button>
            <button
              onClick={() => setFilterMode('full')}
              className={`px-2.5 py-1 rounded-md transition font-mono ${filterMode === 'full' ? 'bg-cyan-500 text-slate-950 font-bold' : 'text-slate-300 hover:text-white'}`}
            >
              CAR+BP
            </button>
          </div>

          <button
            onClick={() => setShowKeyOnly(!showKeyOnly)}
            className="flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 border border-slate-700 text-xs font-mono"
          >
            <Eye className="w-3.5 h-3.5" />
            {showKeyOnly ? 'Motor Channels (14)' : 'All Channels (22)'}
          </button>

          {/* Gain adjustment */}
          <div className="flex items-center gap-1.5 px-2 py-1 bg-slate-800/60 rounded-lg border border-slate-700/60 text-slate-300 font-mono text-xs">
            <span>Gain:</span>
            <input
              type="range"
              min="0.5"
              max="3.0"
              step="0.2"
              value={voltageGain}
              onChange={(e) => setVoltageGain(parseFloat(e.target.value))}
              className="w-16 accent-cyan-400"
            />
          </div>
        </div>
      </div>

      {/* Main Oscilloscope Canvas */}
      <div className="relative w-full overflow-hidden rounded-lg bg-slate-950/80 border border-slate-800/80">
        <canvas
          ref={canvasRef}
          width={840}
          height={420}
          onClick={handleCanvasClick}
          onMouseMove={handleCanvasMouseMove}
          onMouseLeave={() => setHoveredTimeS(null)}
          className="w-full h-[420px] cursor-crosshair block"
        />

        {hoveredTimeS !== null && (
          <div className="absolute bottom-2 right-4 text-xs font-mono text-cyan-400 bg-slate-900/90 px-2 py-1 rounded border border-slate-800">
            Time: {hoveredTimeS.toFixed(2)} s
          </div>
        )}
      </div>

      {/* Selected Channel Power Spectral Density (PSD) bar */}
      {selectedChannelPSD && (
        <div className="mt-3 p-3 bg-slate-950/70 rounded-lg border border-slate-800/80 flex flex-col gap-1.5">
          <div className="flex items-center justify-between text-xs font-mono">
            <span className="text-slate-300 font-semibold flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5 text-cyan-400" />
              Power Spectrum (Welch PSD) — Channel {activeChannel}
            </span>
            <span className="text-slate-400">Peak Mu/Beta: 8 - 30 Hz</span>
          </div>

          <div className="h-14 w-full flex items-end gap-1 pt-2">
            {Array.from({ length: 32 }).map((_, i) => {
              const freq = selectedChannelPSD.freqs[i];
              const power = selectedChannelPSD.psd[i] || 0;
              const isMu = freq >= 8 && freq <= 13;
              const isBeta = freq >= 16 && freq <= 28;
              const heightPct = Math.min(100, (power / 12) * 100);

              return (
                <div key={i} className="flex-1 flex flex-col items-center h-full justify-end group relative">
                  <div
                    style={{ height: `${Math.max(6, heightPct)}%` }}
                    className={`w-full rounded-t-sm transition-all ${
                      isMu ? 'bg-cyan-400 shadow-sm shadow-cyan-400/50' :
                      isBeta ? 'bg-blue-500' : 'bg-slate-700'
                    }`}
                  />
                  {/* Tooltip on hover */}
                  <div className="absolute -top-7 hidden group-hover:flex bg-slate-800 text-[10px] font-mono text-cyan-300 px-1.5 py-0.5 rounded shadow z-10 whitespace-nowrap">
                    {freq.toFixed(0)}Hz: {power.toFixed(1)}μV²/Hz
                  </div>
                </div>
              );
            })}
          </div>
          <div className="flex justify-between text-[10px] font-mono text-slate-500">
            <span>0 Hz</span>
            <span className="text-cyan-400 font-bold">10 Hz (Mu)</span>
            <span className="text-blue-400 font-bold">20 Hz (Beta)</span>
            <span>40 Hz (Gamma)</span>
          </div>
        </div>
      )}
    </div>
  );
};
