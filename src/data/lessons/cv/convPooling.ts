import type { Lesson } from '../../../types/curriculum';

export const convPoolingLesson: Lesson = {
  id: 'convolution',
  moduleId: 'cv-foundations',
  title: '2D Convolutions & Pooling',
  subtitle: 'nn.Conv2d, kernel size, stride, padding, dilation, and spatial pooling operators',
  estimatedMinutes: 10,
  difficulty: 'Intermediate',
  prerequisites: ['Image Representation'],
  summary:
    'Master 2D cross-correlation kernels, the exact output shape equation with dilation, parameter/FLOP counting, and how max, average, and global pooling summarize spatial feature maps.',
  keyTakeaways: [
    '2D convolution shares a compact C_in × K × K filter across all spatial locations, providing translation equivariance.',
    'General output size obeys floor((N + 2P - D(K - 1) - 1) / S) + 1 for input size N, padding P, kernel K, dilation D, and stride S.',
    'Dilated convolutions expand the receptive field exponentially without adding parameters or losing spatial resolution.',
    'AdaptiveAvgPool2d((1, 1)) (Global Average Pooling) collapses arbitrary H × W maps into a C-dim vector without dense-layer parameter bloat.',
  ],
  diagrams: [
    {
      id: 'conv2d-sliding',
      title: '2D Convolution Sliding Window',
      caption: 'A 3×3 kernel slides across a 5×5 input patch to produce a 3×3 feature map (P=0, S=1, D=1).',
    },
  ],
  content: `## 1. Mental Model & Failure Mode: Parameter Sharing vs. Dense Flattening

Flattening a $224 \\times 224 \\times 3$ image into a single $1024$-unit MLP layer consumes $154\\text{M}$ parameters in layer 1 alone—and if a cat shifts 10 pixels to the right, the MLP has to relearn the detector from scratch at the new coordinates.

**2D Convolution (\`nn.Conv2d\`)** fixes both failures with two built-in visual priors:
1. **Locality:** Corners and textures live inside small $K \\times K$ neighborhoods ($3\\times 3$).
2. **Translation Equivariance:** Sliding the exact same $C_{\\text{in}} \\times K \\times K$ template across all $(H, W)$ positions cuts weights by $1000\\times$ and guarantees that shifting the input shifts the feature map identically.

{{diagram:conv2d-sliding}}

## 2. Step-by-Step Tensor Shape Trace

Tracing a Conv + Pooling + Dilated Conv + Global Average Pooling (GAP) backbone on \`(B=4, 3, 64, 64)\`:

1. **Input tensor:** \`(4, 3, 64, 64)\`
2. **\`Conv2d(3, 32, K=3, S=2, P=1)\`:** $\\lfloor(64 + 2 - 3)/2\\rfloor + 1 = 32 \\to$ \`(4, 32, 32, 32)\` ($864$ weights).
3. **\`MaxPool2d(K=2, S=2)\`:** halves spatial grid $\\to$ \`(4, 32, 16, 16)\` ($0$ learnable weights).
4. **\`Conv2d(32, 64, K=3, S=1, P=2, D=2)\`:** effective kernel span $K_{\\text{eff}} = 2(3-1)+1 = 5$, with $P=2$ keeping exact resolution $\\to$ \`(4, 64, 16, 16)\`.
5. **\`AdaptiveAvgPool2d((1, 1)).flatten(1)\`:** collapses any $(H, W) \\to (1, 1) \\to$ \`(4, 64)\` $\\to$ \`Linear(64, 10)\` $\\to$ \`(4, 10)\`.

## 3. Annotated Mathematics

For input $X \\in \\mathbb{R}^{B \\times C_{\\text{in}} \\times H \\times W}$ and filter tensor $W \\in \\mathbb{R}^{C_{\\text{out}} \\times C_{\\text{in}} \\times K_h \\times K_w}$, the output feature map $Y \\in \\mathbb{R}^{B \\times C_{\\text{out}} \\times H_{\\text{out}} \\times W_{\\text{out}}}$ is:

$$
Y[b, c_{\\text{out}}, i, j] = \\text{bias}[c_{\\text{out}}] + \\sum_{c=0}^{C_{\\text{in}}-1} \\sum_{u=0}^{K_h-1} \\sum_{v=0}^{K_w-1} X_{\\text{pad}}[b, c, \\, i\\cdot S + u\\cdot D, \\, j\\cdot S + v\\cdot D] \\cdot W[c_{\\text{out}}, c, u, v]
$$

**General Output Spatial Dimension Equation:**

$$
N_{\\text{out}} = \\left\\lfloor \\frac{N + 2P - D(K - 1) - 1}{S} \\right\\rfloor + 1, \\qquad \\text{MACs} = H_{\\text{out}} W_{\\text{out}} \\cdot C_{\\text{out}} C_{\\text{in}} K^2
$$

- $N \\in \\{H, W\\}$: input spatial side length; $P$: zero-padding on each border.
- $K$: kernel size; $D$: dilation spacing ($D=1$ contiguous; $D=2$ skips 1 pixel between taps, giving $K_{\\text{eff}} = D(K-1)+1$).
- $S$: stride step size between adjacent filter applications.

## 4. Minimal PyTorch & Research Tradeoffs

\`\`\`python
import torch
import torch.nn as nn

class ConvFeatureExtractor(nn.Module):
    def __init__(self, in_channels: int = 3, num_classes: int = 10):
        super().__init__()
        self.stem = nn.Sequential(
            nn.Conv2d(in_channels, 32, kernel_size=3, stride=2, padding=1, bias=False),
            nn.BatchNorm2d(32),
            nn.ReLU(inplace=True),
            nn.MaxPool2d(kernel_size=2, stride=2),
        )
        # Dilated 3x3 (D=2, P=2) expands receptive field without shrinking H, W
        self.dilated_stage = nn.Sequential(
            nn.Conv2d(32, 64, kernel_size=3, stride=1, padding=2, dilation=2, bias=False),
            nn.BatchNorm2d(64),
            nn.ReLU(inplace=True),
        )
        self.gap = nn.AdaptiveAvgPool2d((1, 1))
        self.head = nn.Linear(64, num_classes)

    def forward(self, x: torch.Tensor) -> torch.Tensor:
        x = self.dilated_stage(self.stem(x))   # (B, 64, H/4, W/4)
        return self.head(self.gap(x).flatten(1))  # (B, num_classes)

model = ConvFeatureExtractor()
print("64x64 logits:", tuple(model(torch.randn(4, 3, 64, 64)).shape))
print("128x96 logits:", tuple(model(torch.randn(2, 3, 128, 96)).shape))
\`\`\`

### Research & Engineering Takeaways
- **Global Average Pooling (GAP) vs. Dense Flattening:** Replacing \`flatten() -> Linear\` with \`AdaptiveAvgPool2d((1, 1))\` cuts tens of millions of parameters (e.g., VGG's 102M FC params) and lets the CNN process arbitrary input resolutions natively.
- **Gridding Artifacts in Dilated Convs:** Stacking repeated $D=2$ convolutions creates checkerboard blind spots; dense segmentation models (DeepLab) vary rates ($D=1, 6, 12, 18$ in ASPP) or include a $1\\times 1$ branch.
- **Set \`bias=False\` Before \`BatchNorm2d\`:** BatchNorm subtracts channel means immediately after convolution, completely canceling any additive \`Conv2d\` bias.
`,
  knowledgeChecks: [
    {
      id: 'conv-kc-1',
      question:
        'You apply nn.Conv2d(64, 128, kernel_size=3, stride=2, padding=1, dilation=1) to a (4, 64, 32, 32) tensor. What is the output shape?',
      options: ['(4, 128, 32, 32)', '(4, 128, 16, 16)', '(4, 128, 15, 15)', '(4, 64, 16, 16)'],
      correctIndex: 1,
      explanation:
        'H_out = floor((32 + 2(1) - 1(3 - 1) - 1) / 2) + 1 = floor(31 / 2) + 1 = 15 + 1 = 16. The output channels become 128, so the shape is (4, 128, 16, 16).',
    },
    {
      id: 'conv-kc-2',
      question:
        'A 3×3 Conv2d layer uses dilation D = 3 and stride S = 1. What padding P preserves the exact input spatial dimensions H × W?',
      options: ['P = 1', 'P = 2', 'P = 3', 'P = 4'],
      correctIndex: 2,
      explanation:
        'Effective kernel span is K_eff = D(K - 1) + 1 = 3(2) + 1 = 7. To preserve size with S = 1, we need 2P = K_eff - 1 = 6, so P = 3.',
    },
    {
      id: 'conv-kc-3',
      question:
        'Why do modern CNNs replace a flatten + large Linear layer with AdaptiveAvgPool2d((1, 1)) before the final classifier?',
      options: [
        'It eliminates spatial resolution dependence and drastically reduces parameter count and overfitting',
        'It doubles the receptive field of the first convolutional layer',
        'It converts NCHW tensors to NHWC for faster CPU execution',
        'It computes exact pixel-level segmentation masks automatically',
      ],
      correctIndex: 0,
      explanation:
        'Global Average Pooling averages each C feature map over any H × W spatial extent to produce (B, C), removing millions of dense weights and allowing inference at variable image resolutions.',
    },
  ],
};
