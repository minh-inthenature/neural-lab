import type { Lesson } from '../../types/curriculum';

export const quantizationLesson: Lesson = {
  id: 'quantization',
  moduleId: 'advanced-topics',
  title: 'Quantization',
  subtitle: 'Compressing FP32 weights and activations into INT8/INT4 for fast edge inference',
  estimatedMinutes: 9,
  difficulty: 'Advanced',
  prerequisites: ['Model Compression'],
  summary:
    'Learn how affine and symmetric quantization map continuous floating-point tensors onto compact integer grids without retraining from scratch.',
  keyTakeaways: [
    'INT8 quantization cuts model memory by 4× vs FP32 and accelerates integer MAC units on edge NPUs.',
    'Symmetric quantization uses a scale S alone; asymmetric quantization adds a zero-point Z for skewed distributions like ReLU.',
    'Quantization-Aware Training (QAT) simulates rounding noise during training to preserve accuracy at INT4/INT8.',
  ],
  diagrams: [
    {
      id: 'quantization-mapping',
      title: 'FP32 to INT8 Quantization Grid',
      caption: 'Continuous float range [r_min, r_max] maps onto discrete integers [-128, 127] via scale S and zero-point Z.',
    },
  ],
  content: `## Why Quantize Neural Networks?

Modern models are trained in 32-bit floating point (**FP32**, 4 bytes per number) or **BF16** (2 bytes). On smartphones, wearables, and browser runtimes, memory bandwidth—not raw FLOPs—is often the primary bottleneck.

Replacing FP32 with **INT8** (1 byte) or **INT4** (0.5 bytes) delivers:
- **4× to 8× smaller model checkpoints** and RAM footprint.
- **Lower energy per multiply-accumulate (MAC)** on mobile NPUs and DSPs.

## Symmetric vs. Asymmetric Quantization

To map a float $r$ to a signed 8-bit integer $q \\in [-128, 127]$:

### 1. Symmetric Quantization (common for weights)

$$
S = \\frac{\\max(|r_{\\min}|, |r_{\\max}|)}{127}, \\qquad q = \\text{clip}\\left(\\text{round}\\left(\\frac{r}{S}\\right), -127, 127\\right)
$$

Dequantizing back to float approximates $r$: $\\hat{r} = S \\cdot q$.

{{diagram:quantization-mapping}}

### 2. Asymmetric (Affine) Quantization (common for ReLU activations)

Activations after ReLU are non-negative ($[0, r_{\\max}]$), wasting half the symmetric range. Adding an integer **zero-point** $Z$ aligns real $0.0$ cleanly:

$$
S = \\frac{r_{\\max} - r_{\\min}}{255}, \\qquad Z = \\text{round}\\left(-\\frac{r_{\\min}}{S}\\right) - 128
$$

## PTQ vs. QAT

- **Post-Training Quantization (PTQ):** Calibrates $S$ and $Z$ on a small unlabeled sample after training. Fast and practical for INT8.
- **Quantization-Aware Training (QAT):** Inserts fake-quantize nodes during forward passes (using Straight-Through Estimators for gradients) so weights adapt to rounding error—essential for INT4.

## Simulate INT8 Quantization in Python

\`\`\`python
import numpy as np

weights = np.array([-0.82, -0.15, 0.03, 0.44, 1.25])

# Symmetric INT8 quantization
scale = np.max(np.abs(weights)) / 127.0
q_weights = np.clip(np.round(weights / scale), -127, 127).astype(np.int8)
dequant = q_weights.astype(np.float32) * scale

mse = np.mean((weights - dequant) ** 2)
print("Scale:", round(float(scale), 6))
print("INT8 values:", q_weights.tolist())
print("Dequantized:", np.round(dequant, 4))
print("Quantization MSE:", f"{mse:.2e}")
\`\`\`
`,
  knowledgeChecks: [
    {
      id: 'quant-kc-1',
      question: 'Roughly how much parameter memory does converting a 400 MB FP32 model to INT8 save?',
      options: ['Reduces to ~200 MB (2×)', 'Reduces to ~100 MB (4×)', 'Reduces to ~50 MB (8×)', 'Memory stays the same'],
      correctIndex: 1,
      explanation: 'FP32 uses 32 bits (4 bytes) per weight while INT8 uses 8 bits (1 byte), giving an immediate 4× compression ratio.',
    },
    {
      id: 'quant-kc-2',
      question: 'Why do post-ReLU activations often use asymmetric quantization instead of symmetric quantization?',
      options: [
        'ReLU activations can only be negative',
        'Symmetric quantization cannot represent integers',
        'ReLU outputs are ≥ 0, so symmetric quantization wastes half of its integer bins on unused negative numbers',
        'Asymmetric quantization requires zero multiplications',
      ],
      correctIndex: 2,
      explanation: 'Because ReLU zeros out negative values, the active range is [0, max]. Asymmetric quantization shifts the range with a zero-point Z to use all 256 INT8 bins.',
    },
  ],
};
