import type { Lesson } from '../../../types/curriculum';

export const imageTensorsLesson: Lesson = {
  id: 'image-representation',
  moduleId: 'cv-foundations',
  title: 'Image Tensors & Spatial Operations',
  subtitle: '(B, C, H, W) tensor layouts, color channels, normalization, and receptive field geometry',
  estimatedMinutes: 9,
  difficulty: 'Foundational',
  prerequisites: ['Matrix Operations'],
  summary:
    'Understand how digital images map to 4D PyTorch tensors, why channel-first NCHW layout dominates GPU kernels, how standardization stabilizes gradients, and how spatial receptive fields grow with depth.',
  keyTakeaways: [
    'PyTorch vision layers operate on 4D NCHW tensors of shape (B, C, H, W), whereas image loaders typically decode NHWC (H, W, C) arrays.',
    'Converting uint8 [0, 255] pixels to float32 [0, 1] and standardizing per channel prevents saturated activations and uneven gradient scales.',
    'Permuting axes creates a non-contiguous view; calling .contiguous() before .view() prevents subtle memory-stride bugs.',
    'Effective receptive field grows across layers as R_l = R_{l-1} + (K_l - 1) * prod_{i=1}^{l-1} S_i.',
  ],
  content: `## 1. Mental Model & Failure Mode: Images as Contiguous Spatial Grids

To a neural network, a digital photograph is a 2D coordinate grid where each $(h, w)$ cell holds $C$ physical light measurements (Red, Green, Blue, or infrared/depth). Unlike tabular columns whose order you can shuffle arbitrarily, permuting pixels destroys every edge and texture.

**Two silent failure modes trip up vision pipelines:**
1. **NHWC vs. NCHW Stride Bugs:** Camera/image decoders (OpenCV, PIL) store pixels interleaved as \`(H, W, C)\`, whereas GPU convolution kernels expect planar \`(B, C, H, W)\` so each channel's $H \\times W$ grid sits contiguously in VRAM. Calling \`.view(B, 3, H, W)\` directly on an NHWC tensor instead of \`.permute(0, 3, 1, 2).contiguous()\` scrambles RGB colors into horizontal stripes without raising an error!
2. **Unnormalized \`[0, 255]\` Inputs:** Feeding raw \`uint8\` values causes huge initial dot products $w^\\top x + b$, saturating activations on step 1.

## 2. Step-by-Step Tensor Shape Trace

Tracing an OpenCV/NumPy batch of 4 HD frames through preprocessing and a 3-stage convolutional stem:

1. **Decoded RGB uint8 batch:** \`(4, 224, 224, 3)\` (\`NHWC\`, values in $\\{0, \\dots, 255\\}$).
2. **Permute & float scale \`x.permute(0, 3, 1, 2).contiguous().float() / 255.0\`:** \`(4, 3, 224, 224)\` (\`NCHW\`, values in $[0, 1]$).
3. **Channel standardization with \`mean.view(1, 3, 1, 1)\`:** \`(4, 3, 224, 224)\` (zero-mean, unit-variance per channel).
4. **Receptive field growth across 3 convs \`(K=3, S=2) -> (K=3, S=1) -> (K=3, S=2)\`:** spatial size \`224 -> 112 -> 112 -> 56\`, receptive field grows $1 \\to 3 \\to 7 \\to 11$ input pixels.

## 3. Annotated Mathematics

**Two-Stage Pixel Standardization:**

$$
X_{[0,1]} = \\frac{I_{\\text{uint8}}}{255.0}, \\qquad \\tilde{X}_{b, c, h, w} = \\frac{X_{[0,1]}[b, c, h, w] - \\mu_c}{\\sigma_c}
$$

- $I_{\\text{uint8}} \\in \\{0, \\dots, 255\\}^{B \\times 3 \\times H \\times W}$: raw 8-bit color tensor after NCHW permutation.
- $\\mu = (0.485, 0.456, 0.406), \\, \\sigma = (0.229, 0.224, 0.225) \\in \\mathbb{R}^{1 \\times 3 \\times 1 \\times 1}$: ImageNet RGB channel mean and standard deviation broadcast across $(B, H, W)$.

**Receptive Field & Effective Stride (Jump) Recurrence:**

$$
R_l = R_{l-1} + (K_l - 1) \\cdot J_{l-1}, \\qquad J_l = J_{l-1} \\cdot S_l, \\qquad (R_0 = 1, \\, J_0 = 1)
$$

- $R_l \\in \\mathbb{Z}_{>0}$: side length of the $R_l \\times R_l$ input patch influencing one activation at layer $l$.
- $K_l, S_l$: kernel size and stride at layer $l$; $J_{l-1} = \\prod_{i=1}^{l-1} S_i$ is the cumulative spatial jump in original image pixels.

## 4. Minimal PyTorch & Research Tradeoffs

\`\`\`python
import torch

def preprocess_image_batch(nhwc_uint8: torch.Tensor) -> torch.Tensor:
    """Convert (B, H, W, C) uint8 images in [0, 255] to normalized (B, C, H, W) float32."""
    assert nhwc_uint8.ndim == 4 and nhwc_uint8.shape[-1] == 3
    x = nhwc_uint8.permute(0, 3, 1, 2).contiguous().to(torch.float32) / 255.0
    mean = torch.tensor([0.485, 0.456, 0.406], dtype=x.dtype, device=x.device).view(1, 3, 1, 1)
    std = torch.tensor([0.229, 0.224, 0.225], dtype=x.dtype, device=x.device).view(1, 3, 1, 1)
    return (x - mean) / std

def compute_receptive_field(layers: list[tuple[int, int]]) -> tuple[int, int]:
    rf, jump = 1, 1
    for kernel_size, stride in layers:
        rf = rf + (kernel_size - 1) * jump
        jump = jump * stride
    return rf, jump

raw = torch.randint(0, 256, (4, 224, 224, 3), dtype=torch.uint8)
nchw = preprocess_image_batch(raw)
print("Normalized NCHW:", tuple(nchw.shape), "| channel means:", nchw.mean(dim=(0, 2, 3)).round(decimals=2).tolist())
print("3-stage RF & stride:", compute_receptive_field([(3, 2), (3, 1), (3, 2)]))
\`\`\`

### Research & Engineering Takeaways
- **Theoretical vs. Effective Receptive Field (ERF):** Although $R_l$ can mathematically span $224 \\times 224$, Luo et al. (2016) proved the **Effective Receptive Field** follows a tight Gaussian concentrated in the center—making skip connections or attention vital for true global context.
- **BGR vs. RGB Silent Accuracy Drop:** \`cv2.imread\` decodes BGR whereas \`PIL\` and \`torchvision\` pretrained models expect RGB; swap channels \`img[..., ::-1]\` before permuting.
- **Letterbox Padding vs. Warping:** Direct resizing from \`1920×1080\` to \`640×640\` distorts aspect ratios; object detectors and OCR models use aspect-preserving letterbox padding to the nearest multiple of stride 32.
`,
  knowledgeChecks: [
    {
      id: 'img-kc-1',
      question:
        'A batch of 8 RGB images decoded by OpenCV has shape (8, 480, 640, 3). Which operation converts it into standard PyTorch NCHW layout?',
      options: [
        'x.view(8, 3, 480, 640)',
        'x.permute(0, 3, 1, 2).contiguous()',
        'x.transpose(1, 2).contiguous()',
        'x.reshape(8, 480, 3, 640)',
      ],
      correctIndex: 1,
      explanation:
        'Axis 3 (channels) must move to axis 1, while H (1) and W (2) shift to axes 2 and 3. Using view() directly scrambles spatial pixels into channels; permute(0, 3, 1, 2) followed by contiguous() properly reorders the memory layout.',
    },
    {
      id: 'img-kc-2',
      question:
        'Consider two sequential 3×3 convolutions: Layer 1 has stride S₁ = 2 and Layer 2 has stride S₂ = 1. What is the receptive field R₂ of a neuron after Layer 2?',
      options: ['5×5', '6×6', '7×7', '9×9'],
      correctIndex: 2,
      explanation:
        'After Layer 1: R₁ = 1 + (3 - 1) × 1 = 3, J₁ = 1 × 2 = 2. After Layer 2: R₂ = 3 + (3 - 1) × 2 = 3 + 4 = 7, giving a 7×7 receptive field.',
    },
    {
      id: 'img-kc-3',
      question:
        'Why should channel-wise mean and standard deviation tensors have shape (1, 3, 1, 1) when normalizing an (B, 3, H, W) tensor?',
      options: [
        'Because PyTorch requires all constants to have rank 4 for GPU execution',
        'So broadcasting applies each of the 3 channel statistics independently across all B images and H×W pixels',
        'To convert the tensor from float32 to uint8 automatically',
        'To prevent division by zero in grayscale images',
      ],
      correctIndex: 1,
      explanation:
        'Dimensions of size 1 broadcast cleanly across B, H, and W while matching axis 1 (C=3), applying the exact per-channel mean and std to every spatial pixel in the batch.',
    },
  ],
};
