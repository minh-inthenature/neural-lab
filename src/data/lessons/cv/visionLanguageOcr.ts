import type { Lesson } from '../../../types/curriculum';

export const visionLanguageOcrLesson: Lesson = {
  id: 'multimodal-learning',
  moduleId: 'cv-modern-vision',
  title: 'Vision-Language & Sequence Vision (CLIP, VLMs, OCR)',
  subtitle: 'Contrastive image-text alignment, VLM projectors, CRNN height collapse, CTC loss, and TrOCR',
  estimatedMinutes: 12,
  difficulty: 'Advanced',
  prerequisites: ['Vision Transformer', 'Self-Supervised Learning'],
  summary:
    'Connect visual encoders to natural language and sequence recognition: learn CLIP symmetric contrastive alignment, modern Vision-Language Model (VLM) projector pipelines, and how OCR combines CNN/Transformer features with CTC or autoregressive decoding.',
  keyTakeaways: [
    'CLIP aligns image and text encoders into a shared L2-normalized embedding space using a symmetric InfoNCE loss over an N × N cosine similarity matrix, enabling zero-shot classification.',
    'Modern VLMs (LLaVA/Qwen-VL style) bridge a pretrained Vision Encoder to an LLM via a lightweight MLP or cross-attention projector that maps visual patches into LLM token embeddings.',
    'CRNN OCR collapses feature map height (B, C, 1, W\') into a horizontal time sequence (W\', B, C) and trains with CTC loss without per-character bounding box labels.',
    'TrOCR replaces CNN+RNN+CTC with a pure Vision Transformer encoder paired with an autoregressive Transformer text decoder.',
  ],
  content: `## 1. Mental Model & Failure Mode: Bridging Pixels, Words & Sequences

Closed-set ImageNet classifiers fail the moment a user asks about an unseen object class, reads text in a receipt, or reasons about a chart. Modern multimodal vision solves this across three architectures:
1. **CLIP (Zero-Shot Retrieval):** Aligns a ViT and a Text Transformer in a shared unit sphere via symmetric InfoNCE, turning any prompt (\`"a photo of a {label}"\`) into a classifier weight vector.
2. **Generative VLMs (LLaVA / Qwen-VL):** Compressing an image to a single CLIP vector throws away fine spatial detail—so VLMs keep **all spatial patch tokens** and translate them through a **Multimodal Projector** directly into the LLM's word embedding space.
3. **Sequence OCR (CRNN + CTC / TrOCR):** Character-level bounding boxes are expensive to annotate; **CTC Loss** aligns a collapsed horizontal CNN feature sequence to variable-length strings automatically using a \`<blank>\` separator.

{{arch:clip-vlm}}

## 2. Step-by-Step Tensor Shape Trace

Tracing **CLIP Contrastive**, **VLM Projector + LLM**, and **CRNN + CTC** side by side:

1. **CLIP Contrastive:** \`img_emb\` \`(B, 512)\` $\\times$ \`txt_emb.T\` \`(512, B)\` $\\to$ similarity matrix \`S\` \`(B, B)\` $\\to$ symmetric CE loss \`()\`.
2. **Generative VLM (LLaVA-style):** ViT patches \`(B, 256, 1024)\` $\\xrightarrow{\\text{2-layer MLP}}$ \`H_v\` \`(B, 256, 4096)\` $\\xrightarrow{\\text{concat } E_{\\text{text}} (B, 32, 4096)}$ \`(B, 288, 4096)\` $\\xrightarrow{\\text{LLM}}$ logits \`(B, 288, Vocab)\`.
3. **CRNN + CTC OCR:** line crop \`(B, 1, 32, 128)\` $\\xrightarrow{\\text{CNN + AdaptivePool(1, None)}}$ \`(B, 128, 1, 64)\` $\\xrightarrow{\\text{squeeze + permute}}$ \`(T=64, B, 128)\` $\\xrightarrow{\\text{BiLSTM + Linear}}$ \`log_probs\` \`(64, B, |vocab|+1)\`.

## 3. Annotated Mathematics

**CLIP Symmetric InfoNCE Objective:**

$$
S_{i, j} = \\exp(\\tau) \\cdot \\big(\\hat{\\mathbf{v}}_i^\\top \\hat{\\mathbf{t}}_j\\big) \\in \\mathbb{R}^{B \\times B}, \\qquad \\mathcal{L}_{\\text{CLIP}} = \\frac{1}{2} \\Big( \\text{CE}(S, \\mathbf{y}) + \\text{CE}(S^\\top, \\mathbf{y}) \\Big)
$$

- $\\hat{\\mathbf{v}}_i, \\hat{\\mathbf{t}}_j \\in \\mathbb{R}^{d}$: $\\ell_2$-normalized image and text embeddings; $\\mathbf{y} = [0, 1, \\dots, B-1]$.
- $\\exp(\\tau)$: learnable inverse temperature clamped at $\\le 100.0$ to prevent exponential overflow.

**CTC Unaligned OCR Marginalization:**

$$
P(y \\mid x) = \\sum_{\\pi \\in \\mathcal{B}^{-1}(y)} \\prod_{t=1}^{T} p_t(\\pi_t \\mid x), \\qquad \\mathcal{L}_{\\text{CTC}} = -\\log P(y \\mid x)
$$

- $\\mathcal{B}$: collapse map merging consecutive duplicates and stripping \`<blank>\` $\\epsilon$ (e.g., \`B("ll-l") = "ll"\` vs. \`B("lll") = "l"\`).

## 4. Minimal PyTorch & Research Tradeoffs

\`\`\`python
import torch
import torch.nn as nn
import torch.nn.functional as F

def clip_contrastive_loss(img_feat: torch.Tensor, txt_feat: torch.Tensor, logit_scale: torch.Tensor) -> torch.Tensor:
    img_n = F.normalize(img_feat, dim=-1)
    txt_n = F.normalize(txt_feat, dim=-1)
    logits = logit_scale.exp().clamp(max=100.0) * (img_n @ txt_n.T)  # (B, B)
    labels = torch.arange(logits.shape[0], device=logits.device)
    return 0.5 * (F.cross_entropy(logits, labels) + F.cross_entropy(logits.T, labels))

class MiniCRNN(nn.Module):
    def __init__(self, vocab_size=37):
        super().__init__()
        self.cnn = nn.Sequential(
            nn.Conv2d(1, 64, 3, padding=1), nn.ReLU(), nn.MaxPool2d((4, 2)),
            nn.Conv2d(64, 128, 3, padding=1), nn.ReLU(), nn.AdaptiveAvgPool2d((1, None)),
        )
        self.rnn = nn.LSTM(128, 128, bidirectional=True)
        self.head = nn.Linear(256, vocab_size)

    def forward(self, x: torch.Tensor) -> torch.Tensor:
        seq = self.cnn(x).squeeze(2).permute(2, 0, 1)  # (T=W', B, 128)
        return F.log_softmax(self.head(self.rnn(seq)[0]), dim=-1)

print("CLIP loss:", round(clip_contrastive_loss(torch.randn(6, 512), torch.randn(6, 512), torch.tensor(2.659)).item(), 4))
ocr_lp = MiniCRNN()(torch.randn(2, 1, 32, 128))
ctc = nn.CTCLoss(blank=0, zero_infinity=True)(ocr_lp, torch.tensor([3, 1, 20, 4, 15, 7]), torch.full((2,), ocr_lp.shape[0]), torch.tensor([3, 3]))
print("CRNN log_probs:", tuple(ocr_lp.shape), "| CTC loss:", round(ctc.item(), 4))
\`\`\`

### Research & Engineering Takeaways
- **MLP Projector vs. Q-Former Resampler:** A simple 2-layer GELU MLP (LLaVA-1.5) preserves every spatial patch token for crisp OCR and localization, whereas Q-Former compresses 576 tokens into 32–64 queries to save KV-cache VRAM on video/multi-image prompts.
- **SigLIP vs. CLIP Batch Size Coupling:** Softmax InfoNCE needs massive batch sizes (32k) for strong negatives; SigLIP replaces softmax with pairwise sigmoid BCE so smaller-batch training scales cleanly.
- **High-Res Document Tiling & CTC \`log_softmax\`:** Standard $224\\times 224$ ViTs blur dense receipts (fixed by AnyRes tiling); in CRNN, always pass \`F.log_softmax(..., dim=-1)\` into \`nn.CTCLoss\`, never raw logits.
`,
  knowledgeChecks: [
    {
      id: 'mm-kc-1',
      question:
        'Why does CLIP compute Cross-Entropy along BOTH rows and columns of the B × B cosine similarity matrix?',
      options: [
        'To align both image-to-text retrieval and text-to-image retrieval symmetrically across the batch',
        'Because PyTorch CrossEntropyLoss only supports square matrices when transposed twice',
        'To convert ViT embeddings into CTC blank tokens',
        'To double the embedding dimension D during inference',
      ],
      correctIndex: 0,
      explanation:
        'Row-wise CE asks "which caption in the batch matches image i?" while column-wise CE asks "which image in the batch matches caption j?", enforcing symmetric bidirectional alignment.',
    },
    {
      id: 'mm-kc-2',
      question:
        'What is the purpose of the <blank> token in CTC loss for OCR?',
      options: [
        'It represents space characters between words only',
        'It acts as a non-emitting alignment symbol that separates repeated consecutive characters (e.g., "ll" in "hello") and absorbs blank background columns',
        'It pads the batch size to a power of 2',
        'It replaces the need for an image encoder',
      ],
      correctIndex: 1,
      explanation:
        'CTC collapses consecutive identical symbols into one, so outputting "ll" requires a <blank> between the two "l" emissions ("l-<blank>-l"). It also aligns uninformative background columns without forcing character emission.',
    },
    {
      id: 'mm-kc-3',
      question:
        'In a LLaVA-style Vision-Language Model, what does the multimodal projector do?',
      options: [
        'It converts text prompts into 2D RGB images',
        'It maps visual patch tokens from the Vision Encoder into the LLM embedding dimension so the LLM can attend to visual patches alongside text tokens',
        'It runs Non-Maximum Suppression on LLM output tokens',
        'It replaces the LLM causal attention mask with 2D convolution',
      ],
      correctIndex: 1,
      explanation:
        'The projector (often a 2-layer MLP) bridges the vision encoder hidden size D_v to the language model embedding size D_llm, turning visual patches into prefix tokens for the LLM.',
    },
  ],
};
