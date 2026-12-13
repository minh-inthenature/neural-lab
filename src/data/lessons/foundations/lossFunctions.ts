import type { Lesson } from '../../../types/curriculum';

export const lossFunctionsLesson: Lesson = {
  id: 'loss-functions',
  moduleId: 'ml-fundamentals',
  title: 'Loss Functions',
  subtitle: 'MSE, Huber, Binary & Categorical Cross-Entropy, log-sum-exp stability, and logit gradients',
  estimatedMinutes: 7,
  difficulty: 'Foundational',
  prerequisites: ['Probability and Statistics'],
  summary:
    'Learn how loss functions translate task goals into differentiable scalar objectives—comparing regression losses under outliers, deriving the remarkably clean softmax cross-entropy gradient (p − y), and preventing numerical overflow via log-sum-exp.',
  keyTakeaways: [
    'MSE penalizes errors quadratically (sensitive to outliers), MAE penalizes linearly (constant gradient magnitude), and Huber combines quadratic smoothness near zero with linear robustness in the tails.',
    'Binary and Categorical Cross-Entropy measure negative log-likelihood of predicted probabilities; optimizing them directly trains calibrated class likelihoods.',
    'Combining Softmax and Cross-Entropy yields the clean gradient ∂L/∂z = p − y with respect to logits z, avoiding vanishing division terms.',
    'Computing losses from raw logits using the log-sum-exp trick prevents exp() overflow and log(0) underflow.',
  ],
  content: `## Core Intuition: Turning Predictions into a Training Signal

A model's architecture defines *what* it can express, while its **loss function** $\\mathcal{L}(\\hat{y}, y)$ defines *what* it cares about. The loss converts a batch of predictions and ground-truth targets into a single scalar number—and more importantly, its derivative $\\frac{\\partial \\mathcal{L}}{\\partial \\hat{y}}$ dictates how strongly and in which direction parameters move on every training step.

Choosing the wrong loss function can make a regression model chase noisy outliers, cause a classifier's gradients to vanish, or trigger \`NaN\` overflow in exponential terms.

## Math & Core Loss Families

### 1. Regression Losses: MSE, MAE, and Huber

Let residual error be $r = \\hat{y} - y$:

| Loss | Formula $\\ell(r)$ | Derivative $\\frac{d\\ell}{dr}$ | Behavior & Best Use |
| :--- | :---: | :---: | :--- |
| **MSE ($L_2$)** | $\\frac{1}{2} r^2$ (or $r^2$) | $r$ (or $2r$) | Smooth at $0$; predicts conditional **mean**; explodes on outliers |
| **MAE ($L_1$)** | $|r|$ | $\\text{sign}(r)$ | Robust to outliers; predicts **median**; non-smooth kink at $r=0$ |
| **Huber (Smooth $L_1$)** | $\\begin{cases} \\frac{1}{2} r^2 & |r| \\le \\delta \\\\ \\delta(|r| - \\frac{1}{2}\\delta) & |r| > \\delta \\end{cases}$ | $\\text{clip}(r, -\\delta, \\delta)$ | Quadratic near $0$, bounded gradient $\\pm \\delta$ for outliers (bounding box regression!) |

Notice why object detectors (Faster R-CNN, SSD) favor **Huber / Smooth $L_1$**: early in training when predicted boxes are far off ($|r| > \\delta$), the gradient is capped at $\\pm \\delta$ instead of exploding like MSE.

### 2. Classification Losses: Binary & Categorical Cross-Entropy

For **binary classification** with target $y \\in \\{0, 1\\}$ and predicted probability $p = \\sigma(z) = \\frac{1}{1 + e^{-z}}$:

$$
\\mathcal{L}_{\\text{BCE}}(p, y) = -\\big[y \\log(p) + (1 - y)\\log(1 - p)\\big]
$$

For **$K$-class classification** with one-hot target $\\mathbf{y} \\in \\{0,1\\}^K$ (where $y_c = 1$ for true class $c$) and softmax probabilities $p_k = \\frac{e^{z_k}}{\\sum_{j=1}^K e^{z_j}}$:

$$
\\mathcal{L}_{\\text{CE}}(\\mathbf{z}, \\mathbf{y}) = -\\sum_{k=1}^K y_k \\log(p_k) = -\\log(p_c)
$$

### 3. The Magic Combined Gradient: $\\frac{\\partial \\mathcal{L}}{\\partial z_k} = p_k - y_k$

If you compute $\\sigma(z)$ or $\\text{softmax}(\\mathbf{z})$ first and plug it into $\\log(p)$, taking separate derivatives produces $\\frac{1}{p_k}$ terms that can blow up when $p_k \\to 0$. Yet algebraically, the factors cancel completely! For both **Sigmoid + BCE** and **Softmax + CE**:

$$
\\frac{\\partial \\mathcal{L}}{\\partial z_k} = p_k - y_k
$$

Look how intuitive that is:
- If the true class is $y_c = 1$ and the model predicts $p_c = 0.2$, the logit gradient is $0.2 - 1 = -0.8$, so gradient descent *increases* $z_c$ strongly.
- If the model is already confident ($p_c = 0.999$), the gradient shrinks to $-0.001$ smoothly.

### 4. Log-Sum-Exp Numerical Stability

Evaluating $\\sum_j e^{z_j}$ directly overflows \`float32\` when any logit $z_j > 88.7$ (producing \`inf\` and \`NaN\`). Shifting every logit by $m = \\max_j z_j$ leaves the mathematical value unchanged while guaranteeing every exponent is $\\le e^0 = 1$:

$$
\\log \\sum_{j=1}^K e^{z_j} = m + \\log \\sum_{j=1}^K e^{z_j - m}
$$

Thus, $\\mathcal{L}_{\\text{CE}}(\\mathbf{z}, c) = -z_c + m + \\log \\sum_{j=1}^K e^{z_j - m}$ never overflows.

### 5. Label Smoothing & Class Weighting

- **Label smoothing ($\\alpha \\approx 0.1$):** Replaces hard one-hot targets $1$ and $0$ with $(1 - \\alpha)y_k + \\frac{\\alpha}{K}$, preventing logits from growing to $\\pm\\infty$ and improving calibration.
- **Positive/Class weights:** For imbalanced datasets (e.g., 1% fraud), multiplying the minority class term by $w_{\\text{pos}} > 1$ prevents the model from lazily predicting the majority class everywhere.

## Runnable Python Implementation

\`\`\`python
import numpy as np

def mse_loss(y_pred: np.ndarray, y_true: np.ndarray) -> float:
    return float(np.mean((y_pred - y_true) ** 2))

def huber_loss(y_pred: np.ndarray, y_true: np.ndarray, delta: float = 1.0) -> float:
    r = np.abs(y_pred - y_true)
    quad = 0.5 * (r ** 2)
    lin = delta * (r - 0.5 * delta)
    return float(np.mean(np.where(r <= delta, quad, lin)))

def bce_with_logits(logits: np.ndarray, targets: np.ndarray) -> float:
    # Numerically stable: max(z, 0) - z*y + log(1 + exp(-|z|))
    return float(np.mean(np.maximum(logits, 0.0) - logits * targets + np.log1p(np.exp(-np.abs(logits)))))

def softmax_cross_entropy_with_logits(logits: np.ndarray, class_idx: int):
    # Single-sample stable log-sum-exp + analytical logit gradient (p - y)
    m = np.max(logits)
    shifted = logits - m
    log_sum_exp = m + np.log(np.sum(np.exp(shifted)))
    loss = float(log_sum_exp - logits[class_idx])

    probs = np.exp(shifted) / np.sum(np.exp(shifted))
    one_hot = np.zeros_like(logits)
    one_hot[class_idx] = 1.0
    grad_logits = probs - one_hot
    return loss, grad_logits

# 1. Compare MSE vs Huber under a single large outlier
y_true = np.array([1.0, 2.0, 3.0, 4.0])
y_pred = np.array([1.1, 2.1, 2.9, 14.0])  # outlier of +10 on last sample
print(f"MSE with outlier  : {mse_loss(y_pred, y_true):.3f}")
print(f"Huber with outlier: {huber_loss(y_pred, y_true, delta=1.0):.3f}")

# 2. Extreme logits stability check
print("Stable BCE at z=1000 (y=1):", round(bce_with_logits(np.array([1000.0]), np.array([1.0])), 6))

# 3. Verify softmax-CE logit gradient (p - y) against finite differences
z = np.array([2.0, 0.5, -1.2])
ce_loss, grad_z = softmax_cross_entropy_with_logits(z, class_idx=1)
eps = 1e-6
num_grad = np.array([
    (softmax_cross_entropy_with_logits(z + eps * np.eye(3)[i], 1)[0]
     - softmax_cross_entropy_with_logits(z - eps * np.eye(3)[i], 1)[0]) / (2 * eps)
    for i in range(3)
])
print(f"CE Loss: {ce_loss:.6f}")
print("Analytic grad (p - y):", np.round(grad_z, 6))
print("Numeric  grad        :", np.round(num_grad, 6))
\`\`\`

## Common Pitfalls & Engineering Notes

- **Passing Softmax Probabilities into \`CrossEntropyLoss\`:** PyTorch's \`nn.CrossEntropyLoss\` and \`nn.BCEWithLogitsLoss\` apply \`log_softmax\` / \`sigmoid\` **internally** on raw logits. Passing already-softmaxed probabilities squashes the logits into $[0, 1]$, capping confidence and crippling gradients.
- **Thresholding Before Computing Cross-Entropy:** Rounding predictions to $0/1$ or \`argmax\` destroys differentiability ($\\text{slope} = 0$ almost everywhere). Always compute loss on continuous logits during training and reserve \`argmax\` / thresholding for evaluation metrics.
- **Unscaled Multi-Task Loss Summation:** Adding $\\mathcal{L}_{\\text{bbox}} + \\mathcal{L}_{\\text{cls}}$ when one term has scale $0.05$ and the other has scale $50.0$ causes the larger-magnitude gradient to dominate shared backbone weights. Normalize or balance task loss coefficients.
- **Forgetting Reduction Axis (\`mean\` vs \`sum\`):** Changing loss reduction from \`mean\` to \`sum\` scales every gradient by batch size $B$, effectively multiplying your learning rate by $B$!
`,
  knowledgeChecks: [
    {
      id: 'loss-kc-1',
      question:
        'A 3-class classifier outputs logits z = [2.0, 1.0, 0.0], which yield softmax probabilities p ≈ [0.665, 0.245, 0.090]. If the true class is index 1 (one-hot y = [0, 1, 0]), what is the cross-entropy gradient ∂L/∂z with respect to the logits?',
      options: [
        '[0.665, -0.755, 0.090]',
        '[-0.665, 0.755, -0.090]',
        '[0.0, -4.08, 0.0]',
        '[2.0, 0.0, 0.0]',
      ],
      correctIndex: 0,
      explanation:
        'The combined Softmax + Cross-Entropy gradient is simply p - y = [0.665 - 0, 0.245 - 1, 0.090 - 0] = [0.665, -0.755, 0.090].',
    },
    {
      id: 'loss-kc-2',
      question:
        'Why is Huber (Smooth L1) loss commonly preferred over MSE for bounding-box coordinate regression in object detectors?',
      options: [
        'Huber loss is faster to compute because it avoids subtraction',
        'Huber loss caps the gradient magnitude at ±δ for large errors while remaining smooth and quadratic near zero',
        'MSE cannot be differentiated when predictions are negative',
        'Huber loss outputs probabilities in [0, 1]',
      ],
      correctIndex: 1,
      explanation:
        'Large initial box errors cause MSE gradients (2r) to explode, destabilizing training. Huber behaves quadratically near 0 for fine localization and linearly outside |r| > δ, bounding gradient magnitude.',
    },
    {
      id: 'loss-kc-3',
      question:
        'What happens if you feed already-normalized softmax probabilities p ∈ [0, 1]^K into a loss function that expects raw logits (such as PyTorch nn.CrossEntropyLoss)?',
      options: [
        'It computes the exact same cross-entropy value',
        'It applies softmax a second time, distorting confidence and attenuating gradients',
        'It automatically converts the problem to MSE regression',
        'It skips the backward pass entirely',
      ],
      correctIndex: 1,
      explanation:
        'Functions like CrossEntropyLoss apply log_softmax internally. Feeding [0, 1] probabilities runs softmax twice, compressing the maximum possible predicted probability (e.g., e^1 / (e^1 + 2e^0) ≈ 0.576 for 3 classes) and weakening gradients.',
    },
  ],
};
