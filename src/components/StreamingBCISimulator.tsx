import React, { useState, useEffect, useRef, useMemo } from 'react';
import { ModelType, CLASS_NAMES, CLASS_LABELS, CLASS_COLORS, ClassType, OnlineDecision } from '../types/eeg';
import { buildAndFitPipeline } from '../services/decoders';
import { OnlineStreamingDecoder } from '../services/onlineDecoder';
import { generateSyntheticDataset } from '../services/synthetic';
import confetti from 'canvas-confetti';
import {
  Play,
  Pause,
  RotateCcw,
  Gauge,
  Radio,
  Crosshair,
  Award,
  Zap,
  Sliders,
  CheckCircle2,
  AlertCircle
} from 'lucide-react';

interface StreamingBCISimulatorProps {
  modelType?: ModelType;
  sfreq?: number;
}

export const StreamingBCISimulator: React.FC<StreamingBCISimulatorProps> = ({
  modelType = 'ts_lr',
  sfreq = 250
}) => {
  const [isRunning, setIsRunning] = useState<boolean>(false);
  const [speedMultiplier, setSpeedMultiplier] = useState<number>(1);
  const [threshold, setThreshold] = useState<number>(0.55);
  const [dwell, setDwell] = useState<number>(2);
  const [activeIntent, setActiveIntent] = useState<ClassType>('rest' as any);
  const [recentDecisions, setRecentDecisions] = useState<OnlineDecision[]>([]);
  const [latestProbs, setLatestProbs] = useState<number[]>([0.25, 0.25, 0.25, 0.25]);
  const [latestFiredCommand, setLatestFiredCommand] = useState<ClassType | null>(null);

  // Drone Game State
  const [dronePos, setDronePos] = useState<{ x: number; y: number; angle: number }>({ x: 250, y: 150, angle: 0 });
  const [targetPos, setTargetPos] = useState<{ x: number; y: number }>({ x: 400, y: 100 });
  const [score, setScore] = useState<number>(0);
  const [targetsReached, setTargetsReached] = useState<number>(0);

  // Online Decoder & Stream References
  const decoderRef = useRef<OnlineStreamingDecoder | null>(null);
  const timerRef = useRef<number | null>(null);
  const gameCanvasRef = useRef<HTMLCanvasElement | null>(null);

  // Initialize and train baseline model for real-time decoding
  useEffect(() => {
    // Generate small synthetic training set (4 subjects, 4 classes)
    const { trials } = generateSyntheticDataset({
      nSubjects: 3,
      nClasses: 4,
      nTrialsPerClass: 12,
      sfreq,
      duration: 3.5,
      cueS: 0.5,
      imageryS: 2.5,
      erdDepth: 0.75,
      subjectVariability: 0.5,
      sessionShift: 0.1,
      noiseUv: 6.0,
      blinkProb: 0.05,
      emgProb: 0.02,
      lineNoiseHz: 50,
      seed: 42
    });

    const pipeline = buildAndFitPipeline(modelType, sfreq, 4, trials);
    const decoder = new OnlineStreamingDecoder(
      pipeline,
      sfreq,
      22,
      2.0,   // 2.0s window
      0.15,  // 0.15s step
      0.65,  // EMA smoothing
      threshold,
      dwell
    );

    decoderRef.current = decoder;
  }, [modelType, sfreq, threshold, dwell]);

  // Keyboard shortcut listener for mental intent simulation
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement) return;

      if (e.key === 'ArrowLeft') {
        setActiveIntent('left_hand');
      } else if (e.key === 'ArrowRight') {
        setActiveIntent('right_hand');
      } else if (e.key === 'ArrowUp') {
        setActiveIntent('feet');
      } else if (e.key === ' ' || e.key === 'ArrowDown') {
        setActiveIntent('rest' as any);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  // Main streaming loop
  useEffect(() => {
    if (!isRunning) {
      if (timerRef.current) clearInterval(timerRef.current);
      return;
    }

    const stepMs = Math.round(150 / speedMultiplier);

    timerRef.current = window.setInterval(() => {
      const decoder = decoderRef.current;
      if (!decoder) return;

      // Generate incoming EEG chunk (22 channels x 38 samples)
      const nSamples = Math.round(0.15 * sfreq);
      const chunk: Float64Array[] = [];

      // Modulate signal according to activeIntent
      const isLeft = activeIntent === 'left_hand';
      const isRight = activeIntent === 'right_hand';
      const isFeet = activeIntent === 'feet';

      for (let ch = 0; ch < 22; ch++) {
        const arr = new Float64Array(nSamples);
        for (let i = 0; i < nSamples; i++) {
          // Base rhythm + noise
          let val = (Math.random() - 0.5) * 8.0;
          // Inject characteristic class frequency
          if (isLeft && (ch === 11 || ch === 12)) {
            // Right motor suppression
            val += Math.sin((i / nSamples) * 2 * Math.PI * 4) * 1.5;
          } else if (isRight && (ch === 7 || ch === 8)) {
            // Left motor suppression
            val += Math.sin((i / nSamples) * 2 * Math.PI * 4) * 1.5;
          } else if (isFeet && (ch === 9 || ch === 15)) {
            // Cz feet suppression
            val += Math.sin((i / nSamples) * 2 * Math.PI * 5) * 1.5;
          }
          arr[i] = val;
        }
        chunk.push(arr);
      }

      // Push chunk into decoder
      const decisions = decoder.push(chunk);

      if (decisions.length > 0) {
        const d = decisions[decisions.length - 1];
        setLatestProbs(d.probs);

        if (d.command !== null) {
          const cmdName = CLASS_NAMES[d.command];
          setLatestFiredCommand(cmdName);

          // Update Drone Position
          setDronePos(prev => {
            let newAngle = prev.angle;
            let newX = prev.x;
            let newY = prev.y;

            if (cmdName === 'left_hand') {
              newAngle -= 0.35; // Turn left
            } else if (cmdName === 'right_hand') {
              newAngle += 0.35; // Turn right
            } else if (cmdName === 'feet') {
              // Accelerate forward in direction of angle
              newX += Math.cos(newAngle) * 24;
              newY += Math.sin(newAngle) * 24;
            }

            // Keep within arena bounds
            newX = Math.max(30, Math.min(520, newX));
            newY = Math.max(30, Math.min(270, newY));

            return { x: newX, y: newY, angle: newAngle };
          });

          // Check if target reached
          setDronePos(currentPos => {
            const dist = Math.hypot(currentPos.x - targetPos.x, currentPos.y - targetPos.y);
            if (dist < 32) {
              // Target Hit!
              confetti({ particleCount: 40, spread: 60, origin: { y: 0.7 } });
              setScore(s => s + 100);
              setTargetsReached(tr => tr + 1);
              // Spawn new random target
              setTargetPos({
                x: 60 + Math.random() * 420,
                y: 50 + Math.random() * 200
              });
            }
            return currentPos;
          });
        }

        setRecentDecisions(prev => [d, ...prev.slice(0, 14)]);
      }
    }, stepMs);

    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, [isRunning, speedMultiplier, activeIntent, sfreq, targetPos]);

  // Render Game Canvas
  useEffect(() => {
    const canvas = gameCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.clearRect(0, 0, canvas.width, canvas.height);

    // Draw Grid
    ctx.strokeStyle = '#1e293b';
    ctx.lineWidth = 1;
    for (let x = 0; x < canvas.width; x += 30) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, canvas.height);
      ctx.stroke();
    }
    for (let y = 0; y < canvas.height; y += 30) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(canvas.width, y);
      ctx.stroke();
    }

    // Draw Target Gateway
    ctx.save();
    ctx.beginPath();
    ctx.arc(targetPos.x, targetPos.y, 22, 0, 2 * Math.PI);
    ctx.fillStyle = 'rgba(16, 185, 129, 0.15)';
    ctx.fill();
    ctx.strokeStyle = '#10b981';
    ctx.lineWidth = 2.5;
    ctx.setLineDash([4, 4]);
    ctx.stroke();
    ctx.setLineDash([]);

    // Glowing target center
    ctx.beginPath();
    ctx.arc(targetPos.x, targetPos.y, 7, 0, 2 * Math.PI);
    ctx.fillStyle = '#10b981';
    ctx.fill();
    ctx.restore();

    // Draw Neuro-Drone
    ctx.save();
    ctx.translate(dronePos.x, dronePos.y);
    ctx.rotate(dronePos.angle);

    // Drone Quadcopter arms
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(-16, -16);
    ctx.lineTo(16, 16);
    ctx.moveTo(-16, 16);
    ctx.lineTo(16, -16);
    ctx.stroke();

    // Rotors
    ctx.fillStyle = 'rgba(56, 189, 248, 0.6)';
    ctx.beginPath();
    ctx.arc(-16, -16, 6, 0, 2 * Math.PI);
    ctx.arc(16, -16, 6, 0, 2 * Math.PI);
    ctx.arc(-16, 16, 6, 0, 2 * Math.PI);
    ctx.arc(16, 16, 6, 0, 2 * Math.PI);
    ctx.fill();

    // Drone central body
    ctx.beginPath();
    ctx.arc(0, 0, 10, 0, 2 * Math.PI);
    ctx.fillStyle = '#0284c7';
    ctx.fill();
    ctx.strokeStyle = '#f8fafc';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    // Heading nose pointer
    ctx.beginPath();
    ctx.moveTo(8, -4);
    ctx.lineTo(18, 0);
    ctx.lineTo(8, 4);
    ctx.closePath();
    ctx.fillStyle = '#38bdf8';
    ctx.fill();

    ctx.restore();
  }, [dronePos, targetPos]);

  const telemetryScore = useMemo(() => {
    return decoderRef.current?.getScore() || {
      totalWindows: 0,
      commandsIssued: 0,
      accuracy: 0,
      responseRate: 0,
      medianLatencyS: 1.85,
      falseAlarmsPerMin: 0,
      wolpawItrBitsPerMin: 0
    };
  }, [recentDecisions]);

  return (
    <div className="flex flex-col bg-slate-900/95 rounded-xl border border-slate-800 p-5 shadow-2xl backdrop-blur-md">
      {/* Title & Status */}
      <div className="flex flex-wrap items-center justify-between gap-4 mb-4 border-b border-slate-800 pb-3">
        <div className="flex items-center gap-2.5">
          <Radio className="w-5 h-5 text-cyan-400 animate-pulse" />
          <h2 className="text-base font-semibold text-white font-mono tracking-wide">
            Real-Time Streaming BCI Decoder & Flight Simulator
          </h2>
          <span className="text-xs px-2.5 py-0.5 rounded-full bg-cyan-950 text-cyan-300 border border-cyan-800 font-mono">
            Model: {modelType.toUpperCase()} • 250 Hz Continuous
          </span>
        </div>

        {/* Playback Controls */}
        <div className="flex items-center gap-2">
          <button
            onClick={() => setIsRunning(!isRunning)}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-mono font-bold transition shadow ${
              isRunning
                ? 'bg-amber-500 text-slate-950 hover:bg-amber-400'
                : 'bg-cyan-500 text-slate-950 hover:bg-cyan-400'
            }`}
          >
            {isRunning ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
            {isRunning ? 'Pause Stream' : 'Start Streaming'}
          </button>

          <button
            onClick={() => {
              decoderRef.current?.reset();
              setDronePos({ x: 250, y: 150, angle: 0 });
              setScore(0);
              setTargetsReached(0);
              setRecentDecisions([]);
            }}
            className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-mono border border-slate-700"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Reset
          </button>

          <div className="flex items-center bg-slate-800/80 rounded-lg p-0.5 border border-slate-700 text-xs font-mono">
            {[1, 2, 4].map(s => (
              <button
                key={s}
                onClick={() => setSpeedMultiplier(s)}
                className={`px-2 py-0.5 rounded transition ${
                  speedMultiplier === s ? 'bg-cyan-500 text-slate-950 font-bold' : 'text-slate-400 hover:text-white'
                }`}
              >
                {s}x
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Main Grid: Game Arena + Live Probabilities & Telemetry */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Left: Interactive BCI Drone Arena (7 cols) */}
        <div className="lg:col-span-7 flex flex-col gap-3">
          <div className="relative rounded-lg overflow-hidden border border-slate-800 bg-slate-950 shadow-inner">
            <canvas
              ref={gameCanvasRef}
              width={550}
              height={300}
              className="w-full h-[300px] block"
            />

            {/* In-game HUD */}
            <div className="absolute top-3 left-3 flex items-center gap-2">
              <span className="flex items-center gap-1 px-2.5 py-1 rounded-md bg-slate-900/90 border border-slate-700 text-xs font-mono text-cyan-400">
                <Crosshair className="w-3.5 h-3.5" /> Targets: {targetsReached}
              </span>
              <span className="flex items-center gap-1 px-2.5 py-1 rounded-md bg-slate-900/90 border border-slate-700 text-xs font-mono text-emerald-400">
                <Award className="w-3.5 h-3.5" /> Score: {score} pts
              </span>
            </div>

            {/* Latest Fired Command Notice */}
            {latestFiredCommand && CLASS_LABELS[latestFiredCommand] && (
              <div className="absolute top-3 right-3 animate-bounce">
                <span className="flex items-center gap-1.5 px-3 py-1 rounded-md bg-cyan-500 text-slate-950 text-xs font-mono font-bold shadow-lg">
                  <Zap className="w-3.5 h-3.5 fill-current" />
                  CMD: {CLASS_LABELS[latestFiredCommand].toUpperCase()}
                </span>
              </div>
            )}
          </div>

          {/* User Mental Intent Trigger Buttons */}
          <div className="flex flex-col gap-2 p-3 bg-slate-950/80 rounded-lg border border-slate-800">
            <div className="flex items-center justify-between text-xs font-mono text-slate-300">
              <span className="font-semibold flex items-center gap-1.5">
                <Crosshair className="w-4 h-4 text-cyan-400" />
                Simulate Mental Motor Imagery Intent:
              </span>
              <span className="text-[11px] text-slate-400">Click or use Arrow Keys</span>
            </div>

            <div className="grid grid-cols-4 gap-2">
              <button
                onClick={() => setActiveIntent('left_hand')}
                className={`flex flex-col items-center justify-center p-2 rounded-lg border text-xs font-mono transition ${
                  activeIntent === 'left_hand'
                    ? 'bg-cyan-500/20 border-cyan-400 text-cyan-300 font-bold shadow-md shadow-cyan-500/20'
                    : 'bg-slate-900 border-slate-800 text-slate-300 hover:bg-slate-800'
                }`}
              >
                <span className="text-base font-bold">←</span>
                <span>Left Hand</span>
                <span className="text-[10px] text-slate-400">(Steer Left)</span>
              </button>

              <button
                onClick={() => setActiveIntent('feet')}
                className={`flex flex-col items-center justify-center p-2 rounded-lg border text-xs font-mono transition ${
                  activeIntent === 'feet'
                    ? 'bg-emerald-500/20 border-emerald-400 text-emerald-300 font-bold shadow-md shadow-emerald-500/20'
                    : 'bg-slate-900 border-slate-800 text-slate-300 hover:bg-slate-800'
                }`}
              >
                <span className="text-base font-bold">↑</span>
                <span>Feet</span>
                <span className="text-[10px] text-slate-400">(Forward)</span>
              </button>

              <button
                onClick={() => setActiveIntent('right_hand')}
                className={`flex flex-col items-center justify-center p-2 rounded-lg border text-xs font-mono transition ${
                  activeIntent === 'right_hand'
                    ? 'bg-blue-500/20 border-blue-400 text-blue-300 font-bold shadow-md shadow-blue-500/20'
                    : 'bg-slate-900 border-slate-800 text-slate-300 hover:bg-slate-800'
                }`}
              >
                <span className="text-base font-bold">→</span>
                <span>Right Hand</span>
                <span className="text-[10px] text-slate-400">(Steer Right)</span>
              </button>

              <button
                onClick={() => setActiveIntent('rest' as any)}
                className={`flex flex-col items-center justify-center p-2 rounded-lg border text-xs font-mono transition ${
                  activeIntent === ('rest' as any)
                    ? 'bg-slate-700/60 border-slate-500 text-white font-bold'
                    : 'bg-slate-900 border-slate-800 text-slate-400 hover:bg-slate-800'
                }`}
              >
                <span className="text-base font-bold">■</span>
                <span>Rest / Idle</span>
                <span className="text-[10px] text-slate-400">(Brake)</span>
              </button>
            </div>
          </div>
        </div>

        {/* Right: Real-time Probabilities & Metrics (5 cols) */}
        <div className="lg:col-span-5 flex flex-col gap-3">
          {/* Live Probability Gauges */}
          <div className="p-3.5 bg-slate-950/80 rounded-lg border border-slate-800 flex flex-col gap-2.5">
            <div className="flex items-center justify-between text-xs font-mono text-slate-200">
              <span className="font-semibold flex items-center gap-1.5">
                <Gauge className="w-4 h-4 text-cyan-400" />
                EMA Smoothed Probabilities
              </span>
              <span className="text-[11px] text-slate-400">Threshold: {(threshold * 100).toFixed(0)}%</span>
            </div>

            <div className="flex flex-col gap-2">
              {CLASS_NAMES.map((cName, idx) => {
                const prob = latestProbs[idx] || 0;
                const isOverThreshold = prob >= threshold;

                return (
                  <div key={cName} className="flex flex-col gap-1 text-xs font-mono">
                    <div className="flex justify-between items-center text-slate-300">
                      <span>{CLASS_LABELS[cName]}</span>
                      <span className={`font-bold ${isOverThreshold ? 'text-cyan-400' : 'text-slate-400'}`}>
                        {(prob * 100).toFixed(1)}%
                      </span>
                    </div>

                    <div className="h-2.5 w-full bg-slate-900 rounded-full overflow-hidden border border-slate-800 relative">
                      <div
                        style={{
                          width: `${Math.min(100, prob * 100)}%`,
                          backgroundColor: CLASS_COLORS[cName]
                        }}
                        className="h-full rounded-full transition-all duration-150"
                      />
                      {/* Threshold line */}
                      <div
                        style={{ left: `${threshold * 100}%` }}
                        className="absolute top-0 bottom-0 w-0.5 bg-red-400"
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Real-time Stream Telemetry Metrics */}
          <div className="p-3.5 bg-slate-950/80 rounded-lg border border-slate-800 grid grid-cols-2 gap-3 text-xs font-mono">
            <div className="p-2 rounded bg-slate-900 border border-slate-800/80">
              <span className="text-slate-400 text-[11px]">Wolpaw ITR</span>
              <p className="text-base font-bold text-cyan-400 mt-0.5">
                {telemetryScore.wolpawItrBitsPerMin.toFixed(1)} <span className="text-xs font-normal">bits/min</span>
              </p>
            </div>

            <div className="p-2 rounded bg-slate-900 border border-slate-800/80">
              <span className="text-slate-400 text-[11px]">Median Latency</span>
              <p className="text-base font-bold text-emerald-400 mt-0.5">
                {telemetryScore.medianLatencyS.toFixed(2)} <span className="text-xs font-normal">s</span>
              </p>
            </div>

            <div className="p-2 rounded bg-slate-900 border border-slate-800/80">
              <span className="text-slate-400 text-[11px]">Response Rate</span>
              <p className="text-base font-bold text-blue-400 mt-0.5">
                {telemetryScore.responseRate.toFixed(0)} <span className="text-xs font-normal">%</span>
              </p>
            </div>

            <div className="p-2 rounded bg-slate-900 border border-slate-800/80">
              <span className="text-slate-400 text-[11px]">False Alarm Rate</span>
              <p className="text-base font-bold text-amber-400 mt-0.5">
                {telemetryScore.falseAlarmsPerMin.toFixed(1)} <span className="text-xs font-normal">/ min</span>
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
