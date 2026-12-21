/**
 * Matrix and Riemannian Geometry Linear Algebra Utilities for NeuroLens
 */

export type Matrix = Float64Array[];

export function createMatrix(rows: number, cols: number, initVal: number = 0): Matrix {
  const m: Matrix = [];
  for (let r = 0; r < rows; r++) {
    const row = new Float64Array(cols);
    if (initVal !== 0) row.fill(initVal);
    m.push(row);
  }
  return m;
}

export function createIdentity(n: number): Matrix {
  const m = createMatrix(n, n);
  for (let i = 0; i < n; i++) {
    m[i][i] = 1.0;
  }
  return m;
}

export function transpose(a: Matrix): Matrix {
  const rows = a.length;
  const cols = a[0].length;
  const t = createMatrix(cols, rows);
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      t[c][r] = a[r][c];
    }
  }
  return t;
}

export function matMul(a: Matrix, b: Matrix): Matrix {
  const rA = a.length;
  const cA = a[0].length;
  const cB = b[0].length;
  const out = createMatrix(rA, cB);

  for (let i = 0; i < rA; i++) {
    for (let k = 0; k < cA; k++) {
      const aVal = a[i][k];
      if (aVal === 0) continue;
      for (let j = 0; j < cB; j++) {
        out[i][j] += aVal * b[k][j];
      }
    }
  }
  return out;
}

export function matAdd(a: Matrix, b: Matrix, scaleB: number = 1.0): Matrix {
  const rows = a.length;
  const cols = a[0].length;
  const out = createMatrix(rows, cols);
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      out[r][c] = a[r][c] + b[r][c] * scaleB;
    }
  }
  return out;
}

export function matScale(a: Matrix, s: number): Matrix {
  const rows = a.length;
  const cols = a[0].length;
  const out = createMatrix(rows, cols);
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      out[r][c] = a[r][c] * s;
    }
  }
  return out;
}

export function trace(a: Matrix): number {
  let tr = 0;
  const n = Math.min(a.length, a[0].length);
  for (let i = 0; i < n; i++) {
    tr += a[i][i];
  }
  return tr;
}

export function frobeniusNorm(a: Matrix): number {
  let sum = 0;
  for (let r = 0; r < a.length; r++) {
    for (let c = 0; c < a[0].length; c++) {
      sum += a[r][c] * a[r][c];
    }
  }
  return Math.sqrt(sum);
}

/**
 * Invert matrix via Gauss-Jordan elimination with partial pivoting
 */
export function invertMatrix(a: Matrix): Matrix {
  const n = a.length;
  // Augment matrix [A | I]
  const aug = createMatrix(n, 2 * n);
  for (let r = 0; r < n; r++) {
    for (let c = 0; c < n; c++) {
      aug[r][c] = isNaN(a[r][c]) || !isFinite(a[r][c]) ? (r === c ? 1.0 : 0.0) : a[r][c];
    }
    aug[r][n + r] = 1.0;
  }

  for (let i = 0; i < n; i++) {
    // Pivot search
    let maxRow = i;
    let maxVal = Math.abs(aug[i][i]);
    for (let r = i + 1; r < n; r++) {
      if (Math.abs(aug[r][i]) > maxVal) {
        maxVal = Math.abs(aug[r][i]);
        maxRow = r;
      }
    }

    if (maxVal < 1e-12) {
      // Near singular: regularize diagonal
      aug[i][i] += 1e-4;
    }

    // Swap rows
    if (maxRow !== i) {
      const temp = aug[i];
      aug[i] = aug[maxRow];
      aug[maxRow] = temp;
    }

    const pivot = aug[i][i] || 1e-6;
    for (let c = 0; c < 2 * n; c++) {
      aug[i][c] /= pivot;
    }

    for (let r = 0; r < n; r++) {
      if (r !== i) {
        const factor = aug[r][i];
        for (let c = 0; c < 2 * n; c++) {
          aug[r][c] -= factor * aug[i][c];
        }
      }
    }
  }

  // Extract inverse
  const inv = createMatrix(n, n);
  for (let r = 0; r < n; r++) {
    for (let c = 0; c < n; c++) {
      inv[r][c] = aug[r][n + c];
    }
  }
  return inv;
}

/**
 * Jacobi Eigenvalue Algorithm for Real Symmetric Matrices.
 * Returns eigenvalues and orthogonal eigenvector matrix V where A = V * diag(eigenvals) * V^T.
 */
