import type { Lesson } from '../../../types/curriculum';

export const modernDetectorsLesson: Lesson = {
  id: 'modern-detectors',
  moduleId: 'cv-dense-prediction',
  title: 'Modern Detectors (Faster R-CNN to YOLO)',
  subtitle: 'Two-stage vs. one-stage architectures, FPN multi-scale necks, Focal Loss, and real-time pipelines',
  estimatedMinutes: 11,
  difficulty: 'Advanced',
  prerequisites: ['Object Detection'],
  summary:
    'Compare two-stage proposal-based detectors (Faster R-CNN) with one-stage real-time architectures (RetinaNet, modern YOLO), dissect Feature Pyramid Networks (FPN), and see how Focal Loss and decoupled heads solve dense detection.',
  keyTakeaways: [
    'Two-stage detectors (Faster R-CNN) use an RPN + RoIAlign for high localization precision; one-stage detectors (YOLO, RetinaNet) predict directly on feature grids for real-time speed.',
    'Feature Pyramid Networks (FPN) fuse semantically strong low-res maps with spatially crisp high-res maps via 1×1 lateral projections and top-down upsampling.',
    'Focal Loss down-weights easy background negatives by (1 - p_t)^γ so extreme foreground-background imbalance does not overwhelm one-stage training.',
    'Modern anchor-free YOLO pipelines pair a CSP/ResNet backbone, PANet/FPN neck, and decoupled classification/regression heads.',
  ],
  content: `## 1. Mental Model & Failure Mode: Scale Paradox & Background Drowning

A single $640 \\times 640$ street scene contains both a $400\\text{px}$ bus and a $16\\text{px}$ traffic cone. **Two failure modes crippled early detectors:**
1. **The Scale-Semantics Paradox:** Deep stride-32 backbone maps ($20 \\times 20$) know *"bus vs. truck"* semantically, yet crush a $16\\text{px}$ cone down to half a grid cell; shallow stride-8 maps ($80 \\times 80$) see the cone crisply, yet lack semantic context. **FPN** resolves this by cascading deep semantics top-down into high-res grids.
2. **Easy-Negative Drowning in One-Stage Grids:** Evaluating $8{,}400$ dense grid cells per image yields ~8,380 easy background negatives and only ~20 foreground objects—so standard Cross-Entropy gradients get drowned out by easy background cells unless **Focal Loss** down-weights them.

{{arch:fpn-detector}}

## 2. Step-by-Step Tensor Shape Trace

Tracing a $640 \\times 640$ frame through Backbone $\\to$ FPN Neck ($D=128$) $\\to$ Decoupled Anchor-Free Head ($K=20$ classes):

1. **Input image:** \`(B, 3, 640, 640)\`
2. **Backbone pyramid:** $C_3$ \`(B, 128, 80, 80)\` (stride 8), $C_4$ \`(B, 256, 40, 40)\` (stride 16), $C_5$ \`(B, 512, 20, 20)\` (stride 32).
3. **Top-down & lateral FPN:** $1\\times 1$ lateral projections align channels to $128$, $2\\times$ upsampling merges top-down, and $3\\times 3$ smoothing emits $P_3$ \`(B, 128, 80, 80)\`, $P_4$ \`(B, 128, 40, 40)\`, $P_5$ \`(B, 128, 20, 20)\`.
4. **Decoupled heads per level $P_l$:** \`cls\` \`(B, 20, H_l, W_l)\` and \`box\` \`(B, 4, H_l, W_l)\` $\\to$ flattened across levels into $80^2 + 40^2 + 20^2 = 8{,}400$ spatial predictions: \`(B, 8400, 20)\` and \`(B, 8400, 4)\`.

## 3. Annotated Mathematics

**Top-Down FPN Fusion:**

$$
M_l = \\text{Conv}_{1\\times 1}(C_l) + \\text{Upsample}_{2\\times}(M_{l+1}), \\qquad P_l = \\text{Conv}_{3\\times 3}(M_l) \\in \\mathbb{R}^{B \\times D \\times (H/2^l) \\times (W/2^l)}
$$

- $C_l$: raw backbone feature map at stride $2^l$ ($l \\in \\{3, 4, 5\\}$).
- $\\text{Conv}_{1\\times 1}$: projects heterogeneous backbone widths into uniform FPN width $D$, enabling weight-shared detection heads across scales.

**Focal Loss (Lin et al., RetinaNet):**

$$
\\text{FL}(p_t) = -\\alpha_t \\,(1 - p_t)^\\gamma \\log(p_t)
$$

- $p_t \\in (0, 1)$: predicted probability of the ground-truth class.
- $\\gamma \\ge 0$ (default $\\gamma = 2$): focusing exponent—an easy background cell ($p_t = 0.95$) gets weighted by $(1 - 0.95)^2 = 0.0025$ ($400\\times$ smaller), focusing training on hard foreground edges.

| Architecture | Proposals / Grid | Box Alignment | Latency |
| :--- | :--- | :--- | :--- |
| **Faster R-CNN** | RPN proposals | \`RoIAlign\` bilinear crop | ~15–25 FPS |
| **RetinaNet** | Dense FPN grid | Anchor regression + Focal Loss | ~30–50 FPS |
| **YOLO (v8/11)** | Anchor-free PANet | Decoupled cls + DFL/CIoU | 80–200+ FPS |
| **DETR / RT-DETR** | $N$ object queries | Hungarian matching (NMS-free) | Fast–Moderate |

## 4. Minimal PyTorch & Research Tradeoffs

\`\`\`python
import torch
import torch.nn as nn
import torch.nn.functional as F

class MiniFPNHead(nn.Module):
    def __init__(self, in_channels=(128, 256, 512), fpn_dim=128, num_classes=20):
        super().__init__()
        c3, c4, c5 = in_channels
        self.laterals = nn.ModuleList([nn.Conv2d(c, fpn_dim, 1) for c in (c3, c4, c5)])
        self.smooths = nn.ModuleList([nn.Conv2d(fpn_dim, fpn_dim, 3, padding=1) for _ in range(3)])
        self.cls_head = nn.Sequential(nn.Conv2d(fpn_dim, fpn_dim, 3, padding=1), nn.SiLU(), nn.Conv2d(fpn_dim, num_classes, 1))
        self.box_head = nn.Sequential(nn.Conv2d(fpn_dim, fpn_dim, 3, padding=1), nn.SiLU(), nn.Conv2d(fpn_dim, 4, 1))

    def forward(self, c3: torch.Tensor, c4: torch.Tensor, c5: torch.Tensor):
        m5 = self.laterals[2](c5)
        m4 = self.laterals[1](c4) + F.interpolate(m5, size=c4.shape[-2:], mode="nearest")
        m3 = self.laterals[0](c3) + F.interpolate(m4, size=c3.shape[-2:], mode="nearest")
        pyramids = [self.smooths[0](m3), self.smooths[1](m4), self.smooths[2](m5)]
        return [(self.cls_head(p), F.softplus(self.box_head(p))) for p in pyramids]

neck = MiniFPNHead()
outs = neck(torch.randn(2, 128, 80, 80), torch.randn(2, 256, 40, 40), torch.randn(2, 512, 20, 20))
for lvl, (c, b) in enumerate(outs, start=3):
    print(f"P{lvl}: cls={tuple(c.shape)}, box={tuple(b.shape)}")
\`\`\`

### Research & Engineering Takeaways
- **Decoupled vs. Coupled Heads:** Classification needs translation invariance whereas box regression needs boundary sensitivity; splitting them into two branches consistently adds +1–2 mAP over shared heads.
- **FPN Spatial Size Mismatch Guard:** If input sides aren't divisible by 32 (e.g., $650 \\times 650$), \`scale_factor=2\` upsampling fails addition against $C_4$—always pass \`size=c4.shape[-2:]\` to \`F.interpolate\`.
- **NMS-Free Detection (DETR / YOLOv10):** One-to-many label assignment requires NMS at test time; Hungarian bipartite matching (DETR) or dual-head one-to-one assignment (YOLOv10) drops NMS entirely for deterministic latency.
`,
  knowledgeChecks: [
    {
      id: 'mdet-kc-1',
      question:
        'What is the core architectural purpose of a Feature Pyramid Network (FPN) in object detection?',
      options: [
        'To replace all convolutions with fully connected layers',
        'To combine high-level semantic features from deep layers with high-resolution spatial features from early layers across multiple scales',
        'To remove the need for bounding box regression',
        'To downsample the input image to 1×1 before classification',
      ],
      correctIndex: 1,
      explanation:
        'FPN merges semantically rich deep maps (P5) top-down with spatially sharp shallow maps (C3/C4) via 1×1 lateral projections, enabling accurate detection of both tiny and large objects.',
    },
    {
      id: 'mdet-kc-2',
      question:
        'How does Focal Loss FL(p_t) = -α_t (1 - p_t)^γ log(p_t) solve one-stage detector training instability?',
      options: [
        'It freezes the backbone weights during the first half of training',
        'It heavily down-weights easy background negatives (where p_t is close to 1) so rare foreground objects drive the gradient',
        'It forces every anchor box to match at least 5 ground-truth objects',
        'It replaces Softmax with ReLU in the final layer',
      ],
      correctIndex: 1,
      explanation:
        'When p_t = 0.95 (easy background), (1 - p_t)² = 0.0025, shrinking the gradient contribution of thousands of easy background cells compared to hard foreground cells.',
    },
    {
      id: 'mdet-kc-3',
      question:
        'An input image of size 640×640 passes through an FPN with output strides 8, 16, and 32. How many total grid locations are predicted across P3, P4, and P5?',
      options: ['1,600', '6,400', '8,400', '10,240'],
      correctIndex: 2,
      explanation:
        'P3 is 80×80 = 6,400; P4 is 40×40 = 1,600; P5 is 20×20 = 400. Summing them gives 6,400 + 1,600 + 400 = 8,400 spatial grid predictions.',
    },
  ],
};
