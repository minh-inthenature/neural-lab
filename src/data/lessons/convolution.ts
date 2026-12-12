import type { Lesson } from '../../types/curriculum';

export const convolutionLesson: Lesson = {
  id: 'convolution',
  moduleId: 'computer-vision',
  title: 'Convolution',
  subtitle: 'Sliding spatial kernels, weight sharing, stride, and output tensor dimensions',
  estimatedMinutes: 9,
  difficulty: 'Intermediate',
  prerequisites: ['Image Representation'],
  summary:
    'Learn how 2D convolution extracts translation-equivariant local features using small shared kernels and how padding and stride control output size.',
  keyTakeaways: [
    'Weight sharing lets a single 3×3 kernel detect edges or textures everywhere in an image.',
    'Output spatial dimension follows floor((N + 2P − K) / S) + 1.',
    'Stacking 3×3 convolutions expands the effective receptive field while keeping parameter count low.',
  ],
  diagrams: [
    {
      id: 'conv2d-sliding',
      title: '2D Convolution Sliding Window',
      caption: 'A 3×3 kernel slides across a 5×5 input patch to produce a 3×3 feature map (P=0, S=1).',
    },
  ],
  content: `## Why Not Just Use an MLP on Images?

A modest $224 \\times 224$ RGB image has $224 \\times 224 \\times 3 = 150,528$ values. Connecting every pixel to even 1,000 hidden neurons requires **150 million parameters** in layer 1 alone—and ignores that nearby pixels form edges, corners, and textures.

**Convolution** exploits two visual priors:
1. **Locality:** Important features (edges, blobs) exist in small neighborhoods.
2. **Translation equivariance (weight sharing):** A vertical edge detector useful in the top-left corner is equally useful in the bottom-right.

## The 2D Convolution Formula

Given an input $I$ and a kernel $K$ of size $k_h \\times k_w$, each output pixel $(i, j)$ is a local dot product:

$$
(I * K)[i, j] = \\sum_{u=0}^{k_h - 1} \\sum_{v=0}^{k_w - 1} I[i \\cdot s + u, \\, j \\cdot s + v] \\cdot K[u, v]
$$

{{diagram:conv2d-sliding}}

## Output Dimension Formula

When sliding a kernel of size $K$ over an input of size $N$ with zero-padding $P$ and stride $S$:

$$
N_{\\text{out}} = \\left\\lfloor \\frac{N + 2P - K}{S} \\right\\rfloor + 1
$$

- **Same padding** ($K=3, P=1, S=1$): $N_{\\text{out}} = \\lfloor (N + 2 - 3)/1 \\rfloor + 1 = N$.
- **Downsampling** ($K=3, P=1, S=2$): halves width and height without a pooling layer.

## Multi-Channel Convolutions

Real feature maps have $C_{\\text{in}}$ channels. Each output filter has shape $C_{\\text{in}} \\times K \\times K$ and sums across all input channels at every spatial location. With $C_{\\text{out}}$ filters, total weights = $C_{\\text{out}} \\cdot C_{\\text{in}} \\cdot K^2$.

## Implement 2D Convolution in NumPy

\`\`\`python
import numpy as np

def conv2d_valid(image, kernel, stride=1):
    H, W = image.shape
    kH, kW = kernel.shape
    out_h = (H - kH) // stride + 1
    out_w = (W - kW) // stride + 1
    out = np.zeros((out_h, out_w))
    for i in range(out_h):
        for j in range(out_w):
            patch = image[i*stride:i*stride+kH, j*stride:j*stride+kW]
            out[i, j] = np.sum(patch * kernel)
    return out

img = np.array([
    [0, 0, 10, 10],
    [0, 0, 10, 10],
    [0, 0, 10, 10],
    [0, 0, 10, 10],
], dtype=float)
edge_k = np.array([[-1, 1], [-1, 1]], dtype=float)

print("Edge map:\\n", conv2d_valid(img, edge_k))
\`\`\`
`,
  knowledgeChecks: [
    {
      id: 'conv-kc-1',
      question: 'You apply a 3×3 convolution with padding P = 1 and stride S = 2 to a 32×32 feature map. What is the output spatial size?',
      options: ['32×32', '16×16', '15×15', '17×17'],
      correctIndex: 1,
      explanation: 'N_out = floor((32 + 2(1) - 3) / 2) + 1 = floor(31 / 2) + 1 = 15 + 1 = 16, so 16×16.',
    },
    {
      id: 'conv-kc-2',
      question: 'How many learnable weight parameters (excluding bias) are in a 3×3 Conv2d layer taking 64 input channels and producing 128 output channels?',
      options: ['73,728', '8,192', '1,152', '24,576'],
      correctIndex: 0,
      explanation: 'Parameters = C_out × C_in × K × K = 128 × 64 × 3 × 3 = 73,728.',
    },
  ],
};