export function symmetricEigen(a: Matrix, maxIter: number = 80): { eigenvalues: Float64Array; eigenvectors: Matrix } {
  const n = a.length;
  const V = createIdentity(n);
  const A = createMatrix(n, n);

  // Copy matrix and enforce exact symmetry
  for (let r = 0; r < n; r++) {
    for (let c = 0; c < n; c++) {
      A[r][c] = (a[r][c] + a[c][r]) / 2.0;
    }
  }

  for (let iter = 0; iter < maxIter; iter++) {
    // Find largest off-diagonal element
    let maxOff = 0;
    let p = 0;
    let q = 1;
    for (let r = 0; r < n; r++) {
      for (let c = r + 1; c < n; c++) {
        const absVal = Math.abs(A[r][c]);
        if (absVal > maxOff) {
          maxOff = absVal;
          p = r;
          q = c;
        }
      }
    }

    if (maxOff < 1e-12) break; // Converged

    const app = A[p][p];
    const aqq = A[q][q];
    const apq = A[p][q];

    const theta = (aqq - app) / (2.0 * apq);
    const t = Math.sign(theta) / (Math.abs(theta) + Math.sqrt(theta * theta + 1.0));
    const c = 1.0 / Math.sqrt(t * t + 1.0);
    const s = t * c;

    // Apply rotation to A
    A[p][p] = app - t * apq;
    A[q][q] = aqq + t * apq;
    A[p][q] = 0;
    A[q][p] = 0;

    for (let r = 0; r < n; r++) {
      if (r !== p && r !== q) {
        const arp = A[r][p];
        const arq = A[r][q];
        A[r][p] = c * arp - s * arq;
        A[p][r] = A[r][p];
        A[r][q] = s * arp + c * arq;
        A[q][r] = A[r][q];
      }
    }

    // Accumulate eigenvectors in V
    for (let r = 0; r < n; r++) {
      const vrp = V[r][p];
      const vrq = V[r][q];
      V[r][p] = c * vrp - s * vrq;
      V[r][q] = s * vrp + c * vrq;
    }
  }

  const eigenvalues = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    eigenvalues[i] = A[i][i];
  }

  // Sort descending by eigenvalue
  const indices = Array.from({ length: n }, (_, i) => i);
  indices.sort((i1, i2) => eigenvalues[i2] - eigenvalues[i1]);

  const sortedEigenvalues = new Float64Array(n);
  const sortedEigenvectors = createMatrix(n, n);

  for (let c = 0; c < n; c++) {
    const origCol = indices[c];
    sortedEigenvalues[c] = eigenvalues[origCol];
    for (let r = 0; r < n; r++) {
      sortedEigenvectors[r][c] = V[r][origCol];
    }
  }

  return { eigenvalues: sortedEigenvalues, eigenvectors: sortedEigenvectors };
}

/**
 * Matrix Function f(A) = V * diag(f(λ)) * V^T for positive semi-definite matrix
 */
export function matrixFunc(a: Matrix, fn: (val: number) => number): Matrix {
  const { eigenvalues, eigenvectors } = symmetricEigen(a);
  const n = a.length;
  const fLambda = createMatrix(n, n);
  for (let i = 0; i < n; i++) {
    const safeEig = Math.max(eigenvalues[i] || 1e-10, 1e-10);
    const res = fn(safeEig);
    fLambda[i][i] = isNaN(res) || !isFinite(res) ? 1.0 : res;
  }
  const V_fL = matMul(eigenvectors, fLambda);
  return matMul(V_fL, transpose(eigenvectors));
}

export function matrixSqrt(a: Matrix): Matrix {
  return matrixFunc(a, Math.sqrt);
}

export function matrixInvSqrt(a: Matrix): Matrix {
  return matrixFunc(a, val => 1.0 / Math.sqrt(val));
}

export function matrixLog(a: Matrix): Matrix {
  return matrixFunc(a, Math.log);
}

export function matrixExp(a: Matrix): Matrix {
  return matrixFunc(a, Math.exp);
}

/**
 * OAS (Oracle Approximating Shrinkage) Covariance Matrix Estimator
 */
