import type { Lesson } from '../../../types/curriculum';

export const objectDetectionFoundationsLesson: Lesson = {
  id: 'object-detection',
  moduleId: 'cv-dense-prediction',
  title: 'Object Detection Foundations',
  subtitle: 'Bounding box geometry, IoU & GIoU, Non-Maximum Suppression, mAP, and anchor paradigms',
  estimatedMinutes: 11,
  difficulty: 'Intermediate',
  prerequisites: ['ResNet'],
  summary:
    'Learn how detectors represent and score bounding boxes, why Generalized IoU fixes zero-gradient non-overlapping boxes, how greedy NMS deduplicates predictions, how mAP evaluates recall-precision curves, and how anchor-free heads work.',
  keyTakeaways: [
    'Intersection over Union (IoU) measures overlap ratio cleanly in [0, 1], while GIoU adds a convex-hull penalty so non-overlapping boxes still receive a gradient.',
    'Non-Maximum Suppression (NMS) sorts predictions by confidence per class and suppresses lower-scoring boxes whose IoU exceeds a threshold (typically 0.45–0.70).',
    'Mean Average Precision (mAP@0.5:0.95) averages precision-recall AUC across classes and 10 IoU thresholds from 0.50 to 0.95.',
    'Anchor-free detectors regress box offsets directly from feature grid centers, eliminating anchor-ratio tuning and reducing positive/negative imbalance.',
  ],
  content: `## 1. Mental Model & Failure Mode: Why L1 Box Regression & Naive IoU Break

Image classification assigns one label to an entire frame; **Object Detection** must emit a variable-length set of localized instances $\\{(c_i, s_i, b_i)\\}_{i=1}^K$—and three geometric failures break naive training:
1. **Scale Bias in L1/L2 Regression:** A 10-pixel box error barely scratches a 400-pixel truck, yet completely misses a 16-pixel traffic sign.
2. **Dead Gradient in Plain IoU Loss:** Optimizing $\\mathcal{L} = 1 - \\text{IoU}$ solves scale bias, *except* when predicted box $A$ and ground-truth $B$ do not overlap at all: $\\text{IoU} = 0$ everywhere, so $\\nabla(1 - \\text{IoU}) = \\mathbf{0}$ and box $A$ receives zero signal on which way to move! **GIoU** fixes this via an enclosing-hull penalty.
3. **Dense Duplicate Firing:** Because grid heads evaluate thousands of spatial cells, dozens of nearby cells fire confidently on the same object—requiring **Non-Maximum Suppression (NMS)** to collapse duplicates.

## 2. Step-by-Step Tensor Shape Trace

Tracing vectorized pairwise GIoU matching and per-class NMS for an image with $N = 100$ predicted boxes and $M = 5$ ground-truth boxes:

1. **Predicted \`xyxy\` boxes & scores:** \`preds\` \`(100, 4)\`, \`scores\` \`(100, 80)\`, \`gt\` \`(5, 4)\`.
2. **Broadcast intersection:** \`preds[:, None, :2]\` \`(100, 1, 2)\` vs. \`gt[None, :, :2]\` \`(1, 5, 2)\` $\\to$ intersection \`(100, 5)\`.
3. **Pairwise IoU / GIoU matrix:** \`(100, 5)\` computed in one parallel GPU tensor op (zero Python loops).
4. **Confidence filter (\`score > 0.25\`):** narrows \`100\` candidates down to e.g. \`(18, 4)\` boxes.
5. **Class-aware NMS (\`IoU <= 0.50\`):** keeps \`(N_kept, 6)\` detections \`[x1, y1, x2, y2, score, class_id]\`.

## 3. Annotated Mathematics

**IoU & Generalized IoU (GIoU):** Let $A, B \\subset \\mathbb{R}^2$ be axis-aligned boxes and $C$ be the smallest axis-aligned box enclosing both $A$ and $B$:

$$
\\text{IoU}(A, B) = \\frac{|A \\cap B|}{|A \\cup B|} \\in [0, 1], \\qquad \\text{GIoU}(A, B) = \\text{IoU}(A, B) - \\frac{|C \\setminus (A \\cup B)|}{|C|} \\in [-1, 1]
$$

$$
\\mathcal{L}_{\\text{GIoU}} = 1 - \\text{GIoU}(A, B)
$$

- $|A \\cap B|$: intersection area; $|A \\cup B| = |A| + |B| - |A \\cap B|$: union area.
- $|C|$: area of the tightest enclosing rectangle \`[min(x1), min(y1), max(x2), max(y2)]\`. When $A \\cap B = \\emptyset$, shrinking $|C|$ produces a crisp gradient pulling $A$ toward $B$.

**COCO mAP Evaluation:**

$$
\\text{AP}@\\tau = \\int_0^1 P_{\\text{interp}}(R)\\, dR, \\qquad \\text{mAP}_{0.5:0.95} = \\frac{1}{10|\\mathcal{C}|} \\sum_{\\tau \\in \\{0.50, 0.55, \\dots, 0.95\\}} \\sum_{c \\in \\mathcal{C}} \\text{AP}_{c}@\\tau
$$

| Paradigm | Box Parametrization | Pros / Tradeoffs |
| :--- | :--- | :--- |
| **Anchor-Based** (Faster R-CNN, YOLOv3) | $(\\Delta x, \\Delta y, \\Delta w, \\Delta h)$ relative to $A$ prior anchors | Helpful aspect-ratio priors, but requires k-means anchor tuning |
| **Anchor-Free** (FCOS, YOLOv8/11) | Direct $(l, t, r, b)$ distances from cell center $(x_c, y_c)$ | Zero anchor hyperparameters, cleaner $(B, 4, H, W)$ regression head |

## 4. Minimal PyTorch & Research Tradeoffs

\`\`\`python
import torch

def box_iou_and_giou(boxes1: torch.Tensor, boxes2: torch.Tensor) -> tuple[torch.Tensor, torch.Tensor]:
    area1 = (boxes1[:, 2] - boxes1[:, 0]).clamp(min=0) * (boxes1[:, 3] - boxes1[:, 1]).clamp(min=0)
    area2 = (boxes2[:, 2] - boxes2[:, 0]).clamp(min=0) * (boxes2[:, 3] - boxes2[:, 1]).clamp(min=0)
    lt = torch.maximum(boxes1[:, None, :2], boxes2[None, :, :2])
    rb = torch.minimum(boxes1[:, None, 2:], boxes2[None, :, 2:])
    inter = (rb - lt).clamp(min=0).prod(dim=-1)
    union = area1[:, None] + area2[None, :] - inter
    iou = inter / union.clamp(min=1e-7)

    enc_lt = torch.minimum(boxes1[:, None, :2], boxes2[None, :, :2])
    enc_rb = torch.maximum(boxes1[:, None, 2:], boxes2[None, :, 2:])
    enc_area = (enc_rb - enc_lt).clamp(min=0).prod(dim=-1)
    return iou, iou - (enc_area - union) / enc_area.clamp(min=1e-7)

def nms(boxes: torch.Tensor, scores: torch.Tensor, iou_thresh: float = 0.5) -> torch.Tensor:
    order = scores.argsort(descending=True)
    keep = []
    while order.numel() > 0:
        idx = order[0]
        keep.append(idx.item())
        if order.numel() == 1:
            break
        ious, _ = box_iou_and_giou(boxes[idx].unsqueeze(0), boxes[order[1:]])
        order = order[1:][ious.squeeze(0) <= iou_thresh]
    return torch.tensor(keep, dtype=torch.long)

preds = torch.tensor([[10., 10., 50., 50.], [12., 11., 49., 48.], [110., 110., 150., 150.]])
gt = torch.tensor([[10., 10., 50., 50.], [100., 100., 140., 140.]])
iou, giou = box_iou_and_giou(preds, gt)
print("IoU shape:", tuple(iou.shape), "| Kept NMS indices:", nms(preds, torch.tensor([0.95, 0.82, 0.76])).tolist())
\`\`\`

### Research & Engineering Takeaways
- **GIoU vs. CIoU:** GIoU still struggles when one box lies completely inside another ($|C| = |A \\cup B|$); Complete IoU (CIoU) adds normalized center distance and aspect-ratio terms for faster convergence.
- **Per-Class NMS Offset Trick:** Never run class-agnostic NMS when different classes naturally overlap (e.g., \`person\` wearing \`backpack\`); offset boxes by \`class_id * max_coord\` before calling \`torchvision.ops.nms\`.
- **Canonical Format Hygiene:** COCO JSON stores pixel \`[x, y, w, h]\`, YOLO stores normalized \`[cx, cy, w, h]\`, and PyTorch/torchvision uses pixel \`[x1, y1, x2, y2]\`—convert once at the dataset boundary.
`,
  knowledgeChecks: [
    {
      id: 'det-kc-1',
      question:
        'Why does GIoU loss outperform standard IoU loss during early training when predicted boxes do not overlap ground-truth boxes?',
      options: [
        'GIoU removes the need for Non-Maximum Suppression',
        'When boxes have zero overlap, IoU is flat at 0 with zero gradient, whereas GIoU penalizes the enclosing hull area and provides a directional gradient',
        'GIoU converts xyxy coordinates into class logits automatically',
        'GIoU guarantees IoU reaches 1.0 in a single optimization step',
      ],
      correctIndex: 1,
      explanation:
        'For disjoint boxes, intersection = 0 so IoU = 0 everywhere and ∂(1 - IoU)/∂box = 0. GIoU subtracts (Area(C) - Area(A ∪ B)) / Area(C), creating a smooth gradient that pulls disjoint boxes closer.',
    },
    {
      id: 'det-kc-2',
      question:
        'Box A is [0, 0, 10, 10] and Box B is [5, 0, 15, 10]. What is IoU(A, B)?',
      options: ['0.25', '0.333', '0.50', '0.667'],
      correctIndex: 1,
      explanation:
        'Area(A) = 100, Area(B) = 100. Overlap x ∈ [5, 10], y ∈ [0, 10] gives Area(A ∩ B) = 5 × 10 = 50. Union = 100 + 100 - 50 = 150, so IoU = 50 / 150 = 1/3 ≈ 0.333.',
    },
    {
      id: 'det-kc-3',
      question:
        'What happens if you apply class-agnostic NMS (without separating by class ID) to a photo of a person holding a backpack?',
      options: [
        'Both detections always gain higher confidence',
        'One object may suppress the other if their bounding boxes have IoU above the NMS threshold',
        'The image resolution is halved automatically',
        'mAP@0.5:0.95 increases because fewer boxes are kept',
      ],
      correctIndex: 1,
      explanation:
        'When a backpack overlaps heavily with a person, class-agnostic NMS compares their IoU regardless of class and suppresses the lower-scoring class, causing false negatives.',
    },
  ],
};
