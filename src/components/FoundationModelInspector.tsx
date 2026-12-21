import React, { useState } from 'react';
import { Network, Sparkles, Brain, Cpu, Layers, Sliders, Box, ArrowRight } from 'lucide-react';

export const FoundationModelInspector: React.FC = () => {
  const [activeTab, setActiveTab] = useState<'architecture' | 'attention' | 'lora'>('architecture');
  const [selectedHead, setSelectedHead] = useState<number>(1);
  const [loraRank, setLoraRank] = useState<number>(8);

  const keyElectrodes = ['Fz', 'C3', 'Cz', 'C4', 'Pz', 'POz', 'O1', 'O2'];

  return (
    <div className="flex flex-col bg-slate-900/95 rounded-xl border border-slate-800 p-5 shadow-2xl backdrop-blur-md">
      <div className="flex flex-wrap items-center justify-between gap-4 mb-4 border-b border-slate-800 pb-3">
        <div className="flex items-center gap-2.5">
          <Brain className="w-5 h-5 text-cyan-400" />
          <h2 className="text-base font-semibold text-white font-mono tracking-wide">
            NeuroLens-FM: Layout-Agnostic Foundation Transformer
          </h2>
          <span className="text-xs px-2.5 py-0.5 rounded-full bg-cyan-950 text-cyan-300 border border-cyan-800 font-mono">
            Fourier 2D Scalp Encodings • Factorized Spatial-Temporal
          </span>
        </div>

        <div className="flex items-center bg-slate-950 p-1 rounded-lg border border-slate-800 text-xs font-mono">
          <button
            onClick={() => setActiveTab('architecture')}
            className={`px-3 py-1 rounded transition ${
              activeTab === 'architecture' ? 'bg-cyan-500 text-slate-950 font-bold' : 'text-slate-400 hover:text-white'
            }`}
          >
            Architecture Flow
          </button>
          <button
            onClick={() => setActiveTab('attention')}
            className={`px-3 py-1 rounded transition ${
              activeTab === 'attention' ? 'bg-cyan-500 text-slate-950 font-bold' : 'text-slate-400 hover:text-white'
            }`}
          >
            Spatial Attention Map
          </button>
          <button
            onClick={() => setActiveTab('lora')}
            className={`px-3 py-1 rounded transition ${
              activeTab === 'lora' ? 'bg-cyan-500 text-slate-950 font-bold' : 'text-slate-400 hover:text-white'
            }`}
          >
            LoRA Fine-Tuning
          </button>
        </div>
      </div>

      {activeTab === 'architecture' && (
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4 text-xs font-mono">
          <div className="p-3.5 rounded-lg bg-slate-950 border border-slate-800 flex flex-col gap-2">
            <div className="flex items-center gap-1.5 text-cyan-400 font-semibold border-b border-slate-800 pb-1">
              <Box className="w-4 h-4" />
              <span>1. Scalp Coordinate Tokens</span>
            </div>
            <p className="text-slate-300 leading-relaxed text-[11px]">
              Electrodes are mapped via 2D continuous Fourier positional encodings:
            </p>
            <div className="bg-slate-900 p-2 rounded text-cyan-300 text-[10px]">
              γ(x, y) = [sin(2π 2^k x), cos(2π 2^k y)]
            </div>
            <p className="text-slate-400 text-[10px]">
              Enables seamless zero-shot transfer across any headset layout (19, 22, 32, 64-channel).
            </p>
          </div>

          <div className="p-3.5 rounded-lg bg-slate-950 border border-slate-800 flex flex-col gap-2">
            <div className="flex items-center gap-1.5 text-cyan-400 font-semibold border-b border-slate-800 pb-1">
              <Layers className="w-4 h-4" />
              <span>2. Temporal Patch Projection</span>
            </div>
            <p className="text-slate-300 leading-relaxed text-[11px]">
              Continuous EEG time-series sliced into non-overlapping temporal patches:
            </p>
            <div className="bg-slate-900 p-2 rounded text-cyan-300 text-[10px]">
              Patch Length = 16 samples (64 ms @ 250Hz)
            </div>
            <p className="text-slate-400 text-[10px]">
              Linear projection maps each patch into d_model = 128 embedding space.
            </p>
          </div>

          <div className="p-3.5 rounded-lg bg-slate-950 border border-slate-800 flex flex-col gap-2">
            <div className="flex items-center gap-1.5 text-cyan-400 font-semibold border-b border-slate-800 pb-1">
              <Sparkles className="w-4 h-4" />
              <span>3. Factorized Attention</span>
            </div>
            <p className="text-slate-300 leading-relaxed text-[11px]">
              Alternating Channel and Time Multi-Head Self-Attention layers:
            </p>
            <div className="bg-slate-900 p-2 rounded text-cyan-300 text-[10px]">
              Spatial Attn: O(C² · T)
              Temporal Attn: O(C · T²)
            </div>
            <p className="text-slate-400 text-[10px]">
              Reduces computational complexity compared to full joint attention O((C·T)²).
            </p>
          </div>

          <div className="p-3.5 rounded-lg bg-slate-950 border border-slate-800 flex flex-col gap-2">
            <div className="flex items-center gap-1.5 text-cyan-400 font-semibold border-b border-slate-800 pb-1">
              <Cpu className="w-4 h-4" />
              <span>4. Downstream Classifier</span>
            </div>
            <p className="text-slate-300 leading-relaxed text-[11px]">
              Mean-pooled spatial-temporal representations fed into calibrated projection head:
            </p>
            <div className="bg-slate-900 p-2 rounded text-emerald-400 text-[10px]">
              Logits: [L_hand, R_hand, Feet, Tongue]
            </div>
            <p className="text-slate-400 text-[10px]">
              Yields balanced accuracy of 57.2% with lower calibration error (ECE = 0.138).
            </p>
          </div>
        </div>
      )}

      {activeTab === 'attention' && (
        <div className="flex flex-col gap-3">
          <div className="flex items-center justify-between text-xs font-mono">
            <span className="text-slate-300">
              Spatial Self-Attention Matrix between Sensorimotor Electrodes (Head {selectedHead} / 4)
            </span>
            <div className="flex gap-1.5">
              {[1, 2, 3, 4].map(h => (
                <button
                  key={h}
                  onClick={() => setSelectedHead(h)}
                  className={`px-2 py-0.5 rounded text-xs font-mono transition ${
                    selectedHead === h ? 'bg-cyan-500 text-slate-950 font-bold' : 'bg-slate-800 text-slate-400'
                  }`}
                >
                  Head {h}
                </button>
              ))}
            </div>
          </div>

          <div className="overflow-x-auto p-4 bg-slate-950 rounded-lg border border-slate-800 flex justify-center">
            <div className="grid grid-cols-9 gap-1 text-xs font-mono">
              <div />
              {keyElectrodes.map(col => (
                <div key={col} className="text-center font-bold text-cyan-400 text-[11px] p-1">
                  {col}
                </div>
              ))}

              {keyElectrodes.map((row, rIdx) => (
                <React.Fragment key={row}>
                  <div className="font-bold text-cyan-400 text-[11px] flex items-center justify-end pr-2">
                    {row}
                  </div>
                  {keyElectrodes.map((col, cIdx) => {
                    // Attention simulation highlighting contralateral motor coupling (C3 <-> C4)
                    let weight = 0.08;
                    if (row === col) weight = 0.35;
                    else if ((row === 'C3' && col === 'C4') || (row === 'C4' && col === 'C3')) weight = 0.65;
                    else if ((row === 'Cz' && col.startsWith('C')) || (col === 'Cz' && row.startsWith('C'))) weight = 0.45;
                    else if (selectedHead === 2) weight = (rIdx + cIdx) % 3 === 0 ? 0.5 : 0.1;

                    return (
                      <div
                        key={col}
                        style={{
                          backgroundColor: `rgba(6, 182, 212, ${weight})`,
                        }}
                        className="w-10 h-10 rounded flex items-center justify-center text-[10px] text-white border border-slate-800/60 font-semibold"
                      >
                        {weight.toFixed(2)}
                      </div>
                    );
                  })}
                </React.Fragment>
              ))}
            </div>
          </div>
        </div>
      )}

      {activeTab === 'lora' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs font-mono">
          <div className="p-4 rounded-lg bg-slate-950 border border-slate-800 flex flex-col gap-3">
            <span className="text-cyan-400 font-semibold border-b border-slate-800 pb-1">
              Low-Rank Adaptation (LoRA) Parameters
            </span>
            <div className="flex flex-col gap-1">
              <div className="flex justify-between text-slate-300">
                <span>Adapter Rank (r):</span>
                <span className="font-bold text-cyan-400">{loraRank}</span>
              </div>
              <input
                type="range"
                min="2"
                max="16"
                step="2"
                value={loraRank}
                onChange={e => setLoraRank(parseInt(e.target.value))}
                className="accent-cyan-400"
              />
            </div>
            <div className="text-[11px] text-slate-300 space-y-1 mt-1">
              <p>• Frozen Foundation Weights: <strong>1.4M parameters</strong></p>
              <p>• Trainable LoRA Adapter: <strong>{(loraRank * 128 * 4 * 2 / 1000).toFixed(1)}k parameters ({((loraRank * 128 * 4 * 2) / 14000).toFixed(2)}%)</strong></p>
              <p>• Subject Calibration Time: <strong>&lt; 3.2 seconds on CPU</strong></p>
            </div>
          </div>

          <div className="p-4 rounded-lg bg-slate-950 border border-slate-800 flex flex-col justify-center gap-2">
            <span className="text-emerald-400 font-semibold">Subject Adaptation Advantage</span>
            <p className="text-slate-300 text-[11px] leading-relaxed">
              LoRA allows NeuroLens-FM to rapidly tune its attention heads to an individual's unique skull conduction geometry and rhythm frequencies in only 8-12 calibration trials, eliminating BCI illiteracy!
            </p>
          </div>
        </div>
      )}
    </div>
  );
};