export function computeOASCovariance(data: Float64Array[]): Matrix {
  const p = data.length; // channels
  const n = data[0].length; // samples

  // Center data
  const centered: Matrix = [];
  for (let ch = 0; ch < p; ch++) {
    let mean = 0;
    for (let t = 0; t < n; t++) mean += data[ch][t];
    mean /= n;
    const row = new Float64Array(n);
    for (let t = 0; t < n; t++) row[t] = data[ch][t] - mean;
    centered.push(row);
  }

  // Sample covariance S = (1 / (n - 1)) * X * X^T
  const S = createMatrix(p, p);
  for (let r = 0; r < p; r++) {
    for (let c = r; c < p; c++) {
      let dot = 0;
      for (let t = 0; t < n; t++) {
        dot += centered[r][t] * centered[c][t];
      }
      const cov = dot / (n - 1);
      S[r][c] = cov;
      S[c][r] = cov;
    }
  }

  // Compute OAS shrinkage intensity
  const trS = trace(S);
  const mu = trS / p;
  let trS2 = 0;
  for (let r = 0; r < p; r++) {
    for (let c = 0; c < p; c++) {
      trS2 += S[r][c] * S[r][c];
    }
  }

  const num = (1 - 2.0 / p) * trS2 + trS * trS;
  const den = (n + 1 - 2.0 / p) * (trS2 - (trS * trS) / p);
  const rho = den === 0 ? 0 : Math.min(Math.max(num / den, 0), 1);

  // OAS target F = mu * I
  const out = createMatrix(p, p);
  for (let r = 0; r < p; r++) {
    for (let c = 0; c < p; c++) {
      if (r === c) {
        out[r][c] = (1 - rho) * S[r][c] + rho * mu;
      } else {
        out[r][c] = (1 - rho) * S[r][c];
      }
    }
  }
  return out;
}

/**
 * Affine-invariant Riemannian distance between two SPD matrices A and B:
 * δ_R(A, B) = || Logm(A^(-1/2) * B * A^(-1/2)) ||_F
 */
export function riemannianDistance(a: Matrix, b: Matrix): number {
  const invSqrtA = matrixInvSqrt(a);
  const inner = matMul(invSqrtA, matMul(b, invSqrtA));
  const logInner = matrixLog(inner);
  return frobeniusNorm(logInner);
}

/**
 * Riemannian Geometric Mean (Karcher / Fréchet Mean) of covariance matrices
 */
export function riemannianMean(matrices: Matrix[], maxIter: number = 15): Matrix {
  if (matrices.length === 0) throw new Error("Empty matrix list");
  if (matrices.length === 1) return matrices[0];

  const p = matrices[0].length;
  // Initialize with arithmetic mean
  let mean = createMatrix(p, p);
  for (const m of matrices) {
    mean = matAdd(mean, m);
  }
  mean = matScale(mean, 1.0 / matrices.length);

  for (let iter = 0; iter < maxIter; iter++) {
    const sqrtM = matrixSqrt(mean);
    const invSqrtM = matrixInvSqrt(mean);

    let tangSum = createMatrix(p, p);
    for (const m of matrices) {
      const inner = matMul(invSqrtM, matMul(m, invSqrtM));
      const logInner = matrixLog(inner);
      tangSum = matAdd(tangSum, logInner);
    }
    const avgTang = matScale(tangSum, 1.0 / matrices.length);
    const norm = frobeniusNorm(avgTang);
    if (norm < 1e-4) break;

    const expAvg = matrixExp(avgTang);
    mean = matMul(sqrtM, matMul(expAvg, sqrtM));
  }
  return mean;
}

/**
 * Projects an SPD covariance matrix C into Euclidean Tangent Space at reference mean C_ref:
 * Vectorizes upper-triangular elements with √2 scaling on off-diagonals.
 */
export function projectToTangentSpace(c: Matrix, cRef: Matrix): Float64Array {
  const invSqrtRef = matrixInvSqrt(cRef);
  const inner = matMul(invSqrtRef, matMul(c, invSqrtRef));
  const s = matrixLog(inner);

  const p = c.length;
  const numFeats = (p * (p + 1)) / 2;
  const vec = new Float64Array(numFeats);
  const sqrt2 = Math.SQRT2;

  let idx = 0;
  for (let i = 0; i < p; i++) {
    for (let j = i; j < p; j++) {
      if (i === j) {
        vec[idx++] = s[i][j];
      } else {
        vec[idx++] = sqrt2 * s[i][j];
      }
    }
  }
  return vec;
}
