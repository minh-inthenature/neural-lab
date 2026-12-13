import type { Lesson } from '../../../types/curriculum';

export const matrixOperationsLesson: Lesson = {
  id: 'matrix-operations',
  moduleId: 'math-foundations',
  title: 'Matrix Operations',
  subtitle: 'Batched matrix multiplication, transposes, rank, broadcasting, and memory strides',
  estimatedMinutes: 7,
  difficulty: 'Foundational',
  prerequisites: ['Linear Algebra'],
  summary:
    'Master the matrix algebra that drives batched neural network execution—shape alignment, broadcastable tensor contractions, transposes, low-rank factorizations, and contiguous memory layouts.',
  keyTakeaways: [
    'Matrix multiplication (M × K) @ (K × N) -> (M × N) requires matching inner dimensions and costs O(MKN) multiply-adds.',
    'Batched matmul (B, M, K) @ (B, K, N) and broadcast linear projections (B, T, D_in) @ (D_in, D_out) let GPUs process thousands of examples in parallel.',
    'Transposes reverse multiplication order: (AB)^T = B^T A^T, and permuting tensor axes alters strides without reordering underlying memory.',
    'Matrix rank measures the true dimensionality of a transformation; low-rank factorizations (AB with rank r << min(m,n)) power parameter-efficient adapters like LoRA.',
  ],
  content: `## Core Intuition: Matrices as Parallel Feature Engines

A single vector dot product computes one feature score for one example. Deep learning achieves high throughput by packing $B$ examples (or $T$ sequence tokens) into rows of an activation matrix and packing $N$ neuron weights into columns of a weight matrix, executing all dot products in a single **General Matrix Multiply (GEMM)** kernel.

Geometrically, multiplying an input matrix $X$ by a weight matrix $W$ applies a linear map—rotating, shearing, scaling, or projecting every row vector simultaneously into a new feature space. Understanding exact **shape alignment**, **broadcasting**, and **rank** prevents the most common bugs in PyTorch and NumPy and unlocks modern techniques such as attention projections and low-rank adaptation.

## Math & Tensor Shape Mechanics

### 1. Inner-Dimension Alignment & Complexity

For $A \\in \\mathbb{R}^{M \\times K}$ and $B \\in \\mathbb{R}^{K \\times N}$, the product $C = AB \\in \\mathbb{R}^{M \\times N}$ has entries:

$$
C_{ij} = \\sum_{k=1}^{K} A_{ik} B_{kj}
$$

- **Shape rule:** The inner dimension $K$ must match; the outer dimensions $(M, N)$ survive.
- **Non-commutativity:** In general $AB \\neq BA$ (even when both products are square and defined).
- **Compute cost:** Each of the $M \\cdot N$ output entries performs $K$ multiply-accumulate operations, totaling $2MKN$ FLOPs.

### 2. Batched Matmul & Broadcasting Rules

Modern models rarely stop at 2D matrices. Transformers process 3D or 4D tensors of shape \`(B, T, D)\` or \`(B, H, T, d_k)\`:

| Operation | Left Shape | Right Shape | Output Shape | Typical Use Case |
| :--- | :---: | :---: | :---: | :--- |
| **2D Linear** | $(B, D_{\\text{in}})$ | $(D_{\\text{in}}, D_{\\text{out}})$ | $(B, D_{\\text{out}})$ | MLP dense layer |
| **Broadcast Linear** | $(B, T, D_{\\text{in}})$ | $(D_{\\text{in}}, D_{\\text{out}})$ | $(B, T, D_{\\text{out}})$ | Token-wise projection |
| **Batched Matmul** | $(B, M, K)$ | $(B, K, N)$ | $(B, M, N)$ | Attention scores $QK^\\top$ |
| **Outer-Dim Broadcast** | $(B, 1, M, K)$ | $(1, H, K, N)$ | $(B, H, M, N)$ | Multi-head broadcast |

**Broadcasting Rules (right-aligned):** NumPy and PyTorch compare trailing dimensions from right to left. Two axes are compatible if:
1. They are equal, **or**
2. One of them has size $1$ (it is virtually stretched without copying data).

Missing leading axes are implicitly treated as size $1$. For example, adding a bias $\\mathbf{b} \\in \\mathbb{R}^{D_{\\text{out}}}$ to activations $Z \\in \\mathbb{R}^{B \\times T \\times D_{\\text{out}}}$ broadcasts \`(D_out,)\` $\\to$ \`(1, 1, D_out)\` $\\to$ \`(B, T, D_out)\`.

### 3. Transposes & Adjoint Identity

Swapping rows and columns gives the transpose $(A^\\top)_{ij} = A_{ji}$. When taking the transpose of a product—essential when deriving backpropagation through linear layers—the order reverses:

$$
(AB)^\\top = B^\\top A^\\top
$$

**Why check shapes?** If $A$ is $(3 \\times 4)$ and $B$ is $(4 \\times 5)$, then $AB$ is $(3 \\times 5)$ and $(AB)^\\top$ is $(5 \\times 3)$. Only $B^\\top A^\\top$ aligns as $(5 \\times 4)(4 \\times 3) \\to (5 \\times 3)$.

### 4. Matrix Rank & Low-Rank Factorization

The **rank** of $W \\in \\mathbb{R}^{m \\times n}$ is the number of linearly independent rows (which always equals the number of linearly independent columns), bounded by $\\text{rank}(W) \\le \\min(m, n)$.

If $W$ has rank $r \\ll \\min(m, n)$, it carries redundant directions and can be compressed into two thin matrices $U \\in \\mathbb{R}^{m \\times r}$ and $V \\in \\mathbb{R}^{r \\times n}$:

$$
W \\approx U V, \\qquad \\text{Params: } m \\cdot n \\longrightarrow r(m + n)
$$

For a $4096 \\times 4096$ weight matrix ($16.8\\text{M}$ parameters), a rank-$16$ update $BA$ (as in **LoRA**) uses only $16 \\times (4096 + 4096) = 131\\text{K}$ parameters—over $128\\times$ smaller.

### 5. Strides & Contiguous Memory

A 2D array in C/NumPy/PyTorch row-major order stores row $0$ contiguously, followed by row $1$. Calling \`.T\` or \`transpose()\` is $O(1)$ because it only swaps the **stride** metadata (how many elements to jump when stepping along axis $0$ vs axis $1$). However, calling \`.reshape()\` or low-level \`.view()\` across non-contiguous strides can trigger an implicit copy or raise a runtime error unless memory is made contiguous first.

## Runnable Python Implementation

\`\`\`python
import numpy as np

rng = np.random.default_rng(42)

# 1. Batched linear projection with broadcasting: (B, T, D_in) @ (D_in, D_out) + (D_out,)
B, T, D_in, D_out = 2, 5, 4, 3
X = rng.normal(size=(B, T, D_in))
W = rng.normal(scale=0.5, size=(D_in, D_out))
b = np.array([0.1, -0.2, 0.05])

Z = X @ W + b
print("Batched projection shape:", Z.shape)

# 2. Batched matmul (like Q @ K^T across batch B)
Q = rng.normal(size=(B, T, D_out))
K = rng.normal(size=(B, T, D_out))
scores = Q @ np.swapaxes(K, -1, -2)  # (B, T, D_out) @ (B, D_out, T) -> (B, T, T)
print("Batched scores shape:", scores.shape)

# 3. Verify transpose reversal identity: (A @ B).T == B.T @ A.T
A = rng.normal(size=(3, 4))
B_mat = rng.normal(size=(4, 2))
print("Transpose identity max diff:", np.max(np.abs((A @ B_mat).T - (B_mat.T @ A.T))))

# 4. Matrix rank and low-rank SVD approximation
U_true = rng.normal(size=(6, 2))
V_true = rng.normal(size=(2, 5))
low_rank_M = U_true @ V_true
print("Exact rank of (6, 5) product:", np.linalg.matrix_rank(low_rank_M))

U, s, Vt = np.linalg.svd(low_rank_M, full_matrices=False)
approx_r2 = (U[:, :2] * s[:2]) @ Vt[:2, :]
print("Rank-2 reconstruction RMSE:", round(float(np.sqrt(np.mean((low_rank_M - approx_r2) ** 2))), 10))

# 5. Memory contiguity check after transpose
print("A.flags['C_CONTIGUOUS']:", A.flags['C_CONTIGUOUS'])
print("A.T.flags['C_CONTIGUOUS']:", A.T.flags['C_CONTIGUOUS'])
\`\`\`

## Common Pitfalls & Engineering Notes

- **Elementwise \`*\` vs. Matrix Product \`@\`:** In NumPy and PyTorch, \`A * B\` performs **Hadamard (elementwise)** multiplication with broadcasting, whereas \`A @ B\` performs matrix multiplication. If both $A$ and $B$ are $(4, 4)$, \`A * B\` silently runs without any shape error while producing completely wrong math.
- **Unintended 1D Broadcasting (\`(N,)\` vs \`(N, 1)\`):** Subtracting a 1D vector of shape \`(N,)\` from a column vector of shape \`(N, 1)\` broadcasts **both** into an \`(N, N)\` matrix instead of an \`(N, 1)\` vector! Always align axes explicitly with \`[:, None]\` or \`keepdims=True\`.
- **\`np.swapaxes\` vs. \`.T\` on 3D+ Tensors:** Calling \`K.T\` on a batched tensor \`(B, T, D)\` reverses *all* axes to \`(D, T, B)\`, corrupting the batch dimension. Use \`np.swapaxes(K, -1, -2)\` (or \`K.transpose(0, 2, 1)\`) to transpose only the last two matrix axes.
- **Reshaping Non-Contiguous Tensors:** After \`transpose\` or \`permute\`, calling \`.view()\` in PyTorch fails because strides are no longer row-major. Using \`np.ascontiguousarray()\` (NumPy) or \`.contiguous()\` (PyTorch) makes the memory layout explicit before flattening.
`,
  knowledgeChecks: [
    {
      id: 'mat-kc-1',
      question:
        'You have a batch of query tensors Q with shape (8, 12, 64, 32) and key tensors K with the same shape (8, 12, 64, 32), representing (Batch, Heads, Tokens, Dim). Which expression computes the (8, 12, 64, 64) attention score matrix?',
      options: [
        'Q @ K.T',
        'Q * np.swapaxes(K, -1, -2)',
        'Q @ np.swapaxes(K, -1, -2)',
        'np.swapaxes(Q, 0, 1) @ K',
      ],
      correctIndex: 2,
      explanation:
        'Swapping only the last two axes of K produces shape (8, 12, 32, 64). Matrix multiplying (..., 64, 32) @ (..., 32, 64) yields (8, 12, 64, 64). Using K.T would reverse all four axes to (32, 64, 12, 8), and * would attempt elementwise multiplication.',
    },
    {
      id: 'mat-kc-2',
      question:
        'If loss_grad has shape (B, D_out) and activations X have shape (B, D_in) for a layer Z = X @ W, which transpose rule explains why dL/dW has shape (D_in, D_out)?',
      options: [
        '(A @ B)^T = A^T @ B^T',
        'X^T @ loss_grad multiplies (D_in, B) by (B, D_out), contracting the batch axis B',
        'loss_grad @ X^T multiplies (B, D_out) by (D_in, B)',
        'Broadcasting stretches B to match D_in',
      ],
      correctIndex: 1,
      explanation:
        'To align the shared batch dimension B and produce a gradient matching W of shape (D_in, D_out), we compute X^T @ loss_grad: (D_in, B) @ (B, D_out) -> (D_in, D_out).',
    },
    {
      id: 'mat-kc-3',
      question:
        'A dense layer has weight matrix W of shape (1024, 1024). You factorize a weight update as ΔW = B @ A with B of shape (1024, 8) and A of shape (8, 1024). What is the maximum possible rank of ΔW and how many parameters does ΔW use?',
      options: [
        'Rank ≤ 1024; 1,048,576 parameters',
        'Rank ≤ 8; 16,384 parameters',
        'Rank ≤ 16; 8,192 parameters',
        'Rank ≤ 8; 65,536 parameters',
      ],
      correctIndex: 1,
      explanation:
        'The rank of a matrix product B @ A cannot exceed the inner bottleneck dimension r = 8. The total parameters in B and A are (1024 × 8) + (8 × 1024) = 16,384—about 1.56% of the full 1,048,576-element matrix.',
    },
  ],
};
