// M2 part 2: multinomial logistic regression (softmax) with L2 regularisation,
// trained by full-batch gradient descent with momentum. Small and deterministic:
// the same data and settings always give the same weights.

export function softmax(z) {
  const max = Math.max(...z);
  const e = z.map((v) => Math.exp(v - max));
  const sum = e.reduce((a, b) => a + b, 0);
  return e.map((v) => v / sum);
}

function scores(x, W, b, V) {
  return b.map((bias, c) => {
    let s = bias;
    const row = c * V;
    for (let k = 0; k < x.idx.length; k++) s += W[row + x.idx[k]] * x.val[k];
    return s;
  });
}

// X: sparse vectors from vectorize(); y: class index per row.
export function trainLogReg(X, y, { classes, features, epochs = 400, learningRate = 2, momentum = 0.9, l2 = 1e-4 } = {}) {
  const C = classes;
  const V = features;
  const W = new Float64Array(C * V);
  const b = new Float64Array(C);
  const vW = new Float64Array(C * V);
  const vB = new Float64Array(C);
  const n = X.length;
  let loss = 0;
  for (let epoch = 0; epoch < epochs; epoch++) {
    const gW = new Float64Array(C * V);
    const gB = new Float64Array(C);
    loss = 0;
    for (let r = 0; r < n; r++) {
      const x = X[r];
      const p = softmax(scores(x, W, b, V));
      loss -= Math.log(Math.max(p[y[r]], 1e-12));
      for (let c = 0; c < C; c++) {
        const d = (p[c] - (c === y[r] ? 1 : 0)) / n;
        gB[c] += d;
        const row = c * V;
        for (let k = 0; k < x.idx.length; k++) gW[row + x.idx[k]] += d * x.val[k];
      }
    }
    for (let i = 0; i < W.length; i++) {
      vW[i] = momentum * vW[i] - learningRate * (gW[i] + l2 * W[i]);
      W[i] += vW[i];
    }
    for (let c = 0; c < C; c++) {
      vB[c] = momentum * vB[c] - learningRate * gB[c];
      b[c] += vB[c];
    }
  }
  return { W, b, finalLoss: loss / n };
}

export function predictProba(x, model) {
  return softmax(scores(x, model.W, model.b, model.features));
}
