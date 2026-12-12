import type { Challenge } from '../types/challenge';

export const CHALLENGES: Challenge[] = [
  {
    id: 'code-relu',
    title: 'Implement ReLU Activation',
    category: 'Coding',
    difficulty: 'Easy',
    estimatedMinutes: 4,
    relatedLessonId: 'backpropagation',
    tags: ['Activation', 'Python', 'List'],
    mode: 'python',
    prompt: `Write a function \`relu(values)\` that accepts a Python list of numbers (ints or floats) and returns a **new list** where every negative value is replaced with \`0\` (or \`0.0\`), while non-negative values stay unchanged.

$$
\\text{ReLU}(x) = \\max(0, x)
$$

Do not mutate the input list in place.`,
    starterCode: `def relu(values):
    # Return a new list with max(0, x) for each element
    pass

# Quick manual check
print(relu([-3.5, 0.0, 2.1, -0.1, 5]))
`,
    solutionCode: `def relu(values):
    return [x if x > 0 else 0 for x in values]
`,
    hints: [
      'Use a list comprehension over `values` so the original list stays untouched.',
      'For each element `x`, keep `x` when `x > 0`, otherwise emit `0`.',
    ],
    testCases: [
      {
        id: 't1',
        name: 'Mixed negative and positive values',
        testCode: `assert relu([-3, -0.5, 0, 2.5, 4]) == [0, 0, 0, 2.5, 4]`,
      },
      {
        id: 't2',
        name: 'All negative inputs',
        testCode: `assert relu([-10, -1, -0.001]) == [0, 0, 0]`,
      },
      {
        id: 't3',
        name: 'Does not mutate input list',
        testCode: `orig = [-2, 3]\nout = relu(orig)\nassert orig == [-2, 3] and out == [0, 3]`,
      },
    ],
    explanation: `ReLU ($\\max(0, x)$) introduces non-linearity in a single branchless comparison, avoids sigmoid saturation for $x > 0$, and produces sparse activations when negative pre-activations clamp to zero.`,
  },
  {
    id: 'code-softmax',
    title: 'Numerically Stable Softmax',
    category: 'Coding',
    difficulty: 'Medium',
    estimatedMinutes: 7,
    relatedLessonId: 'self-attention',
    tags: ['NumPy', 'Softmax', 'Stability'],
    mode: 'python',
    prompt: `Implement \`softmax(logits)\` using **NumPy** so it converts a 1D NumPy array (or Python list) of logits into probabilities that sum to \`1.0\`.

Your implementation **must remain numerically stable** even for very large logits (e.g., \`[1000, 1001, 999]\`) by subtracting \`np.max(logits)\` before calling \`np.exp\`.

$$
\\text{softmax}(z_i) = \\frac{e^{z_i - \\max(z)}}{\\sum_j e^{z_j - \\max(z)}}
$$`,
    starterCode: `import numpy as np

def softmax(logits):
    arr = np.asarray(logits, dtype=float)
    # Subtract max(arr) for numerical stability before np.exp
    pass

print(softmax([2.0, 1.0, 0.1]))
`,
    solutionCode: `import numpy as np

def softmax(logits):
    arr = np.asarray(logits, dtype=float)
    shifted = arr - np.max(arr)
    exps = np.exp(shifted)
    return exps / np.sum(exps)
`,
    hints: [
      'Subtracting a constant c from every logit multiplies numerator and denominator by e^(-c), leaving the ratio unchanged.',
      'Compute shifted = arr - np.max(arr), then exps = np.exp(shifted), then return exps / np.sum(exps).',
    ],
    testCases: [
      {
        id: 't1',
        name: 'Uniform logits produce equal probabilities',
        testCode: `out = softmax([1.0, 1.0, 1.0, 1.0])\nassert np.allclose(out, [0.25, 0.25, 0.25, 0.25])`,
      },
      {
        id: 't2',
        name: 'Probabilities sum to 1.0',
        testCode: `out = softmax([2.0, 1.0, -0.5])\nassert np.isclose(np.sum(out), 1.0) and out[0] > out[1] > out[2]`,
      },
      {
        id: 't3',
        name: 'No overflow on large logits [1000, 1001, 1000]',
        testCode: `out = softmax([1000.0, 1001.0, 1000.0])\nassert not np.any(np.isnan(out)) and np.isclose(np.sum(out), 1.0) and out[1] > out[0]`,
      },
    ],
    explanation: `Without subtracting $\\max(z)$, \`np.exp(1000)\` overflows IEEE-754 float64 to \`inf\`, producing \`inf / inf = nan\`. Shifting by $\\max(z)$ ensures every exponent is $\\le 0$, bounding \`exp\` cleanly inside $(0, 1]$.`,
  },
  {
    id: 'code-iou',
    title: 'Calculate Bounding Box IoU',
    category: 'Coding',
    difficulty: 'Medium',
    estimatedMinutes: 8,
    relatedLessonId: 'convolution',
    tags: ['Computer Vision', 'Object Detection', 'Geometry'],
    mode: 'python',
    prompt: `Implement \`compute_iou(box_a, box_b)\` where each box is \`[x1, y1, x2, y2]\` (top-left and bottom-right coordinates, with $x_2 \\ge x_1$ and $y_2 \\ge y_1$).

Return **Intersection over Union** as a float in $[0.0, 1.0]$. If the boxes do not overlap (or union area is 0), return \`0.0\`.

$$
\\text{IoU} = \\frac{\\text{Area}(A \\cap B)}{\\text{Area}(A) + \\text{Area}(B) - \\text{Area}(A \\cap B)}
$$`,
    starterCode: `def compute_iou(box_a, box_b):
    # box = [x1, y1, x2, y2]
    pass

print("Overlap IoU:", compute_iou([0, 0, 4, 4], [2, 2, 6, 6]))
`,
    solutionCode: `def compute_iou(box_a, box_b):
    inter_x1 = max(box_a[0], box_b[0])
    inter_y1 = max(box_a[1], box_b[1])
    inter_x2 = min(box_a[2], box_b[2])
    inter_y2 = min(box_a[3], box_b[3])

    inter_w = max(0.0, inter_x2 - inter_x1)
    inter_h = max(0.0, inter_y2 - inter_y1)
    inter_area = inter_w * inter_h

    area_a = max(0.0, box_a[2] - box_a[0]) * max(0.0, box_a[3] - box_a[1])
    area_b = max(0.0, box_b[2] - box_b[0]) * max(0.0, box_b[3] - box_b[1])
    union = area_a + area_b - inter_area

    if union <= 0.0:
        return 0.0
    return inter_area / union
`,
    hints: [
      'Intersection top-left is `(max(x1_a, x1_b), max(y1_a, y1_b))`, bottom-right is `(min(x2_a, x2_b), min(y2_a, y2_b))`.',
      'Clamp intersection width and height with `max(0.0, ...)` so disjoint boxes give 0 intersection area.',
    ],
    testCases: [
      {
        id: 't1',
        name: 'Identical boxes return 1.0',
        testCode: `assert abs(compute_iou([1, 1, 5, 5], [1, 1, 5, 5]) - 1.0) < 1e-6`,
      },
      {
        id: 't2',
        name: 'Partial overlap [0,0,4,4] & [2,2,6,6] -> 4 / 28',
        testCode: `assert abs(compute_iou([0, 0, 4, 4], [2, 2, 6, 6]) - (4.0 / 28.0)) < 1e-6`,
      },
      {
        id: 't3',
        name: 'Disjoint boxes return 0.0',
        testCode: `assert compute_iou([0, 0, 2, 2], [3, 3, 5, 5]) == 0.0`,
      },
    ],
    explanation: `IoU is the standard metric in object detection (NMS, mAP, GIoU loss). Clamping \`inter_w\` and \`inter_h\` at zero prevents negative widths from turning disjoint boxes into positive intersection areas.`,
  },
  {
    id: 'code-perceptron',
    title: 'Single Perceptron Step',
    category: 'Coding',
    difficulty: 'Easy',
    estimatedMinutes: 5,
    relatedLessonId: 'linear-algebra',
    tags: ['Perceptron', 'Neural Networks', 'Dot Product'],
    mode: 'python',
    prompt: `Implement \`perceptron_predict(x, weights, bias)\` for a binary step perceptron:

1. Compute the weighted sum $z = \\sum_i x_i w_i + b$.
2. Return \`1\` if $z \\ge 0$, else \`0\`.

Assume \`x\` and \`weights\` are equal-length lists of numbers and \`bias\` is a number.`,
    starterCode: `def perceptron_predict(x, weights, bias):
    # Compute dot product + bias and apply step threshold (>= 0 -> 1 else 0)
    pass

# Test AND gate weights
print(perceptron_predict([1, 1], [1.0, 1.0], -1.5))
print(perceptron_predict([1, 0], [1.0, 1.0], -1.5))
`,
    solutionCode: `def perceptron_predict(x, weights, bias):
    z = sum(xi * wi for xi, wi in zip(x, weights)) + bias
    return 1 if z >= 0 else 0
`,
    hints: [
      'Use `zip(x, weights)` inside `sum(...)` to compute the dot product cleanly.',
      'Return `1 if z >= 0 else 0`.',
    ],
    testCases: [
      {
        id: 't1',
        name: 'AND gate outputs 1 only for [1, 1]',
        testCode: `w, b = [1.0, 1.0], -1.5\nassert perceptron_predict([1, 1], w, b) == 1\nassert perceptron_predict([1, 0], w, b) == 0\nassert perceptron_predict([0, 0], w, b) == 0`,
      },
      {
        id: 't2',
        name: 'Boundary z == 0 returns 1',
        testCode: `assert perceptron_predict([2.0, -1.0], [1.0, 2.0], 0.0) == 1`,
      },
    ],
    explanation: `A single perceptron defines a linear hyperplane $\\mathbf{w}^\\top \\mathbf{x} + b = 0$. It can model linearly separable gates like AND and OR, but requires at least one hidden layer (MLP) to solve XOR.`,
  },
  {
    id: 'concept-activations',
    title: 'Why Non-Linear Activations Matter',
    category: 'Concept',
    difficulty: 'Easy',
    estimatedMinutes: 3,
    relatedLessonId: 'backpropagation',
    tags: ['MLP', 'Activations', 'Theory'],
    mode: 'choice',
    prompt: `Suppose you build a 10-layer neural network where every layer computes $h^{(l)} = W^{(l)} h^{(l-1)} + b^{(l)}$ with **no activation functions** (identity activation only).

What function class can this 10-layer network represent?`,
    options: [
      { id: 'a', label: 'Any continuous non-linear function, given enough hidden units' },
      { id: 'b', label: 'Only a single linear (affine) transformation of the input' },
      { id: 'c', label: 'Polynomial functions up to degree 10' },
      { id: 'd', label: 'Piecewise-linear functions with 10 regions' },
    ],
    correctOptionId: 'b',
    hints: [
      'Try expanding W_2 (W_1 x + b_1) + b_2 algebraically.',
      'A product of matrices is still just one matrix: W_eff = W_2 W_1.',
    ],
    explanation: `Composing linear maps always yields another linear map: $W_2(W_1 x + b_1) + b_2 = (W_2 W_1)x + (W_2 b_1 + b_2)$. Without non-linear activations (ReLU, GELU, Tanh), depth adds zero representational power over a single linear layer.`,
  },
  {
    id: 'concept-cnn-vit',
    title: 'CNN vs. Vision Transformer Inductive Bias',
    category: 'Concept',
    difficulty: 'Medium',
    estimatedMinutes: 4,
    relatedLessonId: 'self-attention',
    tags: ['CNN', 'ViT', 'Inductive Bias'],
    mode: 'choice',
    prompt: `Why do standard Vision Transformers (ViT) typically need larger pretraining datasets or stronger data augmentation than ResNets when trained from scratch on small image datasets?`,
    options: [
      { id: 'a', label: 'ViTs cannot process RGB color channels' },
      { id: 'b', label: 'CNNs have built-in spatial locality and translation equivariance, while ViT self-attention starts global and must learn spatial structure from data' },
      { id: 'c', label: 'ViTs do not use backpropagation during training' },
      { id: 'd', label: 'CNNs have zero learnable parameters in early layers' },
    ],
    correctOptionId: 'b',
    hints: [
      'Think about what a 3×3 convolution assumes about adjacent pixels vs. global all-to-all self-attention.',
      'Stronger inductive bias helps generalization in low-data regimes.',
    ],
    explanation: `Convolutions bake in 2D neighborhood locality and translation equivariance by design. ViT splits images into patches and applies global self-attention across all patches from layer 1, giving higher flexibility at huge scale but weaker spatial priors on small datasets.`,
  },
  {
    id: 'math-chain-rule',
    title: 'Compute the Chain Rule Gradient',
    category: 'Mathematics',
    difficulty: 'Easy',
    estimatedMinutes: 4,
    relatedLessonId: 'backpropagation',
    tags: ['Calculus', 'Chain Rule', 'Backprop'],
    mode: 'numeric',
    prompt: `Given the scalar computational graph:

$$
z = 2w + 1, \\qquad y = z^2
$$

Evaluate the derivative $\\frac{dy}{dw}$ at $w = 3$.`,
    placeholder: 'Enter a number (e.g. 28)',
    expectedAnswers: ['28', '28.0'],
    hints: [
      'By the chain rule: dy/dw = (dy/dz) · (dz/dw).',
      'First compute z when w = 3: z = 2(3) + 1 = 7. Then dy/dz = 2z and dz/dw = 2.',
    ],
    explanation: `At $w = 3$, we have $z = 2(3) + 1 = 7$. Then $\\frac{dy}{dz} = 2z = 14$ and $\\frac{dz}{dw} = 2$, so $\\frac{dy}{dw} = 14 \\times 2 = 28$.`,
  },
  {
    id: 'math-matmul-shapes',
    title: 'Attention Score Tensor Shape',
    category: 'Mathematics',
    difficulty: 'Medium',
    estimatedMinutes: 4,
    relatedLessonId: 'self-attention',
    tags: ['Linear Algebra', 'Transformers', 'Shapes'],
    mode: 'choice',
    prompt: `In Multi-Head Self-Attention, you have:
- Batch size $B = 8$
- Number of heads $H = 12$
- Sequence length $N = 64$
- Head dimension $d_k = 64$

If $Q$ and $K$ each have shape \`(8, 12, 64, 64)\`, what is the shape of the raw attention score tensor $Q K^\\top$ (transposing the last two dimensions of $K$)?`,
    options: [
      { id: 'a', label: '(8, 12, 64, 64)' },
      { id: 'b', label: '(8, 64, 12, 12)' },
      { id: 'c', label: '(8, 12, 768, 768)' },
      { id: 'd', label: '(12, 64, 64)' },
    ],
    correctOptionId: 'a',
    hints: [
      'Batched matmul broadcasts over leading dimensions (B, H) = (8, 12).',
      'The inner matmul multiplies (N, d_k) = (64, 64) by (d_k, N) = (64, 64).',
    ],
    explanation: `Batched matrix multiplication preserves leading dimensions \`(B, H) = (8, 12)\` and computes \`(N, d_k) @ (d_k, N) -> (N, N) = (64, 64)\`, giving \`(8, 12, 64, 64)\`—one $N \\times N$ token-to-token score matrix per head per batch item.`,
  },
  {
    id: 'debug-pytorch-shape',
    title: 'Fix the Broken PyTorch CNN Classifier',
    category: 'Debug',
    difficulty: 'Medium',
    estimatedMinutes: 5,
    relatedLessonId: 'convolution',
    tags: ['PyTorch', 'CNN', 'Shapes'],
    mode: 'choice',
    prompt: `A developer gets a \`RuntimeError: mat1 and mat2 shapes cannot be multiplied (16x800 and 512x10)\` when running a forward pass on \`32×32\` RGB images with \`batch_size = 16\`.

Inspect the PyTorch module below and identify the exact bug:`,
    codeSnippet: `class TinyCNN(nn.Module):
    def __init__(self):
        super().__init__()
        self.conv = nn.Conv2d(3, 32, kernel_size=3, padding=1)  # 32x32 -> 32x32
        self.pool = nn.MaxPool2d(2, 2)                          # 32x32 -> 16x16
        self.conv2 = nn.Conv2d(32, 32, kernel_size=3)           # 16x16 -> 14x14
        self.pool2 = nn.MaxPool2d(2, 2)                         # 14x14 -> 7x7 ... wait!
        self.fc = nn.Linear(512, 10)

    def forward(self, x):
        x = self.pool(F.relu(self.conv(x)))
        x = self.pool2(F.relu(self.conv2(x)))
        x = x.view(x.size(0), -1)
        return self.fc(x)`,
    options: [
      { id: 'a', label: '`nn.Conv2d(3, 32)` should take 1 input channel instead of 3' },
      { id: 'b', label: '`self.fc` expects 512 features, but after `conv2` (no padding) + `pool2` (5×5 with 32 channels), flattened size is 32 × 5 × 5 = 800 (not 512)' },
      { id: 'c', label: '`F.relu` cannot be called inside `forward()`' },
      { id: 'd', label: '`x.view(x.size(0), -1)` flattens the batch dimension away' },
    ],
    correctOptionId: 'b',
    hints: [
      'Look closely at the error message: mat1 is (16, 800) and mat2 is (512, 10).',
      'Divide 800 by 32 channels: 800 / 32 = 25 = 5 × 5!',
    ],
    explanation: `In PyTorch \`nn.Linear(in_features, out_features)\`, the incoming flattened tensor has \`800\` features (\`32 * 5 * 5\` or \`32 * 25\`), whereas \`self.fc\` was hardcoded to \`512\`. Using \`nn.LazyLinear(10)\`, computing the exact flattened dimension (\`800\` if 5×5, or \`1568\` if 7×7), or using \`nn.AdaptiveAvgPool2d((1, 1))\` prevents brittle shape mismatches.`,
  },
  {
    id: 'debug-numpy-broadcast',
    title: 'Debug NumPy Row-Wise Softmax Normalization',
    category: 'Debug',
    difficulty: 'Medium',
    estimatedMinutes: 6,
    relatedLessonId: 'linear-algebra',
    tags: ['NumPy', 'Broadcasting', 'Debugging'],
    mode: 'python',
    prompt: `The function \`row_normalize(X)\` below is supposed to divide each **row** of a 2D NumPy matrix \`X\` by its row sum so every row sums to \`1.0\`.

Right now, it crashes or normalizes across the wrong axis! Fix \`row_normalize(X)\` so all tests pass.`,
    starterCode: `import numpy as np

def row_normalize(X):
    X = np.asarray(X, dtype=float)
    # BUG: axis=0 sums columns, and missing keepdims breaks 2D broadcasting!
    row_sums = np.sum(X, axis=0)
    return X / row_sums

print(row_normalize([[1, 3], [2, 2], [4, 6]]))
`,
    solutionCode: `import numpy as np

def row_normalize(X):
    X = np.asarray(X, dtype=float)
    row_sums = np.sum(X, axis=1, keepdims=True)
    return X / row_sums
`,
    hints: [
      'For a 2D array of shape (N, D), summing across columns for each row uses `axis=1`.',
      'Pass `keepdims=True` so `row_sums` has shape `(N, 1)` instead of `(N,)`, allowing clean division into `(N, D)`.',
    ],
    testCases: [
      {
        id: 't1',
        name: 'Each row sums to 1.0 on non-square (3, 2) matrix',
        testCode: `out = row_normalize([[1, 3], [2, 2], [4, 6]])\nassert out.shape == (3, 2)\nassert np.allclose(out.sum(axis=1), [1.0, 1.0, 1.0])\nassert np.allclose(out[0], [0.25, 0.75])`,
      },
      {
        id: 't2',
        name: 'Works on square (2, 2) matrix without silent column bug',
        testCode: `out = row_normalize([[1, 3], [1, 1]])\nassert np.allclose(out, [[0.25, 0.75], [0.5, 0.5]])`,
      },
    ],
    explanation: `One of the subtlest NumPy bugs occurs on square matrices: dividing \`(N, N)\` by \`(N,)\` silently broadcasts across **columns** instead of raising a shape error! Always use \`axis=-1, keepdims=True\` when normalizing row vectors.`,
  },
  {
    id: 'research-resnet-skip',
    title: 'Interpreting ResNet Residual Degradation',
    category: 'Research',
    difficulty: 'Medium',
    estimatedMinutes: 5,
    relatedLessonId: 'backpropagation',
    tags: ['ResNet', 'Paper Reading', 'Optimization'],
    mode: 'choice',
    prompt: `In *Deep Residual Learning for Image Recognition* (He et al., 2015), a 56-layer plain CNN had **higher training error** than a 20-layer plain CNN on CIFAR-10.

Why did adding identity skip connections $y = \\mathcal{F}(x) + x$ fix this, even though overfitting was *not* the cause?`,
    options: [
      { id: 'a', label: 'Skip connections double the dataset size automatically' },
      { id: 'b', label: 'Identity shortcuts make it trivial for deep layers to learn near-zero residuals F(x) ≈ 0 and preserve clean gradient flow backwards' },
      { id: 'c', label: 'Skip connections remove all non-linear activation functions from the network' },
      { id: 'd', label: '56-layer networks have fewer parameters than 20-layer networks' },
    ],
    correctOptionId: 'b',
    hints: [
      'Higher *training* error rules out overfitting—it indicates an optimization difficulty.',
      'Consider ∂y/∂x = ∂F(x)/∂x + I during backpropagation.',
    ],
    explanation: `Higher training error on a deeper plain net reveals the **degradation problem** (an optimization bottleneck, not overfitting). With $y = \\mathcal{F}(x) + x$, the gradient $\\frac{\\partial \\mathcal{L}}{\\partial x} = \\frac{\\partial \\mathcal{L}}{\\partial y}\\left(\\frac{\\partial \\mathcal{F}}{\\partial x} + I\\right)$ has an unimpeded identity highway, and extra layers can easily collapse toward identity by pushing $\\mathcal{F}(x) \\to 0$.`,
  },
  {
    id: 'code-backprop-linear',
    title: 'Analytical Backprop for Linear MSE',
    category: 'Coding',
    difficulty: 'Medium',
    estimatedMinutes: 8,
    relatedLessonId: 'backpropagation',
    tags: ['Backprop', 'Gradients', 'Chain Rule'],
    mode: 'python',
    prompt: `Implement \`linear_mse_grads(x, y, w, b)\` for a single linear prediction $\\hat{y} = w \\cdot x + b$ and squared error loss $L = (\\hat{y} - y)^2$.

Return a tuple \`(loss, dw, db)\` where:
- $dw = \\frac{\\partial L}{\\partial w} = 2(\\hat{y} - y) \\cdot x$
- $db = \\frac{\\partial L}{\\partial b} = 2(\\hat{y} - y)$`,
    starterCode: `def linear_mse_grads(x, y, w, b):
    # Compute y_hat, loss, dw, and db
    pass

print(linear_mse_grads(2.0, 5.0, 1.5, 0.5))
`,
    solutionCode: `def linear_mse_grads(x, y, w, b):
    y_hat = w * x + b
    err = y_hat - y
    loss = err ** 2
    dw = 2.0 * err * x
    db = 2.0 * err
    return (loss, dw, db)
`,
    hints: [
      'First compute `err = (w * x + b) - y` and `loss = err ** 2`.',
      'By the chain rule, `dL/d(y_hat) = 2 * err`, then multiply by `x` for `dw` and `1` for `db`.',
    ],
    testCases: [
      {
        id: 't1',
        name: 'Zero error yields zero gradients',
        testCode: `loss, dw, db = linear_mse_grads(2.0, 5.0, 2.0, 1.0)\nassert abs(loss) < 1e-6 and abs(dw) < 1e-6 and abs(db) < 1e-6`,
      },
      {
        id: 't2',
        name: 'Exact gradient check at x=2, y=5, w=1.5, b=0.5',
        testCode: `loss, dw, db = linear_mse_grads(2.0, 5.0, 1.5, 0.5)\nassert abs(loss - 2.25) < 1e-6\nassert abs(dw - (-6.0)) < 1e-6\nassert abs(db - (-3.0)) < 1e-6`,
      },
    ],
    explanation: `Because $L = (wx + b - y)^2$, the outer derivative is $2(wx + b - y)$. Multiplying by local slopes $x$ and $1$ gives exact analytical gradients without finite differences.`,
  },
  {
    id: 'math-conv-output',
    title: 'Conv2D Spatial Output Size',
    category: 'Mathematics',
    difficulty: 'Easy',
    estimatedMinutes: 4,
    relatedLessonId: 'convolution',
    tags: ['CNN', 'Shapes', 'Convolution'],
    mode: 'numeric',
    prompt: `A \`64×64\` feature map passes through a 2D convolution with kernel size $K = 5$, padding $P = 2$, and stride $S = 2$.

What is the output width $N_{\\text{out}}$?

$$
N_{\\text{out}} = \\left\\lfloor \\frac{N + 2P - K}{S} \\right\\rfloor + 1
$$`,
    placeholder: 'Enter an integer (e.g. 32)',
    expectedAnswers: ['32', '32.0'],
    hints: [
      'Substitute N = 64, P = 2, K = 5, S = 2 into the numerator first: 64 + 4 - 5 = 63.',
      'Compute floor(63 / 2) + 1 = 31 + 1.',
    ],
    explanation: `$N_{\\text{out}} = \\lfloor (64 + 2(2) - 5) / 2 \\rfloor + 1 = \\lfloor 63 / 2 \\rfloor + 1 = 31 + 1 = 32$. Padding $P=(K-1)/2$ with stride $2$ cleanly halves even spatial dimensions.`,
  },
  {
    id: 'debug-tensor-reshape',
    title: 'Debug Multi-Head Tensor Reshape',
    category: 'Debug',
    difficulty: 'Medium',
    estimatedMinutes: 7,
    relatedLessonId: 'self-attention',
    tags: ['Tensor Shapes', 'Transpose', 'Transformers'],
    mode: 'python',
    prompt: `A common PyTorch/NumPy bug happens when splitting an embedding tensor \`X\` of shape \`(B, N, D)\` into \`num_heads\` attention heads of size \`d_k = D // num_heads\`.

If you reshape directly to \`(B, num_heads, N, d_k)\` without transposing, tokens get scrambled across heads! Fix \`split_heads(X, num_heads)\` so the output has shape \`(B, num_heads, N, d_k)\` and preserves each token's contiguous features.`,
    starterCode: `import numpy as np

def split_heads(X, num_heads):
    B, N, D = X.shape
    d_k = D // num_heads
    # BUG: reshaping directly to (B, num_heads, N, d_k) mixes tokens!
    return X.reshape(B, num_heads, N, d_k)

X = np.arange(2 * 3 * 4).reshape(2, 3, 4)
print("Head 0 token 1:", split_heads(X, 2)[0, 0, 1])
`,
    solutionCode: `import numpy as np

def split_heads(X, num_heads):
    B, N, D = X.shape
    d_k = D // num_heads
    return X.reshape(B, N, num_heads, d_k).transpose(0, 2, 1, 3)
`,
    hints: [
      'Split the last dimension `D` first: reshape `(B, N, D)` into `(B, N, num_heads, d_k)`.',
      'Then swap the sequence axis `N` and `num_heads` using `.transpose(0, 2, 1, 3)`.',
    ],
    testCases: [
      {
        id: 't1',
        name: 'Produces shape (B, num_heads, N, d_k)',
        testCode: `X = np.arange(2 * 3 * 4).reshape(2, 3, 4)\nout = split_heads(X, 2)\nassert out.shape == (2, 2, 3, 2)`,
      },
      {
        id: 't2',
        name: 'Token features stay aligned per head (no token scrambling)',
        testCode: `X = np.arange(1 * 3 * 4).reshape(1, 3, 4)\nout = split_heads(X, 2)\nassert np.array_equal(out[0, 0, 1], [4, 5])\nassert np.array_equal(out[0, 1, 1], [6, 7])`,
      },
    ],
    explanation: `Memory in row-major NumPy/PyTorch tensors groups the last axis \`D\` per token \`N\`. You must split \`D\` into \`(num_heads, d_k)\` first, then \`.transpose(0, 2, 1, 3)\` (equivalent to PyTorch \`.transpose(1, 2)\`) so each head receives its slice of every token.`,
  },
  {
    id: 'concept-pooling',
    title: 'Global Average Pooling vs. Flatten',
    category: 'Concept',
    difficulty: 'Easy',
    estimatedMinutes: 3,
    relatedLessonId: 'convolution',
    tags: ['CNN', 'Pooling', 'Architecture'],
    mode: 'choice',
    prompt: `Modern CNNs like ResNet replace large flattened fully-connected layers before the classifier head with **Global Average Pooling (GAP)** across height and width.

What are the two biggest practical benefits of GAP over \`Flatten + Linear\`?`,
    options: [
      { id: 'a', label: 'It increases parameter count for higher capacity and requires fixed 224×224 inputs' },
      { id: 'b', label: 'It drastically reduces classifier parameters (less overfitting) and allows variable input spatial sizes' },
      { id: 'c', label: 'It replaces all 2D convolutions with 1D convolutions' },
      { id: 'd', label: 'It converts RGB images into grayscale' },
    ],
    correctOptionId: 'b',
    hints: [
      'GAP reduces an (H, W, C) feature map to (1, 1, C) regardless of H and W.',
      'Compare 512 weights per class vs. 512 × 7 × 7 = 25,088 weights per class.',
    ],
    explanation: `Global Average Pooling averages each channel spatially into a single scalar, shrinking \`(B, C, H, W)\` to \`(B, C)\`. That eliminates huge dense layers prone to overfitting and decouples the classifier head from fixed \`H×W\` dimensions.`,
  },
  {
    id: 'math-positional-encoding',
    title: 'Sinusoidal Positional Encoding Intuition',
    category: 'Mathematics',
    difficulty: 'Hard',
    estimatedMinutes: 6,
    relatedLessonId: 'self-attention',
    tags: ['Transformers', 'Positional Encoding', 'Sinusoids'],
    mode: 'choice',
    prompt: `In the original Transformer paper (*Attention Is All You Need*), positional encodings alternate $\\sin$ and $\\cos$ across embedding dimensions $2i$ with wavelengths forming a geometric progression from $2\\pi$ to $10000 \\cdot 2\\pi$.

Why do the authors use multiple geometric frequencies instead of a single linear position number $p / N$?`,
    options: [
      { id: 'a', label: 'A single normalized scalar loses fine local relative offsets and fails to generalize cleanly to longer sequence lengths than seen during training' },
      { id: 'b', label: 'Because softmax requires complex numbers' },
      { id: 'c', label: 'Linear scalars cannot be stored in FP32 tensors' },
      { id: 'd', label: 'Sinusoidal encodings remove the need for Query and Key projections' },
    ],
    correctOptionId: 'a',
    hints: [
      'Think of binary or clock hands: fast-oscillating dimensions track adjacent tokens while slow dimensions encode coarse global distance.',
      'Also recall sin(pos + k) is a linear transformation of [sin(pos), cos(pos)].',
    ],
    explanation: `Multi-frequency sinusoids act like continuous binary digits: high frequencies distinguish nearby positions while low frequencies track long-range order, and any fixed relative offset $k$ corresponds to a linear rotation matrix independent of absolute sequence length.`,
  },
  {
    id: 'code-int8-quantize',
    title: 'Symmetric INT8 Weight Quantizer',
    category: 'Coding',
    difficulty: 'Medium',
    estimatedMinutes: 7,
    relatedLessonId: 'quantization',
    tags: ['Quantization', 'Edge AI', 'NumPy'],
    mode: 'python',
    prompt: `Implement \`quantize_int8(weights)\` using symmetric INT8 quantization:

1. Compute scale $S = \\frac{\\max(|W|)}{127.0}$ (if all weights are \`0\`, set \`S = 1.0\`).
2. Return \`(q_weights, scale)\` where \`q_weights\` is a NumPy \`np.int8\` array clipped to \`[-127, 127]\` after \`np.round(W / S)\`.`,
    starterCode: `import numpy as np

def quantize_int8(weights):
    w = np.asarray(weights, dtype=np.float32)
    # Compute scale and quantized np.int8 array
    pass

q, s = quantize_int8([-0.5, 0.0, 1.0])
print("q:", q, "scale:", round(float(s), 6))
`,
    solutionCode: `import numpy as np

def quantize_int8(weights):
    w = np.asarray(weights, dtype=np.float32)
    max_abs = float(np.max(np.abs(w))) if w.size > 0 else 0.0
    scale = max_abs / 127.0 if max_abs > 0 else 1.0
    q = np.clip(np.round(w / scale), -127, 127).astype(np.int8)
    return q, float(scale)
`,
    hints: [
      'Use `np.max(np.abs(w))` to find the symmetric magnitude bound, guarding against 0.',
      'Divide `w / scale`, round with `np.round`, clip to `[-127, 127]`, and cast `.astype(np.int8)`.',
    ],
    testCases: [
      {
        id: 't1',
        name: 'Dtype is np.int8 and max maps to 127',
        testCode: `q, s = quantize_int8([-0.5, 0.0, 1.0])\nassert q.dtype == np.int8\nassert int(q[2]) == 127 and int(q[1]) == 0\nassert np.allclose(q.astype(np.float32) * s, [-0.5, 0.0, 1.0], atol=0.01)`,
      },
      {
        id: 't2',
        name: 'Handles all-zero weights safely',
        testCode: `q, s = quantize_int8([0.0, 0.0])\nassert s > 0 and np.array_equal(q, [0, 0])`,
      },
    ],
    explanation: `Symmetric quantization maps $0.0 \\to 0$ cleanly with zero-point $Z = 0$, avoiding extra zero-point subtraction terms in inner-loop INT8 matrix multiplications.`,
  },
];

export function getChallengeById(id: string): Challenge | undefined {
  return CHALLENGES.find((c) => c.id === id);
}
