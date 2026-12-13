import type { Lesson } from '../../../types/curriculum';

export const imageSegmentationLesson: Lesson = {
  id: 'image-segmentation',
  moduleId: 'cv-dense-prediction',
  title: 'Image Segmentation',
  subtitle: 'Semantic, instance & panoptic masks, U-Net skip connections, Dice loss, Mask R-CNN, and SAM',
  estimatedMinutes: 11,
  difficulty: 'Advanced',
  prerequisites: ['CNN', 'Object Detection'],
  summary:
    'Master pixel-level prediction across semantic, instance, and panoptic segmentation: why U-Net encoder-decoder skip connections recover fine boundaries, how Dice loss handles imbalanced masks, and how Mask R-CNN and SAM segment arbitrary objects.',
  keyTakeaways: [
    'Semantic segmentation classifies each pixel by category; Instance segmentation separates individual countable objects; Panoptic segmentation unifies both.',
    'U-Net concatenates high-resolution encoder feature maps directly into decoder upsampling stages so fine boundaries survive downsampling.',
    'Combining Cross-Entropy with soft Dice Loss prevents tiny foreground masks (e.g., medical lesions) from being ignored.',
    'Mask R-CNN adds a parallel FCN mask head over RoIAlign boxes, while SAM (Segment Anything) conditions mask decoding on interactive point/box/text prompts.',
  ],
  content: `## 1. Mental Model & Failure Mode: Context vs. Crisp Pixel Boundaries

Bounding rectangles waste pixels on curved arteries, road lanes, and overlapping crowds. **Image Segmentation** predicts a dense per-pixel mask $(B, K, H, W)$—splitting into **Semantic** (class per pixel), **Instance** (separate mask per countable object), and **Panoptic** (both unified).

**Two critical failure modes define modern segmentation design:**
1. **Encoder-Bottleneck Blur:** Standard CNN encoders halve $(H, W)$ repeatedly to build global semantic context—yet trying to upsample directly from a $16\\times 16$ bottleneck turns crisp cell walls or hairlines into blurry blobs because exact sub-pixel positions were pooled away. **U-Net** fixes this by piping high-res encoder features across skip bridges to the decoder.
2. **Class-Imbalance Blindness in Cross-Entropy:** If a lesion covers only $0.5\\%$ of an X-ray, predicting all-background scores $99.5\\%$ pixel accuracy! **Soft Dice Loss** directly optimizes overlap ($2|P \\cap G| / (|P| + |G|)$) regardless of foreground size.

{{arch:unet}}

## 2. Step-by-Step Tensor Shape Trace

Tracing a 2-stage **Mini U-Net** classifying $K = 2$ semantic masks on a \`128×128\` RGB input:

1. **Input image:** \`(B, 3, 128, 128)\`
2. **Encoder Stage 1 ($E_1$) + Pool:** \`DoubleConv(3→32)\` $\\to$ skip $E_1$ \`(B, 32, 128, 128)\` $\\xrightarrow{\\text{MaxPool}}$ \`(B, 32, 64, 64)\`.
3. **Encoder Stage 2 ($E_2$) + Pool:** \`DoubleConv(32→64)\` $\\to$ skip $E_2$ \`(B, 64, 64, 64)\` $\\xrightarrow{\\text{MaxPool}}$ \`(B, 64, 32, 32)\`.
4. **Bottleneck:** \`DoubleConv(64→128)\` $\\to$ \`(B, 128, 32, 32)\`.
5. **Decoder Stage 2:** bilinear upsample to \`(B, 128, 64, 64)\` $\\to$ \`cat([up, E_2], dim=1)\` \`(B, 192, 64, 64)\` $\\to$ \`DoubleConv(192→64)\` \`(B, 64, 64, 64)\`.
6. **Decoder Stage 1 + 1×1 Head:** upsample + concat $E_1$ \`(B, 96, 128, 128)\` $\\to$ \`DoubleConv(96→32)\` $\\xrightarrow{\\text{Conv1×1}}$ logits \`(B, 2, 128, 128)\`.

## 3. Annotated Mathematics

**U-Net Skip Concatenation & 1×1 Pixel Head:**

$$
D_s = \\text{DoubleConv}_s\\Big(\\big[\\text{Up}(D_{s+1}) \\,\\Vert\\, E_s\\big]\\Big) \\in \\mathbb{R}^{B \\times C_s \\times H_s \\times W_s}, \\qquad \\hat{Y} = \\text{Conv}_{1\\times 1}(D_1) \\in \\mathbb{R}^{B \\times K \\times H \\times W}
$$

- $E_s$: encoder activation cached *before* pooling at scale $s$ (carries crisp edge localization).
- $\\Vert$: channel concatenation along \`dim=1\`, preserving raw edges alongside upsampled semantics.

**Combined Cross-Entropy + Soft Dice Objective:**

$$
\\mathcal{L}_{\\text{Dice}}(p, g) = 1 - \\frac{2 \\sum_{i=1}^{HW} p_i g_i + \\varepsilon}{\\sum_{i=1}^{HW} p_i + \\sum_{i=1}^{HW} g_i + \\varepsilon}, \\qquad \\mathcal{L} = \\mathcal{L}_{\\text{CE}} + \\lambda \\, \\mathcal{L}_{\\text{Dice}}
$$

- $p_i = \\text{softmax}(\\hat{Y})_{i, c} \\in (0, 1)$: predicted foreground probability at pixel $i$; $g_i \\in \\{0, 1\\}$: binary ground-truth indicator; $\\varepsilon = 10^{-6}$ prevents $0/0$.

## 4. Minimal PyTorch & Research Tradeoffs

\`\`\`python
import torch
import torch.nn as nn
import torch.nn.functional as F

class DoubleConv(nn.Module):
    def __init__(self, in_ch: int, out_ch: int):
        super().__init__()
        self.net = nn.Sequential(
            nn.Conv2d(in_ch, out_ch, 3, padding=1, bias=False), nn.BatchNorm2d(out_ch), nn.ReLU(inplace=True),
            nn.Conv2d(out_ch, out_ch, 3, padding=1, bias=False), nn.BatchNorm2d(out_ch), nn.ReLU(inplace=True),
        )

    def forward(self, x: torch.Tensor) -> torch.Tensor:
        return self.net(x)

class MiniUNet(nn.Module):
    def __init__(self, in_ch=3, num_classes=2):
        super().__init__()
        self.enc1, self.enc2 = DoubleConv(in_ch, 32), DoubleConv(32, 64)
        self.bottleneck = DoubleConv(64, 128)
        self.pool = nn.MaxPool2d(2)
        self.dec2, self.dec1 = DoubleConv(128 + 64, 64), DoubleConv(64 + 32, 32)
        self.head = nn.Conv2d(32, num_classes, kernel_size=1)

    def forward(self, x: torch.Tensor) -> torch.Tensor:
        e1 = self.enc1(x)
        e2 = self.enc2(self.pool(e1))
        b = self.bottleneck(self.pool(e2))
        d2 = self.dec2(torch.cat([F.interpolate(b, size=e2.shape[-2:], mode="bilinear", align_corners=False), e2], dim=1))
        d1 = self.dec1(torch.cat([F.interpolate(d2, size=e1.shape[-2:], mode="bilinear", align_corners=False), e1], dim=1))
        return self.head(d1)

def soft_dice_loss(logits: torch.Tensor, target: torch.Tensor, eps: float = 1e-6) -> torch.Tensor:
    probs = torch.softmax(logits, dim=1)[:, 1]
    tgt = (target == 1).float()
    inter = (probs * tgt).sum(dim=(1, 2))
    return (1.0 - (2.0 * inter + eps) / (probs.sum(dim=(1, 2)) + tgt.sum(dim=(1, 2)) + eps)).mean()

logits = MiniUNet()(torch.randn(2, 3, 128, 128))
target = torch.randint(0, 2, (2, 128, 128))
print("U-Net logits:", tuple(logits.shape), "| CE+Dice:", round((F.cross_entropy(logits, target) + soft_dice_loss(logits, target)).item(), 4))
\`\`\`

### Research & Engineering Takeaways
- **Bilinear + Conv vs. \`ConvTranspose2d\`:** Transposed convs create checkerboard artifacts when kernel size isn't divisible by stride; \`F.interpolate(..., mode='bilinear')\` + $3\\times 3$ Conv2d eliminates checkerboards and handles odd input dimensions cleanly via \`size=e_s.shape[-2:]\`.
- **Never Bilinear-Resize Integer Ground-Truth Masks:** Bilinear interpolation averages class \`0\` and class \`2\` into fake class \`1\` along object borders—always resize segmentation label maps with \`mode='nearest'\`.
- **Foundation Promptable Segmentation (SAM):** Segment Anything decouples a heavy MAE-ViT image encoder (runs once per image $\\to$ \`(B, 256, 64, 64)\`) from a lightweight ~10ms Two-Way Transformer mask decoder conditioned on point/box prompts.
`,
  knowledgeChecks: [
    {
      id: 'seg-kc-1',
      question:
        'What is the key difference between Instance Segmentation and Semantic Segmentation?',
      options: [
        'Semantic segmentation runs only on grayscale images',
        'Semantic segmentation assigns every pixel a class label without separating objects of the same class, while Instance segmentation produces a distinct mask per individual object',
        'Instance segmentation cannot predict foreground objects',
        'Semantic segmentation requires 3D point clouds',
      ],
      correctIndex: 1,
      explanation:
        'In semantic segmentation, two adjacent pedestrians share the same "person" mask. Instance segmentation distinguishes Person #1 from Person #2 as separate masks.',
    },
    {
      id: 'seg-kc-2',
      question:
        'Why does U-Net concatenate encoder feature maps into the decoder instead of relying solely on the bottleneck features?',
      options: [
        'To reduce the number of output classes',
        'To reintroduce high-resolution spatial boundary details lost during pooling/downsampling',
        'To eliminate all activation functions in the decoder',
        'To avoid computing gradients in the encoder',
      ],
      correctIndex: 1,
      explanation:
        'Repeated downsampling captures global semantics but discards fine spatial geometry. Skip concatenations pass crisp early-layer edge and texture maps directly to the decoder.',
    },
    {
      id: 'seg-kc-3',
      question:
        'When resizing a ground-truth integer segmentation mask tensor of class IDs {0, 1, 2, 3}, which interpolation mode must you use?',
      options: [
        'Bilinear interpolation',
        'Bicubic interpolation',
        'Nearest-neighbor interpolation',
        'Lanczos interpolation',
      ],
      correctIndex: 2,
      explanation:
        'Bilinear or bicubic interpolation averages integer labels (creating invalid or wrong intermediate class IDs like 1.5 or 1 along borders). Nearest-neighbor preserves exact discrete class IDs.',
    },
  ],
};
