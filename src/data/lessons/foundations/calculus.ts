import type { Lesson } from '../../../types/curriculum';

export const calculusLesson: Lesson = {
  id: 'calculus',
  moduleId: 'math-foundations',
  title: 'Calculus',
  subtitle: 'Partial derivatives, gradients, directional slopes, Jacobians, and numerical checks',
  estimatedMinutes: 8,
  difficulty: 'Foundational',
  prerequisites: ['Linear Algebra'],
  summary:
    'Learn how multivariate calculus measures sensitivity in high-dimensional parameter spaces—from partial derivatives and gradients to directional slopes, Jacobians, and finite-difference gradient checking.',
  keyTakeaways: [
    'A partial derivative ∂f/∂x_i measures the instantaneous rate of change along coordinate axis x_i while holding all other variables fixed.',
    'The gradient vector ∇f(x) stacks all partial derivatives and points in the direction of steepest local ascent.',
    'The directional derivative D_u f(x) = ∇f(x) · u projects the gradient onto any unit direction u, explaining why −∇f gives steepest descent.',
    'For vector-valued layers f: R^n -> R^m, all first-order derivatives form the m × n Jacobian matrix, verifiable via central finite differences.',
  ],
  content: `## Core Intuition: Sensitivity on High-Dimensional Surfaces

Training a neural network requires answering one question millions of times: *"If I nudge parameter $w_i$ by a tiny amount $\\epsilon$, how much—and in which direction—does the loss $\\mathcal{L}$ change?"*

Calculus provides the exact local answer. In 1D, the derivative $f'(x)$ is the slope of the tangent line. In $d$ dimensions, a neural loss surface $\\mathcal{L}(\\mathbf{w})$ has $d$ orthogonal axes, and calculus packs every axis-aligned slope into a single geometric arrow called the **gradient**.

## Math & Multivariate Derivatives

### 1. Partial Derivatives & the Gradient Vector

For a scalar-valued function $f(\\mathbf{x}) : \\mathbb{R}^d \\to \\mathbb{R}$, the **$i$-th partial derivative** perturbs only $x_i$ while freezing every other coordinate $x_{j \\neq i}$:

$$
\\frac{\\partial f}{\\partial x_i}(\\mathbf{x}) = \\lim_{h \\to 0} \\frac{f(\\mathbf{x} + h\\mathbf{e}_i) - f(\\mathbf{x})}{h}
$$

Stacking all $d$ partial derivatives into a column vector produces the **gradient** $\\nabla_{\\mathbf{x}} f(\\mathbf{x}) \\in \\mathbb{R}^d$:

$$
\\nabla_{\\mathbf{x}} f(\\mathbf{x}) = \\begin{bmatrix} \\frac{\\partial f}{\\partial x_1} & \\frac{\\partial f}{\\partial x_2} & \\cdots & \\frac{\\partial f}{\\partial x_d} \\end{bmatrix}^\\top
$$

**Worked Example:** Let $f(w_1, w_2) = 3w_1^2 + 2w_1 w_2 + 5w_2$.
- Holding $w_2$ constant: $\\frac{\\partial f}{\\partial w_1} = 6w_1 + 2w_2$
- Holding $w_1$ constant: $\\frac{\\partial f}{\\partial w_2} = 2w_1 + 5$
- At $(w_1, w_2) = (1, -2)$: $\\nabla f(1, -2) = [6(1) + 2(-2),\\; 2(1) + 5]^\\top = [2,\\; 7]^\\top$.

### 2. Directional Derivatives & Why $-\\nabla f$ Minimizes Loss

Suppose we move from $\\mathbf{x}$ in any unit direction $\\mathbf{u}$ ($\\|\\mathbf{u}\\|_2 = 1$). By the first-order Taylor expansion:

$$
f(\\mathbf{x} + \\epsilon \\mathbf{u}) \\approx f(\\mathbf{x}) + \\epsilon \\, (\\nabla f(\\mathbf{x}) \\cdot \\mathbf{u})
$$

The slope along $\\mathbf{u}$ is the **directional derivative**:

$$
D_{\\mathbf{u}} f(\\mathbf{x}) = \\nabla f(\\mathbf{x}) \\cdot \\mathbf{u} = \\|\\nabla f(\\mathbf{x})\\|_2 \\, \\underbrace{\\|\\mathbf{u}\\|_2}_{=1} \\cos(\\theta)
$$

- When $\\mathbf{u} = +\\frac{\\nabla f}{\\|\\nabla f\\|_2}$ ($\\theta = 0^\\circ$, $\\cos \\theta = +1$), the function increases fastest (**steepest ascent**).
- When $\\mathbf{u} = -\\frac{\\nabla f}{\\|\\nabla f\\|_2}$ ($\\theta = 180^\\circ$, $\\cos \\theta = -1$), the function decreases fastest (**steepest descent**).
- When $\\mathbf{u} \\perp \\nabla f$ ($\\theta = 90^\\circ$), the slope is $0$ (walking along a contour line).

### 3. Jacobians & Curvature (Hessian)

When a neural layer maps vectors to vectors $\\mathbf{f}(\\mathbf{x}) : \\mathbb{R}^n \\to \\mathbb{R}^m$, each output component $f_i$ has $n$ partial derivatives, forming the $m \\times n$ **Jacobian matrix**:

$$
J_{ij} = \\frac{\\partial f_i}{\\partial x_j}, \\qquad J \\in \\mathbb{R}^{m \\times n}
$$

For a linear layer $\\mathbf{f}(\\mathbf{x}) = W\\mathbf{x} + \\mathbf{b}$ with $W \\in \\mathbb{R}^{m \\times n}$, the Jacobian is simply $J = W$. Meanwhile, the second derivatives of a scalar loss form the symmetric $d \\times d$ **Hessian matrix** $H_{ij} = \\frac{\\partial^2 \\mathcal{L}}{\\partial w_i \\partial w_j}$, which measures local curvature (flat plateaus vs. sharp valleys).

### 4. Numerical Gradient Checking

Before trusting a custom backward pass, compare analytic gradients against **central finite differences**:

$$
\\frac{\\partial f}{\\partial x_i} \\approx \\frac{f(\\mathbf{x} + \\epsilon \\mathbf{e}_i) - f(\\mathbf{x} - \\epsilon \\mathbf{e}_i)}{2\\epsilon}
$$

Central differences cancel the $O(\\epsilon)$ error term of one-sided differences, achieving $O(\\epsilon^2)$ accuracy (typically $\\epsilon = 10^{-5}$ in float64).

| Formula | Approximation Error | Optimal $\\epsilon$ (float64) | Notes |
| :--- | :---: | :---: | :--- |
| **Forward Diff** $\\frac{f(x+\\epsilon)-f(x)}{\\epsilon}$ | $O(\\epsilon)$ | $\\sim 10^{-8}$ | Biased on curved surfaces |
| **Central Diff** $\\frac{f(x+\\epsilon)-f(x-\\epsilon)}{2\\epsilon}$ | $O(\\epsilon^2)$ | $\\sim 10^{-5}$ | Gold standard for gradcheck |

## Runnable Python Implementation

\`\`\`python
import numpy as np

# Scalar objective: f(w) = 0.5 * w^T A w - b^T w + 0.1 * sum(w^4)
A = np.array([[4.0, 1.0, 0.0],
              [1.0, 3.0, -0.5],
              [0.0, -0.5, 2.0]])
b = np.array([1.0, -2.0, 0.5])

def f(w: np.ndarray) -> float:
    return float(0.5 * (w @ A @ w) - (b @ w) + 0.1 * np.sum(w ** 4))

def grad_analytic(w: np.ndarray) -> np.ndarray:
    # Since A is symmetric, grad(0.5 * w^T A w) = A @ w
    return (A @ w) - b + 0.4 * (w ** 3)

def grad_numerical(func, w: np.ndarray, eps: float = 1e-5) -> np.ndarray:
    grad = np.zeros_like(w, dtype=np.float64)
    for i in range(len(w)):
        e_i = np.zeros_like(w)
        e_i[i] = eps
        grad[i] = (func(w + e_i) - func(w - e_i)) / (2.0 * eps)
    return grad

w0 = np.array([0.8, -1.2, 0.5], dtype=np.float64)
g_ana = grad_analytic(w0)
g_num = grad_numerical(f, w0)

rel_err = np.linalg.norm(g_ana - g_num) / (np.linalg.norm(g_ana) + np.linalg.norm(g_num))
print("Analytic gradient :", np.round(g_ana, 6))
print("Numerical gradient:", np.round(g_num, 6))
print("Relative error    :", f"{rel_err:.2e}")

# Verify directional derivative along an arbitrary unit direction u
u = np.array([1.0, 2.0, -1.0])
u = u / np.linalg.norm(u)
dir_deriv_exact = float(g_ana @ u)
dir_deriv_num = (f(w0 + 1e-5 * u) - f(w0 - 1e-5 * u)) / 2e-5
print("Directional slope exact vs num:", round(dir_deriv_exact, 6), "vs", round(dir_deriv_num, 6))
\`\`\`

## Common Pitfalls & Engineering Notes

- **Gradient Checking in \`float32\`:** In 32-bit floats (machine epsilon $\\approx 1.2 \\times 10^{-7}$), small $\\epsilon$ values like $10^{-6}$ suffer severe catastrophic cancellation in $f(x+\\epsilon) - f(x-\\epsilon)$. Always run gradient checks in **\`float64\`** with $\\epsilon \\approx 10^{-5}$.
- **Non-Differentiable Kinks (ReLU):** Functions like $\\text{ReLU}(z) = \\max(0, z)$ have a sharp corner at $z = 0$ where left and right derivatives differ ($0$ vs. $1$). Finite-difference checks across $z = 0$ can falsely flag a bug; test inputs away from kinks.
- **Confusing Gradient Shape with Output Shape:** The gradient $\\nabla_{\\mathbf{w}} \\mathcal{L}$ of a scalar loss **always** has the exact same shape as $\\mathbf{w}$, whereas the Jacobian of a vector-valued map $\\mathbb{R}^n \\to \\mathbb{R}^m$ has shape $(m, n)$.
- **Local Linearity Assumption:** The gradient only guarantees decrease for **infinitesimally small** steps. Taking a large step $\\eta$ along $-\\nabla \\mathcal{L}$ can overshoot a narrow valley where second-order Hessian curvature is high.
`,
  knowledgeChecks: [
    {
      id: 'calc-kc-1',
      question:
        'For f(x, y) = x²y + 3y², what is the gradient vector ∇f(2, -1)?',
      options: ['[4, -2]', '[-4, -2]', '[-4, 10]', '[2, -6]'],
      correctIndex: 1,
      explanation:
        '∂f/∂x = 2xy = 2(2)(-1) = -4, and ∂f/∂y = x² + 6y = 4 + 6(-1) = -2. Therefore ∇f(2, -1) = [-4, -2].',
    },
    {
      id: 'calc-kc-2',
      question:
        'At a point w, the loss gradient is ∇L(w) = [3, 4]. Which unit direction u produces the steepest decrease in loss, and what is the directional derivative D_u L(w)?',
      options: [
        'u = [3/5, 4/5], D_u L = +5',
        'u = [-3/5, -4/5], D_u L = -5',
        'u = [-4/5, 3/5], D_u L = 0',
        'u = [-3, -4], D_u L = -25',
      ],
      correctIndex: 1,
      explanation:
        'The norm ||∇L|| = sqrt(3² + 4²) = 5. Steepest descent follows the unit vector opposite the gradient: u = -∇L / ||∇L|| = [-3/5, -4/5], giving directional derivative ∇L · u = -5.',
    },
    {
      id: 'calc-kc-3',
      question:
        'Why is central finite difference (f(x+ε) - f(x-ε)) / (2ε) preferred over forward difference (f(x+ε) - f(x)) / ε when checking custom gradients?',
      options: [
        'It eliminates the need to evaluate f twice',
        'It works even when f is discontinuous',
        'Odd-order Taylor error terms cancel, improving accuracy from O(ε) to O(ε²)',
        'It automatically computes the Hessian matrix at the same time',
      ],
      correctIndex: 2,
      explanation:
        'In the Taylor expansions of f(x+ε) and f(x-ε), the O(ε²) curvature terms have the same sign and cancel upon subtraction, leaving only O(ε³)/(2ε) = O(ε²) truncation error.',
    },
  ],
};
