import type { ArchitectureBlueprint } from '../../types/architecture';

export const fpnDetectorBlueprint: ArchitectureBlueprint = {
  id: 'fpn-detector',
  modelName: 'Modern Object Detector (FPN + Head)',
  shortTitle: 'Modern FPN Object Detector Blueprint',
  subtitle:
    'Multi-scale backbone pyramid, top-down lateral FPN fusion, decoupled box/class heads, and NMS.',
  lessonId: 'modern-detectors',
  blocks: [
    {
      id: 'fpn-backbone',
      label: 'Backbone Pyramid',
      operation: 'Extract C3, C4, C5 Feature Maps',
      outputShape: 'C3(80²) / C4(40²) / C5(20²)',
      accent: 'neutral',
      mentalModel:
        'A single final feature map (stride 32, 20×20 on a 640×640 image) collapses a tiny 16×16 traffic sign down to half a grid cell—making small objects invisible. Extracting intermediate stages C3 (stride 8), C4 (stride 16), and C5 (stride 32) preserves fine spatial grids for small objects while keeping deep semantic features for large objects.',
      shapeTrace: [
        'Input image: (B, 3, 640, 640)',
        'C3 (stride 8): (B, 512, 80, 80) — small objects',
        'C4 (stride 16): (B, 1024, 40, 40) — medium objects',
        'C5 (stride 32): (B, 2048, 20, 20) — large objects',
      ],
      mathLatex: `$$
\\{C_3, C_4, C_5\\} = \\text{Backbone}(X), \\qquad C_l \\in \\mathbb{R}^{B \\times D_l \\times (H/2^l) \\times (W/2^l)}
$$

- $l \\in \\{3, 4, 5\\}$: pyramid stride levels ($2^3=8, \\, 2^4=16, \\, 2^5=32$).
- Early $C_3$ has high spatial resolution ($80 \\times 80$) but shallow semantics; $C_5$ has deep semantics but coarse $20 \\times 20$ resolution.`,
      pytorchCode: `import torch
import torch.nn as nn

# Toy multi-scale backbone emitting C3, C4, C5
c3 = torch.randn(2, 512, 80, 80)
c4 = torch.randn(2, 1024, 40, 40)
c5 = torch.randn(2, 2048, 20, 20)
print("Pyramid shapes:", tuple(c3.shape), tuple(c4.shape), tuple(c5.shape))`,
      researchTradeoffs: [
        'Evaluating detection on an image pyramid (resizing the image 5×) is accurate but 5× slower; a backbone feature pyramid gets multi-scale features in a single forward pass.',
        'Modern backbones (ConvNeXt, Swin, CSPDarknet) follow the exact same C3/C4/C5 stride hierarchy.',
      ],
    },
    {
      id: 'fpn-fusion',
      label: 'Top-Down & Lateral FPN',
      operation: '1×1 Lateral + 2× Upsample Merge → P3, P4, P5',
      outputShape: '(B, 256, H_l, W_l) ∀ l',
      accent: 'primary',
      mentalModel:
        'FPN resolves the classic paradox of CNN pyramids: C3 is sharp but semantically weak, while C5 is semantically rich but blurry. By upsampling C5 top-down and adding it to a 1×1-projected C4 (and down to C3), every pyramid level P3–P5 gets both strong semantic understanding and crisp localization.',
      shapeTrace: [
        'Lateral 1×1 conv projects C3/C4/C5 -> unified width D=256',
        'P5 = Conv3x3(Lat(C5)): (B, 256, 20, 20)',
        'P4 = Conv3x3(Lat(C4) + Up2x(P5_raw)): (B, 256, 40, 40)',
        'P3 = Conv3x3(Lat(C3) + Up2x(P4_raw)): (B, 256, 80, 80)',
      ],
      mathLatex: `$$
M_l = \\text{Conv}_{1\\times 1}(C_l) + \\text{Upsample}_{2\\times}(M_{l+1}), \\qquad P_l = \\text{Conv}_{3\\times 3}(M_l) \\in \\mathbb{R}^{B \\times 256 \\times H_l \\times W_l}
$$

- $\\text{Conv}_{1\\times 1}$: aligns varying backbone widths ($512, 1024, 2048 \\to 256$).
- $\\text{Conv}_{3\\times 3}$: smooths aliasing artifacts caused by nearest-neighbor $2\\times$ upsampling.`,
      pytorchCode: `import torch
import torch.nn as nn
import torch.nn.functional as F

class MiniFPN(nn.Module):
    def __init__(self, in_dims=(512, 1024, 2048), out_dim=256):
        super().__init__()
        self.laterals = nn.ModuleList([nn.Conv2d(d, out_dim, 1) for d in in_dims])
        self.smooths = nn.ModuleList([nn.Conv2d(out_dim, out_dim, 3, padding=1) for _ in in_dims])

    def forward(self, c3, c4, c5):
        m5 = self.laterals[2](c5)
        m4 = self.laterals[1](c4) + F.interpolate(m5, scale_factor=2, mode="nearest")
        m3 = self.laterals[0](c3) + F.interpolate(m4, scale_factor=2, mode="nearest")
        return [self.smooths[0](m3), self.smooths[1](m4), self.smooths[2](m5)]

fpn = MiniFPN()
p3, p4, p5 = fpn(torch.randn(1, 512, 80, 80), torch.randn(1, 1024, 40, 40), torch.randn(1, 2048, 20, 20))
print("FPN P3/P4/P5:", tuple(p3.shape), tuple(p4.shape), tuple(p5.shape))`,
      researchTradeoffs: [
        'PANet / BiFPN add a bottom-up path back from P3→P5 so high-level layers also receive crisp localization edges from P3.',
        'Weight sharing across P3/P4/P5 heads is possible specifically because every FPN level outputs the exact same channel dimension (256).',
      ],
    },
    {
      id: 'fpn-heads',
      label: 'Box & Class Heads',
      operation: 'Decoupled Cls + BBox Reg Branches',
      outputShape: '(B, M, K) & (B, M, 4)',
      accent: 'secondary',
      mentalModel:
        'Classification needs translation-invariant features ("is there a cat anywhere here?"), whereas box regression needs translation-sensitive coordinates ("how many pixels to the left edge?"). Splitting the detection head into two parallel convolutional towers—one for class logits (with Focal Loss) and one for 4 box offsets (with GIoU/CIoU loss)—prevents these conflicting goals from fighting over shared weights.',
      shapeTrace: [
        'Shared across P3 (6,400 cells), P4 (1,600), P5 (400) -> M = 8,400 locations',
        'Classification head: (B, K, H_l, W_l) -> flatten -> (B, 8400, K)',
        'Box regression head: (B, 4, H_l, W_l) -> flatten -> (B, 8400, 4)',
      ],
      mathLatex: `$$
\\mathcal{L}_{\\text{det}} = \\mathcal{L}_{\\text{Focal}}(\\hat{p}, y) + \\lambda_{\\text{box}}\\,\\big(1 - \\text{GIoU}(\\hat{b}, b^*)\\big)
$$

- $\\hat{p} \\in \\mathbb{R}^{B \\times M \\times K}$: per-location class logits over $K$ foreground classes.
- $\\hat{b} \\in \\mathbb{R}^{B \\times M \\times 4}$: predicted $(l, t, r, b)$ distances (anchor-free FCOS/YOLOv8) or $(\\Delta x, \\Delta y, \\Delta w, \\Delta h)$ offsets.`,
      pytorchCode: `import torch
import torch.nn as nn

class DecoupledHead(nn.Module):
    def __init__(self, dim=256, num_classes=80):
        super().__init__()
        self.cls_head = nn.Sequential(nn.Conv2d(dim, dim, 3, padding=1), nn.ReLU(), nn.Conv2d(dim, num_classes, 1))
        self.box_head = nn.Sequential(nn.Conv2d(dim, dim, 3, padding=1), nn.ReLU(), nn.Conv2d(dim, 4, 1))

    def forward(self, p):
        B = p.shape[0]
        cls = self.cls_head(p).flatten(2).transpose(1, 2)   # (B, H*W, K)
        box = self.box_head(p).flatten(2).transpose(1, 2)   # (B, H*W, 4)
        return cls, box

cls_out, box_out = DecoupledHead()(torch.randn(2, 256, 80, 80))
print("P3 cls:", tuple(cls_out.shape), "| box:", tuple(box_out.shape))`,
      researchTradeoffs: [
        'Focal Loss downweights easy background cells (99% of the 8,400 locations) by (1 - p_t)^γ so rare foreground objects drive training.',
        'DETR eliminates dense grids and anchors altogether via bipartite Hungarian matching, trading higher training epochs for an end-to-end set predictor.',
      ],
    },
    {
      id: 'fpn-nms',
      label: 'Non-Maximum Suppression',
      operation: 'Per-Class Greedy IoU Deduplication',
      outputShape: '(N_kept, 6) [x1,y1,x2,y2,score,cls]',
      accent: 'sage',
      mentalModel:
        'A dense detector predicts thousands of candidate boxes, so multiple neighboring grid cells fire confidently on the same object. NMS sorts boxes by confidence score, locks in the strongest box, and deletes any same-class box overlapping above an IoU threshold (e.g., 0.5)—turning a noisy cloud of boxes into clean detections.',
      shapeTrace: [
        'Raw predictions for 1 image: (8400, 4) boxes + (8400, 80) scores',
        'Confidence threshold filter (score > 0.25): (~50, 4) candidates',
        'Class-aware NMS (IoU > 0.50): (N_kept, 6) final detections',
      ],
      mathLatex: `$$
\\text{IoU}(A, B) = \\frac{|A \\cap B|}{|A \\cup B|}, \\qquad \\text{suppress } B \\text{ if } \\text{cls}(A)=\\text{cls}(B) \\text{ and } \\text{IoU}(A, B) > \\tau_{\\text{nms}}
$$

- $\\tau_{\\text{nms}} \\approx 0.45\\text{–}0.70$: overlap cutoff balancing duplicate removal against recall in dense crowds.`,
      pytorchCode: `import torch

def box_iou_1_to_many(box: torch.Tensor, boxes: torch.Tensor) -> torch.Tensor:
    x1 = torch.maximum(box[0], boxes[:, 0])
    y1 = torch.maximum(box[1], boxes[:, 1])
    x2 = torch.minimum(box[2], boxes[:, 2])
    y2 = torch.minimum(box[3], boxes[:, 3])
    inter = (x2 - x1).clamp(min=0) * (y2 - y1).clamp(min=0)
    area_a = (box[2] - box[0]) * (box[3] - box[1])
    area_b = (boxes[:, 2] - boxes[:, 0]) * (boxes[:, 3] - boxes[:, 1])
    return inter / (area_a + area_b - inter + 1e-6)

boxes = torch.tensor([[10., 10., 50., 50.], [12., 12., 52., 52.], [100., 100., 140., 140.]])
scores = torch.tensor([0.92, 0.85, 0.78])
order = scores.argsort(descending=True)
keep = []
while order.numel() > 0:
    i = order[0].item()
    keep.append(i)
    if order.numel() == 1:
        break
    ious = box_iou_1_to_many(boxes[i], boxes[order[1:]])
    order = order[1:][ious <= 0.5]
print("Kept indices after NMS:", keep)`,
      researchTradeoffs: [
        'NMS is non-differentiable post-processing and sensitive to τ_nms in crowded scenes; Soft-NMS decays scores smoothly instead of hard-deleting.',
        'End-to-end detectors like DETR and YOLOv10 (dual label assignments) eliminate NMS at inference time, simplifying deployment.',
      ],
    },
  ],
};

