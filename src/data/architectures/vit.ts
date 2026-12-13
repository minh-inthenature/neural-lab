import type { ArchitectureBlueprint } from '../../types/architecture';

export const vitBlueprint: ArchitectureBlueprint = {
  id: 'vit',
  modelName: 'Vision Transformer (ViT-Base/16)',
  shortTitle: 'Vision Transformer (ViT) Blueprint',
  subtitle:
    'Interactive end-to-end ViT dataflow including all 6 internal Pre-Norm Transformer Encoder layers.',
  lessonId: 'vision-transformer',
  blocks: [
    {
      id: 'vit-input',
      label: 'Input Image',
      operation: 'Normalized RGB Tensor',
      outputShape: '(B, 3, 224, 224)',
      group: 'Main Flow',
      accent: 'neutral',
      mentalModel:
        'Think of an image tensor as a 2D spatial grid of 3 color measurements per pixel, standardized to zero mean and unit variance per channel. Feeding raw pixels directly into a Transformer fails because 224 × 224 = 50,176 pixel tokens would require a 50,176 × 50,176 attention matrix (~10 GB per head in FP32), making global attention computationally infeasible.',
      shapeTrace: [
        'Raw RGB uint8 image: (H=224, W=224, C=3) in [0, 255]',
        'Rescale & permute to channels-first: (3, 224, 224) in [0.0, 1.0]',
        'Channel-wise z-normalization + batching: (B, 3, 224, 224)',
      ],
      mathLatex: `$$
\\tilde{X}_{b,c,h,w} = \\frac{X_{b,c,h,w} - \\mu_c}{\\sigma_c}, \\qquad \\tilde{X} \\in \\mathbb{R}^{B \\times 3 \\times 224 \\times 224}
$$

- $B$: batch size (number of images processed in parallel).
- $c \\in \\{0, 1, 2\\}$: RGB color channels; $\\mu_c, \\sigma_c \\in \\mathbb{R}^3$ are dataset channel mean and standard deviation (e.g., ImageNet stats).
- $h, w \\in [0, 223]$: spatial row and column coordinates.`,
      pytorchCode: `import torch

# Simulated batch of normalized RGB images
B = 4
x = torch.randn(B, 3, 224, 224)
mean = torch.tensor([0.485, 0.456, 0.406]).view(1, 3, 1, 1)
std = torch.tensor([0.229, 0.224, 0.225]).view(1, 3, 1, 1)
x_norm = (x - mean) / std
print("Input tensor:", tuple(x_norm.shape))`,
      researchTradeoffs: [
        'ImageNet standardization (mean/std) keeps input variance near 1 so the initial Conv2d patch projection produces well-conditioned activations before LayerNorm.',
        'At higher input resolutions (e.g., 384×384 or 448×448), patch count grows quadratically with side length unless patch size P scales proportionally.',
        'Unlike CNNs that can accept arbitrary spatial sizes natively, plain ViTs tie the grid dimensions (H/P, W/P) to a fixed positional embedding table.',
      ],
    },
    {
      id: 'vit-patch-embed',
      label: 'Patch Embedding',
      operation: 'Conv2d(3, 768, k=16, s=16)',
      outputShape: '(B, 196, 768)',
      group: 'Main Flow',
      accent: 'primary',
      mentalModel:
        'Patch embedding acts like slicing a photograph into a 14 × 14 grid of 16 × 16 postage stamps and summarizing each stamp into a 768-dimensional word vector. Using a non-overlapping stride-P convolution avoids manual tensor slicing and collapses 50,176 pixels down to 196 tokens in a single GPU-optimized GEMM.',
      shapeTrace: [
        'Input image: (B, 3, 224, 224)',
        'Conv2d(3, 768, kernel_size=16, stride=16): (B, 768, 14, 14)',
        'Flatten spatial axes .flatten(2): (B, 768, 196)',
        'Transpose to token-major .transpose(1, 2): (B, 196, 768)',
      ],
      mathLatex: `$$
x_p^i = \\text{vec}\\!\\big(X_{:, \\, \\text{patch}_i}\\big) \\in \\mathbb{R}^{B \\times (P^2 C)}, \\qquad z_{\\text{patch}}^i = x_p^i E + b \\in \\mathbb{R}^{B \\times D}
$$

- $P = 16$: patch side length; each patch holds $P^2 C = 16^2 \\times 3 = 768$ raw values.
- $N = (H/P)(W/P) = 14 \\times 14 = 196$: total number of patch tokens.
- $E \\in \\mathbb{R}^{768 \\times 768}$: linear projection weights (stored as a Conv2d kernel of shape $(D, C, P, P)$).
- $D = 768$: Transformer model width (ViT-Base).`,
      pytorchCode: `import torch
import torch.nn as nn

class PatchEmbed(nn.Module):
    def __init__(self, in_ch=3, embed_dim=768, patch_size=16):
        super().__init__()
        self.proj = nn.Conv2d(in_ch, embed_dim, kernel_size=patch_size, stride=patch_size)

    def forward(self, x: torch.Tensor) -> torch.Tensor:
        # (B, 3, 224, 224) -> (B, 768, 14, 14) -> (B, 196, 768)
        return self.proj(x).flatten(2).transpose(1, 2)

x = torch.randn(2, 3, 224, 224)
tokens = PatchEmbed()(x)
print("Patch tokens:", tuple(tokens.shape))`,
      researchTradeoffs: [
        'Larger patch size P (e.g., 32 vs. 16 vs. 14) cuts sequence length N by 4× and attention FLOPs by 16×, at the cost of coarser fine-grained spatial detail.',
        'Early Conv stems (e.g., 4–5 small 3×3 stride-2 convolutions before tokenization) improve ViT optimization stability and accuracy over a single large 16×16 linear projection (Xiao et al., 2021).',
        'A single Conv2d(k=P, s=P) introduces zero cross-patch overlap, meaning high-frequency edges falling right on a 16-pixel boundary must be integrated later by self-attention.',
      ],
    },
    {
      id: 'vit-cls-pos',
      label: '[CLS] + PosEmbed',
      operation: 'Prepend Token & Add E_pos',
      outputShape: '(B, 197, 768)',
      group: 'Main Flow',
      accent: 'secondary',
      mentalModel:
        'Self-attention treats its input like an unordered bag of tokens—shuffling the 196 patches produces the exact same feature set in shuffled order. Adding a learned positional vector stamps every patch with its (row, col) address, while prepending a blank [CLS] token creates a dedicated scratchpad that aggregates global image context without biasing toward any corner patch.',
      shapeTrace: [
        'Patch tokens: (B, 196, 768)',
        'Expand learnable cls_token (1, 1, 768) -> (B, 1, 768)',
        'Concatenate along token dim=1: (B, 197, 768)',
        'Broadcast-add pos_embed (1, 197, 768): (B, 197, 768)',
      ],
      mathLatex: `$$
Z_0 = \\big[\\mathbf{x}_{\\text{cls}}; \\, z_{\\text{patch}}^1; \\, \\dots; \\, z_{\\text{patch}}^N\\big] + E_{\\text{pos}}, \\qquad Z_0 \\in \\mathbb{R}^{B \\times (N+1) \\times D}
$$

- $\\mathbf{x}_{\\text{cls}} \\in \\mathbb{R}^{1 \\times 1 \\times D}$: learnable global summary token broadcast to batch size $B$.
- $E_{\\text{pos}} \\in \\mathbb{R}^{1 \\times 197 \\times 768}$: learnable 1D positional embedding table (1 \`[CLS]\` slot + 196 spatial slots).
- $Z_0$: initial token sequence entering Transformer Encoder Layer 1.`,
      pytorchCode: `import torch
import torch.nn as nn

B, N, D = 2, 196, 768
patch_tokens = torch.randn(B, N, D)
cls_token = nn.Parameter(torch.zeros(1, 1, D))
pos_embed = nn.Parameter(torch.randn(1, N + 1, D) * 0.02)

cls_expanded = cls_token.expand(B, -1, -1)          # (B, 1, 768)
z0 = torch.cat([cls_expanded, patch_tokens], dim=1) # (B, 197, 768)
z0 = z0 + pos_embed                                 # (B, 197, 768)
print("Encoder input Z_0:", tuple(z0.shape))`,
      researchTradeoffs: [
        'Changing test resolution (224→384) requires separating pos_embed[:, :1] ([CLS]) from pos_embed[:, 1:], reshaping the patch grid to (1, 14, 14, D), and bicubic-interpolating to (1, 24, 24, D).',
        'Global Average Pooling (GAP) over the 196 patch tokens often matches or slightly outperforms [CLS] in fine-tuning and self-supervised models like MAE, whereas [CLS] is standard in DINO/CLIP.',
        '2D Rotary Position Embeddings (2D RoPE) or relative position bias (Swin) extrapolate to unseen resolutions far better than fixed absolute E_pos.',
      ],
    },
    {
      id: 'vit-encoder-block',
      label: 'Transformer Encoder Block (×L)',
      operation: 'L=12 Repeated Pre-Norm Layers',
      outputShape: '(B, 197, 768)',
      group: 'Main Flow',
      accent: 'amber',
      mentalModel:
        'Each Encoder Block alternates two complementary moves: global communication across patches (MHSA mixes information between tokens) followed by per-token computation (MLP transforms each token representation independently). Repeating this shape-preserving block L=12 times lets low-level textures in early layers evolve into object-level semantics by Layer 12.',
      shapeTrace: [
        'Block input Z_{l-1}: (B, 197, 768)',
        'MHSA sub-block (LN -> MHSA -> +): (B, 197, 768)',
        'MLP sub-block (LN -> FFN -> +): (B, 197, 768)',
        'Output Z_l preserves exact shape across all L=12 layers',
      ],
      mathLatex: `$$
Z'_l = \\text{MHSA}\\big(\\text{LN}(Z_{l-1})\\big) + Z_{l-1}, \\qquad Z_l = \\text{MLP}\\big(\\text{LN}(Z'_l)\\big) + Z'_l
$$

- $Z_{l-1}, Z'_l, Z_l \\in \\mathbb{R}^{B \\times 197 \\times 768}$: hidden states at layer $l \\in \\{1, \\dots, 12\\}$.
- $\\text{LN}$: LayerNorm applied per token across the $D=768$ feature axis.
- Tap any of the 6 internal sub-blocks inside the Transformer Encoder container below to inspect its exact mechanics.`,
      pytorchCode: `import torch
import torch.nn as nn

class TransformerEncoderBlock(nn.Module):
    def __init__(self, dim=768, heads=12, mlp_ratio=4.0):
        super().__init__()
        self.ln1 = nn.LayerNorm(dim)
        self.attn = nn.MultiheadAttention(dim, heads, batch_first=True)
        self.ln2 = nn.LayerNorm(dim)
        hidden = int(dim * mlp_ratio)
        self.mlp = nn.Sequential(
            nn.Linear(dim, hidden),
            nn.GELU(),
            nn.Linear(hidden, dim),
        )

    def forward(self, x: torch.Tensor) -> torch.Tensor:
        h = self.ln1(x)
        attn_out, _ = self.attn(h, h, h, need_weights=False)
        x = x + attn_out
        x = x + self.mlp(self.ln2(x))
        return x

blk = TransformerEncoderBlock()
z = torch.randn(2, 197, 768)
print("Block output:", tuple(blk(z).shape))`,
      researchTradeoffs: [
        'Keeping tensor shape strictly invariant (B, 197, 768) across all L layers makes ViT isotropic—any layer can feed a dense probe or residual skip without projection adapters.',
        'ViT-Base (12 layers, D=768, 12 heads) has ~86M params; scaling to ViT-Large (24 layers, D=1024) or ViT-Huge (32 layers, D=1280) relies heavily on Pre-Norm and DropPath (stochastic depth) to avoid optimization collapse.',
        'Because MHSA is purely global, dense prediction (detection/segmentation) often extracts multi-scale features or pairs ViT with a simple FPN adapter (ViTDet).',
      ],
    },
    {
      id: 'vit-mlp-head',
      label: 'MLP Classification Head',
      operation: 'LN(Z_L[:, 0]) → Linear(768, C)',
      outputShape: '(B, num_classes)',
      group: 'Main Flow',
      accent: 'sage',
      mentalModel:
        'After 12 rounds of global attention, the [CLS] token at index 0 has read from every patch across the image and distilled a global scene summary. A final LayerNorm stabilizes its scale before a linear classifier scores each target class as raw logits (never probabilities, since CrossEntropyLoss applies log-softmax internally).',
      shapeTrace: [
        'Final encoder output Z_L: (B, 197, 768)',
        'Final LayerNorm(Z_L): (B, 197, 768)',
        'Select [CLS] token [:, 0, :]: (B, 768)',
        'Linear(768, num_classes=1000): (B, 1000)',
      ],
      mathLatex: `$$
\\mathbf{y}_{\\text{cls}} = \\text{LN}(Z_L)_{:, 0, :} \\in \\mathbb{R}^{B \\times D}, \\qquad \\hat{\\mathbf{z}} = \\mathbf{y}_{\\text{cls}} W_{\\text{head}} + \\mathbf{b}_{\\text{head}} \\in \\mathbb{R}^{B \\times C}
$$

- $Z_L \\in \\mathbb{R}^{B \\times 197 \\times 768}$: output of the $L$-th encoder block.
- $W_{\\text{head}} \\in \\mathbb{R}^{768 \\times C}, \\mathbf{b}_{\\text{head}} \\in \\mathbb{R}^C$: linear classifier weights for $C$ classes.
- $\\hat{\\mathbf{z}}$: unnormalized class logits passed to Cross-Entropy loss.`,
      pytorchCode: `import torch
import torch.nn as nn

B, N_plus_1, D, C = 4, 197, 768, 1000
z_final = torch.randn(B, N_plus_1, D)
norm = nn.LayerNorm(D)
head = nn.Linear(D, C)

cls_repr = norm(z_final)[:, 0]  # (B, 768)
logits = head(cls_repr)         # (B, 1000)
print("Logits shape:", tuple(logits.shape))`,
      researchTradeoffs: [
        'In the original ViT paper, pretraining used a 1-hidden-layer tanh MLP head while fine-tuning swapped in a single zero-initialized Linear(D, C) head to stabilize transfer.',
        'Linear probing freezes the ViT backbone and trains only this Linear(768, C) head to benchmark representation quality in SSL (DINO, MAE, CLIP).',
        'For downstream dense tasks (segmentation or detection), the [CLS] token is discarded and the remaining (B, 196, 768) patch tokens are reshaped back to (B, 768, 14, 14).',
      ],
    },

    // --- 6 Individually Clickable Internal Transformer Encoder Layers ---
    {
      id: 'vit-ln1',
      label: 'LayerNorm (Pre-Norm)',
      operation: 'Normalize Each Token Over D=768',
      outputShape: '(B, 197, 768)',
      group: 'Transformer Encoder Block Internals',
      accent: 'secondary',
      mentalModel:
        'Without normalization before attention, token vectors grow in magnitude as residual additions accumulate across 12–32 layers, saturating softmax in QK^T and destabilizing gradients. LayerNorm rescales each individual token independently across its 768 channels so every attention layer receives crisp, unit-variance inputs regardless of batch size.',
      shapeTrace: [
        'Block input Z_{l-1}: (B, 197, 768)',
        'Compute per-token mean μ and var σ² over dim=-1: (B, 197, 1)',
        'Normalize & affine scale (γ, β ∈ R^{768}): (B, 197, 768)',
      ],
      mathLatex: `$$
\\text{LN}(\\mathbf{x}) = \\gamma \\odot \\frac{\\mathbf{x} - \\mu}{\\sqrt{\\sigma^2 + \\varepsilon}} + \\beta, \\qquad \\mu = \\frac{1}{D}\\sum_{j=1}^D x_j, \\quad \\sigma^2 = \\frac{1}{D}\\sum_{j=1}^D (x_j - \\mu)^2
$$

- $\\mathbf{x} \\in \\mathbb{R}^{D}$: a single token vector ($D=768$) at position $(b, n)$.
- $\\gamma, \\beta \\in \\mathbb{R}^{768}$: learnable per-channel gain and shift parameters.
- $\\varepsilon = 10^{-6}$: numerical floor preventing division by zero.`,
      pytorchCode: `import torch
import torch.nn as nn

x = torch.randn(2, 197, 768) * 5.0 + 3.0
ln = nn.LayerNorm(768)
y = ln(x)
print("Output shape:", tuple(y.shape))
print("Mean per token (max abs):", y.mean(dim=-1).abs().max().item())
print("Std per token (mean)   :", y.std(dim=-1, unbiased=False).mean().item())`,
      researchTradeoffs: [
        'Pre-Norm vs. Post-Norm: Pre-Norm puts LayerNorm inside the residual branch (x + Sublayer(LN(x))), keeping a clean identity highway from Layer 1 to Layer L so deep ViTs train without extreme warmup sensitivity; Post-Norm (LN(x + Sublayer(x))) can achieve slightly higher peak accuracy when tuned carefully, but frequently diverges at depth >= 12 without heavy warmup.',
        'Unlike BatchNorm (which averages across batch B and spatial H, W), LayerNorm has zero batch-size dependence and behaves identically at train and eval time.',
        'RMSNorm drops mean-centering and bias β, cutting normalization memory traffic by ~15% in large Transformers with comparable convergence.',
      ],
    },
    {
      id: 'vit-mhsa',
      label: 'Multi-Head Self-Attention',
      operation: 'Q, K, V Proj + Scaled Dot-Product',
      outputShape: '(B, 197, 768)',
      group: 'Transformer Encoder Block Internals',
      accent: 'primary',
      mentalModel:
        'Multi-Head Self-Attention lets each patch ask 12 parallel questions across the entire image: one head might track color edges, another links object parts across opposite corners, and another gathers background context. Dividing by sqrt(d_k) stops dot products from growing large in 64-D space, which would push softmax into near-zero-gradient saturation.',
      shapeTrace: [
        'Normalized tokens H: (B, 197, 768)',
        'Linear QKV projection: (B, 197, 2304) -> split into 3 × (B, 197, 768)',
        'Reshape to 12 heads (d_k = 768/12 = 64): (B, 12, 197, 64)',
        'Attention scores QK^T / √64: (B, 12, 197, 197)',
        'Softmax(·) @ V -> (B, 12, 197, 64) -> merge heads -> W_O: (B, 197, 768)',
      ],
      mathLatex: `$$
\\text{head}_h = \\text{softmax}\\!\\left(\\frac{Q_h K_h^\\top}{\\sqrt{d_k}}\\right) V_h, \\qquad \\text{MHSA}(H) = \\big[\\text{head}_1 \\,\\|\\, \\dots \\,\\|\\, \\text{head}_H\\big] W_O
$$

- $Q_h = H W_Q^{(h)}, \\, K_h = H W_K^{(h)}, \\, V_h = H W_V^{(h)} \\in \\mathbb{R}^{B \\times 197 \\times 64}$: per-head queries, keys, values ($H_{\\text{heads}} = 12, \\, d_k = 64$).
- $QK^\\top / \\sqrt{d_k} \\in \\mathbb{R}^{B \\times 12 \\times 197 \\times 197}$: all-pairs patch affinity matrix.
- $W_O \\in \\mathbb{R}^{768 \\times 768}$: output projection mixing across all 12 heads.`,
      pytorchCode: `import math
import torch
import torch.nn as nn

class ManualMHSA(nn.Module):
    def __init__(self, dim=768, num_heads=12):
        super().__init__()
        self.num_heads = num_heads
        self.head_dim = dim // num_heads
        self.qkv = nn.Linear(dim, dim * 3)
        self.proj = nn.Linear(dim, dim)

    def forward(self, x: torch.Tensor) -> torch.Tensor:
        B, N, D = x.shape
        qkv = self.qkv(x).reshape(B, N, 3, self.num_heads, self.head_dim)
        q, k, v = qkv.permute(2, 0, 3, 1, 4)  # each: (B, 12, N, 64)
        attn = (q @ k.transpose(-2, -1)) / math.sqrt(self.head_dim)
        attn = attn.softmax(dim=-1)           # (B, 12, N, N)
        out = (attn @ v).transpose(1, 2).reshape(B, N, D)
        return self.proj(out)

h = torch.randn(2, 197, 768)
print("MHSA output:", tuple(ManualMHSA()(h).shape))`,
      researchTradeoffs: [
        'O(N²) Attention Scaling: Compute and memory of QK^T scale quadratically with token count N. Doubling image resolution (224→448) increases N 4× (196→784) and attention memory 16×, motivating FlashAttention (tiling without materializing N×N in HBM) or windowed attention (Swin).',
        'Multi-head projections allow the model to attend simultaneously to local neighbors and distant semantic cues in different 64-D subspaces.',
        'At initialization, attention weights are nearly uniform (1/N), meaning ViT relies on training data to learn locality—unlike CNNs which hardcode it.',
      ],
    },
    {
      id: 'vit-res1',
      label: 'Residual Connection (+)',
      operation: 'Z′_l = Z_{l-1} + MHSA(LN(Z_{l-1}))',
      outputShape: '(B, 197, 768)',
      group: 'Transformer Encoder Block Internals',
      accent: 'sage',
      mentalModel:
        'Deep Transformer stacks fail if gradients have to squeeze through 24 consecutive attention softmaxes and matrix multiplies—early layers starve of learning signal. Adding the pre-attention tensor Z_{l-1} directly to the MHSA delta creates an unobstructed gradient superhighway, letting each attention block act as a gentle refinement rather than a full rewrite.',
      shapeTrace: [
        'Identity skip Z_{l-1}: (B, 197, 768)',
        'MHSA branch output: (B, 197, 768)',
        'Element-wise addition Z′_l = Z_{l-1} + MHSA(...): (B, 197, 768)',
      ],
      mathLatex: `$$
Z'_l = Z_{l-1} + \\text{DropPath}\\Big(\\text{MHSA}\\big(\\text{LN}(Z_{l-1})\\big)\\Big), \\qquad \\frac{\\partial \\mathcal{L}}{\\partial Z_{l-1}} = \\frac{\\partial \\mathcal{L}}{\\partial Z'_l} \\left(I + \\frac{\\partial \\text{MHSA}(\\text{LN}(Z_{l-1}))}{\\partial Z_{l-1}}\\right)
$$

- $I$: identity Jacobian term guaranteeing direct gradient flow even if the attention Jacobian is small.
- $\\text{DropPath}$: stochastic depth (randomly drops the residual branch per sample during training).`,
      pytorchCode: `import torch

z_prev = torch.randn(2, 197, 768, requires_grad=True)
attn_delta = torch.randn(2, 197, 768) * 0.1
z_prime = z_prev + attn_delta
z_prime.sum().backward()
print("Skip gradient norm:", z_prev.grad.norm().item())`,
      researchTradeoffs: [
        'In Pre-Norm Transformers, the identity term I carries gradients cleanly from the head down to PatchEmbed without vanishing.',
        'Stochastic Depth (DropPath) on this residual branch acts as an effective regularizer for ViT on ImageNet-1k by randomly bypassing blocks during training.',
        'LayerScale (CaiT / DINOv2) multiplies attn_delta by a learnable tiny vector λ ∈ R^768 (init 1e-5) before adding, preventing deep blocks from destabilizing early training.',
      ],
    },
    {
      id: 'vit-ln2',
      label: 'LayerNorm (Pre-MLP)',
      operation: 'Normalize Post-Attention State',
      outputShape: '(B, 197, 768)',
      group: 'Transformer Encoder Block Internals',
      accent: 'secondary',
      mentalModel:
        'After the first residual addition combines old token features with new global attention context, each token vector can have drifted in scale across channels. Applying a second LayerNorm right before the 4× expansion MLP guarantees the GELU non-linearity operates in its well-behaved active zone rather than saturating.',
      shapeTrace: [
        'Post-attention residual state Z′_l: (B, 197, 768)',
        'Per-token normalization across D=768: (B, 197, 768)',
      ],
      mathLatex: `$$
\\hat{Z}'_l = \\text{LN}_2(Z'_l) = \\gamma_2 \\odot \\frac{Z'_l - \\mu(Z'_l)}{\\sqrt{\\sigma^2(Z'_l) + \\varepsilon}} + \\beta_2 \\in \\mathbb{R}^{B \\times 197 \\times 768}
$$

- $\\gamma_2, \\beta_2 \\in \\mathbb{R}^{768}$: independent affine parameters for the MLP sub-block (not shared with $\\text{LN}_1$).`,
      pytorchCode: `import torch
import torch.nn as nn

z_prime = torch.randn(2, 197, 768)
ln2 = nn.LayerNorm(768)
h_mlp = ln2(z_prime)
print("Pre-MLP normalized:", tuple(h_mlp.shape))`,
      researchTradeoffs: [
        'Using separate LN1 and LN2 affine weights lets the attention and MLP sublayers specialize their input feature distributions.',
        'Parallel Transformer blocks (PaLM / ViT-22B) share a single LayerNorm and run MHSA and MLP in parallel on the same normalized input to improve hardware utilization.',
      ],
    },
    {
      id: 'vit-ffn',
      label: 'Feed-Forward MLP',
      operation: 'Linear(768→3072) → GELU → Linear(3072→768)',
      outputShape: '(B, 197, 768)',
      group: 'Transformer Encoder Block Internals',
      accent: 'primary',
      mentalModel:
        'If attention is the meeting where patches exchange notes across the image, the Feed-Forward MLP is each patch sitting at its own desk to digest those notes. Expanding width 4× (768 → 3072) gives each token a high-dimensional scratchpad where GELU non-linearly gates feature combinations before projecting back to 768.',
      shapeTrace: [
        'Normalized token input: (B, 197, 768)',
        'fc1 Linear(768, 3072): (B, 197, 3072)',
        'GELU activation (elementwise): (B, 197, 3072)',
        'fc2 Linear(3072, 768): (B, 197, 768)',
      ],
      mathLatex: `$$
\\text{MLP}(H) = \\text{GELU}\\big(H W_1 + \\mathbf{b}_1\\big) W_2 + \\mathbf{b}_2, \\qquad \\text{GELU}(x) = x \\cdot \\Phi(x)
$$

- $W_1 \\in \\mathbb{R}^{768 \\times 3072}$: $4\\times$ expansion projection ($D \\to 4D$).
- $\\Phi(x)$: standard Gaussian CDF; smoothly gates negative values instead of a hard zero kink like ReLU.
- $W_2 \\in \\mathbb{R}^{3072 \\times 768}$: contraction projection back to model width $D$.`,
      pytorchCode: `import torch
import torch.nn as nn

mlp = nn.Sequential(
    nn.Linear(768, 3072),
    nn.GELU(),
    nn.Linear(3072, 768),
)
h = torch.randn(2, 197, 768)
out = mlp(h)
print("MLP output:", tuple(out.shape))
print("MLP params:", sum(p.numel() for p in mlp.parameters()))`,
      researchTradeoffs: [
        'The FFN holds ~2/3 of all parameters in a ViT block (~4.72M out of ~7.08M params in ViT-Base) because 2 × (768 × 3072) dominates the 4 × (768 × 768) attention projections.',
        'Because the MLP operates token-by-token (zero cross-token interaction), its compute scales linearly O(N) with patch count rather than O(N²).',
        'SwiGLU (used in DINOv2 / LLaMA) replaces GELU with a gated product, typically adjusting hidden width to ~8D/3 to keep parameter count matched.',
      ],
    },
    {
      id: 'vit-res2',
      label: 'Residual Connection (+)',
      operation: 'Z_l = Z′_l + MLP(LN(Z′_l))',
      outputShape: '(B, 197, 768)',
      group: 'Transformer Encoder Block Internals',
      accent: 'sage',
      mentalModel:
        'Just as the first residual kept attention optional, this second residual lets each token preserve its spatial and semantic identity while selectively adding non-linear refinements from the MLP. Together, the two residual skips turn a 12-block ViT into an ensemble of shallow and deep paths.',
      shapeTrace: [
        'Pre-MLP residual Z′_l: (B, 197, 768)',
        'MLP output delta: (B, 197, 768)',
        'Element-wise sum Z_l = Z′_l + MLP(...): (B, 197, 768)',
      ],
      mathLatex: `$$
Z_l = Z'_l + \\text{DropPath}\\Big(\\text{MLP}\\big(\\text{LN}_2(Z'_l)\\big)\\Big) \\in \\mathbb{R}^{B \\times 197 \\times 768}
$$

- $Z'_l$: post-attention hidden state entering the MLP sub-block.
- $Z_l$: final output of Encoder Block $l$, passed directly as input to Block $l+1$.`,
      pytorchCode: `import torch

z_prime = torch.randn(2, 197, 768, requires_grad=True)
mlp_delta = torch.randn(2, 197, 768) * 0.1
z_out = z_prime + mlp_delta
print("Block output Z_l:", tuple(z_out.shape))`,
      researchTradeoffs: [
        'The residual stream Z acts as a shared communication bus across all L layers—each attention head reads from and writes back into this 768-D residual subspace.',
        'Because both sublayers add into the same unnormalized residual stream in Pre-Norm ViT, applying a final LayerNorm after Block L is mandatory before the classification head.',
      ],
    },
  ],
};
