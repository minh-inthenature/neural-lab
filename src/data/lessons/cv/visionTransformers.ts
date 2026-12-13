import type { Lesson } from '../../../types/curriculum';

export const visionTransformersLesson: Lesson = {
  id: 'vision-transformer',
  moduleId: 'cv-modern-vision',
  title: 'Vision Transformers (ViT)',
  subtitle: 'Patch embeddings via Conv2d, [CLS] tokens, positional encodings, MHSA, and inductive bias',
  estimatedMinutes: 12,
  difficulty: 'Advanced',
  prerequisites: ['Self-Attention', 'ResNet'],
  summary:
    'See how Vision Transformers convert 2D images into token sequences using non-overlapping Conv2d patchification, add positional embeddings, and apply global Multi-Head Self-Attention—plus why ViT trades CNN inductive bias for data scalability.',
  keyTakeaways: [
    'Patch embedding splits an image (B, C, H, W) into N = (H/P)(W/P) tokens of width D in a single Conv2d(C, D, kernel_size=P, stride=P) call.',
    'Because self-attention is permutation-equivariant, learned positional embeddings E_pos ∈ R^{(N+1) × D} are essential to encode 2D spatial layout.',
    'Every ViT block has global O(N²) receptive field from Layer 1, unlike CNNs which expand local 3×3 windows gradually.',
    'CNNs generalize better on small datasets due to locality and translation equivariance; ViTs scale superiorly with large pretraining datasets and strong augmentations.',
  ],
  diagrams: [
    {
      id: 'self-attention-flow',
      title: 'Scaled Dot-Product Attention in ViT Blocks',
      caption: 'Every patch token attends globally to all N+1 tokens (patches + [CLS]) inside each Transformer encoder layer.',
    },
  ],
  content: `## 1. Mental Model & Failure Mode: Treating Images as Patch Tokens

For a decade, Computer Vision treated 2D convolutions as mandatory. Applying standard Transformer self-attention directly to every pixel of a $224 \\times 224$ image explodes immediately: $N = 50{,}176$ pixels requires an attention matrix of $50{,}176^2 \\approx 2.5\\text{ billion}$ entries per head per layer!

**Vision Transformer (ViT)** (Dosovitskiy et al., 2020) solved this with an elegant abstraction: slice the image into non-overlapping $P \\times P$ patches ($16 \\times 16$) like visual words, collapsing $50{,}176$ pixels down to just $N = 14 \\times 14 = 196$ tokens—and let every patch talk globally to every other patch from **Layer 1**.

{{arch:vit}}

## 2. Step-by-Step Tensor Shape Trace

Tracing **ViT-Base/16** ($P=16, D=768, H_{\\text{heads}}=12, L=12$) on a standard $224 \\times 224$ RGB batch:

1. **Input image $X$:** \`(B, 3, 224, 224)\`
2. **Patch Embedding \`Conv2d(3, 768, k=16, s=16)\`:** \`(B, 768, 14, 14)\` $\\xrightarrow{\\text{flatten(2).transpose(1,2)}}$ \`(B, 196, 768)\`.
3. **Prepend \`[CLS]\` + Positional Embedding:** concat \`cls_token\` \`(B, 1, 768)\` + add \`pos_embed\` \`(1, 197, 768)\` $\\to$ $Z_0$ \`(B, 197, 768)\`.
4. **Inside Transformer Encoder Block ($\\times 12$):**
   - \`LayerNorm\` $\\to$ \`(B, 197, 768)\`
   - \`MHSA\`: $Q, K, V$ reshaped to \`(B, 12, 197, 64)\` $\\to$ attention map \`(B, 12, 197, 197)\` $\\to$ output \`(B, 197, 768)\` + residual \`+\`
   - \`LayerNorm\` $\\to$ \`MLP (768 → 3072 → 768)\` $\\to$ \`(B, 197, 768)\` + residual \`+\`
5. **Classification Head:** \`LN(Z_12)[:, 0]\` \`(B, 768)\` $\\xrightarrow{\\text{Linear(768, 1000)}}$ logits \`(B, 1000)\`.

## 3. Annotated Mathematics

**Patchification, \`[CLS]\` & Positional Injection:**

$$
Z_0 = \\big[\\mathbf{x}_{\\text{cls}}; \\, \\text{PatchEmbed}(X)\\big] + E_{\\text{pos}} \\in \\mathbb{R}^{B \\times (N+1) \\times D}, \\qquad N = \\frac{H \\cdot W}{P^2}
$$

- $\\mathbf{x}_{\\text{cls}} \\in \\mathbb{R}^{1 \\times 1 \\times D}$: learnable global readout token aggregating scene evidence via attention.
- $E_{\\text{pos}} \\in \\mathbb{R}^{1 \\times (N+1) \\times D}$: learnable position lookup (mandatory because self-attention is permutation-equivariant!).

**Pre-Norm Transformer Encoder Block & Scaled Dot-Product Attention:**

$$
Z'_l = \\text{MHSA}\\big(\\text{LN}(Z_{l-1})\\big) + Z_{l-1}, \\qquad Z_l = \\text{MLP}\\big(\\text{LN}(Z'_l)\\big) + Z'_l
$$

$$
\\text{Attention}(Q, K, V) = \\text{softmax}\\left(\\frac{Q K^\\top}{\\sqrt{d_k}}\\right) V, \\qquad d_k = \\frac{D}{H_{\\text{heads}}} = 64
$$

{{diagram:self-attention-flow}}

- $Q, K, V \\in \\mathbb{R}^{B \\times H_{\\text{heads}} \\times (N+1) \\times d_k}$: per-head queries, keys, values; dividing by $\\sqrt{d_k}$ keeps dot-product variance near $1$ so softmax does not saturate.

## 4. Minimal PyTorch & Research Tradeoffs

\`\`\`python
import torch
import torch.nn as nn

class PatchEmbed(nn.Module):
    def __init__(self, img_size=224, patch_size=16, in_ch=3, embed_dim=192):
        super().__init__()
        self.num_patches = (img_size // patch_size) ** 2
        self.proj = nn.Conv2d(in_ch, embed_dim, kernel_size=patch_size, stride=patch_size)

    def forward(self, x: torch.Tensor) -> torch.Tensor:
        return self.proj(x).flatten(2).transpose(1, 2)  # (B, N, D)

class ViTBlock(nn.Module):
    def __init__(self, dim=192, heads=4, mlp_ratio=4.0):
        super().__init__()
        self.norm1 = nn.LayerNorm(dim)
        self.attn = nn.MultiheadAttention(dim, heads, batch_first=True)
        self.norm2 = nn.LayerNorm(dim)
        hidden = int(dim * mlp_ratio)
        self.mlp = nn.Sequential(nn.Linear(dim, hidden), nn.GELU(), nn.Linear(hidden, dim))

    def forward(self, x: torch.Tensor) -> torch.Tensor:
        h = self.norm1(x)
        x = x + self.attn(h, h, h, need_weights=False)[0]
        return x + self.mlp(self.norm2(x))

class MiniViT(nn.Module):
    def __init__(self, img_size=224, patch_size=16, embed_dim=192, depth=4, num_classes=10):
        super().__init__()
        self.patch_embed = PatchEmbed(img_size, patch_size, 3, embed_dim)
        self.cls_token = nn.Parameter(torch.zeros(1, 1, embed_dim))
        self.pos_embed = nn.Parameter(torch.randn(1, 1 + self.patch_embed.num_patches, embed_dim) * 0.02)
        self.blocks = nn.ModuleList([ViTBlock(embed_dim, heads=4) for _ in range(depth)])
        self.norm = nn.LayerNorm(embed_dim)
        self.head = nn.Linear(embed_dim, num_classes)

    def forward(self, x: torch.Tensor) -> torch.Tensor:
        B = x.shape[0]
        x = torch.cat([self.cls_token.expand(B, -1, -1), self.patch_embed(x)], dim=1) + self.pos_embed
        for blk in self.blocks:
            x = blk(x)
        return self.head(self.norm(x[:, 0]))

logits = MiniViT()(torch.randn(2, 3, 224, 224))
print("MiniViT logits:", tuple(logits.shape))
\`\`\`

### Research & Engineering Takeaways
- **Inductive Bias vs. Scale:** CNNs hardcode 2D locality and translation equivariance—winning on small datasets (<50k images) from scratch—whereas ViTs learn spatial priors from data and scale superiorly with ImageNet-21k/CLIP/DINOv2 pretraining or DeiT-style strong augmentations (RandAugment, Mixup, CutMix, DropPath).
- **Pre-Norm vs. Post-Norm:** Pre-Norm puts LayerNorm inside the residual branches, keeping an unobstructed identity gradient highway across 12–32+ layers without brittle learning-rate warmup tuning.
- **$O(N^2)$ High-Res Cost & \`batch_first=True\`:** Doubling resolution ($224 \\to 448$) quadruples $N$ ($196 \\to 784$) and expands attention memory $16\\times$ (motivating Swin windowed attention or FlashAttention); also always pass \`batch_first=True\` to \`nn.MultiheadAttention\`.
`,
  knowledgeChecks: [
    {
      id: 'vit-kc-1',
      question:
        'An image of shape (4, 3, 224, 224) is passed to a ViT with patch size P = 14 and embedding dim D = 384, plus 1 [CLS] token. What is the token sequence shape entering the Transformer blocks?',
      options: ['(4, 197, 384)', '(4, 256, 384)', '(4, 257, 384)', '(4, 14, 384)'],
      correctIndex: 2,
      explanation:
        'Grid size = 224 / 14 = 16, so N = 16 × 16 = 256 patch tokens. Adding 1 [CLS] token gives 257 tokens of dimension 384: (4, 257, 384).',
    },
    {
      id: 'vit-kc-2',
      question:
        'What happens if you remove positional embeddings from a Vision Transformer?',
      options: [
        'The patch projection Conv2d stops working',
        'Self-attention treats image patches as an unordered bag-of-patches, losing spatial layout awareness',
        'Inference speed drops by 50%',
        'The [CLS] token automatically learns 2D coordinates without positional embeddings',
      ],
      correctIndex: 1,
      explanation:
        'Self-attention is permutation-equivariant: shuffling the order of patch tokens produces identically shuffled outputs unless positional embeddings inject spatial coordinates.',
    },
    {
      id: 'vit-kc-3',
      question:
        'Why do CNNs often outperform plain ViTs when trained from scratch on a small dataset of 5,000 images?',
      options: [
        'CNNs have built-in locality and translation equivariance inductive biases that require fewer samples to learn',
        'ViTs cannot use LayerNorm or GELU activations on small datasets',
        'CNNs use O(N²) global attention in every layer',
        'ViTs only support grayscale images',
      ],
      correctIndex: 0,
      explanation:
        'CNNs hardcode spatial locality and weight sharing, whereas ViTs must learn spatial relationships from data—making ViTs shine with pretraining or strong augmentation.',
    },
  ],
};
