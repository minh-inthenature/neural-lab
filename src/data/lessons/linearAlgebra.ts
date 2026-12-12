import type { Lesson } from '../../types/curriculum';

export const linearAlgebraLesson: Lesson = {
  id: 'linear-algebra',
  moduleId: 'math-foundations',
  title: 'Linear Algebra',
  subtitle: 'Vectors, dot products, norms, and geometric projections in neural layers',
  estimatedMinutes: 8,
  difficulty: 'Foundational',
  prerequisites: [],
  summary:
    'Understand why neural networks represent data as vectors and how the dot product measures feature alignment inside every linear layer.',
  keyTakeaways: [
    'Every input sample, embedding, and neuron weight vector lives in an n-dimensional vector space.',
    'The dot product measures both magnitude and directional alignment via cosine similarity.',
    'A linear layer Wx + b is a geometric transformation followed by a translation.',
  ],
  diagrams: [
    {
      id: 'dot-product-projection',
      title: 'Dot Product & Geometric Alignment',
      caption: 'When input x aligns with weight vector w (small angle θ), w · x is large and positive.',
    },
  ],
  content: `## Why Deep Learning Speaks Linear Algebra

Inside a neural network, raw inputs—pixels, audio frames, or word tokens—are converted into **vectors** of numbers. A single neuron compares an input vector $\\mathbf{x} \\in \\mathbb{R}^d$ against its learned weight vector $\\mathbf{w} \\in \\mathbb{R}^d$ using a **dot product**.

$$
z = \\mathbf{w}^\\top \\mathbf{x} + b = \\sum_{i=1}^{d} w_i x_i + b
$$

Here:
- $w_i x_i$ scales each feature $x_i$ by how strongly the neuron cares about it.
- $b \\in \\mathbb{R}$ is a scalar **bias** that shifts the decision threshold.

## Geometric Intuition: Alignment and Angles

The dot product is not just arithmetic—it has a direct geometric meaning:

$$
\\mathbf{w} \\cdot \\mathbf{x} = \\|\\mathbf{w}\\|_2 \\, \\|\\mathbf{x}\\|_2 \\cos(\\theta)
$$

where the **$L_2$ norm** (Euclidean length) of a vector is:

$$
\\|\\mathbf{x}\\|_2 = \\sqrt{\\sum_{i=1}^{d} x_i^2}
$$

{{diagram:dot-product-projection}}

Dividing out the lengths gives **cosine similarity**, which lies in $[-1, 1]$ and is heavily used in Transformers and embedding search:

$$
\\text{sim}(\\mathbf{w}, \\mathbf{x}) = \\frac{\\mathbf{w} \\cdot \\mathbf{x}}{\\|\\mathbf{w}\\|_2 \\, \\|\\mathbf{x}\\|_2} = \\cos(\\theta)
$$

> **Key insight:** If a weight vector points in the same direction as an input pattern ($\\theta \\approx 0^\\circ$), the dot product fires strongly. If they are orthogonal ($\\theta = 90^\\circ$), the neuron ignores that pattern completely.

## Try It in Python with NumPy

\`\`\`python
import numpy as np

x = np.array([2.0, 1.0, -0.5])
w_aligned = np.array([1.5, 0.8, -0.4])
w_opposite = np.array([-1.5, -0.8, 0.4])

def cosine_sim(a, b):
    return np.dot(a, b) / (np.linalg.norm(a) * np.linalg.norm(b))

print("Dot (aligned):", round(float(np.dot(x, w_aligned)), 4))
print("Cosine sim (aligned):", round(float(cosine_sim(x, w_aligned)), 4))
print("Cosine sim (opposite):", round(float(cosine_sim(x, w_opposite)), 4))
\`\`\`

## Scaling Up to a Layer

Instead of computing one neuron at a time, we stack $m$ weight vectors as rows of a matrix $W \\in \\mathbb{R}^{m \\times d}$ and transform a whole batch $X \\in \\mathbb{R}^{n \\times d}$ in one matrix multiplication:

$$
Z = X W^\\top + \\mathbf{b} \\in \\mathbb{R}^{n \\times m}
$$

That single equation is the computational backbone of MLPs, CNNs, and Transformer projections.`,
  knowledgeChecks: [
    {
      id: 'la-kc-1',
      question: 'If two non-zero vectors w and x are orthogonal (θ = 90°), what is their dot product w · x?',
      options: ['1', '0', '-1', 'Equal to ||w|| + ||x||'],
      correctIndex: 1,
      explanation: 'Since cos(90°) = 0, w · x = ||w|| ||x|| cos(90°) = 0 regardless of their magnitudes.',
    },
    {
      id: 'la-kc-2',
      question: 'A batch of 32 samples with 64 features passes through a linear layer with 128 output neurons. What is the output shape?',
      options: ['(64, 128)', '(32, 64)', '(32, 128)', '(128, 32)'],
      correctIndex: 2,
      explanation: 'Multiplying X (32 × 64) by W^T (64 × 128) yields shape (32, 128): 32 samples, each represented by 128 features.',
    },
  ],
};
