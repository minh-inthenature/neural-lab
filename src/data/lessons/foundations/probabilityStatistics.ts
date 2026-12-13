import type { Lesson } from '../../../types/curriculum';

export const probabilityStatisticsLesson: Lesson = {
  id: 'probability-statistics',
  moduleId: 'math-foundations',
  title: 'Probability and Statistics',
  subtitle: 'Distributions, expectation, Bayes’ theorem, MLE/MAP, and information theory',
  estimatedMinutes: 9,
  difficulty: 'Foundational',
  prerequisites: ['Linear Algebra'],
  summary:
    'Connect core probability and statistics directly to machine learning—why classifiers output distributions, how MLE yields MSE and cross-entropy, how Gaussian priors create L2 weight decay, and how KL divergence measures distributional mismatch.',
  keyTakeaways: [
    'Machine learning models predict parameters of probability distributions (Bernoulli, Categorical, or Gaussian) rather than arbitrary scores.',
    'Expectation E[X] and variance Var(X) = E[X²] − (E[X])² underpin feature standardization, BatchNorm, and weight initialization.',
    'Maximizing log-likelihood (MLE) recovers standard training losses, while adding a Gaussian prior (MAP) yields L2 regularization.',
    'Cross-entropy decomposes as H(P, Q) = H(P) + D_KL(P || Q); minimizing cross-entropy with fixed labels P minimizes KL divergence.',
  ],
  content: `## Core Intuition: Learning Under Uncertainty

Real-world data is noisy and ambiguous: two identical medical images or sentences can occasionally carry different labels, and sensor measurements always fluctuate. Rather than memorizing brittle rules, a machine learning model estimates a **probability distribution** $P_\\theta(y \\mid x)$ over plausible outcomes.

Probability gives us the language to represent uncertainty, **Maximum Likelihood Estimation (MLE)** tells us how to fit parameters $\\theta$ to data, and **information theory** quantifies how close our model's predicted distribution $Q$ is to the true distribution $P$.

## Math & Statistical Foundations

### 1. Core Distributions in Machine Learning

| Distribution | Domain | Formula / PMF or PDF | Where It Appears in ML |
| :--- | :---: | :---: | :--- |
| **Bernoulli**($p$) | $y \\in \\{0, 1\\}$ | $p^y (1-p)^{1-y}$ | Binary classification, Dropout masks |
| **Categorical**($\\mathbf{p}$) | $y \\in \\{1,\\dots,K\\}$ | $\\prod_{k=1}^K p_k^{\\mathbb{I}[y=k]}$ | Multi-class softmax, next-token prediction |
| **Gaussian**($\\mu, \\sigma^2$) | $x \\in \\mathbb{R}$ | $\\frac{1}{\\sqrt{2\\pi\\sigma^2}} \\exp\\!\\left(-\\frac{(x-\\mu)^2}{2\\sigma^2}\\right)$ | Regression noise, weight init, diffusion models |

### 2. Expectation, Variance & Standardization

For a random variable $X$ with values $x$ and probability $p(x)$:

$$
\\mu = \\mathbb{E}[X] = \\sum_x x \\, p(x), \\qquad \\text{Var}(X) = \\mathbb{E}[(X - \\mu)^2] = \\mathbb{E}[X^2] - (\\mathbb{E}[X])^2
$$

Standard deviation is $\\sigma = \\sqrt{\\text{Var}(X)}$. When we standardize activations ($\\hat{x} = \\frac{x - \\mu}{\\sigma}$) in input preprocessing or normalization layers, we enforce $\\mathbb{E}[\\hat{x}] = 0$ and $\\text{Var}(\\hat{x}) = 1$.

If $X$ and $Y$ are **independent**, expectations multiply ($\\mathbb{E}[XY] = \\mathbb{E}[X]\\mathbb{E}[Y]$) and variances add: $\\text{Var}(X + Y) = \\text{Var}(X) + \\text{Var}(Y)$. That variance-addition rule is how **Xavier/He initialization** scales layer weights by $1/\\sqrt{n_{\\text{in}}}$ so activations neither explode nor vanish across depth.

### 3. Bayes' Theorem, MLE & MAP Regularization

Bayes' theorem updates a prior belief $P(\\theta)$ with observed data $\\mathcal{D}$:

$$
P(\\theta \\mid \\mathcal{D}) = \\frac{P(\\mathcal{D} \\mid \\theta) \\, P(\\theta)}{P(\\mathcal{D})} \\propto \\underbrace{P(\\mathcal{D} \\mid \\theta)}_{\\text{Likelihood}} \\cdot \\underbrace{P(\\theta)}_{\\text{Prior}}
$$

- **MLE (Maximum Likelihood Estimation):** Ignores the prior and maximizes $\\sum_{i=1}^N \\log P(y_i \\mid x_i; \\theta)$ (equivalently, minimizes **negative log-likelihood**, NLL). Assuming Gaussian label noise yields MSE; assuming Categorical labels yields cross-entropy!
- **MAP (Maximum A Posteriori):** Maximizes $\\log P(\\mathcal{D} \\mid \\theta) + \\log P(\\theta)$. Choosing a zero-mean Gaussian prior $\\theta_j \\sim \\mathcal{N}(0, \\tau^2)$ adds $\\log P(\\theta) = -\\frac{1}{2\\tau^2}\\|\\theta\\|_2^2 + \\text{const}$—which is literally **$L_2$ weight decay**!

### 4. Entropy, Cross-Entropy & KL Divergence

For a true distribution $P$ and model distribution $Q$ over $K$ discrete classes:

$$
H(P) = -\\sum_{k=1}^K P(k)\\log P(k), \\qquad H(P, Q) = -\\sum_{k=1}^K P(k)\\log Q(k)
$$

$$
D_{\\text{KL}}(P \\parallel Q) = \\sum_{k=1}^K P(k) \\log \\frac{P(k)}{Q(k)} = H(P, Q) - H(P) \\ge 0
$$

- **Entropy $H(P)$:** Minimum average nats/bits needed to encode samples from $P$ (highest when $P$ is uniform).
- **KL Divergence $D_{\\text{KL}}(P \\parallel Q)$:** Extra penalty paid by predicting $Q$ instead of $P$. It is **asymmetric** ($D_{\\text{KL}}(P \\parallel Q) \\neq D_{\\text{KL}}(Q \\parallel P)$) and equals $0$ iff $P = Q$.
- Because the data's entropy $H(P)$ does not depend on model weights $\\theta$, **minimizing cross-entropy $H(P, Q_\\theta)$ is mathematically identical to minimizing $D_{\\text{KL}}(P \\parallel Q_\\theta)$**.

## Runnable Python Implementation

\`\`\`python
import numpy as np

def stable_softmax(logits: np.ndarray) -> np.ndarray:
    shifted = logits - np.max(logits)
    exps = np.exp(shifted)
    return exps / np.sum(exps)

# True target distribution P (softened teacher label) vs student model logits
P = np.array([0.70, 0.20, 0.10])
logits = np.array([2.4, 0.8, -0.2])
Q = stable_softmax(logits)

eps = 1e-12
entropy_P = -np.sum(P * np.log(P + eps))
cross_entropy_PQ = -np.sum(P * np.log(Q + eps))
kl_div_PQ = np.sum(P * np.log((P + eps) / (Q + eps)))

print("Student Q probs   :", np.round(Q, 4))
print(f"Entropy H(P)      : {entropy_P:.6f} nats")
print(f"Cross-Entropy H(P,Q): {cross_entropy_PQ:.6f} nats")
print(f"KL(P || Q)        : {kl_div_PQ:.6f} nats")
print(f"H(P) + KL(P || Q) : {entropy_P + kl_div_PQ:.6f} nats (matches H(P, Q)!)")

# Empirical mean and variance check on synthetic Gaussian draws
rng = np.random.default_rng(7)
samples = rng.normal(loc=2.0, scale=0.5, size=50_000)
emp_mean = np.mean(samples)
emp_var = np.mean(samples ** 2) - emp_mean ** 2
print(f"Sample mean={emp_mean:.4f} (true 2.0), var={emp_var:.4f} (true 0.25)")
\`\`\`

## Common Pitfalls & Engineering Notes

- **Calling \`np.log(0)\` When $Q(k) = 0$:** Underflowed probabilities produce \`-inf\` or \`NaN\` in cross-entropy. Always work directly in **log-space** (\`log_softmax\`) or clip probabilities away from zero (\`np.clip(q, 1e-12, 1.0)\`).
- **Confusing Population Variance vs. Sample Variance (\`ddof\`):** NumPy's \`np.var(x)\` defaults to \`ddof=0\` (dividing by $N$, MLE), while PyTorch's \`torch.var(x)\` defaults to \`unbiased=True\` (\`ddof=1\`, Bessel's correction). Mixing them in small batches causes slight metric discrepancies.
- **Treating KL Divergence as a Symmetric Distance:** $D_{\\text{KL}}(P \\parallel Q)$ is **mean-seeking** (mode-covering: penalizes $Q$ heavily wherever $P > 0$ and $Q \\approx 0$), whereas $D_{\\text{KL}}(Q \\parallel P)$ is **mode-seeking** (locks onto a single mode of $P$). Never swap the argument order casually.
- **Unnormalized Scores Interpreted as Calibrated Probabilities:** A neural network's softmax confidence (e.g., $0.99$) is often overconfident on out-of-distribution inputs. Post-hoc **temperature scaling** ($\\text{softmax}(z / T)$) calibrates probabilities without changing argmax accuracy.
`,
  knowledgeChecks: [
    {
      id: 'prob-kc-1',
      question:
        'Why does minimizing categorical cross-entropy H(P, Q_θ) with respect to model parameters θ also minimize the KL divergence D_KL(P || Q_θ)?',
      options: [
        'Because H(P) is always equal to 0 for any probability distribution',
        'Because H(P, Q_θ) = H(P) + D_KL(P || Q_θ), and H(P) is constant with respect to θ',
        'Because KL divergence is always strictly negative',
        'Because cross-entropy ignores true label probabilities P',
      ],
      correctIndex: 1,
      explanation:
        'Cross-entropy equals the true distribution entropy H(P) plus D_KL(P || Q_θ). Since the ground-truth distribution P does not depend on model weights θ, ∂H(P)/∂θ = 0.',
    },
    {
      id: 'prob-kc-2',
      question:
        'In Maximum A Posteriori (MAP) estimation, placing a zero-mean isotropic Gaussian prior on model weights θ corresponds to adding which regularization term to the negative log-likelihood?',
      options: [
        'L1 sparsity penalty λ ||θ||₁',
        'Dropout masking at rate p = 0.5',
        'L2 weight decay λ ||θ||₂²',
        'Label smoothing ε = 0.1',
      ],
      correctIndex: 2,
      explanation:
        'Taking the negative log of a Gaussian prior exp(-||θ||₂² / (2τ²)) introduces a quadratic penalty proportional to ||θ||₂², which is L2 regularization.',
    },
    {
      id: 'prob-kc-3',
      question:
        'Suppose n = 100 independent random features x_i each have mean 0 and variance 1, and we form the weighted sum z = Σ w_i x_i with each w_i = 1 / √n = 0.1. What is Var(z)?',
      options: ['0.01', '0.1', '1.0', '10.0'],
      correctIndex: 2,
      explanation:
        'For independent variables, Var(Σ w_i x_i) = Σ w_i² Var(x_i) = 100 × (1/100) × 1 = 1.0. This is the core principle behind Xavier/LeCun weight initialization.',
    },
  ],
};
