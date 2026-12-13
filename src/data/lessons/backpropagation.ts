import type { Lesson } from '../../types/curriculum';

export const backpropagationLesson: Lesson = {
  id: 'backpropagation',
  moduleId: 'neural-networks',
  title: 'Backpropagation',
  subtitle: 'Reverse-mode automatic differentiation, vector-Jacobian products, and gradient flow across graphs',
  estimatedMinutes: 10,
  difficulty: 'Intermediate',
  prerequisites: ['Chain Rule', 'Forward Propagation'],
  summary:
    'Master reverse-mode automatic differentiation: why computing gradients for 100M weights takes just one backward sweep via cached activations and Vector-Jacobian Products (VJPs), and how vanishing/exploding gradients arise.',
  keyTakeaways: [
    'Reverse-mode autodiff computes ∂L/∂θ for all parameters in ~2× forward compute regardless of parameter count, unlike forward-mode finite differences.',
    'Every node caches its forward inputs solely to evaluate local Jacobians during the backward Vector-Jacobian Product (VJP) sweep.',
    'For a linear layer Z = XW^T + b, the weight gradient is dL/dW = (dL/dZ)^T X and the upstream input gradient is dL/dX = (dL/dZ)W.',
    'Repeated multiplication across L layers causes vanishing or exploding gradients unless stabilized by residual shortcuts, normalization, and proper init.',
  ],
  diagrams: [
    {
      id: 'backprop-graph',
      title: 'Forward Value Flow vs. Backward Gradient Flow',
      caption: 'Each node multiplies the upstream gradient ∂L/∂y by its local derivative ∂y/∂x.',
    },
  ],
  content: `## 1. Mental Model & Failure Mode: Why Reverse-Mode Beats Forward Perturbation

Suppose your network has $P = 100{,}000{,}000$ weights and outputs $1$ scalar loss $\\mathcal{L}$. If you nudged each weight one-by-one (finite differences or forward-mode AD) to measure $\\frac{\\partial \\mathcal{L}}{\\partial w_i}$, you would need $100{,}000{,}000$ separate forward passes per training step—utterly impossible.

**Backpropagation (reverse-mode automatic differentiation)** flips the direction: starting from the single scalar loss ($\\frac{\\partial \\mathcal{L}}{\\partial \\mathcal{L}} = 1$), it walks backward once through the cached computational graph, reusing shared upstream derivatives so all $100\\text{M}$ gradients finish in a **single backward sweep** (~$2\\times$ forward compute).

{{arch:mlp-backprop}}

## 2. Step-by-Step Tensor Shape Trace

Tracing one linear + ReLU + MSE step with batch $B = 32$, input width $D_{\\text{in}} = 128$, and output width $H = 256$:

1. **Forward Linear \`Z = X @ W.T + b\`:** $X$ \`(32, 128)\`, $W$ \`(256, 128)\`, $b$ \`(256,)\` $\\to$ $Z$ \`(32, 256)\` (cache $X, Z$).
2. **Forward ReLU \`A = max(0, Z)\`:** \`(32, 256)\` $\\to$ \`(32, 256)\`.
3. **Scalar Loss \`L = 0.5 * mean((A - Y)^2)\`:** \`(32, 256)\` $\\to$ scalar \`()\`.
4. **Backward through ReLU:** upstream $\\frac{\\partial \\mathcal{L}}{\\partial A}$ \`(32, 256)\` $\\odot \\, \\mathbb{I}[Z > 0]$ $\\to$ $\\frac{\\partial \\mathcal{L}}{\\partial Z}$ \`(32, 256)\`.
5. **Backward through Linear:**
   - $\\nabla_W \\mathcal{L} = (\\frac{\\partial \\mathcal{L}}{\\partial Z})^\\top X \\to$ \`(256, 32) @ (32, 128) = (256, 128)\` (exact shape of $W$!).
   - $\\nabla_b \\mathcal{L} = \\sum_{b=0}^{31} (\\frac{\\partial \\mathcal{L}}{\\partial Z})_{b,:} \\to$ \`(256,)\` (exact shape of $b$!).
   - $\\nabla_X \\mathcal{L} = \\frac{\\partial \\mathcal{L}}{\\partial Z} W \\to$ \`(32, 256) @ (256, 128) = (32, 128)\` (exact shape of $X$, passed to the previous layer!).

## 3. Annotated Mathematics

{{diagram:backprop-graph}}

At any differentiable layer $Z = X W^\\top + \\mathbf{1}\\mathbf{b}^\\top$, given upstream gradient $G_Z = \\frac{\\partial \\mathcal{L}}{\\partial Z} \\in \\mathbb{R}^{B \\times H}$, the Vector-Jacobian Product rules are:

$$
\\frac{\\partial \\mathcal{L}}{\\partial W} = G_Z^\\top X \\in \\mathbb{R}^{H \\times D_{\\text{in}}}, \\qquad \\frac{\\partial \\mathcal{L}}{\\partial \\mathbf{b}} = \\sum_{b=1}^{B} (G_Z)_{b,:} \\in \\mathbb{R}^{H}, \\qquad \\frac{\\partial \\mathcal{L}}{\\partial X} = G_Z W \\in \\mathbb{R}^{B \\times D_{\\text{in}}}
$$

- $G_Z \\in \\mathbb{R}^{B \\times H}$: upstream gradient flowing backward from the next layer or loss.
- $X \\in \\mathbb{R}^{B \\times D_{\\text{in}}}$: cached forward input tensor—if $X$ were discarded before backward, $\\frac{\\partial \\mathcal{L}}{\\partial W}$ could not be evaluated!
- **Gradient Flow Across $L$ Layers:** $\\frac{\\partial \\mathcal{L}}{\\partial A^{(1)}} = \\frac{\\partial \\mathcal{L}}{\\partial A^{(L)}} \\prod_{l=2}^{L} J_l$, where $J_l = \\frac{\\partial A^{(l)}}{\\partial A^{(l-1)}}$. If singular values of $J_l$ are $< 1$, gradients vanish exponentially; if $> 1$, they explode.

## 4. Minimal PyTorch & Research Tradeoffs

\`\`\`python
import torch
import torch.nn as nn

# Compare manual matrix-calculus VJP against PyTorch autograd
torch.manual_seed(0)
X = torch.randn(32, 128, requires_grad=True)
layer = nn.Linear(128, 256)
Y = torch.randn(32, 256)

Z = layer(X)
A = torch.relu(Z)
loss = 0.5 * ((A - Y) ** 2).mean()
loss.backward()

# Manual VJP verification (no autograd)
with torch.no_grad():
    dL_dA = (A - Y) / A.numel()
    dL_dZ = dL_dA * (Z > 0).to(Z.dtype)
    dL_dW_manual = dL_dZ.T @ X
    dL_dX_manual = dL_dZ @ layer.weight

print("Max |dW_autograd - dW_manual|:", (layer.weight.grad - dL_dW_manual).abs().max().item())
print("Max |dX_autograd - dX_manual|:", (X.grad - dL_dX_manual).abs().max().item())
\`\`\`

### Research & Engineering Takeaways
- **Why Reverse-Mode Dominates DL:** Deep learning maps millions of parameters to a **1-D scalar loss** ($P \\gg 1$); reverse-mode cost scales with output dimension ($1$), whereas forward-mode scales with input/parameter dimension ($P$).
- **Forgetting \`optimizer.zero_grad()\`:** PyTorch accumulates (\`+=\`) into \`.grad\` across calls to support gradient accumulation over micro-batches—forgetting \`zero_grad(set_to_none=True)\` silently sums stale gradients from prior steps.
- **Activation Checkpointing & Gradient Clipping:** Checkpointing trades ~33% extra forward compute to slash activation VRAM, while \`clip_grad_norm_(params, max_norm=1.0)\` tames occasional gradient spikes in Transformers and RNNs.
`,
  knowledgeChecks: [
    {
      id: 'bp-kc-1',
      question:
        'Why does training a neural network use significantly more memory than running inference?',
      options: [
        'Inference does not use floating-point numbers',
        'Training must cache intermediate forward activations to compute local gradients during backprop',
        'Backpropagation runs on the CPU instead of the GPU',
        'Loss functions duplicate the dataset in RAM',
      ],
      correctIndex: 1,
      explanation:
        'Local derivatives (such as dL/dW = (dL/dZ)^T X or sigmoid\'s y_hat*(1-y_hat)) depend on forward-pass values that must stay in memory until the backward sweep reaches that layer.',
    },
    {
      id: 'bp-kc-2',
      question:
        'In a multiplication gate z = a * b, if the upstream gradient dL/dz = 5.0 and a = 3.0, b = -2.0, what is dL/da?',
      options: ['15.0', '-10.0', '5.0', '-6.0'],
      correctIndex: 1,
      explanation:
        'The local derivative ∂z/∂a is b = -2.0. Multiplying by the upstream gradient gives dL/da = 5.0 * (-2.0) = -10.0.',
    },
    {
      id: 'bp-kc-3',
      question:
        'For a linear layer Z = X @ W.T + b where X has shape (16, 64) and dL/dZ has shape (16, 128), what are the exact shapes of dL/dW and dL/dX?',
      options: [
        'dL/dW: (64, 128), dL/dX: (16, 128)',
        'dL/dW: (128, 64), dL/dX: (16, 64)',
        'dL/dW: (16, 64), dL/dX: (128, 64)',
        'dL/dW: (128, 128), dL/dX: (16, 64)',
      ],
      correctIndex: 1,
      explanation:
        'Gradients always match the tensor shapes they differentiate with respect to: W in nn.Linear(64, 128) is (128, 64) via (dL/dZ)^T @ X, and X is (16, 64) via dL/dZ @ W.',
    },
  ],
};
