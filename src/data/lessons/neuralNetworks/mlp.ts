import type { Lesson } from '../../../types/curriculum';

export const mlpLesson: Lesson = {
  id: 'mlp',
  moduleId: 'neural-networks',
  title: 'Multi-Layer Perceptron',
  subtitle: 'Stacking hidden layers, representation folding for XOR, parameter counts, and universal approximation',
  estimatedMinutes: 9,
  difficulty: 'Intermediate',
  prerequisites: ['Perceptron'],
  summary:
    'See why composing linear projections with elementwise non-linearities unlocks curved decision boundaries, how a 2-layer MLP transforms XOR into a linearly separable hidden space, and how to count parameters and trace shapes across deep feed-forward blocks.',
  keyTakeaways: [
    'Stacking linear layers without a non-linear activation collapses mathematically into a single linear matrix W_eff = W_2 W_1.',
    'An MLP solves non-linear tasks like XOR by mapping inputs into a hidden representation where the classes become linearly separable.',
    'A dense layer from D_in to H features requires (D_in × H) + H learnable parameters, dominating memory in wide feed-forward networks.',
    'Although a single wide hidden layer is a universal approximator, deeper hierarchical MLPs represent compositional functions with exponentially fewer parameters.',
  ],
  content: `## 1. Mental Model & Failure Mode: Folding Space Before Drawing a Line

A single perceptron is trapped by flat geometry—it can never separate entangled shapes like XOR or concentric rings. Think of a **Multi-Layer Perceptron (MLP)** as origami in feature space: each linear projection rotates and stretches the sheet of data, and each elementwise non-linearity **folds** the sheet along a crease so that the final linear layer can slice through the folded stack with one straight cut.

**What fails without non-linearity?** If you stack 100 linear layers back-to-back without an activation function between them, matrix associativity collapses the entire deep stack into **one single affine layer** $W_{\\text{eff}} \\mathbf{x} + \\mathbf{b}_{\\text{eff}}$—gaining zero expressive power while wasting $100\\times$ compute.

{{arch:mlp-backprop}}

## 2. Step-by-Step Tensor Shape Trace

Tracing a 3-layer classifier ($D_{\\text{in}} = 128 \\to H_1 = 256 \\to H_2 = 64 \\to C = 10$) on a mini-batch of $B = 32$ samples:

1. **Input tensor $X$:** \`(32, 128)\`
2. **Hidden Layer 1 (\`Linear(128, 256) + GELU\`):** $W_1 \\in \\mathbb{R}^{256 \\times 128}, \\mathbf{b}_1 \\in \\mathbb{R}^{256}$ ($33{,}024$ params) $\\to$ \`(32, 256)\`
3. **Hidden Layer 2 (\`Linear(256, 64) + GELU\`):** $W_2 \\in \\mathbb{R}^{64 \\times 256}, \\mathbf{b}_2 \\in \\mathbb{R}^{64}$ ($16{,}448$ params) $\\to$ \`(32, 64)\`
4. **Output Head (\`Linear(64, 10)\`):** $W_3 \\in \\mathbb{R}^{10 \\times 64}, \\mathbf{b}_3 \\in \\mathbb{R}^{10}$ ($650$ params) $\\to$ raw logits \`(32, 10)\`

## 3. Annotated Mathematics

For a 2-layer MLP with hidden activation $\\phi$, the forward map is:

$$
H^{(1)} = \\phi\\big(X W_1^\\top + \\mathbf{1}\\mathbf{b}_1^\\top\\big) \\in \\mathbb{R}^{B \\times H}, \\qquad \\hat{Z} = H^{(1)} W_2^\\top + \\mathbf{1}\\mathbf{b}_2^\\top \\in \\mathbb{R}^{B \\times C}
$$

- $X \\in \\mathbb{R}^{B \\times D_{\\text{in}}}$: batched input tensor.
- $W_1 \\in \\mathbb{R}^{H \\times D_{\\text{in}}}, \\, \\mathbf{b}_1 \\in \\mathbb{R}^H$: first-layer projection weights and biases ($D_{\\text{in}} H + H$ params).
- $\\phi(\\cdot)$: elementwise non-linearity (ReLU, GELU, Tanh); without $\\phi$, $\\hat{Z} = X(W_1^\\top W_2^\\top) + (\\mathbf{b}_1^\\top W_2^\\top + \\mathbf{b}_2^\\top)$ collapses to a single affine map.
- $H^{(1)} \\in \\mathbb{R}^{B \\times H}$: learned hidden representation where non-linear patterns like XOR become linearly separable.
- $\\hat{Z} \\in \\mathbb{R}^{B \\times C}$: unnormalized output logits.

**Why depth beats pure width:** While the **Universal Approximation Theorem** (Cybenko, 1989) proves a 1-hidden-layer MLP can approximate any continuous compact function given enough width, required width can grow exponentially in $D_{\\text{in}}$. Deep MLPs reuse hierarchical sub-features with exponentially fewer parameters.

## 4. Minimal PyTorch & Research Tradeoffs

\`\`\`python
import numpy as np
import torch
import torch.nn as nn

# 1. PyTorch: Clean 3-layer MLP for classification
class MLPClassifier(nn.Module):
    def __init__(self, in_dim=128, hidden1=256, hidden2=64, num_classes=10):
        super().__init__()
        self.net = nn.Sequential(
            nn.Linear(in_dim, hidden1),
            nn.GELU(),
            nn.Linear(hidden1, hidden2),
            nn.GELU(),
            nn.Linear(hidden2, num_classes),
        )

    def forward(self, x: torch.Tensor) -> torch.Tensor:
        return self.net(x)  # returns raw logits (B, num_classes)

model = MLPClassifier()
x = torch.randn(32, 128)
logits = model(x)
print("PyTorch MLP logits:", tuple(logits.shape), "| params:", sum(p.numel() for p in model.parameters()))

# 2. NumPy: Verify a 2-layer MLP solves XOR via hidden feature folding
X_xor = np.array([[0, 0], [0, 1], [1, 0], [1, 1]], dtype=np.float64)
W1 = np.array([[1.0, 1.0], [-1.0, -1.0]])  # OR-like and NAND-like hyperplanes
b1 = np.array([[-0.5, 1.5]])
H1 = np.maximum(0.0, X_xor @ W1 + b1)      # (4, 2) hidden representation
w2 = np.array([[1.0], [1.0]])
print("Hidden XOR space (H1):", H1.tolist(), "| linear sum:", (H1 @ w2).ravel().tolist())
\`\`\`

### Research & Engineering Takeaways
- **Parameter Concentration in Transformers:** In ViTs and LLMs, the two-layer FFN ($D \\to 4D \\to D$) holds ~2/3 of every block's parameters ($2 \\times 4D^2 = 8D^2$ vs. $4D^2$ in MHSA) and serves as key-value factual memory.
- **Symmetry Breaking Failure:** Initializing $W_1 = \\mathbf{0}$ forces every hidden neuron to compute the identical value and receive the identical gradient forever, collapsing a 512-wide layer to rank 1. Always use random variance-preserving initialization (Kaiming/Xavier).
- **Spatial Inductive Bias Failure on Raw Images:** Flattening a $224 \\times 224 \\times 3$ image into a 1024-unit MLP spends $154\\text{M}$ parameters in layer 1 alone and discards 2D locality—use Convolutions or Patch Embeddings instead.
`,
  knowledgeChecks: [
    {
      id: 'mlp-kc-1',
      question:
        'What happens if you build a 5-layer MLP where every hidden layer uses an identity activation φ(z) = z?',
      options: [
        'It learns 5× faster because gradients never vanish',
        'It can only represent a single affine transformation y = W_eff x + b_eff, equivalent to a 1-layer linear model',
        'It solves XOR as long as each layer has at least 4 neurons',
        'Its parameter count drops to zero',
      ],
      correctIndex: 1,
      explanation:
        'Compositions of affine maps are strictly affine: W₅(...(W₁x + b₁)...) + b₅ collapses algebraically into a single matrix multiply plus bias.',
    },
    {
      id: 'mlp-kc-2',
      question:
        'How many total learnable parameters (weights + biases) are in an MLP with input dimension 128, one hidden layer of 64 neurons, and 10 output classes?',
      options: ['8,832', '8,906', '8,256', '1,024'],
      correctIndex: 1,
      explanation:
        'Layer 1 has (128 × 64) + 64 = 8,192 + 64 = 8,256 parameters. Layer 2 has (64 × 10) + 10 = 640 + 10 = 650 parameters. Total = 8,256 + 650 = 8,906.',
    },
    {
      id: 'mlp-kc-3',
      question:
        'Why should hidden layer weights W in an MLP never be initialized to all zeros?',
      options: [
        'Matrix multiplication with zeros raises a division-by-zero error',
        'All hidden neurons receive identical activations and identical gradients, failing to break symmetry',
        'Zero weights cause immediate floating-point overflow',
        'Biases cannot be updated when weights start at zero',
      ],
      correctIndex: 1,
      explanation:
        'If all weights in a layer are equal (such as 0), every neuron in that hidden layer computes the exact same function and gets the exact same gradient update on every step, preventing feature specialization.',
    },
  ],
};
