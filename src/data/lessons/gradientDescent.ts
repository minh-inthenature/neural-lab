import type { Lesson } from '../../types/curriculum';

export const gradientDescentLesson: Lesson = {
  id: 'gradient-descent',
  moduleId: 'ml-fundamentals',
  title: 'Gradient Descent',
  subtitle: 'Navigating high-dimensional loss landscapes one step at a time',
  estimatedMinutes: 8,
  difficulty: 'Foundational',
  prerequisites: ['Calculus', 'Loss Functions'],
  summary:
    'Learn how models iteratively reduce error by stepping opposite the gradient, how learning rate controls stability, and why mini-batch SGD works.',
  keyTakeaways: [
    'The gradient ∇L(θ) points in the direction of steepest ascent; we step in the opposite direction.',
    'Too small a learning rate stalls training; too large a learning rate causes oscillation or divergence.',
    'Mini-batch SGD trades exact gradients for fast, noisy updates that help escape shallow local minima.',
  ],
  diagrams: [
    {
      id: 'gradient-descent-curve',
      title: 'Stepping Down the Loss Bowl',
      caption: 'Each update θ ← θ − η ∇L(θ) moves parameters closer to the minimum loss.',
    },
  ],
  content: `## The Core Idea: Follow the Slope Downhill

Training a neural network means finding parameters $\\theta$ (weights and biases) that minimize a loss function $\\mathcal{L}(\\theta)$. Because modern networks have millions of parameters, we cannot solve $\\nabla \\mathcal{L}(\\theta) = 0$ in closed form.

Instead, **Gradient Descent** starts at random parameters and repeatedly takes small steps downhill:

$$
\\theta_{t+1} = \\theta_t - \\eta \\, \\nabla_\\theta \\mathcal{L}(\\theta_t)
$$

where $\\eta > 0$ is the **learning rate** (step size).

{{diagram:gradient-descent-curve}}

## Why the Minus Sign Matters

For a 1D function $\\mathcal{L}(w)$:
- If the derivative $\\frac{d\\mathcal{L}}{dw} > 0$, the curve slopes upward to the right, so we subtract to move **left**.
- If $\\frac{d\\mathcal{L}}{dw} < 0$, the curve slopes downward to the right, so subtracting a negative moves **right**.

## Choosing the Learning Rate $\\eta$

| Learning Rate | Behavior During Training |
| :--- | :--- |
| **Too small** ($10^{-6}$) | Smooth loss curve, but painfully slow convergence |
| **Well-tuned** ($10^{-2}$–$10^{-3}$) | Rapid initial drop followed by steady settling |
| **Too large** ($> 1.0$) | Overshoots the valley; loss oscillates or explodes to \`NaN\` |

## Batch vs. Mini-Batch vs. Stochastic

1. **Full-Batch GD:** Uses all $N$ training examples per step. Exact gradient, but way too slow on large datasets.
2. **Stochastic GD (batch = 1):** Fast updates, but very noisy.
3. **Mini-Batch SGD (e.g., 32–256 samples):** Computes an average gradient over a small random batch:

$$
g_t = \\frac{1}{|B|} \\sum_{i \\in B} \\nabla_\\theta \\ell(f_\\theta(x_i), y_i)
$$

Mini-batches saturate GPU/CPU matrix hardware efficiently while injecting mild gradient noise that often improves generalization.

## Run Gradient Descent in Python

\`\`\`python
# Minimize L(w) = (w - 4)^2 + 2
w = -3.0
lr = 0.25

for step in range(1, 9):
    loss = (w - 4.0) ** 2 + 2.0
    grad = 2.0 * (w - 4.0)
    w = w - lr * grad
    print(f"step={step} | w={w:.4f} | grad={grad:.4f} | loss={loss:.4f}")
\`\`\`
`,
  knowledgeChecks: [
    {
      id: 'gd-kc-1',
      question: 'At parameter w = 2, the gradient dL/dw is -6.0 and learning rate η = 0.1. What is the updated w?',
      options: ['1.4', '2.6', '-0.6', '2.0'],
      correctIndex: 1,
      explanation: 'w_new = w - η * grad = 2 - 0.1 * (-6.0) = 2 + 0.6 = 2.6. A negative gradient means moving right decreases loss.',
    },
    {
      id: 'gd-kc-2',
      question: 'Why is mini-batch SGD preferred over full-batch gradient descent for Deep Learning?',
      options: [
        'It guarantees finding the global minimum in 1 step',
        'It eliminates the need for a learning rate',
        'It gives frequent parameter updates and fits vector hardware memory',
        'It avoids computing derivatives altogether',
      ],
      correctIndex: 2,
      explanation: 'Mini-batches fit comfortably in memory, vectorize cleanly, and update weights thousands of times per epoch.',
    },
  ],
};
