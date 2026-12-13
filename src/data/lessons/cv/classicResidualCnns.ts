import type { Lesson } from '../../../types/curriculum';

export const classicResidualCnnsLesson: Lesson = {
  id: 'resnet',
  moduleId: 'cv-foundations',
  title: 'Classic & Residual CNNs',
  subtitle: 'VGG, ResNet skip connections, normalization layers, and depthwise separable convolutions',
  estimatedMinutes: 11,
  difficulty: 'Intermediate',
  prerequisites: ['Convolution', 'Backpropagation'],
  summary:
    'Trace the architectural evolution from VGG to ResNet and MobileNet: why residual skip connections solve deep gradient degradation, how BatchNorm compares to LayerNorm, and how depthwise separable convolutions cut FLOPs by ~8–9x.',
  keyTakeaways: [
    'Two stacked 3×3 convolutions match the 5×5 receptive field with 28% fewer parameters and two non-linearities instead of one.',
    'Residual blocks y = F(x) + x create an additive gradient highway ∂L/∂x = ∂L/∂y (1 + ∂F/∂x), preventing vanishing gradients in 50–152+ layer networks.',
    'BatchNorm normalizes across (B, H, W) per channel, whereas LayerNorm normalizes across (C, H, W) or C per sample—independent of batch size.',
    'Depthwise separable convolutions factorize a K×K Conv2d into a spatial depthwise pass plus a 1×1 pointwise projection, cutting compute by ~1/C_out + 1/K².',
  ],
  content: `## 1. Mental Model & Failure Mode: Why Plain Deep CNNs Degrade

**VGG** (2014) showed that stacking uniform $3\\times 3$ convs beats giant $5\\times 5$ or $11\\times 11$ kernels ($2 \\times 3^2 = 18C^2$ vs. $25C^2$ params). Yet when researchers stacked 56 plain conv layers instead of 20, **even training error got worse**—proving the problem wasn't overfitting, but **optimization degradation**: deep non-skipped stacks struggle to learn even a simple identity mapping.

**ResNet** (He et al., 2015) reframed each block to learn only the **residual delta** $F(x) = H(x) - x$ relative to a zero-cost identity highway $x$. Meanwhile, **MobileNet** eliminated the $O(C_{\\text{in}} C_{\\text{out}} K^2)$ FLOP bottleneck by factoring spatial filtering from cross-channel mixing.

{{arch:resnet-block}}

## 2. Step-by-Step Tensor Shape Trace

Tracing a downsampling **ResNet BasicBlock** ($C_{\\text{in}} = 64 \\to C_{\\text{out}} = 128, \\, s = 2$) and a **ResNet-50 Bottleneck**:

1. **BasicBlock Input $x$:** \`(B, 64, 56, 56)\`
2. **Main Branch \`Conv3×3(64→128, s=2) → BN → ReLU\`:** \`(B, 128, 28, 28)\` $\\to$ \`Conv3×3(128→128, s=1) → BN\` $\\to$ $F(x)$ \`(B, 128, 28, 28)\` (no ReLU yet!).
3. **Shortcut Branch \`Conv1×1(64→128, s=2) → BN\`:** $S(x)$ \`(B, 128, 28, 28)\` (pure identity \`x\` whenever stride=1 and channels match).
4. **Elementwise Merge + ReLU:** \`ReLU(F(x) + S(x))\` $\\to$ \`(B, 128, 28, 28)\`.
5. **ResNet-50 Bottleneck ($4\\times$ squeeze):** \`(B, 256, H, W)\` $\\xrightarrow{1\\times 1}$ \`(B, 64, H, W)\` $\\xrightarrow{3\\times 3}$ \`(B, 64, H, W)\` $\\xrightarrow{1\\times 1}$ \`(B, 256, H, W)\` + $x$.

## 3. Annotated Mathematics

**Residual Block Forward & Gradient Highway:**

$$
y = \\text{ReLU}\\big(F(x, \\{W_i\\}) + S(x)\\big), \\qquad \\frac{\\partial \\mathcal{L}}{\\partial x} = \\frac{\\partial \\mathcal{L}}{\\partial y_{\\text{pre}}} \\left( I + \\frac{\\partial F(x)}{\\partial x} \\right) \\quad (\\text{when } S(x)=x)
$$

- $x \\in \\mathbb{R}^{B \\times C_{\\text{in}} \\times H \\times W}$: incoming feature tensor.
- $F(x)$: two-layer $3\\times 3$ residual transformation (signed output, so $F(x)$ can both add and subtract features from $x$).
- $I$: identity Jacobian term guaranteeing unimpeded backward gradient flow across $50$–$152+$ layers.

**Depthwise Separable Convolution Compute Ratio:**

$$
\\frac{\\text{MACs}_{\\text{DW-Sep}}}{\\text{MACs}_{\\text{Std}}} = \\frac{C_{\\text{in}} K^2 + C_{\\text{in}} C_{\\text{out}}}{C_{\\text{in}} C_{\\text{out}} K^2} = \\frac{1}{C_{\\text{out}}} + \\frac{1}{K^2}
$$

- For $K = 3, \\, C_{\\text{out}} = 256$: $\\frac{1}{256} + \\frac{1}{9} \\approx 0.115$ (**~8.7× fewer FLOPs & params**).

## 4. Minimal PyTorch & Research Tradeoffs

\`\`\`python
import torch
import torch.nn as nn

class ResidualBlock(nn.Module):
    def __init__(self, in_ch: int, out_ch: int, stride: int = 1):
        super().__init__()
        self.fn = nn.Sequential(
            nn.Conv2d(in_ch, out_ch, 3, stride=stride, padding=1, bias=False),
            nn.BatchNorm2d(out_ch),
            nn.ReLU(inplace=True),
            nn.Conv2d(out_ch, out_ch, 3, stride=1, padding=1, bias=False),
            nn.BatchNorm2d(out_ch),
        )
        self.shortcut = (
            nn.Identity() if stride == 1 and in_ch == out_ch
            else nn.Sequential(
                nn.Conv2d(in_ch, out_ch, 1, stride=stride, bias=False),
                nn.BatchNorm2d(out_ch),
            )
        )

    def forward(self, x: torch.Tensor) -> torch.Tensor:
        return torch.relu(self.fn(x) + self.shortcut(x))

class DepthwiseSeparableConv(nn.Module):
    def __init__(self, in_ch: int, out_ch: int, stride: int = 1):
        super().__init__()
        self.dw = nn.Conv2d(in_ch, in_ch, 3, stride=stride, padding=1, groups=in_ch, bias=False)
        self.pw = nn.Conv2d(in_ch, out_ch, 1, bias=False)
        self.bn = nn.BatchNorm2d(out_ch)

    def forward(self, x: torch.Tensor) -> torch.Tensor:
        return torch.relu(self.bn(self.pw(torch.relu(self.dw(x)))))

x = torch.randn(2, 64, 32, 32)
print("Residual out:", tuple(ResidualBlock(64, 128, stride=2)(x).shape))
print("DW-Sep out  :", tuple(DepthwiseSeparableConv(64, 128)(x).shape))
\`\`\`

### Research & Engineering Takeaways
- **ResNet-v1 vs. Pre-Activation ResNet-v2:** Moving \`BN -> ReLU\` before \`Conv\` inside $F(x)$ removes the post-add ReLU on the highway, making 1000-layer networks trainable without gradient clipping.
- **BatchNorm vs. GroupNorm at Small Batch Sizes:** BatchNorm breaks when $B \\le 2$ (common in object detection/segmentation); swap to \`GroupNorm\` or \`LayerNorm\` (ConvNeXt).
- **Inverted Bottlenecks (MobileNetV2 / ConvNeXt):** Expanding channels $4\\times$ *before* the cheap depthwise conv ($64 \\to 256 \\to 64$) preserves rich manifold capacity inside linear bottlenecks while keeping spatial MACs low.
`,
  knowledgeChecks: [
    {
      id: 'resnet-kc-1',
      question:
        'Why do ResNet identity skip connections prevent gradient vanishing in 100-layer networks?',
      options: [
        'They replace all 3×3 convolutions with 1×1 convolutions',
        'Addition creates an additive term I in ∂y/∂x = I + ∂F/∂x, letting gradients flow directly from later layers to early layers',
        'They freeze early convolutional weights during the first 10 epochs',
        'They eliminate the need for any activation functions',
      ],
      correctIndex: 1,
      explanation:
        'Because y = F(x) + x, differentiating with respect to x gives ∂L/∂x = ∂L/∂y · (I + ∂F/∂x). Even when ∂F/∂x is small, the identity path I preserves gradient magnitude across depth.',
    },
    {
      id: 'resnet-kc-2',
      question:
        'Approximately how many parameters does a 3×3 Depthwise Separable Convolution use compared to a standard 3×3 Conv2d with C_in = 128 and C_out = 256 (excluding BatchNorm)?',
      options: [
        'About 50% of the standard conv',
        'About 11.5% of the standard conv (roughly 8.7× fewer)',
        'Twice as many parameters',
        'Exactly the same number of parameters',
      ],
      correctIndex: 1,
      explanation:
        'The ratio is 1/C_out + 1/K² = 1/256 + 1/9 ≈ 0.0039 + 0.1111 = 0.115 (about 11.5% of standard 3×3 parameters).',
    },
    {
      id: 'resnet-kc-3',
      question:
        'You are training a high-resolution segmentation model with batch size B = 2 per GPU and notice unstable validation loss. Which normalization change directly fixes noisy batch statistics?',
      options: [
        'Switching from BatchNorm2d to GroupNorm or LayerNorm',
        'Increasing kernel size from 3×3 to 7×7',
        'Removing all skip connections',
        'Setting stride=2 on every layer',
      ],
      correctIndex: 0,
      explanation:
        'BatchNorm computes mean and variance across the batch dimension, which becomes noisy when B ≤ 2. GroupNorm and LayerNorm normalize per sample independently of batch size.',
    },
  ],
};
