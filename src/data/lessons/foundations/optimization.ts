import type { Lesson } from '../../../types/curriculum';

export const optimizationLesson: Lesson = {
  id: 'optimization',
  moduleId: 'ml-fundamentals',
  title: 'Optimization',
  subtitle: 'Convex vs. non-convex landscapes, conditioning, saddle points, momentum, and LR schedules',
  estimatedMinutes: 9,
  difficulty: 'Intermediate',
  prerequisites: ['Gradient Descent'],
  summary:
    'Go beyond basic gradient descent to understand why optimization slows down in practice—Hessian curvature, saddle points, ill-conditioned ravines, momentum damping, gradient clipping, and cosine learning rate schedules.',
  keyTakeaways: [
    'Convex objectives guarantee a single global minimum, whereas deep neural networks navigate non-convex landscapes dominated by saddle points rather than poor local minima.',
    'The Hessian condition number κ = λ_max / λ_min dictates how fast vanilla gradient descent converges; large κ creates narrow ravines where GD zig-zags violently.',
    'Classical (Polyak) momentum accumulates an exponentially weighted velocity of past gradients, canceling transverse oscillations while accelerating along flat valley floors.',
    'Warmup + cosine decay schedules and gradient norm clipping stabilize early training and help parameters settle into flatter, better-generalizing minima.',
  ],
  content: `## Core Intuition: Why Plain Gradient Descent Struggles

In 1D, following $-\\eta \\nabla \\mathcal{L}(w)$ downhill looks effortless. In high-dimensional neural networks ($d \\sim 10^6$ to $10^{11}$), the loss surface is rarely a symmetric bowl. Instead, it resembles a tortuous mountain range full of **narrow canyons** (steep in one direction, nearly flat in another), **flat plateaus**, and **saddle points** where gradients momentarily vanish without being a minimum.

Understanding the **geometry** of the loss surface explains why learning rate tuning alone fails—and why momentum, normalization, clipping, and learning rate schedules are universal in modern training.

## Math & Landscape Geometry

### 1. Convex vs. Non-Convex Landscapes & Saddle Points

A function $f(\\mathbf{w})$ is **convex** if every chord lies above the graph: $f(\\lambda \\mathbf{x} + (1-\\lambda)\\mathbf{y}) \\le \\lambda f(\\mathbf{x}) + (1-\\lambda)f(\\mathbf{y})$. Linear and logistic regression (with $L_2$ regularization) are convex: any point with $\\nabla f(\\mathbf{w}^*) = \\mathbf{0}$ is the **unique global minimum**.

Neural networks are **non-convex** due to compositions and permutation symmetries. At a stationary point where $\\nabla \\mathcal{L}(\\mathbf{w}) = \\mathbf{0}$, the **Hessian eigenvalues** $\\lambda_1, \\dots, \\lambda_d$ of $H_{ij} = \\frac{\\partial^2 \\mathcal{L}}{\\partial w_i \\partial w_j}$ classify the geometry:

| Stationary Point ($\\nabla \\mathcal{L} = 0$) | Hessian Eigenvalues | Behavior |
| :--- | :--- | :--- |
| **Local Minimum** | All $\\lambda_i > 0$ | Curves upward in every direction |
| **Local Maximum** | All $\\lambda_i < 0$ | Curves downward in every direction |
| **Saddle Point** | Mixed signs (some $\\lambda_i > 0$, some $\\lambda_j < 0$) | Minimum along some axes, maximum along others |

In $d$ dimensions, for a stationary point to be a true local minimum, *all* $d$ eigenvalues must independently be positive—exponentially rare for large $d$. Consequently, high-dimensional deep learning landscapes are dominated by **saddle points**, which stochastic mini-batch noise helps kick parameters off of.

### 2. Conditioning & Ravine Zig-Zagging

Consider a simple quadratic bowl $\\mathcal{L}(\\mathbf{w}) = \\frac{1}{2} \\mathbf{w}^\\top H \\mathbf{w}$ with largest curvature $\\lambda_{\\max}$ and smallest curvature $\\lambda_{\\min} > 0$. Its **condition number** is:

$$
\\kappa = \\frac{\\lambda_{\\max}}{\\lambda_{\\min}} \\ge 1
$$

- Gradient descent remains stable only if $\\eta < \\frac{2}{\\lambda_{\\max}}$.
- At that maximum safe step size, progress along the shallow valley ($\\lambda_{\\min}$) moves at rate $\\sim 1 - \\frac{2}{\\kappa}$, requiring $O(\\kappa)$ steps to converge.
- When $\\kappa$ is large (e.g., $\\kappa = 100$ from unscaled features or deep ill-conditioned layers), vanilla GD bounces back and forth across the steep walls while barely creeping toward the minimum!

### 3. Polyak (Heavy-Ball) Momentum

Momentum introduces a velocity vector $\\mathbf{v}_t$ that averages recent gradients with decay factor $\\beta \\in [0, 1)$ (commonly $\\beta = 0.9$):

$$
\\mathbf{v}_{t+1} = \\beta \\mathbf{v}_t + \\nabla_{\\mathbf{w}} \\mathcal{L}(\\mathbf{w}_t), \\qquad \\mathbf{w}_{t+1} = \\mathbf{w}_t - \\eta \\, \\mathbf{v}_{t+1}
$$

- **Across steep ravine walls:** Alternating $+g$ and $-g$ gradient components cancel out in $\\mathbf{v}_t$, damping oscillations.
- **Along the gentle valley floor:** Consistent small gradients reinforce each other up to $\\frac{1}{1 - \\beta} = 10\\times$ steady-state speed (for $\\beta = 0.9$), cutting iterations from $O(\\kappa)$ down to $O(\\sqrt{\\kappa})$.

### 4. Warmup, Cosine Decay & Gradient Clipping

- **Linear Warmup:** Starts with a tiny $\\eta$ for the first few hundred steps so early, random gradients don't destabilize adaptive statistics or BatchNorm/LayerNorm scales.
- **Cosine Decay:** Smoothly anneals $\\eta_t$ from $\\eta_{\\max}$ down to $\\eta_{\\min}$ over $T$ steps:
  $$
  \\eta_t = \\eta_{\\min} + \\frac{1}{2}(\\eta_{\\max} - \\eta_{\\min})\\left(1 + \\cos\\left(\\frac{\\pi t}{T}\\right)\\right)
  $$
- **Global Gradient Norm Clipping:** Rescales the entire gradient vector if $\\|\\mathbf{g}\\|_2 > \\tau$ (e.g., $\\tau = 1.0$) via $\\mathbf{g} \\leftarrow \\mathbf{g} \\cdot \\frac{\\tau}{\\|\\mathbf{g}\\|_2}$, preventing rare bad mini-batches or steep cliffs from blowing up weights while preserving gradient direction.

## Runnable Python Implementation

\`\`\`python
import numpy as np

# Ill-conditioned 2D quadratic ravine: L(w1, w2) = 0.5 * (1 * w1^2 + 25 * w2^2)
# Condition number kappa = 25 / 1 = 25. Global minimum is at (0, 0).
def loss_fn(w: np.ndarray) -> float:
    return float(0.5 * (w[0] ** 2 + 25.0 * (w[1] ** 2)))

def grad_fn(w: np.ndarray) -> np.ndarray:
    return np.array([w[0], 25.0 * w[1]], dtype=np.float64)

w_start = np.array([10.0, 2.0], dtype=np.float64)
lr = 0.06  # Safe for lambda_max=25 (stability limit is 2/25 = 0.08)

# 1. Vanilla Gradient Descent
w_gd = w_start.copy()
for _ in range(40):
    w_gd = w_gd - lr * grad_fn(w_gd)

# 2. Polyak Momentum (beta = 0.8)
w_mom = w_start.copy()
v = np.zeros_like(w_mom)
beta = 0.8
for _ in range(40):
    v = beta * v + grad_fn(w_mom)
    w_mom = w_mom - lr * v

print(f"After 40 steps | Vanilla GD loss : {loss_fn(w_gd):.6f} | w = {np.round(w_gd, 4)}")
print(f"After 40 steps | Momentum GD loss: {loss_fn(w_mom):.6f} | w = {np.round(w_mom, 4)}")

# 3. Cosine annealing learning rate schedule with linear warmup
def lr_schedule(step: int, total_steps: int = 100, warmup: int = 10, lr_max: float = 1e-3, lr_min: float = 1e-5) -> float:
    if step < warmup:
        return lr_max * (step + 1) / warmup
    progress = (step - warmup) / max(1, total_steps - warmup)
    return lr_min + 0.5 * (lr_max - lr_min) * (1.0 + np.cos(np.pi * progress))

sample_steps = [0, 4, 9, 50, 99]
print("Warmup + Cosine LR:", {s: round(float(lr_schedule(s)), 6) for s in sample_steps})
\`\`\`

## Common Pitfalls & Engineering Notes

- **Unscaled Features Inflating $\\kappa$:** If feature $x_1 \\in [0, 1]$ and feature $x_2 \\in [0, 10{,}000]$, the loss Hessian's condition number blows up by $\\sim 10^8$. Always standardize inputs (and normalize internal activations) before tuning optimizers.
- **Confusing Saddle-Point Stalling with Convergence:** Watching training loss plateau early does *not* guarantee a minimum—gradients near saddle points become tiny before picking up speed again. Momentum and mini-batch noise help escape flat regions.
- **Clipping Each Parameter Elementwise vs. Global Norm:** Elementwise \`clip(g, -1, 1)\` changes the **direction** of the gradient vector, whereas global norm clipping scales all components uniformly by $\\tau / \\|\\mathbf{g}\\|_2$, preserving the true steepest-descent direction.
- **Decaying Learning Rate Too Early:** Dropping $\\eta$ to near zero before the optimizer crosses initial plateaus freezes parameters in suboptimal regions. Pair a brief warmup with a decay schedule matched to the full training horizon $T$.
`,
  knowledgeChecks: [
    {
      id: 'opt-kc-1',
      question:
        'Suppose a 2D quadratic loss has Hessian eigenvalues λ_max = 100 and λ_min = 1 (condition number κ = 100). What causes vanilla gradient descent to converge slowly here?',
      options: [
        'The global minimum does not exist when κ > 1',
        'The step size η is constrained to < 2/λ_max = 0.02 to prevent divergence along the steep axis, making progress along the shallow λ_min axis painfully slow',
        'Gradients point toward the maximum rather than the minimum when κ > 1',
        'The Hessian becomes non-symmetric',
      ],
      correctIndex: 1,
      explanation:
        'Stability along the sharpest curvature axis limits η < 2/λ_max = 0.02. That tiny step size moves very slowly along the shallow λ_min = 1 direction while oscillating across the steep walls.',
    },
    {
      id: 'opt-kc-2',
      question:
        'At a stationary point where ∇L(w) = 0, the Hessian matrix has eigenvalues {+4.2, +0.8, -1.5, +2.1}. What kind of point is w?',
      options: [
        'A strict local minimum',
        'A strict local maximum',
        'A saddle point',
        'An inflection-free global minimum',
      ],
      correctIndex: 2,
      explanation:
        'Mixed positive and negative Hessian eigenvalues mean the loss curves upward along some directions and downward along at least one direction—the exact definition of a saddle point.',
    },
    {
      id: 'opt-kc-3',
      question:
        'How does Polyak momentum v_{t+1} = β v_t + ∇L(w_t) help in a narrow, ill-conditioned valley?',
      options: [
        'It computes the exact inverse Hessian at every step',
        'Opposite-sign gradients across the steep valley walls cancel in the velocity average, while consistent small gradients along the valley floor accumulate',
        'It freezes parameters whenever the loss increases',
        'It eliminates the need to choose a learning rate η',
      ],
      correctIndex: 1,
      explanation:
        'Exponentially averaging past gradients cancels high-frequency oscillations (opposite signs across walls) and amplifies persistent low-curvature directions by up to 1/(1 - β).',
    },
  ],
};
