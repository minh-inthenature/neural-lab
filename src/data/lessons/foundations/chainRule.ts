import type { Lesson } from '../../../types/curriculum';

export const chainRuleLesson: Lesson = {
  id: 'chain-rule',
  moduleId: 'math-foundations',
  title: 'Chain Rule',
  subtitle: 'Composing local derivatives, branching graphs, reverse-mode AD, and vector-Jacobian products',
  estimatedMinutes: 6,
  difficulty: 'Foundational',
  prerequisites: ['Calculus'],
  summary:
    'Discover how the chain rule decomposes arbitrarily deep neural networks into simple local derivatives—and why reverse-mode differentiation scales to billions of parameters.',
  keyTakeaways: [
    'The scalar chain rule multiplies local sensitivities along a path: dz/dx = (dz/dy) * (dy/dx).',
    'When a variable fans out into multiple branches (such as residual skip connections), its total derivative sums the gradients flowing back from every branch.',
    'Reverse-mode automatic differentiation computes gradients for all M parameters of a scalar loss in a single backward sweep, whereas forward-mode requires M passes.',
    'In matrix layers, reverse-mode AD passes Vector-Jacobian Products (VJPs) backward without ever materializing huge intermediate Jacobian matrices.',
  ],
  content: `## Core Intuition: Credit Assignment Across Composed Functions

A deep neural network is a giant composition of simple functions:
$$
\\mathcal{L}(x; W_1, W_2, \\dots, W_L) = \\ell\\big(f_L(\\dots f_2(f_1(x; W_1); W_2)\\dots; W_L)\\big)
$$
Without the **chain rule**, computing $\\frac{\\partial \\mathcal{L}}{\\partial W_1}$ by expanding the algebra symbolically would yield pages of unreadable equations. The chain rule breaks that global question into local building blocks: each node only needs to multiply the incoming sensitivity from downstream by its own local slope.

## Math & Computational Graphs

### 1. Single-Path Scalar Chain Rule

If $x \\to u = g(x) \\to y = f(u)$, a small perturbation $\\Delta x$ shifts $u$ by $\\Delta u \\approx g'(x)\\Delta x$, which in turn shifts $y$ by $\\Delta y \\approx f'(u)\\Delta u$:

$$
\\frac{dy}{dx} = \\frac{dy}{du} \\cdot \\frac{du}{dx}
$$

**Worked Example:** Let $u = 3x + 1$ and $y = u^2$ at $x = 2$ (so $u = 7$).
- Local slopes: $\\frac{dy}{du} = 2u = 14$, $\\frac{du}{dx} = 3$.
- Total derivative: $\\frac{dy}{dx} = 14 \\times 3 = 42$.

### 2. Multivariable Chain Rule & Branching (Fan-Out)

In real architectures (ResNet skip connections, weight sharing, multi-head projections), one tensor feeds **multiple** downstream operations: $x \\to (u_1(x), u_2(x)) \\to L(u_1, u_2)$.

A change $\\Delta x$ perturbs *both* branches simultaneously, so the **total derivative** sums the contributions across every outgoing path:

$$
\\frac{\\partial L}{\\partial x} = \\frac{\\partial L}{\\partial u_1} \\frac{\\partial u_1}{\\partial x} + \\frac{\\partial L}{\\partial u_2} \\frac{\\partial u_2}{\\partial x} = \\sum_{i} \\frac{\\partial L}{\\partial u_i} \\frac{\\partial u_i}{\\partial x}
$$

> **Engineering insight:** This is why PyTorch **accumulates** (\`+=\`) into \`.grad\` tensors and why you must call \`optimizer.zero_grad()\` before each step—fan-out in a computational graph relies on gradient addition!

### 3. Forward-Mode vs. Reverse-Mode Differentiation

For a function $\\mathbf{f}: \\mathbb{R}^N \\to \\mathbb{R}^M$ (where neural training has $N \\approx 10^8$ parameters and $M = 1$ scalar loss):

| Mode | Propagates | Cost for Full Jacobian | Best Used When |
| :--- | :--- | :---: | :--- |
| **Forward-Mode** | Tangents $\\frac{\\partial \\mathbf{v}}{\\partial x_i}$ (input $\\to$ output) | $O(N)$ sweeps | Few inputs, many outputs ($N \\ll M$) |
| **Reverse-Mode** | Adjoints $\\frac{\\partial L}{\\partial \\mathbf{v}}$ (output $\\to$ input) | $O(M)$ sweeps ($=1$ for scalar loss) | Many inputs, scalar loss ($N \\gg M$) |

Because training minimizes a **single scalar loss** ($M = 1$) with respect to millions or billions of weights ($N \\gg 1$), reverse-mode AD (backpropagation) computes **every** parameter gradient in **one** forward pass plus **one** backward pass.

### 4. Vector-Jacobian Products (VJPs)

For a vector node $\\mathbf{y} = \\mathbf{f}(\\mathbf{x}) \\in \\mathbb{R}^m$ with $\\mathbf{x} \\in \\mathbb{R}^n$ feeding scalar loss $\\mathcal{L}$, reverse-mode AD receives an upstream gradient vector $\\bar{\\mathbf{y}} = \\nabla_{\\mathbf{y}} \\mathcal{L} \\in \\mathbb{R}^m$ and computes:

$$
\\bar{\\mathbf{x}} = \\nabla_{\\mathbf{x}} \\mathcal{L} = J_{\\mathbf{f}}(\\mathbf{x})^\\top \\bar{\\mathbf{y}} \\in \\mathbb{R}^n
$$

Notice that for elementwise activations like $\\mathbf{y} = \\tanh(\\mathbf{z})$, the Jacobian $J$ is purely diagonal, so the VJP collapses to an $O(n)$ elementwise product $\\bar{\\mathbf{z}} = \\bar{\\mathbf{y}} \\odot (1 - \\mathbf{y}^2)$ without ever allocating an $n \\times n$ matrix.

## Runnable Python Implementation

\`\`\`python
import numpy as np

# Computational graph with a residual fan-out branch:
#   z = w * x + b
#   a = tanh(z)
#   y = a + 0.5 * x        (x fans out into both z and the skip branch!)
#   loss = (y - target)^2

def forward_and_backward(x: float, w: float, b: float, target: float):
    # Forward pass (cache intermediate values)
    z = w * x + b
    a = np.tanh(z)
    skip = 0.5 * x
    y = a + skip
    loss = (y - target) ** 2

    # Reverse-mode pass (upstream -> downstream)
    dL_dy = 2.0 * (y - target)
    dL_da = dL_dy * 1.0          # y = a + skip
    dL_dskip = dL_dy * 1.0

    da_dz = 1.0 - a ** 2         # d/dz tanh(z) = 1 - tanh^2(z)
    dL_dz = dL_da * da_dz

    # Parameter gradients
    dL_dw = dL_dz * x
    dL_db = dL_dz * 1.0

    # Input x receives summed gradients from BOTH branches!
    dL_dx = (dL_dz * w) + (dL_dskip * 0.5)
    return float(loss), {"w": float(dL_dw), "b": float(dL_db), "x": float(dL_dx)}

loss, grads = forward_and_backward(x=1.5, w=0.8, b=-0.3, target=1.2)
print(f"Loss: {loss:.6f}")
print("Reverse-mode grads:", {k: round(v, 6) for k, v in grads.items()})

# Cross-check with central finite differences
eps = 1e-6
def loss_only(x, w, b, target=1.2):
    return (np.tanh(w * x + b) + 0.5 * x - target) ** 2

num_x = (loss_only(1.5 + eps, 0.8, -0.3) - loss_only(1.5 - eps, 0.8, -0.3)) / (2 * eps)
num_w = (loss_only(1.5, 0.8 + eps, -0.3) - loss_only(1.5, 0.8 - eps, -0.3)) / (2 * eps)
print(f"Finite-diff check -> dL/dx={num_x:.6f}, dL/dw={num_w:.6f}")
\`\`\`

## Common Pitfalls & Engineering Notes

- **Forgetting Branch Accumulation (Fan-Out Bug):** When writing custom autograd functions where an input tensor is used twice (e.g., $y = x \\cdot x$ or residual additions $x + F(x)$), overwriting the gradient instead of summing (\`+=\`) drops one path's signal completely.
- **In-Place Operations Breaking Cached Activations:** Modifying a cached tensor in place (e.g., \`z += 1\`) after the forward pass corrupts the local derivative formula during the backward sweep; autograd engines reject in-place writes on tensors needed for gradients.
- **Gradient Vanishing via Chain Multiplication:** Multiplying 20 local slopes of magnitude $0.25$ (e.g., saturated sigmoid derivatives) shrinks the gradient by $0.25^{20} \\approx 9 \\times 10^{-13}$. Skip connections add a $+1.0$ path to the sum so gradients bypass bottlenecks cleanly.
- **Detaching Unintended Graph Branches:** During target updates (e.g., EMA teacher targets, GAN discriminator updates, or RL target networks), forgetting \`.detach()\` or \`no_grad()\` lets the chain rule backpropagate into frozen or target parameters.
`,
  knowledgeChecks: [
    {
      id: 'cr-kc-1',
      question:
        'Suppose y = a + b where a = 2x and b = x². At x = 3, if upstream gradient ∂L/∂y = 4, what is the total derivative ∂L/∂x?',
      options: ['8', '24', '32', '6'],
      correctIndex: 2,
      explanation:
        'Because x fans out into both a and b, the multivariable chain rule sums both paths: ∂L/∂x = (∂L/∂y)(∂a/∂x) + (∂L/∂y)(∂b/∂x) = 4*(2) + 4*(2x) = 8 + 4*(6) = 32.',
    },
    {
      id: 'cr-kc-2',
      question:
        'Why do deep learning frameworks use reverse-mode automatic differentiation instead of forward-mode automatic differentiation for training?',
      options: [
        'Reverse-mode gives exact derivatives whereas forward-mode is an approximation',
        'Training has millions of parameter inputs and 1 scalar loss output, so reverse-mode gets all gradients in a single backward pass',
        'Forward-mode cannot differentiate matrix multiplications',
        'Reverse-mode uses zero memory for intermediate activations',
      ],
      correctIndex: 1,
      explanation:
        'Forward-mode scales with the number of inputs N (needing N passes for N weights), while reverse-mode scales with the number of outputs M (needing just 1 pass for a scalar loss).',
    },
    {
      id: 'cr-kc-3',
      question:
        'Given y = tanh(z) with forward output y = 0.6 and upstream gradient ∂L/∂y = -2.0, what is ∂L/∂z? (Recall d/dz tanh(z) = 1 - tanh²(z).)',
      options: ['-1.28', '-0.72', '1.28', '-2.0'],
      correctIndex: 0,
      explanation:
        'The local derivative is 1 - y² = 1 - 0.6² = 1 - 0.36 = 0.64. Multiplying by the upstream gradient gives ∂L/∂z = (-2.0) × 0.64 = -1.28.',
    },
  ],
};
