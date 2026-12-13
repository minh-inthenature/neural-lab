import type { Lesson } from '../../../types/curriculum';

export const forwardPropagationLesson: Lesson = {
  id: 'forward-propagation',
  moduleId: 'neural-networks',
  title: 'Forward Propagation',
  subtitle: 'Layer-by-layer tensor flow, activation caching, memory scaling, and Xavier/He initialization',
  estimatedMinutes: 8,
  difficulty: 'Intermediate',
  prerequisites: ['Multi-Layer Perceptron'],
  summary:
    'Trace how batches of tensors flow sequentially through deep neural networks—why training must cache intermediate activations while inference discards them, and how Xavier and He initialization preserve signal variance across depth.',
  keyTakeaways: [
    'Forward propagation evaluates Z^(l) = A^(l-1) W^(l) + b^(l) and A^(l) = phi(Z^(l)) sequentially from layer 1 to L.',
    'Training requires caching intermediate Z^(l) and A^(l) tensors in memory for backpropagation, whereas inference needs only O(1) active layer buffers.',
    'Naive weight scales cause activation variance to explode exponentially or collapse to zero across 10+ layers.',
    'Xavier/Glorot initialization (2 / (n_in + n_out)) stabilizes linear/tanh stacks, while He/Kaiming initialization (2 / n_in) compensates for ReLU halving negative variance.',
  ],
  content: `## 1. Mental Model & Failure Mode: Variance Relay Across Depth

Think of **forward propagation** as passing a signal down a relay chain of $L$ amplifiers. If every layer amplifies standard deviation by $1.4\\times$, by Layer 20 the activations blow up by $1.4^{20} \\approx 836\\times$ into \`NaN\`; if every layer shrinks it by $0.6\\times$, by Layer 20 the signal collapses to $0.6^{20} \\approx 3.6 \\times 10^{-5}$, starving gradients before training even begins.

**Failure mode:** Standard normal weights $\\mathcal{N}(0, 1)$ blow up variance by $\\sqrt{n_{\\text{in}}}$ at every layer, while naive tiny weights $\\mathcal{N}(0, 0.01^2)$ kill signal across depth. **Xavier** and **He/Kaiming** initializations tune weight variance to keep activation variance locked near $1.0$ from Layer 1 to Layer $L$.

## 2. Step-by-Step Tensor Shape Trace

Tracing a 3-layer network with batch $B = 32$, input width $D_{\\text{in}} = 64$, hidden widths $128 \\to 64$, and $C = 10$ classes:

1. **Input $A^{(0)} = X$:** \`(32, 64)\`
2. **Layer 1 (\`Linear(64, 128) + ReLU\`):** $Z^{(1)}$ \`(32, 128)\` $\\to$ cached $A^{(1)}$ \`(32, 128)\`
3. **Layer 2 (\`Linear(128, 64) + ReLU\`):** $Z^{(2)}$ \`(32, 64)\` $\\to$ cached $A^{(2)}$ \`(32, 64)\`
4. **Output Head (\`Linear(64, 10)\`):** raw logits $Z^{(3)}$ \`(32, 10)\`

| Execution Mode | Activation Memory Scaling | Why |
| :--- | :---: | :--- |
| **Inference (\`torch.no_grad()\`)** | $O(B \\cdot H_{\\max})$ | Overwrites buffer after each layer |
| **Training (Autograd)** | $O(L \\cdot B \\cdot \\bar{H})$ | Retains $A^{(l-1)}, Z^{(l)}$ for backward VJPs |
| **Activation Checkpointing** | $O(\\sqrt{L} \\cdot B \\cdot \\bar{H})$ | Recomputes segment activations during backward |

## 3. Annotated Mathematics

At layer $l$, pre-activations and activations satisfy:

$$
Z^{(l)} = A^{(l-1)} \\big(W^{(l)}\\big)^\\top + \\mathbf{1}\\big(\\mathbf{b}^{(l)}\\big)^\\top \\in \\mathbb{R}^{B \\times H_l}, \\qquad A^{(l)} = \\phi\\big(Z^{(l)}\\big) \\in \\mathbb{R}^{B \\times H_l}
$$

Assuming independent zero-mean inputs ($\\text{Var}(a_i) = \\sigma_a^2$) and weights ($\\text{Var}(w_{ji}) = \\sigma_w^2$), the variance of a single neuron's pre-activation $z_j = \\sum_{i=1}^{n_{\\text{in}}} w_{ji} a_i$ is:

$$
\\text{Var}(z_j) = n_{\\text{in}} \\cdot \\sigma_w^2 \\cdot \\sigma_a^2
$$

- $n_{\\text{in}} = H_{l-1}$: fan-in (number of incoming connections per neuron).
- **Xavier / Glorot Init (linear / tanh):** Balances forward and backward variance via $\\sigma_w^2 = \\frac{2}{n_{\\text{in}} + n_{\\text{out}}}$.
- **He / Kaiming Init (ReLU):** Because ReLU zeroes out the negative half ($\\mathbb{E}[\\text{ReLU}(z)^2] = \\frac{1}{2}\\text{Var}(z)$), we double the numerator to keep $\\text{Var}(A^{(l)}) = \\text{Var}(A^{(l-1)})$:

$$
\\text{Var}\\big(W_{\\text{He}}\\big) = \\frac{2}{n_{\\text{in}}}, \\qquad \\text{std}\\big(W_{\\text{He}}\\big) = \\sqrt{\\frac{2}{n_{\\text{in}}}}
$$

## 4. Minimal PyTorch & Research Tradeoffs

\`\`\`python
import numpy as np
import torch
import torch.nn as nn

# 1. NumPy: Observe signal explosion/collapse vs. He preservation across 12 ReLU layers
def probe_init_stds(init_mode: str, depth: int = 12, width: int = 256):
    rng = np.random.default_rng(7)
    a = rng.normal(0.0, 1.0, size=(128, width))
    for _ in range(depth):
        std = {"bad_large": 1.0, "xavier": np.sqrt(2.0 / (2 * width)), "he": np.sqrt(2.0 / width)}[init_mode]
        W = rng.normal(0.0, std, size=(width, width))
        a = np.maximum(0.0, a @ W)
    return float(np.std(a))

for m in ["bad_large", "xavier", "he"]:
    print(f"Layer 12 activation std ({m:9s}): {probe_init_stds(m):.3e}")

# 2. PyTorch: Explicit Kaiming init + inference memory guard (torch.no_grad)
net = nn.Sequential(nn.Linear(64, 128), nn.ReLU(), nn.Linear(128, 10))
nn.init.kaiming_normal_(net[0].weight, nonlinearity="relu")
net.eval()
with torch.no_grad():
    logits = net(torch.randn(32, 64))
print("Inference logits:", tuple(logits.shape))
\`\`\`

### Research & Engineering Takeaways
- **Activation Memory Bottleneck:** During LLM/ViT training, cached forward activations—not weights—often consume >70% of GPU VRAM; gradient checkpointing trades ~33% extra FLOPs to drop activation memory from $O(L)$ to $O(\\sqrt{L})$.
- **\`torch.no_grad()\` + \`model.eval()\`:** Always pair both during validation/inference: \`no_grad()\` stops building the autograd activation cache, while \`eval()\` freezes Dropout and BatchNorm running buffers.
- **Residual Scaling for Deep Stacks:** In deep Pre-Norm residual nets without BatchNorm, residual additions sum variance across $L$ blocks; scaling residual output weights by $1 / \\sqrt{2L}$ (GPT-2 / Fixup) keeps variance bounded.
`,
  knowledgeChecks: [
    {
      id: 'fp-kc-1',
      question:
        'A linear layer with 512 input features and 256 output features is followed immediately by a ReLU activation. What standard deviation does He (Kaiming) normal initialization use for its weights?',
      options: ['sqrt(1 / 512)', 'sqrt(2 / 512)', 'sqrt(2 / (512 + 256))', '1.0'],
      correctIndex: 1,
      explanation:
        'He initialization sets std = sqrt(2 / n_in) = sqrt(2 / 512) ≈ 0.0625. The factor of 2 in the numerator offsets ReLU zeroing out half of the symmetric pre-activation distribution.',
    },
    {
      id: 'fp-kc-2',
      question:
        'Why does training a 24-layer MLP with batch size 128 consume drastically more GPU memory during forward propagation than running inference on the exact same batch?',
      options: [
        'Inference uses 8-bit integers automatically while training uses 64-bit floats',
        'Training must cache intermediate pre-activations and activations across all 24 layers until the backward pass consumes them',
        'Inference skips half of the hidden layers',
        'Weights are duplicated once per sample during training',
      ],
      correctIndex: 1,
      explanation:
        'Autograd retains intermediate forward tensors (A^(l-1), Z^(l)) because local gradients like ∂Z/∂W = A^(l-1) and activation derivatives depend on them during backpropagation.',
    },
    {
      id: 'fp-kc-3',
      question:
        'An MLP processes input X of shape (16, 100) through Hidden 1 (width 200) and Hidden 2 (width 50). What is the shape of activation tensor A^(2) after Hidden 2?',
      options: ['(100, 50)', '(16, 200)', '(16, 50)', '(200, 50)'],
      correctIndex: 2,
      explanation:
        'Batch size B = 16 is preserved across every layer: (16, 100) -> (16, 200) -> (16, 50).',
    },
  ],
};
