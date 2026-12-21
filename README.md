# NeuroLens

An end-to-end EEG decoding toolkit, inspired by [OrangeP0P/mind-eeg](https://github.com/OrangeP0P/mind-eeg). It covers simulation, preprocessing, classical, Riemannian and deep models, leakage-aware evaluation, calibration, explainability and real-time decoding in one package.

> **Honest scope.** NeuroLens is a working, tested research toolkit. It is not "100x better" in any measurable sense, and I haven't benchmarked it against mind-eeg. I only skimmed that repo's page, so the comparison below describes what NeuroLens adds, not a verified gap. All benchmark numbers here come from **synthetic** data. The PyTorch parts (`neurolens.nn`) were written and reviewed but **not executed** in the environment where this was built, because torch wasn't installed. Run `pytest` on your machine to exercise them.

## What's inside

| Area | Contents |
|---|---|
| **Data** | Physiologically motivated synthetic motor-imagery generator (lateralised mu/beta ERD/ERS, occipital alpha distractor, 1/f noise, per-subject variability, session shift, blink/EMG/line artefacts). `EEGDataset` container with `.npz` and MNE import. Electrode montages with name canonicalisation and cross-layout interpolation (`harmonize`). |
| **Preprocessing** | Zero-phase and causal band-pass, notch, resampling, CAR, exponential moving standardisation, bad trial and channel detection, interpolation, ICA blink removal, Euclidean and Riemannian alignment for cross-subject transfer. |
| **Classical models** | CSP+LDA, FBCSP+MI selection, tangent space+LR, filter-bank tangent space, MDM, band power+LDA, soft-vote ensemble. Filters live inside the pipelines, so cross-validation doesn't leak. |
| **Deep models (optional)** | `NeuroLens-FM`, a layout- and sampling-rate-agnostic factorised (channel x time) transformer. It uses Fourier scalp-position encodings, masked-patch self-supervised pretraining and LoRA fine-tuning. Also an EEGNet baseline. |
| **Evaluation** | Schemes: `within_kfold`, `within_holdout`, `cross_session`, `loso`, `loso_fewshot`. Metrics: balanced accuracy, kappa, AUROC, ECE, Brier, NLL, Wolpaw ITR. Bootstrap CIs over subjects, Friedman and Wilcoxon tests, binomial chance threshold, permutation test. Temperature-scaling calibration. |
| **Online decoding** | Ring-buffer streaming decoder with EMA smoothing, confidence threshold, dwell, a rest class, once-per-activation commands and latency accounting. A stream scorer reports response rate, latency, false alarms per minute and ITR. |
| **Explainability / reports** | Scalp topomaps (CSP patterns), ERD/ERS time-frequency maps, confusion and reliability plots, and a self-contained HTML report. |

## Install

```bash
cd neurolens
pip install -e ".[dev]"          # numpy, scipy, scikit-learn, matplotlib, pyyaml, joblib, pytest
pip install -e ".[torch]"        # optional: foundation model, EEGNet, LoRA
pip install -e ".[mne]"          # optional: MNE import
```

Python 3.10 or newer is required. Without installing, you can run from the folder with `PYTHONPATH=src`.

## Quick start

```bash
python -m neurolens info                                           # versions and pipelines
python examples/quickstart.py                                      # simulate and compare decoders
python -m neurolens benchmark --config configs/benchmark_quick.yaml --out runs/quick
python -m neurolens stream-demo --pipeline ts_lr --classes 2 --out runs/stream
python examples/explain_demo.py out.png                            # topomaps + ERD/ERS
python -m pytest                                                   # 40 pass, 1 torch test file skipped without torch
```

`runs/quick/report.html` is the full report. A copy of the report from the author's run is in `docs/sample_report.html`.

```python
import numpy as np, neurolens as nl
from neurolens.eval import evaluate_model

ds = nl.generate(n_subjects=5, n_classes=4, seed=0).crop(1.0, 3.5)
r = evaluate_model(lambda: nl.build_pipeline("mdm", ds.sfreq, 4), "mdm",
                   ds.X.astype(float), ds.y, ds.subject, ds.session, "loso")
print(r.summary["bacc"])        # mean and bootstrap CI over subjects
```

### Using your own data

Wrap arrays as `nl.EEGDataset(X, y, subject, sfreq, ch_names, class_names)` with `X` shaped (trials, channels, samples) in microvolts. Save it with `.save("my.npz")`, copy `configs/benchmark_own_data.yaml`, and run `neurolens benchmark --config ...`. See `examples/custom_data.py`.

## Results on the bundled synthetic benchmark

`configs/benchmark_quick.yaml`: 6 synthetic subjects, 4 classes (chance = 25%), 2.5 s imagery window, run in about 2.5 minutes on CPU. Balanced accuracy %, with bootstrap 95% CI over only 6 subjects (so intervals are wide).

| Model | within_holdout | cross_session | loso |
|---|---|---|---|
| csp_lda | 49.5 | 51.0 | 46.1 |
| ts_lr | 50.5 | 48.9 | 36.2 |
| mdm | 54.7 | 55.3 | 52.4 |
| fbcsp_lr | 43.1 | 36.8 | 42.6 |
| ensemble | 52.6 | 52.2 | 45.1 |

Read this with care:

- The synthetic data is deliberately hard (variable subjects, artefacts, short trials). Models are well above chance, but with 6 subjects the CIs overlap heavily. Don't read the ranking as a finding.
- Synthetic results say nothing about real EEG performance. Validate on real recordings before drawing conclusions.
- The enriched `benchmark_full.yaml` (Euclidean alignment, calibration, few-shot transfer) was **not run** for this README.

Streaming demo (2-class, one subject, 48 test trials, `ts_lr`): the decoder responded on 65% of trials, was 100% accurate when it responded, had a median latency of 1.9 s after the cue and a false-alarm rate of 1.6 per minute. With 4 classes it responded on 55% of trials at 63% accuracy. Inference took about 2 ms per window. This is one subject on synthetic data, so treat it as a demonstration of the mechanics.

## Project layout

```
src/neurolens/
  data/        synthetic generator, EEGDataset, montages, windowing
  preprocess/  filters, artefacts/ICA, alignment
  features/    covariance, Riemannian geometry, CSP/FBCSP, band power
  models/      classical pipeline registry
  nn/          foundation model, LoRA, EEGNet, training (needs torch)
  eval/        CV schemes, metrics, calibration, statistics
  online/      streaming decoder and stream scorer
  explain/     topomaps, ERD/ERS, confusion/reliability plots
  benchmark.py, report.py, cli.py
configs/  examples/  tests/  docs/
```

## Evaluation notes

- `within_kfold` interleaves trials from the same session, so it is optimistic. Prefer `within_holdout`, `cross_session` and `loso` for honest numbers.
- Alignment (`ea`, `riemann`) uses the unlabeled data of the subject being aligned, so for held-out subjects it is transductive. It assumes a short unlabeled calibration recording.
- Scalp coordinates are a schematic 2-D projection, suitable for plotting and interpolation but not source localisation.
- Online scoring replays recorded data. It is not a hardware-in-the-loop test.

## Limitations and next steps

- The foundation model is at toy scale and has not been pretrained on real corpora. Pretraining on public datasets (for example with MNE or MOABB loaders) is the obvious next step and isn't included.
- No loaders for specific public datasets are bundled.
- The torch code has unit tests but hasn't been run by the author. If a test fails on your machine, please check that first.

## License

MIT. See `LICENSE`.
