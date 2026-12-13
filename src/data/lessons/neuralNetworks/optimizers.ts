import type { Lesson } from '../../../types/curriculum';

export const optimizersLesson: Lesson = {
  id: 'optimizers',
  moduleId: 'neural-networks',
  title: 'Optimizers',
  subtitle: 'SGD+Momentum, RMSProp, Adam, and decoupled weight decay (AdamW)',
  estimatedMinutes: 9,
  difficulty: 'Intermediate',
  prerequisites: ['Gradient Descent', 'Backpropagation'],
  summary:
    'Trace the evolution from Momentum to RMSProp, Adam, and AdamW—understanding how adaptive per-parameter learning rates tame uneven gradient scales, why bias correction matters in step 1, and why AdamW decouples weight decay from adaptive scaling.',
  keyTakeaways: [
    'SGD + Momentum smooths noisy gradients using a single velocity buffer, cutting ravine oscillations while using only 1× extra optimizer state per parameter.',
    'RMSProp divides each parameter update by an exponential moving average of recent squared gradients, equalizing step sizes across sparse and dense features.',
    'Adam combines Momentum (1st moment m_t) and RMSProp (2nd moment v_t) with zero-initialization bias correction m_hat = m_t / (1 - beta_1^t) and v_hat = v_t / (1 - beta_2^t).',
    'AdamW decouples L2 weight decay from the adaptive gradient denominator, preventing weights with large historical gradients from being under-regularized.',
  ],
  content: `## 1. Mental Model & Failure Mode: Why One Global Step Size Breaks Deep Nets

Imagine hiking down a steep, narrow canyon: the canyon walls are $1000\\times$ steeper than the gentle valley floor leading to the exit. With vanilla Gradient Descent, a learning rate $\\eta$ small enough not to bounce violently off the walls creeps agonizingly along the valley floor; a larger $\\eta$ explodes off the steep walls.

**Two failure modes in modern deep nets:**
1. **Pathological Curvature & Sparse Gradients:** Rare embedding tokens and normalization gains experience vastly different gradient magnitudes than dense projection weights.
2. **Coupled L2 Bug in Classic Adam:** Adding $\\frac{\\lambda}{2}\\|\\theta\\|_2^2$ directly into the loss pushes $\\lambda \\theta$ through Adam's $1/\\sqrt{\\hat{v}_t}$ denominator, accidentally shrinking weight decay on high-gradient weights—fixed by **AdamW**'s decoupled decay.

## 2. Step-by-Step Tensor Shape Trace

For any parameter tensor $\\theta$ of shape \`(D_out, D_in)\`—for example, a ViT MLP projection \`W1\` of shape \`(3072, 768)\` ($2.36\\text{M}$ params)—an optimizer maintains state tensors of the **exact same shape**:

1. **Gradient tensor $g_t = \\nabla_W \\mathcal{L}$:** \`(3072, 768)\`
2. **SGD + Momentum ($1\\times$ state):** velocity buffer $v_t$ \`(3072, 768)\` $\\to$ $9.4\\text{ MB}$ in FP32.
3. **Adam / AdamW ($2\\times$ state):** first moment $m_t$ \`(3072, 768)\` + second moment $v_t$ \`(3072, 768)\` $\\to$ $18.9\\text{ MB}$ in FP32 (plus $9.4\\text{ MB}$ master weights in mixed precision!).
4. **Parameter update:** elementwise $\\theta_t$ \`(3072, 768)\` updated in place without changing tensor shape.

| Optimizer | Extra State / Param | Effective Update | Typical Hyperparams |
| :--- | :---: | :--- | :--- |
| **SGD + Momentum** | $1\\times$ ($v_t$) | $\\theta_t = \\theta_{t-1} - \\eta v_t$ | $\\beta = 0.9$ |
| **RMSProp** | $1\\times$ ($s_t$) | $\\theta_t = \\theta_{t-1} - \\frac{\\eta}{\\sqrt{s_t} + \\epsilon} g_t$ | $\\rho = 0.99, \\epsilon = 10^{-8}$ |
| **Adam** | $2\\times$ ($m_t, v_t$) | $\\theta_t = \\theta_{t-1} - \\frac{\\eta}{\\sqrt{\\hat{v}_t} + \\epsilon} \\hat{m}_t$ | $\\beta_1=0.9, \\beta_2=0.999$ |
| **AdamW** | $2\\times$ ($m_t, v_t$) | $\\theta_t = (1 - \\eta\\lambda)\\theta_{t-1} - \\frac{\\eta}{\\sqrt{\\hat{v}_t} + \\epsilon} \\hat{m}_t$ | $\\beta_1=0.9, \\beta_2=0.95/0.999, \\lambda=0.05$ |

## 3. Annotated Mathematics

**AdamW** (Loshchilov & Hutter, 2019) updates every parameter tensor $\\theta \\in \\mathbb{R}^{\\text{shape}}$ at step $t \\ge 1$:

$$
m_t = \\beta_1 m_{t-1} + (1 - \\beta_1) g_t, \\qquad v_t = \\beta_2 v_{t-1} + (1 - \\beta_2) g_t^2
$$

$$
\\hat{m}_t = \\frac{m_t}{1 - \\beta_1^t}, \\qquad \\hat{v}_t = \\frac{v_t}{1 - \\beta_2^t}, \\qquad \\theta_t = (1 - \\eta \\lambda)\\,\\theta_{t-1} - \\eta \\frac{\\hat{m}_t}{\\sqrt{\\hat{v}_t} + \\epsilon}
$$

- $g_t = \\nabla_\\theta \\mathcal{L}(\\theta_{t-1})$: raw gradient tensor matching $\\theta$'s exact shape (without coupled $\\lambda \\theta_{t-1}$).
- $m_t, v_t$: exponential moving averages of gradient (1st moment) and elementwise squared gradient (2nd uncentered moment), initialized at $0$.
- $(1 - \\beta_1^t), (1 - \\beta_2^t)$: **zero-init bias corrections**—without dividing by $1 - 0.999^1 = 0.001$ at $t=1$, $v_1$ would underestimate the true gradient variance by $1000\\times$.
- $(1 - \\eta \\lambda)\\theta_{t-1}$: **decoupled weight decay**, shrinking weights uniformly at rate $\\eta \\lambda$ outside the adaptive $1 / \\sqrt{\\hat{v}_t}$ scaling.

## 4. Minimal PyTorch & Research Tradeoffs

\`\`\`python
import numpy as np
import torch
import torch.nn as nn

# 1. NumPy: Adam vs. AdamW on ill-conditioned 2D ravine L(w) = 0.05 w1^2 + 50 w2^2
def grad_fn(w):
    return np.array([0.1 * w[0], 100.0 * w[1]], dtype=np.float64)

def run_adam(decoupled_wd: bool, steps: int = 60, wd: float = 0.05):
    w = np.array([6.0, 1.5], dtype=np.float64)
    m, v = np.zeros_like(w), np.zeros_like(w)
    b1, b2, lr, eps = 0.9, 0.999, 0.2, 1e-8
    for t in range(1, steps + 1):
        g = grad_fn(w) + (0.0 if decoupled_wd else wd * w)
        m = b1 * m + (1.0 - b1) * g
        v = b2 * v + (1.0 - b2) * (g ** 2)
        m_hat, v_hat = m / (1.0 - b1 ** t), v / (1.0 - b2 ** t)
        if decoupled_wd:
            w = w * (1.0 - lr * wd)
        w = w - lr * m_hat / (np.sqrt(v_hat) + eps)
    return w

print("Adam(L2) w:", np.round(run_adam(False), 4), "| AdamW w:", np.round(run_adam(True), 4))

# 2. PyTorch: Standard Transformer parameter grouping (no weight decay on biases/LayerNorm)
model = nn.Sequential(nn.Linear(128, 256), nn.LayerNorm(256), nn.GELU(), nn.Linear(256, 10))
decay_params = [p for n, p in model.named_parameters() if p.ndim >= 2]
nodecay_params = [p for n, p in model.named_parameters() if p.ndim < 2]
optimizer = torch.optim.AdamW(
    [{"params": decay_params, "weight_decay": 0.05}, {"params": nodecay_params, "weight_decay": 0.0}],
    lr=3e-4, betas=(0.9, 0.95),
)
print("AdamW param groups:", len(optimizer.param_groups))
\`\`\`

### Research & Engineering Takeaways
- **Memory Cost of AdamW:** Storing FP32 $m_t, v_t$ plus master weights consumes **12 bytes per parameter** in optimizer state alone (2–3× model weight memory)—driving 8-bit Adam, Adafactor, and ZeRO state sharding for large models.
- **SGD+Momentum vs. AdamW Generalization:** For ResNets on ImageNet/CIFAR, well-tuned SGD+Momentum with cosine decay often achieves ~0.5% higher test accuracy than AdamW, whereas ViTs and LLMs strongly require AdamW's per-parameter conditioning.
- **Exclude 1D Norms & Biases from Weight Decay:** Decaying LayerNorm $\\gamma$ or biases toward zero destabilizes feature scales; always split parameters by \`p.ndim >= 2\`.
`,
  knowledgeChecks: [
    {
      id: 'optz-kc-1',
      question:
        'Why does Adam apply bias corrections m_hat = m_t / (1 - β₁^t) and v_hat = v_t / (1 - β₂^t) during early training steps?',
      options: [
        'To convert gradients from float32 to float16',
        'Because m₀ and v₀ are initialized to 0, biasing early exponential moving averages strongly toward zero—especially for slow-decaying β₂ = 0.999',
        'To add L2 weight decay automatically',
        'To make the learning rate increase linearly toward infinity',
      ],
      correctIndex: 1,
      explanation:
        'At t = 1 with v₀ = 0 and β₂ = 0.999, the un-corrected v₁ = 0.001 g₁² severely underestimates the true second moment. Dividing by (1 - β₂^1) = 0.001 restores the unbiased scale g₁².',
    },
    {
      id: 'optz-kc-2',
      question:
        'How does AdamW differ mathematically from standard Adam with L2 regularization?',
      options: [
        'AdamW removes the first moment m_t to save memory',
        'AdamW decays weights directly (θ <- (1 - ηλ)θ) outside the adaptive 1/sqrt(v_hat) scaling, whereas Adam + L2 passes λθ into g_t so it gets scaled down by sqrt(v_hat)',
        'AdamW uses second-order Hessian inversion',
        'AdamW only works on convolutional layers',
      ],
      correctIndex: 1,
      explanation:
        'Decoupling weight decay ensures every weight shrinks proportionally by ηλ instead of having its decay attenuated by large historical gradients in sqrt(v_hat).',
    },
    {
      id: 'optz-kc-3',
      question:
        'For a 1-billion-parameter model trained in FP32, how many extra optimizer state floats does AdamW maintain compared to vanilla SGD without momentum?',
      options: [
        '0 extra floats',
        '1 billion extra floats (1× model size)',
        '2 billion extra floats (2× model size, for m_t and v_t)',
        '4 billion extra floats',
      ],
      correctIndex: 2,
      explanation:
        'Vanilla SGD stores no per-parameter state; SGD with momentum stores 1 buffer (velocity); Adam and AdamW store 2 buffers per parameter (first moment m_t and second moment v_t).',
    },
  ],
};
