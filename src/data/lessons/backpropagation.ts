import type { Lesson } from '../../types/curriculum';

export const backpropagationLesson: Lesson = {
  id: 'backpropagation',
  moduleId: 'neural-networks',
  title: 'Backpropagation',
  subtitle: 'Reverse-mode automatic differentiation through computational graphs',
  estimatedMinutes: 10,
  difficulty: 'Intermediate',
  prerequisites: ['Chain Rule', 'Forward Propagation'],
  summary:
    'See how backpropagation reuses intermediate activations and applies the chain rule from output to input in a single backward sweep.',
  keyTakeaways: [
    'Forward pass computes values and caches intermediate activations needed for derivatives.',
    'Backward pass multiplies incoming upstream gradients by local node derivatives.',
    'Sharing upstream gradients makes computing ∂L/∂w for millions of weights O(1) backward passes.',
  ],
  diagrams: [
    {
      id: 'backprop-graph',
      title: 'Forward Value Flow vs. Backward Gradient Flow',
      caption: 'Each node multiplies the upstream gradient ∂L/∂y by its local derivative ∂y/∂x.',
    },
  ],
  content: `## What Backpropagation Actually Is

Backpropagation is simply **the chain rule applied systematically in reverse** over a computational graph.

Suppose we compose a two-step scalar network:

$$
z = w \\cdot x + b, \\qquad \\hat{y} = \\sigma(z), \\qquad \\mathcal{L} = \\frac{1}{2}(\\hat{y} - y)^2
$$

We want $\\frac{\\partial \\mathcal{L}}{\\partial w}$ so gradient descent can update $w$. By the chain rule:

$$
\\frac{\\partial \\mathcal{L}}{\\partial w} = \\underbrace{\\frac{\\partial \\mathcal{L}}{\\partial \\hat{y}}}_{\\text{loss grad}} \\cdot \\underbrace{\\frac{\\partial \\hat{y}}{\\partial z}}_{\\text{local activation grad}} \\cdot \\underbrace{\\frac{\\partial z}{\\partial w}}_{\\text{local linear grad}}
$$

{{diagram:backprop-graph}}

## The Local Rule at Every Gate

Every operation in PyTorch or JAX only needs to know two things:
1. How to compute its output during the **forward pass**.
2. How to multiply an incoming **upstream gradient** $\\frac{\\partial \\mathcal{L}}{\\partial \\text{out}}$ by its **local derivative** $\\frac{\\partial \\text{out}}{\\partial \\text{in}}$ during the **backward pass**.

For our neuron:
- $\\frac{\\partial \\mathcal{L}}{\\partial \\hat{y}} = \\hat{y} - y$
- $\\frac{\\partial \\hat{y}}{\\partial z} = \\hat{y}(1 - \\hat{y})$  (sigmoid derivative!)
- $\\frac{\\partial z}{\\partial w} = x$  and  $\\frac{\\partial z}{\\partial b} = 1$

> **Why cache activations?** Notice that $\\frac{\\partial \\mathcal{L}}{\\partial w}$ needs $x$ and $\\hat{y}$ from the forward pass. That is why training consumes much more GPU/RAM memory than inference!

## Manual Forward & Backward Pass in Python

\`\`\`python
import math

def sigmoid(z):
    return 1.0 / (1.0 + math.exp(-z))

# Input, target, and initial parameters
x, y = 1.5, 1.0
w, b = 0.4, -0.2

# 1. Forward pass (cache z, y_hat)
z = w * x + b
y_hat = sigmoid(z)
loss = 0.5 * (y_hat - y) ** 2

# 2. Backward pass (chain rule right-to-left)
dL_dyhat = y_hat - y
dyhat_dz = y_hat * (1.0 - y_hat)
dL_dz = dL_dyhat * dyhat_dz

dL_dw = dL_dz * x
dL_db = dL_dz * 1.0

print(f"y_hat={y_hat:.4f}, loss={loss:.4f}")
print(f"dL/dw={dL_dw:.4f}, dL/db={dL_db:.4f}")
\`\`\`

## Watch Out for Gradient Flow Issues

Because gradients are multiplied across layers:
- **Vanishing gradients:** Repeatedly multiplying by small derivatives (like sigmoid's max $0.25$) shrinks gradients toward $0$ in early layers.
- **Exploding gradients:** Large weights or deep unnormalized chains blow gradients up to infinity. Residual connections, LayerNorm/BatchNorm, and ReLU-family activations directly solve this.`,
  knowledgeChecks: [
    {
      id: 'bp-kc-1',
      question: 'Why does training a neural network use significantly more memory than running inference?',
      options: [
        'Inference does not use floating-point numbers',
        'Training must cache intermediate forward activations to compute local gradients during backprop',
        'Backpropagation runs on the CPU instead of the GPU',
        'Loss functions duplicate the dataset in RAM',
      ],
      correctIndex: 1,
      explanation: 'Local derivatives (such as ∂z/∂w = x or sigmoid\'s y_hat*(1-y_hat)) depend on forward-pass values that must be kept until backward reaches that layer.',
    },
    {
      id: 'bp-kc-2',
      question: 'In a multiplication gate z = a * b, if the upstream gradient dL/dz = 5.0 and a = 3.0, b = -2.0, what is dL/da?',
      options: ['15.0', '-10.0', '5.0', '-6.0'],
      correctIndex: 1,
      explanation: 'The local derivative ∂z/∂a is b = -2.0. Multiplying by the upstream gradient gives dL/da = 5.0 * (-2.0) = -10.0.',
    },
  ],
};
