import type { Lesson } from '../../types/curriculum';

export const selfAttentionLesson: Lesson = {
  id: 'self-attention',
  moduleId: 'transformers',
  title: 'Self-Attention',
  subtitle: 'Queries, Keys, Values, and scaled dot-product token routing',
  estimatedMinutes: 10,
  difficulty: 'Intermediate',
  prerequisites: ['Attention Mechanism'],
  summary:
    'Master the core equation of Transformers: how tokens exchange information globally in O(1) sequential steps via Queries, Keys, and Values.',
  keyTakeaways: [
    'Every token projects into three roles: Query (what I look for), Key (what I offer), and Value (what I pass along).',
    'Dividing dot products by √d_k keeps softmax gradients healthy as embedding dimension grows.',
    'Self-attention complexity scales quadratically O(N²) with sequence length N.',
  ],
  diagrams: [
    {
      id: 'self-attention-flow',
      title: 'Scaled Dot-Product Attention Pipeline',
      caption: 'Q and K^T produce attention scores, scaled by √d_k, normalized via softmax, and weighted onto V.',
    },
  ],
  content: `## Why Self-Attention Replaced Recurrence

Recurrent Neural Networks (RNNs) read tokens one by one, forcing distant tokens to pass through many sequential hidden states. **Self-Attention** connects every token directly to every other token in parallel.

## Queries, Keys, and Values

Given an input sequence $X \\in \\mathbb{R}^{N \\times d_{\\text{model}}}$ of $N$ tokens, we learn three linear projection matrices $W_Q, W_K, W_V$:

$$
Q = X W_Q, \\qquad K = X W_K, \\qquad V = X W_V
$$

Think of it like a soft dictionary lookup:
- **Query ($Q$):** What information the current token is searching for.
- **Key ($K$):** What attributes each token advertises to others.
- **Value ($V$):** The content retrieved if a token gets high attention weight.

{{diagram:self-attention-flow}}

## Scaled Dot-Product Attention

$$
\\text{Attention}(Q, K, V) = \\text{softmax}\\left(\\frac{Q K^\\top}{\\sqrt{d_k}}\\right) V
$$

### Why Scale by $\\sqrt{d_k}$?

If entries of $\\mathbf{q}$ and $\\mathbf{k}$ have mean $0$ and variance $1$, their dot product $\\sum_{i=1}^{d_k} q_i k_i$ has variance $d_k$ (standard deviation $\\sqrt{d_k}$). Without dividing by $\\sqrt{d_k}$, large $d_k$ pushes softmax into extreme regions where probabilities saturate near $0$ or $1$ and **gradients vanish**.

## Causal Masking (Decoder LLMs)

For autoregressive text generation, token $i$ cannot peek at future tokens $j > i$. Before softmax, we add $-\\infty$ to upper-triangular positions ($j > i$) so \`exp(-inf) = 0\`.

## Implement Self-Attention in NumPy

\`\`\`python
import numpy as np

def softmax(x, axis=-1):
    shifted = x - np.max(x, axis=axis, keepdims=True)
    e = np.exp(shifted)
    return e / np.sum(e, axis=axis, keepdims=True)

def self_attention(Q, K, V):
    d_k = K.shape[-1]
    scores = (Q @ K.T) / np.sqrt(d_k)
    weights = softmax(scores, axis=-1)
    return weights @ V, weights

np.random.seed(7)
X = np.random.randn(3, 4)  # 3 tokens, dim 4
out, attn = self_attention(X, X, X)
print("Attention weights (rows sum to 1):\\n", np.round(attn, 3))
print("Output shape:", out.shape)
\`\`\`
`,
  knowledgeChecks: [
    {
      id: 'sa-kc-1',
      question: 'Why does Scaled Dot-Product Attention divide QK^T by √d_k before applying softmax?',
      options: [
        'To reduce memory complexity from O(N²) to O(N)',
        'To keep dot-product variance near 1 so softmax does not saturate with vanishing gradients',
        'To ensure attention weights are negative',
        'To remove the need for positional encodings',
      ],
      correctIndex: 1,
      explanation: 'Since dot products of d_k-dimensional unit-variance vectors have variance d_k, dividing by √d_k restores unit variance and keeps softmax gradients well-behaved.',
    },
    {
      id: 'sa-kc-2',
      question: 'If sequence length N doubles from 512 to 1024 tokens, how does the memory/compute cost of the N×N attention matrix change?',
      options: ['Increases by 2×', 'Increases by 4×', 'Stays constant', 'Increases by 8×'],
      correctIndex: 1,
      explanation: 'The attention matrix QK^T has shape N × N, so doubling N increases its size by 2² = 4×.',
    },
  ],
};