export const maeBlueprint: ArchitectureBlueprint = {
  id: 'mae',
  modelName: 'Masked Autoencoder (MAE)',
  shortTitle: 'MAE Asymmetric Encoder-Decoder Blueprint',
  subtitle:
    '75% random patch masking, visible-only ViT encoder, [MASK] token insertion, lightweight decoder, and masked pixel MSE.',
  lessonId: 'self-supervised-learning',
  blocks: [
    {
      id: 'mae-mask',
      label: 'Patchify & Mask (75%)',
      operation: 'PatchEmbed + Random Drop 147/196',
      outputShape: 'Visible: (B, 49, 768)',
      accent: 'neutral',
      mentalModel:
        'Images are far more spatially redundant than text—if you mask only 15% of patches (as in BERT), a model can guess the missing patch trivially by interpolating neighboring pixels without understanding objects. Masking 75% of patches destroys local shortcuts, forcing the network to understand high-level geometry and parts.',
      shapeTrace: [
        'Patch tokens + pos_embed: (B, 196, 768)',
        'Sample random permutation ids_shuffle: (B, 196)',
        'Keep top 25% (N_vis = 49): (B, 49, 768) + ids_restore: (B, 196)',
      ],
      mathLatex: `$$
N_{\\text{vis}} = (1 - r) N = 0.25 \\times 196 = 49, \\qquad X_{\\text{vis}} = \\text{Gather}\\big(X_{\\text{patch}} + E_{\\text{pos}}, \\, \\text{idx}_{\\text{keep}}\\big)
$$

- $r = 0.75$: masking ratio; $N_{\\text{mask}} = 147$ hidden patches.
- $\\text{ids\\_restore}$: permutation indices saved to re-insert \`[MASK]\` tokens in original grid order before the decoder.`,
      pytorchCode: `import torch

B, N, D = 2, 196, 768
x = torch.randn(B, N, D)
N_vis = int(N * 0.25)  # 49 visible patches
noise = torch.rand(B, N)
ids_shuffle = torch.argsort(noise, dim=1)
ids_restore = torch.argsort(ids_shuffle, dim=1)
ids_keep = ids_shuffle[:, :N_vis]

x_vis = torch.gather(x, dim=1, index=ids_keep.unsqueeze(-1).expand(-1, -1, D))
print("Visible tokens (25%):", tuple(x_vis.shape))`,
      researchTradeoffs: [
        'High masking (75%) works for images because spatial smoothness allows interpolation across 15% gaps, whereas text tokens carry dense semantics where 15% masking suffices.',
        'Uniform random masking without block bias outperforms complex block-wise masking in MAE because 75% uniform masking already breaks local adjacency.',
      ],
    },
    {
      id: 'mae-encoder',
      label: 'Asymmetric ViT Encoder',
      operation: 'Process Visible 25% Tokens Only',
      outputShape: '(B, 50, 768)',
      accent: 'primary',
      mentalModel:
        'Traditional masked image models feed [MASK] tokens into the heavy ViT encoder, wasting 75% of compute on blank placeholders and creating a train-test mismatch (fine-tuning has no [MASK] tokens). MAE runs the deep ViT-Large/Huge encoder ONLY on the 25% visible patches—cutting encoder compute and memory by >3× (since MHSA is O(N²), 0.25² = 1/16 attention FLOPs)!',
      shapeTrace: [
        'Visible tokens: (B, 49, 768)',
        'Prepend [CLS] token: (B, 50, 768)',
        'Pass through 12–24 ViT Encoder blocks: (B, 50, 768)',
      ],
      mathLatex: `$$
Z_{\\text{enc}} = \\text{ViT\\_Encoder}\\big([\\mathbf{x}_{\\text{cls}}; \\, X_{\\text{vis}}]\\big) \\in \\mathbb{R}^{B \\times 50 \\times D_{\\text{enc}}}
$$

- Because $N_{\\text{vis}} = 49$ instead of $196$, encoder attention matrices shrink from $197^2$ to $50^2$ ($\\sim 15.5\\times$ smaller!).`,
      pytorchCode: `import torch
import torch.nn as nn

encoder_layer = nn.TransformerEncoderLayer(d_model=768, nhead=12, batch_first=True)
z_vis = torch.randn(2, 50, 768)  # [CLS] + 49 visible patches
z_enc = encoder_layer(z_vis)
print("Encoder output (visible only):", tuple(z_enc.shape))`,
      researchTradeoffs: [
        'Running the encoder purely on unmasked patches makes pretraining ViT-Huge (632M params) practical on standard multi-GPU clusters.',
        'Since the encoder never sees [MASK] tokens during pretraining, downstream fine-tuning sees zero token-distribution shift.',
      ],
    },
    {
      id: 'mae-unshuffle',
      label: 'Insert [MASK] Tokens',
      operation: 'Project + Append 147 [MASK] & Unshuffle',
      outputShape: '(B, 197, 512)',
      accent: 'secondary',
      mentalModel:
        'To reconstruct the missing 75% of the image, the decoder needs to know both *what* visible patches were encoded and *where* the empty gaps sit. We linearly project encoder outputs down to decoder width (768 → 512), append 147 copies of a shared learnable [MASK] token, restore original 2D order via ids_restore, and add decoder positional embeddings.',
      shapeTrace: [
        'Encoder tokens Z_enc[:, 1:, :]: (B, 49, 768) -> Linear -> (B, 49, 512)',
        'Concat 147 learnable [MASK] tokens: (B, 196, 512)',
        'Unshuffle with ids_restore + prepend [CLS] + add dec_pos_embed: (B, 197, 512)',
      ],
      mathLatex: `$$
U = \\text{Unshuffle}\\Big(\\big[\\text{Proj}(Z_{\\text{enc}}^{1:}); \\, M_{\\text{mask}}\\big], \\, \\text{ids\\_restore}\\Big), \\qquad Z_{\\text{dec}}^{(0)} = [Z_{\\text{enc}}^0; \\, U] + E_{\\text{pos}}^{\\text{dec}}
$$

- $M_{\\text{mask}} \\in \\mathbb{R}^{B \\times 147 \\times 512}$: shared learnable mask token broadcast across all missing slots.
- $E_{\\text{pos}}^{\\text{dec}} \\in \\mathbb{R}^{1 \\times 197 \\times 512}$: decoder-specific positional embeddings telling each \`[MASK]\` token which coordinates to reconstruct.`,
      pytorchCode: `import torch
import torch.nn as nn

B, N_vis, N_mask, D_dec = 2, 49, 147, 512
enc_proj = torch.randn(B, N_vis, D_dec)
mask_token = nn.Parameter(torch.zeros(1, 1, D_dec))
mask_tokens = mask_token.expand(B, N_mask, -1)

x_cat = torch.cat([enc_proj, mask_tokens], dim=1)  # (B, 196, 512)
# Gather with ids_restore restores original spatial order
ids_restore = torch.arange(196).unsqueeze(0).expand(B, -1)
x_restored = torch.gather(x_cat, 1, ids_restore.unsqueeze(-1).expand(-1, -1, D_dec))
print("Restored full grid for decoder:", tuple(x_restored.shape))`,
      researchTradeoffs: [
        'Adding fresh decoder positional embeddings is mandatory—otherwise all 147 [MASK] tokens would be identical vectors with no clue which image patch they represent.',
        'Projecting D_enc → D_dec decouples encoder capacity from decoder width cleanly.',
      ],
    },
    {
      id: 'mae-decoder',
      label: 'Lightweight Decoder',
      operation: 'Shallow ViT (8 layers, D=512) → Pred',
      outputShape: '(B, 196, 768)',
      accent: 'amber',
      mentalModel:
        'The MAE decoder is a temporary scaffolding only used during pretraining to translate latent encoder concepts back into pixel patches—and is thrown away for downstream classification! Making the decoder lightweight (narrower D=512, fewer layers) forces the heavy encoder to encode rich semantics rather than offloading work to the decoder.',
      shapeTrace: [
        'Decoder input Z_dec^(0): (B, 197, 512)',
        'Shallow Transformer blocks (×8, D=512): (B, 197, 512)',
        'Drop [CLS], Linear(512, 16*16*3 = 768): (B, 196, 768)',
      ],
      mathLatex: `$$
\\hat{X}_{\\text{pix}} = \\text{Linear}_{512 \\to P^2 C}\\big(\\text{Decoder}(Z_{\\text{dec}}^{(0)})_{:, 1:, :}\\big) \\in \\mathbb{R}^{B \\times 196 \\times 768}
$$

- Each output row $i \\in \\{1, \\dots, 196\\}$ predicts the $16 \\times 16 \\times 3 = 768$ pixel intensities of patch $i$.`,
      pytorchCode: `import torch
import torch.nn as nn

dec_layer = nn.TransformerEncoderLayer(d_model=512, nhead=16, batch_first=True)
pred_head = nn.Linear(512, 16 * 16 * 3)
z_dec = torch.randn(2, 197, 512)
pred_patches = pred_head(dec_layer(z_dec)[:, 1:, :])
print("Predicted patch pixels:", tuple(pred_patches.shape))`,
      researchTradeoffs: [
        'MAE ablation insight: a shallow/narrow decoder (<10% of encoder FLOPs) produces stronger fine-tuning accuracy than a deep decoder, though linear-probe accuracy prefers slightly deeper decoders (4–8 layers) to bridge pixel reconstruction and semantic classification.',
        'At fine-tuning time, the decoder is completely discarded and replaced by a task head on top of the encoder.',
      ],
    },
    {
      id: 'mae-loss',
      label: 'Masked Pixel MSE Loss',
      operation: 'MSE Computed Only on Masked 75%',
      outputShape: 'Scalar ()',
      accent: 'sage',
      mentalModel:
        'Computing reconstruction loss over the 25% visible patches wastes capacity encouraging the network to memorize identity copying. Restricting MSE strictly to the 75% masked patches—and normalizing each patch target to zero mean and unit variance—forces the model to predict structure and contrast rather than wasting capacity on low-frequency brightness.',
      shapeTrace: [
        'Target patchified pixels: (B, 196, 768)',
        'Predicted pixels: (B, 196, 768)',
        'Binary mask (1 = masked, 0 = visible): (B, 196)',
        'Masked mean squared error: scalar ()',
      ],
      mathLatex: `$$
\\mathcal{L}_{\\text{MAE}} = \\frac{1}{\\sum_{b,i} m_{b,i}} \\sum_{b=1}^B \\sum_{i=1}^N m_{b,i} \\, \\frac{1}{P^2 C} \\big\\| \\hat{x}_{b,i} - \\tilde{x}_{b,i} \\big\\|_2^2
$$

- $m_{b,i} \\in \\{0, 1\\}$: $1$ if patch $i$ was masked, $0$ if visible.
- $\\tilde{x}_{b,i}$: per-patch normalized target pixels (improves representation quality on downstream transfer).`,
      pytorchCode: `import torch

pred = torch.randn(2, 196, 768)
target = torch.randn(2, 196, 768)
# Per-patch normalized target
mean = target.mean(dim=-1, keepdim=True)
var = target.var(dim=-1, keepdim=True)
target_norm = (target - mean) / (var + 1e-6).sqrt()

mask = torch.zeros(2, 196)
mask[:, :147] = 1.0  # 75% masked
loss_per_patch = ((pred - target_norm) ** 2).mean(dim=-1)
loss = (loss_per_patch * mask).sum() / mask.sum()
print("Masked MSE loss:", round(loss.item(), 4))`,
      researchTradeoffs: [
        'Per-patch normalization boosts ImageNet fine-tuning accuracy by ~0.5% over raw pixel MSE by preventing global illumination from dominating gradients.',
        'MAE excels at full fine-tuning (ViT-L/H), whereas contrastive/self-distillation methods (DINOv2, SimCLR) produce stronger off-the-shelf linear-probe / k-NN embeddings.',
      ],
    },
  ],
};

