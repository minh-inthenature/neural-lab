import type { Lesson } from '../../../types/curriculum';

export const selfSupervisedVisionLesson: Lesson = {
  id: 'self-supervised-learning',
  moduleId: 'cv-modern-vision',
  title: 'Self-Supervised Visual Learning (MAE & Contrastive)',
  subtitle: 'Denoising & Masked Autoencoders, SimCLR InfoNCE contrastive learning, and DINO self-distillation',
  estimatedMinutes: 11,
  difficulty: 'Advanced',
  prerequisites: ['Vision Transformer'],
  summary:
    'Learn how modern vision models learn rich representations from unlabeled images: compare Autoencoders, Masked Autoencoders (MAE with 75% masking and asymmetric decoding), SimCLR InfoNCE contrastive learning, and DINO.',
  keyTakeaways: [
    'Masked Autoencoders (MAE) mask ~75% of patches, run the heavy ViT encoder ONLY on the 25% visible tokens, and reconstruct missing pixels with a lightweight decoder.',
    'High masking (75%) prevents trivial spatial interpolation (unlike 15% in BERT) because images have heavy spatial redundancy.',
    'Contrastive methods (SimCLR) pull two augmented views of the same image together in embedding space while pushing apart all other images in the batch via InfoNCE loss.',
    'Self-distillation methods (DINO) avoid negative pairs entirely by matching a student network to a momentum EMA teacher using centering and sharpening.',
  ],
  content: `## 1. Mental Model & Failure Mode: Learning Semantics Without Labels

Manual annotations scale poorly and lock models into narrow taxonomies. **Self-Supervised Learning (SSL)** manufactures supervision directly from raw images—yet two major failure modes shaped modern SSL:
1. **Pixel Interpolation Shortcut & Encoder Waste (MAE):** Unlike dense words in BERT (15% masking), images have huge spatial redundancy—a model can trivially guess a missing 15% patch from neighboring pixels without understanding objects. **MAE** masks **75%** of patches and feeds **only the 25% visible tokens** into the heavy ViT encoder ($>3\\times$ faster pretraining with zero \`[MASK]\` token mismatch!).
2. **Representation Collapse (Contrastive / DINO):** Pulling two crops of the same photo together fails trivially if the encoder outputs the exact same constant vector for every image. **SimCLR** avoids collapse with in-batch negatives (InfoNCE), while **DINO** uses an EMA teacher with centering and sharpening.

{{arch:mae}}

## 2. Step-by-Step Tensor Shape Trace

Tracing **MAE (75% masking)** on a $224 \\times 224$ ViT-B/16 ($N = 196$ patches, $D_{\\text{enc}} = 768, \\, D_{\\text{dec}} = 512$):

1. **Patch tokens + \`pos_embed\`:** \`(B, 196, 768)\`
2. **Random masking ($r = 0.75$):** keep $N_{\\text{vis}} = 49$ patches $\\to$ \`x_vis\` \`(B, 49, 768)\`, plus \`ids_restore\` \`(B, 196)\` and binary \`mask\` \`(B, 196)\`.
3. **Asymmetric ViT Encoder (visible only):** prepend \`[CLS]\` $\\to$ \`(B, 50, 768)\` $\\xrightarrow{\\text{12 ViT blocks}}$ \`(B, 50, 768)\` (attention matrix is $50^2$ instead of $197^2$!).
4. **Unshuffle + \`[MASK]\` tokens for Decoder:** project \`(B, 49, 768) → (B, 49, 512)\`, append $147$ learnable \`[MASK]\` tokens, unshuffle via \`ids_restore\` + \`dec_pos_embed\` $\\to$ \`(B, 197, 512)\`.
5. **Lightweight Decoder + Pixel Head:** \`(B, 197, 512)\` $\\xrightarrow{\\text{8 blocks}}$ drop \`[CLS]\` $\\to$ \`Linear(512, 768)\` $\\to$ \`(B, 196, 768)\` ($16 \\times 16 \\times 3$ pixels per patch), MSE evaluated *only* on the $147$ masked patches.

## 3. Annotated Mathematics

**Masked Autoencoder (MAE) Objective:**

$$
\\mathcal{L}_{\\text{MAE}} = \\frac{1}{\\sum_{b,i} m_{b,i}} \\sum_{b=1}^B \\sum_{i=1}^N m_{b,i} \\, \\frac{1}{P^2 C} \\big\\| \\hat{y}_{b,i} - \\tilde{y}_{b,i} \\big\\|_2^2
$$

- $m_{b,i} \\in \\{0, 1\\}$: $1$ if patch $i$ was masked ($75\\%$ of patches), $0$ if visible.
- $\\tilde{y}_{b,i} \\in \\mathbb{R}^{P^2 C}$: per-patch zero-mean, unit-variance normalized target pixels (improves representation contrast sensitivity).

**SimCLR Symmetric InfoNCE Loss:** Given $2B$ augmented views normalized to unit $\\ell_2$ embeddings $z \\in \\mathbb{R}^{2B \\times d}$:

$$
\\mathcal{L}_{i,j} = -\\log \\frac{\\exp\\big(\\text{sim}(z_i, z_j) / \\tau\\big)}{\\sum_{k=1}^{2B} \\mathbb{1}_{[k \\neq i]} \\exp\\big(\\text{sim}(z_i, z_k) / \\tau\\big)}
$$

- $\\text{sim}(u, v) = u^\\top v$ (since $\\|u\\|_2 = \\|v\\|_2 = 1$); $\\tau \\in (0.05, 0.2)$ is temperature sharpening penalties on hard negatives.

## 4. Minimal PyTorch & Research Tradeoffs

\`\`\`python
import torch
import torch.nn.functional as F

def mae_random_masking(x: torch.Tensor, mask_ratio: float = 0.75):
    B, N, D = x.shape
    len_keep = int(N * (1.0 - mask_ratio))
    noise = torch.rand(B, N, device=x.device)
    ids_shuffle = torch.argsort(noise, dim=1)
    ids_restore = torch.argsort(ids_shuffle, dim=1)
    ids_keep = ids_shuffle[:, :len_keep]
    x_vis = torch.gather(x, dim=1, index=ids_keep.unsqueeze(-1).expand(-1, -1, D))
    mask = torch.ones(B, N, device=x.device)
    mask[:, :len_keep] = 0
    return x_vis, torch.gather(mask, dim=1, index=ids_restore), ids_restore

def simclr_infonce_loss(z1: torch.Tensor, z2: torch.Tensor, temperature: float = 0.1) -> torch.Tensor:
    B = z1.shape[0]
    z = F.normalize(torch.cat([z1, z2], dim=0), dim=-1)  # (2B, D)
    logits = (z @ z.T) / temperature
    logits.fill_diagonal_(-1e4)
    targets = torch.cat([torch.arange(B, 2 * B), torch.arange(0, B)]).to(z.device)
    return F.cross_entropy(logits, targets)

x_vis, mask, _ = mae_random_masking(torch.randn(4, 196, 192), mask_ratio=0.75)
print("MAE visible:", tuple(x_vis.shape), "| mask ratio:", mask.mean().item())
print("SimCLR InfoNCE:", round(simclr_infonce_loss(torch.randn(8, 128), torch.randn(8, 128)).item(), 4))
\`\`\`

### Research & Engineering Takeaways
- **MAE vs. DINOv2 / SimCLR:** MAE produces stronger **full fine-tuning** performance (especially on ViT-Large/Huge), whereas contrastive/self-distillation models (DINOv2) yield dramatically stronger frozen **linear-probe / k-NN** and dense semantic features.
- **Decoder Design Ablation:** Keeping the MAE decoder lightweight (8 layers, $D=512$, discarded after pretraining) forces the encoder to learn high-level semantics rather than offloading work to the decoder.
- **FP16 Diagonal Mask Safety:** Setting diagonal logits to \`-1e9\` overflows \`float16\` (max ~65,504); use \`float32\` loss computation or \`float('-inf')\` / \`-1e4\`.
`,
  knowledgeChecks: [
    {
      id: 'ssl-kc-1',
      question:
        'Why does MAE mask 75% of image patches instead of 15% (as in BERT for text)?',
      options: [
        'Because PyTorch Conv2d cannot process more than 25% of an image',
        'Images have high spatial redundancy, so at 15% masking a model can copy neighboring pixels without learning semantic structure',
        'At 75% masking, the decoder no longer needs positional embeddings',
        'Masking 75% removes the need for a loss function',
      ],
      correctIndex: 1,
      explanation:
        'Adjacent image patches are strongly correlated. High masking (75%) removes local interpolation shortcuts and forces the encoder to understand global object geometry and semantics.',
    },
    {
      id: 'ssl-kc-2',
      question:
        'In SimCLR InfoNCE loss, what is the role of the temperature parameter τ?',
      options: [
        'It controls how strongly hard negative pairs are penalized relative to easy negatives',
        'It determines the image resize resolution before cropping',
        'It sets the number of layers in the ViT encoder',
        'It converts RGB images into grayscale',
      ],
      correctIndex: 0,
      explanation:
        'Dividing cosine similarities by a smaller τ sharpens the softmax distribution, concentrating gradients on hard negatives that lie close to the anchor embedding.',
    },
    {
      id: 'ssl-kc-3',
      question:
        'Why does MAE achieve roughly 3–4× faster pretraining than running a full ViT over all patches?',
      options: [
        'It replaces all attention layers with 1×1 convolutions',
        'The heavy ViT encoder only processes the 25% unmasked visible tokens, while the lightweight decoder handles full sequence reconstruction',
        'It skips backpropagation through the encoder',
        'It quantizes all weights to 1-bit integers during pretraining',
      ],
      correctIndex: 1,
      explanation:
        'Since encoder self-attention scales quadratically with token count and uses most parameters, running it on 25% of tokens dramatically cuts FLOPs and memory.',
    },
  ],
};
