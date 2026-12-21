import React, { useRef, useEffect, useState } from 'react';
import { Electrode } from '../types/eeg';
import { getStandardMontage } from '../services/montage';

interface ScalpTopomapProps {
  channelValues?: Record<string, number>; // channel name -> scalar value
  title?: string;
  colorMap?: 'coolwarm' | 'viridis' | 'spectral';
  unit?: string;
  size?: number;
  highlightChannels?: string[];
  onSelectChannel?: (channelName: string) => void;
}

export const ScalpTopomap: React.FC<ScalpTopomapProps> = ({
  channelValues = {},
  title = 'Scalp Topography (22-Ch)',
  colorMap = 'coolwarm',
  unit = 'μV',
  size = 320,
  highlightChannels = ['C3', 'Cz', 'C4'],
  onSelectChannel
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [hoveredChannel, setHoveredChannel] = useState<string | null>(null);
  const montage = getStandardMontage();

  // Color mapping helper
  const getColor = (val: number, min: number, max: number): [number, number, number] => {
    const norm = Math.max(0, Math.min(1, (val - min) / (max - min || 1)));
    if (colorMap === 'coolwarm') {
      // Blue -> Slate -> Red
      if (norm < 0.5) {
        const t = norm * 2;
        return [
          Math.round(20 + 40 * t),
          Math.round(140 + 60 * t),
          Math.round(240 - 40 * t)
        ];
      } else {
        const t = (norm - 0.5) * 2;
        return [
          Math.round(60 + 195 * t),
          Math.round(180 - 120 * t),
          Math.round(200 - 160 * t)
        ];
      }
    } else {
      // Emerald / Cyan / Amber
      const r = Math.round(16 + 230 * norm);
      const g = Math.round(185 - 50 * norm);
      const b = Math.round(129 + 80 * (1 - norm));
      return [r, g, b];
    }
  };

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const width = size;
    const height = size;
    canvas.width = width;
    canvas.height = height;

    const centerX = width / 2;
    const centerY = height / 2;
    const radius = width * 0.40;

    // Clear background
    ctx.clearRect(0, 0, width, height);

    // Compute min / max values
    const vals = Object.values(channelValues);
    const minVal = vals.length > 0 ? Math.min(...vals) : -20;
    const maxVal = vals.length > 0 ? Math.max(...vals) : 20;

    // Interpolation grid
    const imgData = ctx.createImageData(width, height);
    const pixels = imgData.data;

    // Precompute electrode screen coordinates and known values
    const electrodes = montage.map(el => {
      const scrX = centerX + el.x * radius * 0.88;
      const scrY = centerY - el.y * radius * 0.88; // nose is +y, canvas is downwards
      const v = channelValues[el.name] !== undefined ? channelValues[el.name] : 0;
      return { ...el, scrX, scrY, val: v };
    });

    // IDW (Inverse Distance Weighting) Interpolation inside head disk
    const rSq = radius * radius;
    for (let py = 0; py < height; py++) {
      for (let px = 0; px < width; px++) {
        const dx = px - centerX;
        const dy = py - centerY;
        const distSq = dx * dx + dy * dy;

        if (distSq <= rSq) {
          let sumWeights = 0;
          let sumVals = 0;

          for (const el of electrodes) {
            const edx = px - el.scrX;
            const edy = py - el.scrY;
            const edistSq = edx * edx + edy * edy;
            const w = 1.0 / (Math.pow(edistSq + 120, 1.4));
            sumWeights += w;
            sumVals += w * el.val;
          }

          const interpVal = sumVals / (sumWeights || 1);
          const [r, g, b] = getColor(interpVal, minVal, maxVal);

          // Head edge anti-aliasing
          const edgeAlpha = Math.min(1.0, (radius - Math.sqrt(distSq)) * 0.5);

          const idx = (py * width + px) * 4;
          pixels[idx] = r;
          pixels[idx + 1] = g;
          pixels[idx + 2] = b;
          pixels[idx + 3] = Math.round(240 * Math.max(0, edgeAlpha));
        }
      }
    }

    ctx.putImageData(imgData, 0, 0);

    // Draw Head Contour Circle
    ctx.strokeStyle = '#64748b';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(centerX, centerY, radius, 0, 2 * Math.PI);
    ctx.stroke();

    // Draw Nose Triangle (+y)
    ctx.fillStyle = '#64748b';
    ctx.beginPath();
    ctx.moveTo(centerX - 14, centerY - radius + 2);
    ctx.lineTo(centerX, centerY - radius - 16);
    ctx.lineTo(centerX + 14, centerY - radius + 2);
    ctx.closePath();
    ctx.fill();

    // Draw Left and Right Ears
    ctx.beginPath();
    ctx.ellipse(centerX - radius - 4, centerY, 6, 16, 0, 0, 2 * Math.PI);
    ctx.ellipse(centerX + radius + 4, centerY, 6, 16, 0, 0, 2 * Math.PI);
    ctx.fill();

    // Draw Electrodes
    for (const el of electrodes) {
      const isHighlighted = highlightChannels.includes(el.name);
      const isHovered = hoveredChannel === el.name;

      // Outer glow if highlighted
      if (isHighlighted || isHovered) {
        ctx.beginPath();
        ctx.arc(el.scrX, el.scrY, isHovered ? 12 : 9, 0, 2 * Math.PI);
        ctx.fillStyle = isHovered ? 'rgba(6, 182, 212, 0.4)' : 'rgba(255, 255, 255, 0.3)';
        ctx.fill();
      }

      // Electrode circle
      ctx.beginPath();
      ctx.arc(el.scrX, el.scrY, 4.5, 0, 2 * Math.PI);
      ctx.fillStyle = isHighlighted ? '#38bdf8' : '#f8fafc';
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 1.5;
      ctx.fill();
      ctx.stroke();

      // Electrode text label
      ctx.fillStyle = isHighlighted ? '#38bdf8' : '#cbd5e1';
      ctx.font = isHighlighted ? 'bold 10px JetBrains Mono' : '9px Inter';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(el.name, el.scrX, el.scrY - 9);
    }
  }, [channelValues, size, colorMap, hoveredChannel, highlightChannels]);

  // Handle canvas mouse move for interactive channel hovering
  const handleMouseMove = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;

    const centerX = size / 2;
    const centerY = size / 2;
    const radius = size * 0.40;

    let closest: string | null = null;
    let minDist = 16;

    for (const el of montage) {
      const scrX = centerX + el.x * radius * 0.88;
      const scrY = centerY - el.y * radius * 0.88;
      const d = Math.hypot(x - scrX, y - scrY);
      if (d < minDist) {
        minDist = d;
        closest = el.name;
      }
    }
    setHoveredChannel(closest);
  };

  const handleClick = () => {
    if (hoveredChannel && onSelectChannel) {
      onSelectChannel(hoveredChannel);
    }
  };

  const vals = Object.values(channelValues);
  const minVal = vals.length > 0 ? Math.min(...vals) : -20;
  const maxVal = vals.length > 0 ? Math.max(...vals) : 20;

  return (
    <div className="flex flex-col items-center p-3 bg-slate-900/80 rounded-xl border border-slate-800 shadow-xl backdrop-blur-md">
      <div className="flex items-center justify-between w-full mb-2 px-1">
        <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-300 font-mono">
          {title}
        </h4>
        {hoveredChannel && (
          <span className="text-xs font-mono font-medium text-cyan-400 bg-cyan-950/80 px-2 py-0.5 rounded border border-cyan-800/60">
            {hoveredChannel}: {channelValues[hoveredChannel]?.toFixed(1) || '0.0'} {unit}
          </span>
        )}
      </div>

      <div className="relative cursor-crosshair">
        <canvas
          ref={canvasRef}
          onMouseMove={handleMouseMove}
          onMouseLeave={() => setHoveredChannel(null)}
          onClick={handleClick}
          className="rounded-full shadow-inner"
        />
      </div>

      {/* Colorbar Scale */}
      <div className="flex items-center justify-between w-full mt-3 px-3 text-[11px] font-mono text-slate-400">
        <span>{minVal.toFixed(1)} {unit}</span>
        <div className="h-2 w-32 rounded bg-gradient-to-r from-blue-600 via-slate-600 to-red-500 mx-2 shadow-inner border border-slate-700" />
        <span>+{maxVal.toFixed(1)} {unit}</span>
      </div>
    </div>
  );
};
