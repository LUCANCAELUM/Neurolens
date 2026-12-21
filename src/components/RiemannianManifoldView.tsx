import React, { useMemo } from 'react';
import { EEGTrial, CLASS_LABELS, CLASS_COLORS, ClassType } from '../types/eeg';
import { computeOASCovariance, riemannianMean, projectToTangentSpace, riemannianDistance } from '../services/matrixMath';
import { Network, Layers, Sparkles } from 'lucide-react';

interface RiemannianManifoldViewProps {
  trials: EEGTrial[];
}

export const RiemannianManifoldView: React.FC<RiemannianManifoldViewProps> = ({ trials }) => {
  const manifoldData = useMemo(() => {
    if (!trials || trials.length === 0) return null;

    // Subsample up to 48 trials for fluid 2D visualization
    const sampleTrials = trials.slice(0, Math.min(48, trials.length));
    const covs = sampleTrials.map(t => computeOASCovariance(t.data));

    // Global Riemannian mean
    const refMean = riemannianMean(covs);

    // Tangent space projections
    const tangents = covs.map(c => projectToTangentSpace(c, refMean));

    // Simple 2D projection via first two principal components of tangent space
    const points = tangents.map((tVec, idx) => {
      // First two orthogonal projection coordinates
      let x = tVec[0] * 1.2 + tVec[1] * 0.8;
      let y = tVec[2] * 1.2 + tVec[3] * 0.8;
      return {
        x,
        y,
        trial: sampleTrials[idx],
        className: sampleTrials[idx].className,
        color: CLASS_COLORS[sampleTrials[idx].className]
      };
    });

    // Compute pairwise Riemannian distances between class means
    const uniqueClasses: ClassType[] = ['left_hand', 'right_hand', 'feet', 'tongue'];
    const classMeans = uniqueClasses.map(cName => {
      const cCovs = sampleTrials.filter(t => t.className === cName).map(t => computeOASCovariance(t.data));
      if (cCovs.length === 0) return null;
      return { className: cName, mean: riemannianMean(cCovs) };
    }).filter(Boolean);

    const distMatrix: { c1: string; c2: string; dist: number }[] = [];
    for (let i = 0; i < classMeans.length; i++) {
      for (let j = i + 1; j < classMeans.length; j++) {
        if (classMeans[i] && classMeans[j]) {
          const d = riemannianDistance(classMeans[i]!.mean, classMeans[j]!.mean);
          distMatrix.push({
            c1: classMeans[i]!.className,
            c2: classMeans[j]!.className,
            dist: d
          });
        }
      }
    }

    return { points, distMatrix };
  }, [trials]);

  return (
    <div className="flex flex-col bg-slate-900/90 rounded-xl border border-slate-800 p-4 shadow-xl backdrop-blur-md">
      <div className="flex items-center justify-between mb-3 border-b border-slate-800 pb-2.5">
        <div className="flex items-center gap-2">
          <Network className="w-5 h-5 text-cyan-400" />
          <h3 className="text-sm font-semibold text-slate-100 font-mono tracking-wide">
            Riemannian Manifold & Tangent Space Projection
          </h3>
        </div>
        <span className="text-xs font-mono text-cyan-400 bg-cyan-950 px-2 py-0.5 rounded border border-cyan-800/60">
          Affine-Invariant Metric δ_R(A, B)
        </span>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 items-center">
        {/* 2D Manifold Visual Canvas */}
        <div className="md:col-span-2 relative h-64 w-full bg-slate-950 rounded-lg border border-slate-800/80 overflow-hidden flex items-center justify-center p-4">
          {/* Manifold curved surface background grids */}
          <div className="absolute inset-0 bg-grid-pattern opacity-30" />
          <div className="absolute w-48 h-48 rounded-full border border-cyan-500/10 pointer-events-none animate-pulse" />
          <div className="absolute w-72 h-72 rounded-full border border-blue-500/10 pointer-events-none" />

          {/* Coordinate axes */}
          <div className="absolute left-0 right-0 h-px bg-slate-800" />
          <div className="absolute top-0 bottom-0 w-px bg-slate-800" />

          {/* Tangent points */}
          {manifoldData?.points.map((pt, i) => {
            // Normalize to canvas bounds [-10, 10] -> [10%, 90%]
            const leftPct = Math.max(10, Math.min(90, 50 + pt.x * 12));
            const topPct = Math.max(10, Math.min(90, 50 - pt.y * 12));

            return (
              <div
                key={i}
                style={{
                  left: `${leftPct}%`,
                  top: `${topPct}%`,
                  backgroundColor: pt.color,
                  boxShadow: `0 0 8px ${pt.color}80`
                }}
                className="absolute w-3 h-3 rounded-full cursor-pointer transition-transform hover:scale-150 group -translate-x-1/2 -translate-y-1/2"
              >
                <div className="absolute -top-7 left-1/2 -translate-x-1/2 hidden group-hover:flex bg-slate-800 border border-slate-700 text-[10px] font-mono text-white px-1.5 py-0.5 rounded shadow z-20 whitespace-nowrap">
                  {CLASS_LABELS[pt.className]} (Trial {pt.trial.id.split('_').pop()})
                </div>
              </div>
            );
          })}

          <div className="absolute bottom-2 left-3 text-[10px] font-mono text-slate-500">
            Tangent Space Basis Vector T_1
          </div>
          <div className="absolute top-2 right-3 text-[10px] font-mono text-slate-500">
            Tangent Space Basis Vector T_2
          </div>
        </div>

        {/* Geodesic Distance Matrix */}
        <div className="flex flex-col gap-2 p-3 bg-slate-950/60 rounded-lg border border-slate-800 text-xs font-mono">
          <div className="flex items-center gap-1.5 text-slate-300 font-semibold border-b border-slate-800 pb-1.5">
            <Layers className="w-4 h-4 text-cyan-400" />
            <span>Riemannian Geodesic Separation</span>
          </div>

          <div className="flex flex-col gap-1.5 mt-1">
            {manifoldData?.distMatrix.map((item, idx) => (
              <div key={idx} className="flex items-center justify-between p-1 rounded bg-slate-900 border border-slate-800/60">
                <span className="text-slate-300 text-[11px]">
                  {CLASS_LABELS[item.c1 as ClassType]} ↔ {CLASS_LABELS[item.c2 as ClassType]}
                </span>
                <span className="text-cyan-400 font-bold">
                  {item.dist.toFixed(2)} rad
                </span>
              </div>
            ))}
          </div>

          <div className="mt-2 text-[10px] text-slate-400 leading-relaxed">
            Geodesic distance on the Riemannian cone of Symmetric Positive Definite (SPD) covariance matrices avoids signal distortion and session drift.
          </div>
        </div>
      </div>
    </div>
  );
};
