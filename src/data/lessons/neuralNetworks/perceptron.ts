import type { Lesson } from '../../../types/curriculum';

export const perceptronLesson: Lesson = {
  id: 'perceptron',
  moduleId: 'neural-networks',
  title: 'Perceptron',
  subtitle: 'Linear threshold units, hyperplane geometry, mistake-driven updates, and the XOR limit',
  estimatedMinutes: 7,
  difficulty: 'Foundational',
  prerequisites: ['Linear Algebra'],
  summary:
    'Understand the original artificial neuron—how a weighted sum and threshold slice feature space with a linear hyperplane, why Rosenblatt’s update rule converges on linearly separable data, and why non-linear gates like XOR require multiple layers.',
  keyTakeaways: [
    'A perceptron computes a linear score z = w^T x + b and applies a binary step threshold to classify inputs.',
    'Geometrically, w^T x + b = 0 defines a separating hyperplane where w is the normal vector and -b / ||w||_2 sets the signed distance from the origin.',
    'The Perceptron Convergence Theorem guarantees finite-step convergence whenever training classes are linearly separable with margin γ > 0.',
    'Because a single perceptron produces only one flat boundary, it can learn AND/OR gates but is mathematically incapable of solving XOR.',
  ],
  content: `## 1. Mental Model & Failure Mode: One Flat Knife in Feature Space

Think of a **perceptron** (Rosenblatt, 1957) as a jury of weighted voters: each input feature casts a positive or negative ballot scaled by its learned credibility $w_i$, and if the total tally crosses a skepticism threshold $-b$, the neuron fires $1$; otherwise it outputs $0$.

**What fails if we stop here?** A single perceptron can only slice $D$-dimensional space with **one flat hyperplane**. Whenever classes intertwine across opposite quadrants—such as the classic **XOR** problem where $(0,0), (1,1) \\to 0$ and $(0,1), (1,0) \\to 1$—no straight line exists that separates them, and the perceptron cycles forever. Worse, its hard step threshold has zero derivative almost everywhere, blocking gradient-based training across deep stacks.

## 2. Step-by-Step Tensor Shape Trace

Tracing a mini-batch of $B = 16$ examples with $D = 8$ input features through a single perceptron unit:

1. **Batched input matrix $X$:** \`(16, 8)\` — 16 feature vectors of dimension 8 stacked as rows.
2. **Affine projection \`nn.Linear(8, 1)\`:** weight $W$ has shape \`(1, 8)\`, bias $\\mathbf{b}$ has shape \`(1,)\`. Computing $Z = X W^\\top + \\mathbf{b}$ produces pre-activation logits of shape \`(16, 1)\`.
3. **Threshold / Sigmoid gate:** elementwise $\\hat{Y} = \\mathbb{I}(Z \\ge 0)$ preserves exact shape \`(16, 1)\`, returning one binary decision per example.

## 3. Annotated Mathematics

For a batched input $X \\in \\mathbb{R}^{B \\times D}$, the perceptron computes:

$$
Z = X W^\\top + \\mathbf{1}\\mathbf{b}^\\top \\in \\mathbb{R}^{B \\times 1}, \\qquad \\hat{Y} = \\mathbb{I}(Z \\ge 0) \\in \\{0, 1\\}^{B \\times 1}
$$

- $X \\in \\mathbb{R}^{B \\times D}$: batch of $B$ input samples, each with $D$ scalar features.
- $W \\in \\mathbb{R}^{1 \\times D}$: hyperplane normal vector pointing toward the positive half-space ($\\hat{Y} = 1$).
- $\\mathbf{b} \\in \\mathbb{R}^{1}$: scalar bias shifting the boundary away from the origin by signed distance $-b / \\|W\\|_2$.
- $Z \\in \\mathbb{R}^{B \\times 1}$: signed pre-activation margin; $Z_{i,0} = 0$ defines the $(D-1)$-dimensional decision boundary.

Because $\\mathbb{I}(z \\ge 0)$ is non-differentiable, Rosenblatt's **mistake-driven learning rule** updates weights only when prediction $\\hat{y}_i$ disagrees with target $y_i \\in \\{0, 1\\}$:

$$
\\mathbf{w} \\leftarrow \\mathbf{w} + \\eta \\,(y_i - \\hat{y}_i)\\,\\mathbf{x}_i, \\qquad b \\leftarrow b + \\eta \\,(y_i - \\hat{y}_i)
$$

- $\\eta > 0$: step size; when $y_i = 1, \\hat{y}_i = 0$ ($y_i - \\hat{y}_i = +1$), adding $\\eta\\mathbf{x}_i$ rotates $\\mathbf{w}$ toward $\\mathbf{x}_i$.
- **Novikoff's Theorem (1962):** If classes are separable with geometric margin $\\gamma > 0$ and $\\|\\mathbf{x}_i\\|_2 \\le R$, updates stop after at most $(R / \\gamma)^2$ mistakes.

## 4. Minimal PyTorch & Research Tradeoffs

\`\`\`python
import numpy as np
import torch
import torch.nn as nn

# 1. NumPy: Rosenblatt mistake-driven perceptron on AND vs. XOR
def train_rosenblatt(X: np.ndarray, y: np.ndarray, lr: float = 0.2, epochs: int = 20):
    w = np.zeros(X.shape[1], dtype=np.float64)
    b = 0.0
    for ep in range(1, epochs + 1):
        mistakes = 0
        for xi, yi in zip(X, y):
            pred = 1 if (np.dot(w, xi) + b) >= 0.0 else 0
            err = yi - pred
            if err != 0:
                w += lr * err * xi
                b += lr * err
                mistakes += 1
        if mistakes == 0:
            return w, b, ep
    return w, b, epochs

X_logic = np.array([[0, 0], [0, 1], [1, 0], [1, 1]], dtype=np.float64)
w_and, b_and, ep_and = train_rosenblatt(X_logic, np.array([0, 0, 0, 1]))
print(f"AND converged in {ep_and} epochs | w={w_and}, b={b_and:.2f}")

# 2. PyTorch: Differentiable single-layer linear unit (replace step with BCEWithLogitsLoss)
model = nn.Linear(2, 1)
x_t = torch.tensor(X_logic, dtype=torch.float32)  # (4, 2)
logits = model(x_t)                               # (4, 1)
print("PyTorch linear unit logits shape:", tuple(logits.shape))
\`\`\`

### Research & Engineering Takeaways
- **Non-Differentiable Step vs. Smooth Surrogates:** Dropping a hard step $\\mathbb{I}(z \\ge 0)$ into PyTorch autograd gives zero gradients everywhere; modern neural layers replace the threshold with smooth activations (Sigmoid/ReLU/GELU) and optimize cross-entropy surrogates.
- **No Margin Maximization:** Rosenblatt's rule halts the moment training error hits zero, even if the hyperplane sits millimeters from a point. Margin-based objectives (SVMs or weight-decayed logistic regression) generalize significantly better.
- **Scale Sensitivity:** Convergence bound $(R/\\gamma)^2$ scales quadratically with input radius $R$, so unnormalized features slow training—always standardize inputs.
`,
  knowledgeChecks: [
    {
      id: 'perc-kc-1',
      question:
        'A perceptron has weights w = [1.0, 1.0] and bias b = -1.5. Given input x = [1.0, 0.0], what are the pre-activation score z and binary prediction y_hat = I(z >= 0)?',
      options: ['z = 1.0, y_hat = 1', 'z = -0.5, y_hat = 0', 'z = 0.5, y_hat = 1', 'z = -1.5, y_hat = 0'],
      correctIndex: 1,
      explanation:
        'z = w^T x + b = (1.0)(1.0) + (1.0)(0.0) - 1.5 = -0.5. Since -0.5 < 0, the perceptron outputs y_hat = 0 (this parameter setting implements the AND gate!).',
    },
    {
      id: 'perc-kc-2',
      question:
        'During perceptron training (η = 0.5), an example x = [2.0, -1.0] with true label y = 1 is misclassified as y_hat = 0. What is the updated weight vector if w was [0.0, 0.0]?',
      options: ['[-1.0, 0.5]', '[1.0, -0.5]', '[2.0, -1.0]', '[0.0, 0.0]'],
      correctIndex: 1,
      explanation:
        'Using w <- w + η(y - y_hat)x: err = 1 - 0 = +1, so w_new = [0, 0] + 0.5 * (1) * [2.0, -1.0] = [1.0, -0.5].',
    },
    {
      id: 'perc-kc-3',
      question:
        'Why is a single perceptron mathematically unable to learn the 2-input XOR truth table?',
      options: [
        'XOR has four training examples, which exceeds perceptron memory',
        'The step function cannot output both 0 and 1',
        'Opposite diagonals {(0,0), (1,1)} vs. {(0,1), (1,0)} cannot be separated by any single straight line in 2D',
        'The learning rate must be negative for XOR',
      ],
      correctIndex: 2,
      explanation:
        'A single perceptron can only partition R² with one linear hyperplane w^T x + b = 0. Because XOR places class 0 and class 1 on opposite diagonals, no single line separates them.',
    },
  ],
};
