import type { Lesson } from '../../../types/curriculum';

export const regularizationLesson: Lesson = {
  id: 'regularization',
  moduleId: 'neural-networks',
  title: 'Regularization',
  subtitle: 'L2 weight decay, inverted Dropout, BatchNorm vs. LayerNorm, and early stopping against overfitting',
  estimatedMinutes: 9,
  difficulty: 'Intermediate',
  prerequisites: ['Multi-Layer Perceptron'],
  summary:
    'Prevent neural networks from memorizing training noise—master L1/L2 weight penalties, inverted Dropout expectation preservation, BatchNorm vs. LayerNorm train/eval behavior, and early stopping.',
  keyTakeaways: [
    'Overfitting occurs when a model memorizes training-set noise (low train loss, rising validation loss); regularization constrains effective capacity to improve generalization.',
    'L2 weight decay shrinks large weights smoothly toward zero (ridge), whereas L1 encourages exact zero weights (sparse features).',
    'Inverted Dropout zeros activations with probability p and scales survivors by 1 / (1 - p) during training so test-time inference requires zero scaling.',
    'BatchNorm normalizes across the batch dimension (requiring EMA running stats at eval), while LayerNorm normalizes across features per sample identically in train and eval.',
  ],
  content: `## 1. Mental Model & Failure Mode: Taming Over-Parameterized Memorization

Modern neural networks routinely hold $10\\times$ to $1000\\times$ more parameters than training samples. Left unconstrained, gradient descent acts like a student memorizing every typo in a practice exam—driving training loss near zero while test error skyrockets (**high variance / overfitting**).

**Regularization** injects structural priors—weight penalties, stochastic masking, normalization, and data augmentations—so the model can only lower loss by learning generalizable patterns rather than brittle sample-specific quirks.

## 2. Step-by-Step Tensor Shape Trace

Comparing how **Dropout**, **BatchNorm**, and **LayerNorm** reduce and broadcast statistics over a 4D feature tensor $X$ \`(B=16, C=64, H=32, W=32)\` vs. a 3D Transformer tensor $Z$ \`(B=16, N=197, D=768)\`:

1. **Inverted Dropout ($p=0.2$):** samples binary mask $M$ \`(16, 197, 768)\` $\\to$ multiplies and divides by $0.8$ $\\to$ output shape \`(16, 197, 768)\`.
2. **\`BatchNorm2d(64)\`:** reduces across $(B, H, W) = (16, 32, 32)$ to compute $\\mu, \\sigma^2$ of shape \`(1, 64, 1, 1)\` $\\to$ affine scale/shift $(\\gamma, \\beta)$ \`(64,)\` $\\to$ output \`(16, 64, 32, 32)\`.
3. **\`LayerNorm(768)\`:** reduces across feature axis $D = 768$ per token to compute $\\mu, \\sigma^2$ of shape \`(16, 197, 1)\` $\\to$ affine $(\\gamma, \\beta)$ \`(768,)\` $\\to$ output \`(16, 197, 768)\`.

| Property | \`BatchNorm\` | \`LayerNorm\` |
| :--- | :--- | :--- |
| **Normalized Axes** | Batch + Spatial $(B, H, W)$ per channel | Feature axis $(D,)$ per token/sample |
| **Batch Size Sensitivity** | Fails when $B \\le 2$ (noisy stats) | Zero batch-size dependence |
| **Train vs. Eval Mode** | Batch stats vs. running EMA buffers | Identical computation in train & eval |

## 3. Annotated Mathematics

**Weight Decay ($L_2$) vs. Sparsity ($L_1$):**

$$
\\mathcal{L}_{\\text{reg}}(\\theta) = \\mathcal{L}_{\\text{data}}(\\theta) + \\frac{\\lambda}{2} \\|\\theta\\|_2^2 \\quad (L_2) \\qquad \\text{vs.} \\qquad \\mathcal{L}_{\\text{data}}(\\theta) + \\lambda \\|\\theta\\|_1 \\quad (L_1)
$$

- $\\lambda \\ge 0$: regularization strength; $L_2$ shrinks weights proportionally by $(1 - \\eta\\lambda)$, whereas $L_1$ subtracts constant $\\eta\\lambda\\,\\text{sign}(\\theta)$ driving small weights to exact $0$.

**Inverted Dropout:**

$$
\\mathbf{m} \\sim \\text{Bernoulli}(1 - p), \\qquad \\tilde{\\mathbf{h}}_{\\text{train}} = \\frac{\\mathbf{m} \\odot \\mathbf{h}}{1 - p}, \\qquad \\tilde{\\mathbf{h}}_{\\text{eval}} = \\mathbf{h}
$$

- $\\mathbf{h} \\in \\mathbb{R}^{B \\times D}$: hidden activation tensor; $\\mathbb{E}[\\tilde{\\mathbf{h}}_{\\text{train}}] = \\frac{(1-p)\\mathbf{h}}{1-p} = \\mathbf{h}$, so inference needs zero rescaling.

**Normalization Affine Transform:**

$$
\\hat{x} = \\frac{x - \\mu}{\\sqrt{\\sigma^2 + \\varepsilon}}, \\qquad y = \\gamma \\odot \\hat{x} + \\beta
$$

- $\\gamma, \\beta$: learnable scale and shift restoring representational capacity after zero-mean, unit-variance standardization.

## 4. Minimal PyTorch & Research Tradeoffs

\`\`\`python
import numpy as np
import torch
import torch.nn as nn

# 1. NumPy: Verify Inverted Dropout expectation invariance (E[train] == eval)
rng = np.random.default_rng(42)
h = np.array([2.0, 4.0, 6.0, 8.0])
p = 0.25
trials = [(h * (rng.random(4) >= p)) / (1.0 - p) for _ in range(20_000)]
print("Inverted Dropout E[train]:", np.round(np.mean(trials, axis=0), 3), "vs", h)

# 2. PyTorch: Compare train vs. eval mode on Dropout & BatchNorm2d vs. LayerNorm
drop = nn.Dropout(p=0.5)
bn = nn.BatchNorm2d(16)
ln = nn.LayerNorm(64)

x_img = torch.randn(4, 16, 8, 8)
drop.train(); bn.train()
print("Train Dropout mean ratio:", (drop(torch.ones(1000)).mean()).item())
drop.eval(); bn.eval()
print("Eval BN shape:", tuple(bn(x_img).shape), "| LayerNorm shape:", tuple(ln(torch.randn(4, 10, 64)).shape))
\`\`\`

### Research & Engineering Takeaways
- **Dropout Before BatchNorm Variance Shift:** Placing Dropout immediately before BatchNorm breaks inference because BatchNorm's running variance reflects dropout-inflated noise; omit Dropout before BatchNorm or place it after normalization/in linear heads.
- **Label Smoothing & MixUp/CutMix:** In modern vision (ViT/ConvNeXt), heavy spatial augmentations (MixUp, CutMix, RandAugment) and DropPath (stochastic depth) outperform high hidden-layer Dropout.
- **Micro-Batch Detection Failure:** When GPU memory limits detection/segmentation to $B=1$ or $B=2$ images, swap \`BatchNorm2d\` for \`GroupNorm\` or \`SyncBatchNorm\`.
`,
  knowledgeChecks: [
    {
      id: 'reg-kc-1',
      question:
        'During training with inverted dropout (drop probability p = 0.2), how are surviving (non-dropped) activations scaled, and why?',
      options: [
        'Multiplied by 0.2 so weights stay small',
        'Divided by (1 - p) = 0.8 (i.e., multiplied by 1.25) so the expected activation matches test-time inference without scaling at eval',
        'Divided by p = 0.2 to double gradient speed',
        'Left unscaled during training and multiplied by 1.25 at test time',
      ],
      correctIndex: 1,
      explanation:
        'Since only a fraction (1 - p) of units remain active, dividing surviving activations by (1 - p) preserves E[h_train] = h_eval, allowing eval mode to skip dropout entirely.',
    },
    {
      id: 'reg-kc-2',
      question:
        'Why do Transformer architectures almost universally use LayerNorm instead of BatchNorm?',
      options: [
        'LayerNorm requires computing inverse square roots only once per epoch',
        'LayerNorm normalizes across the feature dimension per token/sample, making it invariant to batch size, sequence padding, and train/eval mode differences',
        'BatchNorm cannot normalize 32-bit floats',
        'LayerNorm automatically removes all model weights below 0.01',
      ],
      correctIndex: 1,
      explanation:
        'Sequence lengths and small micro-batches in Transformers vary widely; LayerNorm computes mean and variance independently for each token across its hidden dimension D, needing no running batch buffers.',
    },
    {
      id: 'reg-kc-3',
      question:
        'While training an MLP, training loss drops steadily from 1.20 to 0.03, whereas validation loss drops from 1.25 to 0.38 and then climbs to 0.72. What is happening and what helps?',
      options: [
        'Underfitting; increase model width and remove weight decay',
        'Overfitting (high variance); apply early stopping, weight decay, dropout, or data augmentation',
        'Vanishing gradients; remove all activation functions',
        'Numerical overflow; increase learning rate by 10×',
      ],
      correctIndex: 1,
      explanation:
        'Diverging train vs. validation loss is the classic signature of overfitting. Early stopping restores the minimum-validation-loss checkpoint, while weight decay, dropout, and augmentation reduce variance.',
    },
  ],
};
