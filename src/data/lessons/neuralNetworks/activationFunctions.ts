import type { Lesson } from '../../../types/curriculum';

export const activationFunctionsLesson: Lesson = {
  id: 'activation-functions',
  moduleId: 'neural-networks',
  title: 'Activation Functions',
  subtitle: 'Sigmoid, Tanh, ReLU, Leaky ReLU, GELU, and SiLU: derivatives, saturation, and gradient flow',
  estimatedMinutes: 8,
  difficulty: 'Intermediate',
  prerequisites: ['Perceptron'],
  summary:
    'Compare classical saturating activations with modern piecewise-linear and smooth gated activations—deriving their exact gradients, diagnosing vanishing gradients and dying ReLUs, and understanding why Transformers adopt GELU and SiLU.',
  keyTakeaways: [
    'Activation functions inject elementwise non-linearity into neural layers while preserving tensor shape (B, D) -> (B, D).',
    'Sigmoid (max slope 0.25) and Tanh (max slope 1.0) saturate in their tails (|z| > 4), causing gradients to vanish in deep networks.',
    'ReLU maintains an exact derivative of 1 for positive pre-activations z > 0, accelerating convergence, but can suffer from "dying ReLUs" stuck at z <= 0.',
    'Smooth non-monotonic activations like GELU (Transformers/ViT) and SiLU/Swish (modern LLMs) eliminate the hard kink at zero and permit small negative gradient flow.',
  ],
  content: `## 1. Mental Model & Failure Mode: Non-Linear Valves for Signal & Gradient

Think of an **activation function** as a smart pressure valve placed on every single scalar entry after a linear layer: it bends straight-line projections into curves while regulating how much backward gradient flows upstream.

**Two classic failure modes motivated modern activations:**
1. **Sigmoid Saturation (Vanishing Gradients):** Sigmoid squashes inputs into $(0, 1)$, so its maximum possible slope is only $0.25$ (at $z=0$) and collapses toward $0$ for $|z| > 4$. Across 10 layers, multiplying ten slopes $\\le 0.25$ shrinks gradients by $0.25^{10} < 10^{-6}$, freezing early layers.
2. **Dying ReLU:** ReLU fixed positive saturation with slope $1$ for $z > 0$, but has exact $0$ slope for $z \\le 0$. If a large learning-rate spike pushes a neuron's weights so $z \\le 0$ for all inputs, that unit dies permanently. Smooth gated activations (**GELU**, **SiLU**) fix both issues.

## 2. Step-by-Step Tensor Shape Trace

Elementwise activations preserve arbitrary tensor rank and dimensions identically, whereas **SwiGLU** (used in modern LLMs) combines two linear projections before gating:

1. **Standard elementwise activation (MLP / ViT):** \`Z: (32, 197, 768)\` $\\xrightarrow{\\text{GELU}}$ \`A: (32, 197, 768)\` (0 learnable parameters).
2. **Spatial CNN activation:** \`Z: (16, 128, 56, 56)\` $\\xrightarrow{\\text{ReLU / SiLU}}$ \`A: (16, 128, 56, 56)\`.
3. **Gated SwiGLU FFN block:** \`X: (B, N, 768)\` $\\to$ value branch \`V = X W_v\` \`(B, N, 2048)\` and gate branch \`G = SiLU(X W_g)\` \`(B, N, 2048)\` $\\to$ Hadamard product \`G * V\` \`(B, N, 2048)\` $\\to$ down-proj \`(B, N, 768)\`.

## 3. Annotated Mathematics

| Activation | Formula $\\phi(z)$ | Derivative $\\phi'(z)$ | Key Property |
| :--- | :---: | :---: | :--- |
| **Sigmoid** | $\\frac{1}{1 + e^{-z}}$ | $\\phi(z)(1 - \\phi(z))$ | Output in $(0, 1)$, max slope $0.25$ |
| **Tanh** | $\\frac{e^z - e^{-z}}{e^z + e^{-z}}$ | $1 - \\tanh^2(z)$ | Zero-centered $(-1, 1)$, saturates at $|z|>4$ |
| **ReLU** | $\\max(0, z)$ | $\\mathbb{I}[z > 0]$ | Sparse, exact slope $1$ for $z > 0$ |
| **Leaky ReLU** | $\\max(\\alpha z, z)$ | $1$ if $z > 0$ else $\\alpha$ | Non-zero negative slope $\\alpha = 0.01$ |
| **GELU** | $z\\,\\Phi(z)$ | $\\Phi(z) + z\\,\\mathcal{N}(z; 0, 1)$ | Smooth Gaussian gate; ViT / BERT / GPT |
| **SiLU / Swish** | $z\\,\\sigma(z)$ | $\\sigma(z) + z\\sigma(z)(1 - \\sigma(z))$ | Self-gated; ConvNeXt / EfficientNet / LLaMA |

$$
\\text{SwiGLU}(X) = \\big(\\text{SiLU}(X W_g) \\odot (X W_v)\\big) W_o \\in \\mathbb{R}^{B \\times N \\times D}
$$

- $z \\in \\mathbb{R}$: scalar pre-activation entry inside tensor $Z$.
- $\\Phi(z) = \\frac{1}{2}\\big(1 + \\text{erf}(z / \\sqrt{2})\\big)$: standard Gaussian CDF weighting inputs by the probability that a random Gaussian sample is smaller than $z$.
- $W_g, W_v \\in \\mathbb{R}^{D \\times D_{\\text{ff}}}, \\, W_o \\in \\mathbb{R}^{D_{\\text{ff}} \\times D}$: gated FFN projections in SwiGLU ($D_{\\text{ff}} \\approx \\frac{8}{3}D$ to match standard $4D$ MLP parameter count).

## 4. Minimal PyTorch & Research Tradeoffs

\`\`\`python
import numpy as np
import torch
import torch.nn as nn
import torch.nn.functional as F

# 1. PyTorch: Compare activations and gradients on identical probe pre-activations
z = torch.tensor([-4.0, -0.75, 0.0, 1.0, 4.0], requires_grad=True)
for name, fn in [("Sigmoid", torch.sigmoid), ("ReLU", F.relu), ("GELU", F.gelu), ("SiLU", F.silu)]:
    z_in = z.detach().clone().requires_grad_(True)
    y = fn(z_in)
    y.sum().backward()
    print(f"{name:8s} | y={np.round(y.detach().numpy(), 4)} | grad={np.round(z_in.grad.numpy(), 4)}")

# 2. Minimal SwiGLU block in PyTorch
class SwiGLU(nn.Module):
    def __init__(self, dim=128, hidden=340):
        super().__init__()
        self.wg = nn.Linear(dim, hidden, bias=False)
        self.wv = nn.Linear(dim, hidden, bias=False)
        self.wo = nn.Linear(hidden, dim, bias=False)

    def forward(self, x: torch.Tensor) -> torch.Tensor:
        return self.wo(F.silu(self.wg(x)) * self.wv(x))

print("SwiGLU out:", tuple(SwiGLU()(torch.randn(4, 16, 128)).shape))
\`\`\`

### Research & Engineering Takeaways
- **Smoothness vs. Hardware Speed:** ReLU is trivial bitwise max on edge NPUs/INT8 hardware, whereas GELU/SiLU require transcendental approximations—trading slight compute overhead for smoother loss landscapes and ~0.5–1% accuracy gains in Transformers.
- **SwiGLU Parameter Allocation:** Because SwiGLU uses 3 weight matrices instead of 2, modern LLMs shrink hidden width from $4D$ to $\\frac{8}{3}D$ so parameter and FLOP counts remain constant while improving perplexity.
- **Avoid \`inplace=True\` Near Skip Connections:** \`nn.ReLU(inplace=True)\` mutates the input tensor in memory; if a residual branch still needs that tensor during backward, PyTorch raises a version-counter \`RuntimeError\`.
`,
  knowledgeChecks: [
    {
      id: 'act-kc-1',
      question:
        'What is the maximum possible value of the Sigmoid derivative σ\'(z) = σ(z)(1 − σ(z)), and at what input z does it occur?',
      options: [
        '1.0 at z = 0',
        '0.5 at z = 1',
        '0.25 at z = 0',
        '0.25 as z -> +∞',
      ],
      correctIndex: 2,
      explanation:
        'At z = 0, σ(0) = 0.5, giving σ\'(0) = 0.5 × (1 - 0.5) = 0.25. Because every layer multiplies gradients by σ\'(z) ≤ 0.25, deep sigmoid stacks suffer severe vanishing gradients.',
    },
    {
      id: 'act-kc-2',
      question:
        'Why can a ReLU neuron become permanently "dead" during training, and how does Leaky ReLU fix it?',
      options: [
        'ReLU explodes for z > 10; Leaky ReLU clips values above 10',
        'If weights/bias shift so z <= 0 for all inputs, ReLU outputs 0 and has 0 gradient; Leaky ReLU keeps slope α > 0 for z < 0 so gradients continue flowing',
        'ReLU requires complex numbers for negative inputs',
        'Leaky ReLU normalizes activations to unit variance automatically',
      ],
      correctIndex: 1,
      explanation:
        'Whenever z ≤ 0, ReLU outputs 0 with local derivative 0, halting all parameter updates to that unit. Leaky ReLU sets slope α (e.g., 0.01) for z < 0 so the unit can still receive gradient updates.',
    },
    {
      id: 'act-kc-3',
      question:
        'Why do modern Transformer architectures (BERT, GPT, ViT, LLaMA) prefer GELU or SiLU over ReLU?',
      options: [
        'They are linear everywhere and require no floating-point exponentials',
        'They are smooth (differentiable at z = 0), allow small negative gradients near zero, and act as soft input-dependent gates',
        'They bound outputs strictly between 0 and 1',
        'They eliminate the need for positional embeddings',
      ],
      correctIndex: 1,
      explanation:
        'GELU (z Φ(z)) and SiLU (z σ(z)) smoothly gate activations based on magnitude, avoid the non-differentiable corner at z = 0, and retain non-zero gradient flow for moderately negative inputs.',
    },
  ],
};
