import { BenchmarkMetrics, MODEL_REGISTRY } from '../types/eeg';

export function generateBenchmarkHTMLReport(
  metrics: BenchmarkMetrics[],
  timestamp: string = new Date().toISOString()
): string {
  const schemes: ('within_holdout' | 'cross_session' | 'loso')[] = [
    'within_holdout',
    'cross_session',
    'loso'
  ];

  const schemeTitles: Record<string, string> = {
    within_holdout: 'Within-Session Holdout (65/35 Split)',
    cross_session: 'Cross-Session Generalization (Session 1 → Session 2)',
    loso: 'Leave-One-Subject-Out Transfer (LOSO Zero-Shot)'
  };

  let tablesHtml = '';

  for (const s of schemes) {
    const sMetrics = metrics.filter(m => m.scheme === s).sort((a, b) => b.bacc - a.bacc);
    if (sMetrics.length === 0) continue;

    const bestModel = sMetrics[0].model;

    tablesHtml += `
      <section class="scheme-section">
        <h2>${schemeTitles[s]}</h2>
        <table>
          <thead>
            <tr>
              <th>Model Pipeline</th>
              <th>Balanced Acc % [95% CI]</th>
              <th>Kappa (κ)</th>
              <th>AUROC</th>
              <th>ECE</th>
              <th>ITR (bits/min)</th>
              <th>Fit (s)</th>
              <th>Inference (ms)</th>
            </tr>
          </thead>
          <tbody>
            ${sMetrics.map(item => {
              const isBest = item.model === bestModel;
              const info = MODEL_REGISTRY[item.model];
              return `
                <tr class="${isBest ? 'best-row' : ''}">
                  <td>
                    <strong>${info ? info.name : item.model}</strong>
                    ${isBest ? '<span class="badge">BEST</span>' : ''}
                    <div class="desc">${info ? info.description : ''}</div>
                  </td>
                  <td class="num font-bold">${item.bacc.toFixed(1)}% [${item.ciLow.toFixed(1)}, ${item.ciHigh.toFixed(1)}]</td>
                  <td class="num">${item.kappa.toFixed(3)}</td>
                  <td class="num">${item.auroc.toFixed(3)}</td>
                  <td class="num">${item.ece.toFixed(3)}</td>
                  <td class="num font-bold highlight">${item.itr.toFixed(1)}</td>
                  <td class="num">${item.fitTimeS.toFixed(2)}s</td>
                  <td class="num">${item.inferenceMs.toFixed(2)} ms</td>
                </tr>
              `;
            }).join('')}
          </tbody>
        </table>
        <p class="table-note">
          Percentile bootstrap 95% confidence intervals over subjects. Chance level = 25.0% (4-class motor imagery).
        </p>
      </section>
    `;
  }

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <title>NeuroLens Benchmark Report</title>
  <style>
    body {
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
      max-width: 1040px;
      margin: 2rem auto;
      padding: 0 1.5rem;
      color: #1e293b;
      background: #f8fafc;
      line-height: 1.5;
    }
    header {
      border-bottom: 2px solid #e2e8f0;
      padding-bottom: 1rem;
      margin-bottom: 2rem;
    }
    h1 {
      margin: 0;
      color: #0f172a;
      font-size: 1.75rem;
      font-weight: 800;
    }
    .meta {
      color: #64748b;
      font-size: 0.875rem;
      margin-top: 0.5rem;
    }
    .scheme-section {
      background: #ffffff;
      border: 1px solid #e2e8f0;
      border-radius: 8px;
      padding: 1.5rem;
      margin-bottom: 2rem;
      box-shadow: 0 1px 3px rgba(0, 0, 0, 0.05);
    }
    h2 {
      font-size: 1.2rem;
      color: #0f172a;
      margin-top: 0;
      border-bottom: 1px solid #f1f5f9;
      padding-bottom: 0.5rem;
    }
    table {
      width: 100%;
      border-collapse: collapse;
      font-size: 0.85rem;
      margin: 1rem 0;
    }
    th, td {
      padding: 0.6rem 0.75rem;
      border-bottom: 1px solid #e2e8f0;
      text-align: left;
    }
    th {
      background: #f8fafc;
      font-weight: 600;
      color: #475569;
    }
    .num {
      text-align: right;
      font-family: "SFMono-Regular", Consolas, "Liberation Mono", Menlo, monospace;
    }
    .best-row {
      background: #ecfdf5;
    }
    .badge {
      background: #10b981;
      color: white;
      font-size: 0.65rem;
      font-weight: bold;
      padding: 0.15rem 0.4rem;
      border-radius: 4px;
      margin-left: 0.4rem;
      vertical-align: middle;
    }
    .desc {
      font-size: 0.75rem;
      color: #64748b;
      margin-top: 0.2rem;
    }
    .font-bold { font-weight: bold; }
    .highlight { color: #0284c7; }
    .table-note {
      font-size: 0.75rem;
      color: #64748b;
      margin: 0.5rem 0 0;
    }
    footer {
      text-align: center;
      font-size: 0.75rem;
      color: #94a3b8;
      margin-top: 3rem;
      border-top: 1px solid #e2e8f0;
      padding-top: 1rem;
    }
  </style>
</head>
<body>
  <header>
    <h1>🧠 NeuroLens Leakage-Aware Benchmark Report</h1>
    <div class="meta">
      Dataset: 22 Channels @ 250 Hz (Standard Motor Imagery 10-20 Layout) • 4 Classes [Left Hand, Right Hand, Feet, Tongue] • Generated: ${timestamp}
    </div>
  </header>

  ${tablesHtml}

  <footer>
    NeuroLens End-to-End Neural Decoding Toolkit • Exported from NeuroLens Laboratory
  </footer>
</body>
</html>`;
}