export const clipVlmBlueprint: ArchitectureBlueprint = {
  id: 'clip-vlm',
  modelName: 'CLIP & Vision-Language Model (VLM)',
  shortTitle: 'CLIP & VLM Multimodal Alignment Blueprint',
  subtitle:
    'Dual-tower CLIP contrastive alignment and LLaVA-style Vision-Language LLM projector pipeline.',
  lessonId: 'multimodal-learning',
  blocks: [
    {
      id: 'vlm-vision',
      label: 'Vision Encoder (ViT)',
      operation: 'Frozen/Pretrained ViT Patch/CLS Features',
      outputShape: '(B, 1, D_v) or (B, 256, D_v)',
      accent: 'primary',
      mentalModel:
        'A Vision Encoder turns raw pixels into visual concepts. In dual-encoder CLIP, it outputs a single global [CLS] vector (B, D_v) for image-text similarity matching; in generative VLMs (LLaVA, Qwen-VL), it keeps all spatial patch tokens (B, 256, D_v) so the LLM can read fine-grained text, count objects, and localize regions.',
      shapeTrace: [
        'Input image: (B, 3, 224, 224) (or 336×336 with P=14 -> 576 patches)',
        'CLIP embedding mode: [CLS] -> (B, 768)',
        'VLM sequence mode: spatial patch tokens -> (B, 256, 1024)',
      ],
      mathLatex: `$$
V_{\\text{seq}} = \\text{ViT}(X_{\\text{img}})_{:, 1:, :} \\in \\mathbb{R}^{B \\times N \\times D_v}, \\qquad \\mathbf{v}_{\\text{cls}} = \\text{ViT}(X_{\\text{img}})_{:, 0, :} \\in \\mathbb{R}^{B \\times D_v}
$$

- $D_v$: vision backbone hidden width (e.g., $768$ for ViT-B, $1024$ for ViT-L/14).
- Using penultimate-layer ViT features in VLMs preserves localized spatial detail that the final layer discards.`,
      pytorchCode: `import torch
import torch.nn as nn

# Minimal ViT-style patch encoder output
B, N, D_v = 2, 256, 1024
vision_tokens = torch.randn(B, N, D_v)
cls_feat = vision_tokens.mean(dim=1)
print("VLM patch tokens:", tuple(vision_tokens.shape), "| global:", tuple(cls_feat.shape))`,
      researchTradeoffs: [
        'CLIP-pretrained ViTs are preferred over ImageNet-1k supervised ViTs for VLMs because CLIP learned open-vocabulary concepts, OCR text, and spatial attributes.',
        'High-res VLMs tile images into multiple 336×336 crops ("AnyRes") so tiny text in documents stays legible instead of blurring down to 14×14 patches.',
      ],
    },
    {
      id: 'vlm-projector',
      label: 'Multimodal Projector',
      operation: 'Linear/MLP Bridge (D_v → D_llm) or Q-Former',
      outputShape: '(B, N_v, D_llm)',
      accent: 'amber',
      mentalModel:
        'A ViT speaks "visual feature language" (1024-D) while a pretrained LLM speaks "word embedding language" (4096-D)—they cannot talk directly. The Multimodal Projector acts as a lightweight translator: a 2-layer MLP (LLaVA-1.5) maps every visual patch token into the LLM word embedding space, or a Q-Former compresses 576 patches into 32–64 query tokens.',
      shapeTrace: [
        'CLIP linear projection: (B, 768) -> Linear(768, 512) -> L2-norm -> (B, 512)',
        'LLaVA MLP projector: (B, 256, 1024) -> Linear->GELU->Linear -> (B, 256, 4096)',
      ],
      mathLatex: `$$
H_v = \\text{MLP}_{\\text{proj}}(V_{\\text{seq}}) = \\text{GELU}(V_{\\text{seq}} W_1 + \\mathbf{b}_1) W_2 + \\mathbf{b}_2 \\in \\mathbb{R}^{B \\times N_v \\times D_{\\text{llm}}}
$$

- $D_{\\text{llm}}$: target LLM hidden dimension (e.g., $4096$ for an 7B/8B LLM) or shared CLIP joint dimension ($512$).
- $H_v$: visual tokens ready to be concatenated directly beside text token embeddings.`,
      pytorchCode: `import torch
import torch.nn as nn

projector = nn.Sequential(
    nn.Linear(1024, 4096),
    nn.GELU(),
    nn.Linear(4096, 4096),
)
v_tokens = torch.randn(2, 256, 1024)
h_v = projector(v_tokens)
print("Projected visual tokens for LLM:", tuple(h_v.shape))`,
      researchTradeoffs: [
        'LLaVA-1.5 showed a simple 2-layer GELU MLP (~20M params) matches complex cross-attention resamplers while keeping all spatial tokens intact.',
        'Q-Former / Perceiver Resampler reduces visual token count N_v (e.g., 576 → 64), drastically cutting LLM KV-cache cost for video/multi-image inputs at some cost to fine OCR.',
      ],
    },
    {
      id: 'vlm-text',
      label: 'Text / LLM Decoder',
      operation: 'Concat [H_v ; H_text] → Causal Transformer',
      outputShape: '(B, N_v + T, D_llm)',
      accent: 'secondary',
      mentalModel:
        'Once visual patches are projected to D_llm, the LLM treats them as "foreign words" placed right at the front of the prompt: [visual_1, ..., visual_256, "What", "is", "in", "this", "photo?"]. Self-attention inside the causal LLM seamlessly attends back to the visual tokens while generating the answer one token at a time.',
      shapeTrace: [
        'Projected visual tokens H_v: (B, 256, 4096)',
        'Tokenized text embeddings H_t: (B, 32, 4096)',
        'Concatenate along sequence dim=1: (B, 288, 4096)',
        'Causal LLM forward + LM head -> logits: (B, 288, Vocab)',
      ],
      mathLatex: `$$
E_{\\text{mm}} = [H_v \\,;\\, E_{\\text{text}}] \\in \\mathbb{R}^{B \\times (N_v + T) \\times D_{\\text{llm}}}, \\qquad \\mathbf{p}_t = \\text{softmax}\\big(\\text{LLM}(E_{\\text{mm}})_{:, t, :} W_{\\text{vocab}}\\big)
$$

- $T$: text token sequence length; $N_v + T$: total multimodal context length.
- In CLIP, the text tower runs separately on captions ($B, T, D_t$) and projects its \`[EOS]\` token into the shared 512-D space.`,
      pytorchCode: `import torch

B, N_v, T, D_llm = 2, 256, 32, 4096
h_vis = torch.randn(B, N_v, D_llm)
h_txt = torch.randn(B, T, D_llm)
mm_inputs = torch.cat([h_vis, h_txt], dim=1)
print("Multimodal LLM input sequence:", tuple(mm_inputs.shape))`,
      researchTradeoffs: [
        'Stage 1 pretraining freezes both ViT and LLM, updating only the 20M-param projector on image-caption pairs to align spaces without catastrophic forgetting.',
        'Stage 2 instruction tuning unfreezes the projector + LLM (or LoRA) on VQA/reasoning data so the LLM learns to follow complex visual instructions.',
      ],
    },
    {
      id: 'vlm-loss',
      label: 'InfoNCE / Next-Token Loss',
      operation: 'Symmetric Contrastive OR Autoregressive CE',
      outputShape: 'Scalar ()',
      accent: 'sage',
      mentalModel:
        'Training differs cleanly between retrieval (CLIP) and generation (VLM). CLIP maximizes cosine similarity along the B×B diagonal of matched image-text pairs via symmetric InfoNCE, while generative VLMs compute next-token Cross-Entropy loss strictly on the assistant answer tokens (masking out visual and user prompt tokens).',
      shapeTrace: [
        'CLIP: L2-norm image (B, 512) & text (B, 512) -> logit matrix (B, B) -> symmetric CE',
        'VLM: logits (B, N_v+T, Vocab) shifted by 1 -> CrossEntropy on answer tokens only',
      ],
      mathLatex: `$$
\\mathcal{L}_{\\text{CLIP}} = \\frac{1}{2}\\Big(\\text{CE}(S, \\mathbf{y}) + \\text{CE}(S^\\top, \\mathbf{y})\\Big), \\quad S_{i,j} = \\exp(\\tau)\\, \\hat{\\mathbf{v}}_i^\\top \\hat{\\mathbf{t}}_j; \\qquad \\mathcal{L}_{\\text{VLM}} = -\\sum_{t \\in \\text{ans}} \\log p_\\theta(y_t \\mid H_v, y_{<t})
$$

- $S \\in \\mathbb{R}^{B \\times B}$: temperature-scaled cosine similarity matrix; $\\mathbf{y} = (0, 1, \\dots, B-1)$.
- $\\exp(\\tau)$: learnable logit scale (clamped at $\\le 100$ in CLIP to prevent overflow).`,
      pytorchCode: `import torch
import torch.nn.functional as F

B, D = 8, 512
img_emb = F.normalize(torch.randn(B, D), dim=-1)
txt_emb = F.normalize(torch.randn(B, D), dim=-1)
logits = (img_emb @ txt_emb.T) * 14.0  # exp(tau)
labels = torch.arange(B)
clip_loss = 0.5 * (F.cross_entropy(logits, labels) + F.cross_entropy(logits.T, labels))
print("CLIP symmetric InfoNCE:", round(clip_loss.item(), 4))`,
      researchTradeoffs: [
        'CLIP requires huge batch sizes (e.g., B=32,768) because in-batch negatives provide the contrast; SigLIP replaces softmax InfoNCE with pairwise sigmoid BCE to decouple batch size.',
        'Generative VLM next-token loss preserves language fluency and open-ended reasoning, whereas CLIP embeddings power zero-shot retrieval and classification.',
      ],
    },
  ],
};
