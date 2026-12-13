import type { ArchitectureBlueprint } from '../../types/architecture';

export const mlpBackpropBlueprint: ArchitectureBlueprint = {
  id: 'mlp-backprop',
  modelName: 'MLP & Backpropagation',
  shortTitle: 'MLP & Reverse-Mode Backprop Blueprint',
  subtitle:
    'Trace forward activation caching and reverse-mode chain rule gradients through a dense block.',
  lessonId: 'backpropagation',
  blocks: [
    {
      id: 'mlp-input',
      label: 'Input Tensor',
      operation: 'Batched Feature Matrix X',
      outputShape: '(B, D_in) = (32, 128)',
      accent: 'neutral',
      mentalModel:
        'An MLP begins with a 2D table where every row is one training example and every column is a standardized feature. Mixing unscaled features (e.g., age in [0, 100] and income in [0, 100000]) fails because one huge column stretches the loss landscape into a narrow canyon, forcing tiny learning rates.',
      shapeTrace: [
        'Single sample feature vector: (128,)',
        'Mini-batch of B=32 samples stacked as rows: (32, 128)',
      ],
      mathLatex: `$$
X \\in \\mathbb{R}^{B \\times D_{\\text{in}}} = \\mathbb{R}^{32 \\times 128}
$$

- $B = 32$: mini-batch size (independent examples processed via one matrix multiply).
- $D_{\\text{in}} = 128$: input feature dimensionality per sample.`,
      pytorchCode: `import torch

x = torch.randn(32, 128)
print("Batch input:", tuple(x.shape))`,
      researchTradeoffs: [
        'Larger mini-batches B improve GPU tensor-core occupancy via denser GEMMs, but reduce gradient noise and can hurt generalization without learning-rate scaling.',
        'Standardizing each feature column to mean 0, std 1 keeps the Hessian well-conditioned for SGD and AdamW.',
      ],
    },
    {
      id: 'mlp-linear',
      label: 'Linear Layer (Wx + b)',
      operation: 'Affine Projection XW^T + b',
      outputShape: '(B, H) = (32, 256)',
      accent: 'primary',
      mentalModel:
        'A linear layer acts as a bank of 256 geometric hyperplanes: each hidden unit computes a weighted vote over all 128 inputs plus a threshold bias. Caching the input X during the forward pass is essential because the weight gradient dL/dW = X^T @ dL/dZ cannot be computed without X.',
      shapeTrace: [
        'Input X: (32, 128)',
        'Weight W in nn.Linear(128, 256): (256, 128), bias b: (256,)',
        'Output pre-activation Z = X @ W.T + b: (32, 256)',
      ],
      mathLatex: `$$
Z = X W^\\top + \\mathbf{1}\\mathbf{b}^\\top \\in \\mathbb{R}^{B \\times H}, \\qquad \\frac{\\partial \\mathcal{L}}{\\partial W} = \\left(\\frac{\\partial \\mathcal{L}}{\\partial Z}\\right)^\\top X, \\quad \\frac{\\partial \\mathcal{L}}{\\partial X} = \\frac{\\partial \\mathcal{L}}{\\partial Z} W
$$

- $W \\in \\mathbb{R}^{H \\times D_{\\text{in}}}$: learnable weight matrix ($256 \\times 128 = 32{,}768$ params).
- $\\mathbf{b} \\in \\mathbb{R}^{H}$: bias vector broadcast across the batch dimension $B$.
- $Z \\in \\mathbb{R}^{32 \\times 256}$: pre-activations passed to the non-linear gate.`,
      pytorchCode: `import torch
import torch.nn as nn

lin = nn.Linear(128, 256)
x = torch.randn(32, 128, requires_grad=True)
z = lin(x)
print("Pre-activation Z:", tuple(z.shape))
print("Params:", sum(p.numel() for p in lin.parameters()))`,
      researchTradeoffs: [
        'Kaiming / He initialization sets Var(W) = 2 / D_in for ReLU networks so activation variance stays constant across deep stacks.',
        'If a linear layer is followed immediately by BatchNorm or LayerNorm, set bias=False because mean subtraction cancels b completely.',
      ],
    },
    {
      id: 'mlp-activation',
      label: 'Activation (ReLU / GELU)',
      operation: 'Elementwise Non-Linear Fold',
      outputShape: '(B, H) = (32, 256)',
      accent: 'secondary',
      mentalModel:
        'Without an activation function, stacking 10 linear layers collapses algebraically into a single matrix multiply W_eff = W_10 ... W_1, unable to represent even XOR. Elementwise activations fold space along hyperplanes while acting as a local gradient valve during backprop (passing 1 where active, 0 or smooth slope where gated).',
      shapeTrace: [
        'Pre-activation Z: (32, 256)',
        'Elementwise A = φ(Z): (32, 256) (shape unchanged)',
      ],
      mathLatex: `$$
\\text{ReLU}(z) = \\max(0, z), \\qquad \\frac{\\partial \\text{ReLU}(z)}{\\partial z} = \\mathbb{I}[z > 0]; \\qquad \\text{GELU}(z) = z\\,\\Phi(z)
$$

- $\\mathbb{I}[z > 0]$: binary gradient mask—kills gradient flow completely when $z \\le 0$ (dead ReLU risk).
- $\\Phi(z)$: standard Gaussian CDF used in GELU for smooth, non-zero negative curvature.`,
      pytorchCode: `import torch
import torch.nn.functional as F

z = torch.tensor([[-2.0, -0.3, 0.5, 2.0]], requires_grad=True)
a_relu = F.relu(z)
a_gelu = F.gelu(z)
print("ReLU:", a_relu.detach().tolist())
print("GELU:", [round(v, 4) for v in a_gelu.detach().tolist()[0]])`,
      researchTradeoffs: [
        'ReLU gives exact sparsity (~50% zeros) and fast arithmetic, but high learning rates can push neurons permanently into z < 0 ("dying ReLU").',
        'GELU / SiLU avoid hard zero kinks and consistently outperform ReLU in Transformers and modern ConvNeXt architectures.',
      ],
    },
    {
      id: 'mlp-loss',
      label: 'Loss Function',
      operation: 'CrossEntropy / MSE Scalar Objective',
      outputShape: 'Scalar ()',
      accent: 'amber',
      mentalModel:
        'The loss node collapses a batch of predictions into a single scalar scoreboard measuring how wrong the model is. Fusing LogSoftmax and NLLLoss inside CrossEntropyLoss prevents catastrophic exp(z) overflow/underflow that occurs if you call softmax manually before taking log.',
      shapeTrace: [
        'Logits from output head: (B, C) = (32, 10)',
        'Integer class targets y: (32,)',
        'CrossEntropyLoss(logits, y): scalar ()',
      ],
      mathLatex: `$$
\\mathcal{L}_{\\text{CE}} = -\\frac{1}{B} \\sum_{b=1}^B \\log \\frac{\\exp(z_{b, y_b})}{\\sum_{c=1}^C \\exp(z_{b, c})}, \\qquad \\frac{\\partial \\mathcal{L}_{\\text{CE}}}{\\partial \\mathbf{z}_b} = \\frac{1}{B}(\\mathbf{p}_b - \\mathbf{e}_{y_b})
$$

- $\\mathbf{z}_b \\in \\mathbb{R}^C$: unnormalized logits for sample $b$.
- $\\mathbf{p}_b = \\text{softmax}(\\mathbf{z}_b) \\in \\mathbb{R}^C$: predicted probability distribution; $\\mathbf{e}_{y_b}$ is the one-hot target.`,
      pytorchCode: `import torch
import torch.nn as nn

logits = torch.randn(32, 10, requires_grad=True)
targets = torch.randint(0, 10, (32,))
loss = nn.CrossEntropyLoss()(logits, targets)
loss.backward()
print("Scalar loss:", round(loss.item(), 4), "| grad shape:", tuple(logits.grad.shape))`,
      researchTradeoffs: [
        'The gradient p - y is bounded in [-1, 1] and linear in error, eliminating the vanishing-gradient plateau of MSE paired with sigmoid/softmax.',
        'Label smoothing (ε = 0.1) prevents logit norms from diverging toward infinity when fitting one-hot targets.',
      ],
    },
    {
      id: 'mlp-backprop',
      label: 'Reverse-Mode Chain Rule',
      operation: 'Backward VJP Sweep (∂L/∂W, ∂L/∂X)',
      outputShape: 'Grads Match Param Shapes',
      accent: 'sage',
      mentalModel:
        'Computing derivatives forward for each of 100M weights individually would take 100M passes. Reverse-mode autodiff flips the direction: starting at the single scalar loss (dL/dL = 1), one backward sweep propagates Vector-Jacobian Products (VJPs) from output to input, computing gradients for every parameter simultaneously in ~2× forward compute.',
      shapeTrace: [
        'Seed loss gradient: dL/dL = 1.0 (scalar)',
        'Output grad dL/dZ: (32, 256)',
        'Weight grad dL/dW = dL/dZ.T @ X: (256, 128) (matches W)',
        'Input grad dL/dX = dL/dZ @ W: (32, 128) (matches X)',
      ],
      mathLatex: `$$
\\mathbf{g}_{l-1} = \\frac{\\partial \\mathcal{L}}{\\partial \\mathbf{h}_{l-1}} = \\left(\\frac{\\partial \\mathbf{h}_l}{\\partial \\mathbf{h}_{l-1}}\\right)^\\top \\mathbf{g}_l, \\qquad \\nabla_{W_l}\\mathcal{L} = \\mathbf{g}_l^\\top \\mathbf{h}_{l-1}
$$

- $\\mathbf{g}_l \\in \\mathbb{R}^{B \\times H_l}$: upstream gradient arriving from layer $l+1$.
- Each node caches forward activations $\\mathbf{h}_{l-1}$ solely to evaluate $\\nabla_{W_l}\\mathcal{L}$ during the backward sweep.`,
      pytorchCode: `import torch
import torch.nn as nn

x = torch.randn(32, 128, requires_grad=True)
layer = nn.Linear(128, 256)
out = torch.relu(layer(x)).pow(2).mean()
out.backward()
print("dL/dW shape:", tuple(layer.weight.grad.shape))
print("dL/dx shape:", tuple(x.grad.shape))`,
      researchTradeoffs: [
        'Activation memory dominates GPU VRAM during training because intermediate tensors (X, Z, A) must stay alive until backward reaches that layer.',
        'Gradient checkpointing discards intermediate activations during forward and recomputes them inside backward—trading ~33% extra compute for massive VRAM savings.',
      ],
    },
  ],
};

export const resnetBlockBlueprint: ArchitectureBlueprint = {
  id: 'resnet-block',
  modelName: 'ResNet Residual Block',
  shortTitle: 'ResNet Basic Residual Block Blueprint',
  subtitle:
    'Main 3×3 convolutional residual branch F(x) alongside the Identity / 1×1 projection shortcut.',
  lessonId: 'resnet',
  blocks: [
    {
      id: 'res-input',
      label: 'Block Input x',
      operation: 'Feature Map Entering Stage',
      outputShape: '(B, C_in, H, W)',
      accent: 'neutral',
      mentalModel:
        'Before ResNet, stacking 56 plain conv layers performed worse even on the training set than a 20-layer net—not from overfitting, but from optimization failure: deep unskipped conv stacks struggle to learn even an identity mapping. Keeping x unmodified on a parallel highway lets the block learn only the residual correction F(x) = H(x) - x.',
      shapeTrace: [
        'Typical Stage 2 feature map: (B, 64, 56, 56)',
        'Downsampling Stage 3 input: (B, 64, 56, 56) -> stride-2 transition to (B, 128, 28, 28)',
      ],
      mathLatex: `$$
x \\in \\mathbb{R}^{B \\times C_{\\text{in}} \\times H \\times W}, \\qquad H(x) = F(x) + x
$$

- $x$: input tensor broadcast into both the main convolutional residual branch and the shortcut path.
- $F(x)$: residual correction learned relative to the identity baseline.`,
      pytorchCode: `import torch

x = torch.randn(4, 64, 56, 56)
print("Residual block input:", tuple(x.shape))`,
      researchTradeoffs: [
        'Zero-initializing the final BatchNorm scale γ=0 in F(x) makes every residual block start as a pure identity map (He et al. / Bag of Tricks), improving early training.',
        'For deep ResNets (>= 50 layers), the 2-layer 3×3 BasicBlock is replaced by a 1×1 → 3×3 → 1×1 Bottleneck block to cut FLOPs at high channel counts.',
      ],
    },
    {
      id: 'res-conv1',
      label: 'Conv 3×3 → BN → ReLU',
      operation: 'Spatial Mix (+ Optional Stride-2)',
      outputShape: '(B, C_out, H′, W′)',
      accent: 'primary',
      mentalModel:
        'The first 3×3 convolution aggregates local 3×3 neighborhoods across all C_in channels and optionally downsamples resolution by 2× using stride=2. Setting bias=False before BatchNorm avoids redundant shift parameters, while BatchNorm stabilizes channel statistics before ReLU.',
      shapeTrace: [
        'Same-res block: (B, 64, 56, 56) -> Conv(k=3,s=1,p=1) -> (B, 64, 56, 56)',
        'Downsample block: (B, 64, 56, 56) -> Conv(k=3,s=2,p=1) -> (B, 128, 28, 28)',
      ],
      mathLatex: `$$
h_1 = \\text{ReLU}\\Big(\\text{BN}_1\\big(\\text{Conv}_{3\\times 3, \\, s}(x)\\big)\\Big) \\in \\mathbb{R}^{B \\times C_{\\text{out}} \\times H' \\times W'}
$$

- $s \\in \\{1, 2\\}$: stride ($s=2$ halves $H, W$ at stage boundaries).
- $\\text{BN}_1$: normalizes each of the $C_{\\text{out}}$ channels over $(B, H', W')$.`,
      pytorchCode: `import torch
import torch.nn as nn

conv1 = nn.Conv2d(64, 128, kernel_size=3, stride=2, padding=1, bias=False)
bn1 = nn.BatchNorm2d(128)
x = torch.randn(4, 64, 56, 56)
h1 = torch.relu(bn1(conv1(x)))
print("Conv1+BN+ReLU:", tuple(h1.shape))`,
      researchTradeoffs: [
        'ResNet-v1.5 ("torchvision ResNet") puts stride=2 on the 3×3 conv rather than the 1×1 squeeze conv in Bottleneck blocks, preserving information instead of discarding 75% of features in a 1×1 stride-2.',
        'At small batch sizes (B <= 4, common in detection/segmentation), BatchNorm stats become noisy—GroupNorm or SyncBN is preferred.',
      ],
    },
    {
      id: 'res-conv2',
      label: 'Conv 3×3 → BatchNorm',
      operation: 'Second Residual Refinement (No ReLU)',
      outputShape: '(B, C_out, H′, W′)',
      accent: 'primary',
      mentalModel:
        'A single 3×3 conv only gives a 3×3 receptive field; stacking a second 3×3 conv expands the block receptive field to 5×5 with fewer parameters than a 5×5 kernel. Crucially, there is NO ReLU after this BatchNorm—because F(x) must be free to emit negative corrections to subtract away unwanted features from the shortcut x.',
      shapeTrace: [
        'Input h1: (B, C_out, H′, W′)',
        'Conv2d(C_out, C_out, k=3, s=1, p=1, bias=False) + BN2: (B, C_out, H′, W′)',
      ],
      mathLatex: `$$
F(x) = \\text{BN}_2\\big(\\text{Conv}_{3\\times 3, \\, s=1}(h_1)\\big) \\in \\mathbb{R}^{B \\times C_{\\text{out}} \\times H' \\times W'}
$$

- Because $F(x)$ is signed ($\\mathbb{R}$, not $\\mathbb{R}_{\\ge 0}$), adding $F(x) + x$ can both amplify and suppress features in $x$.`,
      pytorchCode: `import torch
import torch.nn as nn

conv2 = nn.Conv2d(128, 128, kernel_size=3, stride=1, padding=1, bias=False)
bn2 = nn.BatchNorm2d(128)
h1 = torch.randn(4, 128, 28, 28)
fx = bn2(conv2(h1))
print("Residual F(x):", tuple(fx.shape))`,
      researchTradeoffs: [
        'Two 3×3 convs (18 C² params) match the 5×5 receptive field of one 5×5 conv (25 C² params) with 28% fewer parameters and an extra non-linearity.',
        'Pre-Activation ResNet (v2) moves BN and ReLU before the convs (BN→ReLU→Conv), keeping the shortcut path completely free of post-add ReLUs.',
      ],
    },
    {
      id: 'res-shortcut',
      label: 'Identity / 1×1 Shortcut',
      operation: 'Pure Identity OR Conv 1×1(s=2) + BN',
      outputShape: '(B, C_out, H′, W′)',
      accent: 'secondary',
      mentalModel:
        'When input and output shapes match, the shortcut is literally zero-compute identity x—an unbroken gradient tunnel back toward the stem. Only when a stage halves spatial resolution or doubles channels does the shortcut insert a lightweight 1×1 strided projection + BatchNorm so the tensors can align element-by-element at the addition gate.',
      shapeTrace: [
        'Same shape (C_in == C_out, s=1): x passes unchanged (B, 64, 56, 56)',
        'Shape change (64->128, s=2): Conv1x1(64, 128, s=2) + BN -> (B, 128, 28, 28)',
      ],
      mathLatex: `$$
S(x) = \\begin{cases} x & \\text{if } C_{\\text{in}} = C_{\\text{out}} \\text{ and } s = 1 \\\\ \\text{BN}_s\\big(\\text{Conv}_{1\\times 1, \\, s}(x)\\big) & \\text{if } C_{\\text{in}} \\neq C_{\\text{out}} \\text{ or } s > 1 \\end{cases}
$$

- $S(x) \\in \\mathbb{R}^{B \\times C_{\\text{out}} \\times H' \\times W'}$: matched tensor for element-wise addition.`,
      pytorchCode: `import torch
import torch.nn as nn

x = torch.randn(4, 64, 56, 56)
# Projection shortcut when stride=2 or channels change
shortcut = nn.Sequential(
    nn.Conv2d(64, 128, kernel_size=1, stride=2, bias=False),
    nn.BatchNorm2d(128),
)
print("Projected shortcut:", tuple(shortcut(x).shape))`,
      researchTradeoffs: [
        'ResNet-D replaces stride-2 1×1 conv in the shortcut with AvgPool2d(2) → Conv1×1(s=1), avoiding dropping 75% of input pixels during downsampling.',
        'Zero-padding shortcuts (Option A in ResNet) use zero parameters but perform slightly worse than 1×1 learned projections (Option B) on ImageNet.',
      ],
    },
    {
      id: 'res-add',
      label: 'Element-wise Add (+)',
      operation: 'Merge F(x) + Shortcut(x)',
      outputShape: '(B, C_out, H′, W′)',
      accent: 'sage',
      mentalModel:
        'Element-wise addition fuses the deep learned residual F(x) with the clean shortcut S(x). During backpropagation, an addition gate copies the exact upstream gradient identically down both branches—guaranteeing that even if the conv branch gradient shrinks, the shortcut delivers unimpeded signal to earlier layers.',
      shapeTrace: [
        'Main branch F(x): (B, C_out, H′, W′)',
        'Shortcut branch S(x): (B, C_out, H′, W′)',
        'Sum out = F(x) + S(x): (B, C_out, H′, W′)',
      ],
      mathLatex: `$$
y_{\\text{pre}} = F(x) + S(x), \\qquad \\frac{\\partial \\mathcal{L}}{\\partial x} = \\frac{\\partial \\mathcal{L}}{\\partial y_{\\text{pre}}} \\left( \\frac{\\partial F(x)}{\\partial x} + \\frac{\\partial S(x)}{\\partial x} \\right)
$$

- For identity blocks ($S(x) = x$), $\\partial S / \\partial x = I$, providing a direct additive gradient term across every block.`,
      pytorchCode: `import torch

fx = torch.randn(4, 128, 28, 28)
sx = torch.randn(4, 128, 28, 28)
merged = fx + sx
print("Merged sum:", tuple(merged.shape))`,
      researchTradeoffs: [
        'Unlike U-Net or DenseNet which concatenate along channels (increasing memory and channel count), ResNet addition keeps channel width fixed with zero extra parameters.',
        'ResNet behaves like an exponential ensemble of shallow-to-deep paths of varying effective depth (Veit et al., 2016).',
      ],
    },
    {
      id: 'res-relu',
      label: 'Post-Add ReLU',
      operation: 'max(0, F(x) + Shortcut(x))',
      outputShape: '(B, C_out, H′, W′)',
      accent: 'amber',
      mentalModel:
        'Applying ReLU after the merge introduces non-linearity across the combined representation before the next residual block begins. While simple and effective for 18–152 layers, extremely deep nets (1000+ layers) benefit from moving this ReLU inside the residual branch (Pre-Activation ResNet) so the identity highway never gets clipped.',
      shapeTrace: [
        'Merged tensor F(x) + S(x): (B, C_out, H′, W′)',
        'Elementwise ReLU: (B, C_out, H′, W′)',
      ],
      mathLatex: `$$
y = \\text{ReLU}\\big(F(x) + S(x)\\big) \\in \\mathbb{R}^{B \\times C_{\\text{out}} \\times H' \\times W'}
$$`,
      pytorchCode: `import torch
import torch.nn as nn

class BasicBlock(nn.Module):
    def __init__(self, in_ch, out_ch, stride=1):
        super().__init__()
        self.conv1 = nn.Conv2d(in_ch, out_ch, 3, stride=stride, padding=1, bias=False)
        self.bn1 = nn.BatchNorm2d(out_ch)
        self.conv2 = nn.Conv2d(out_ch, out_ch, 3, stride=1, padding=1, bias=False)
        self.bn2 = nn.BatchNorm2d(out_ch)
        self.shortcut = (
            nn.Sequential(nn.Conv2d(in_ch, out_ch, 1, stride=stride, bias=False), nn.BatchNorm2d(out_ch))
            if stride != 1 or in_ch != out_ch else nn.Identity()
        )

    def forward(self, x: torch.Tensor) -> torch.Tensor:
        out = torch.relu(self.bn1(self.conv1(x)))
        out = self.bn2(self.conv2(out))
        return torch.relu(out + self.shortcut(x))

blk = BasicBlock(64, 128, stride=2)
print("BasicBlock out:", tuple(blk(torch.randn(2, 64, 56, 56)).shape))`,
      researchTradeoffs: [
        'Pre-Activation ResNet (BN→ReLU→Conv→BN→ReLU→Conv + x) removes this post-add ReLU so the forward/backward skip connection is a pure sum across all stages.',
        'Modern ConvNeXt replaces ReLU with a single GELU inside an inverted bottleneck and drops BatchNorm for LayerNorm.',
      ],
    },
  ],
};

export const unetBlueprint: ArchitectureBlueprint = {
  id: 'unet',
  modelName: 'U-Net Encoder-Decoder',
  shortTitle: 'U-Net Segmentation Blueprint',
  subtitle:
    'Multi-scale contracting encoder, semantic bottleneck, cross-stage skip concatenation, and upsampling decoder.',
  lessonId: 'image-segmentation',
  blocks: [
    {
      id: 'unet-encoder',
      label: 'Encoder Downsampling',
      operation: 'DoubleConv + MaxPool(2×2) Stages',
      outputShape: '(B, 256, 32, 32) …',
      accent: 'primary',
      mentalModel:
        'An encoder acts like zooming out on a map: each stage applies two 3×3 convolutions to extract local textures and then halves H and W via 2×2 max-pooling while doubling channels. Zooming out expands the receptive field so the network knows *what* is in the image, at the cost of blurring exact pixel boundaries.',
      shapeTrace: [
        'Input image: (B, 3, 256, 256)',
        'Stage 1 (enc1): (B, 64, 256, 256) -> MaxPool -> (B, 64, 128, 128)',
        'Stage 2 (enc2): (B, 128, 128, 128) -> MaxPool -> (B, 128, 64, 64)',
        'Stage 3 (enc3): (B, 256, 64, 64) -> MaxPool -> (B, 256, 32, 32)',
      ],
      mathLatex: `$$
E_s = \\text{DoubleConv}_s\\big(\\text{Pool}(E_{s-1})\\big) \\in \\mathbb{R}^{B \\times C_s \\times (H/2^{s-1}) \\times (W/2^{s-1})}
$$

- $E_s$: encoder feature map saved *before* pooling so high-resolution edges are preserved for skip connections.
- $C_s = 64 \\cdot 2^{s-1}$: channel count doubles whenever spatial resolution halves.`,
      pytorchCode: `import torch
import torch.nn as nn

def double_conv(in_c, out_c):
    return nn.Sequential(
        nn.Conv2d(in_c, out_c, 3, padding=1, bias=False),
        nn.BatchNorm2d(out_c),
        nn.ReLU(inplace=True),
        nn.Conv2d(out_c, out_c, 3, padding=1, bias=False),
        nn.BatchNorm2d(out_c),
        nn.ReLU(inplace=True),
    )

x = torch.randn(2, 3, 256, 256)
e1 = double_conv(3, 64)(x)
e2 = double_conv(64, 128)(nn.MaxPool2d(2)(e1))
print("e1:", tuple(e1.shape), "| e2:", tuple(e2.shape))`,
      researchTradeoffs: [
        'Encoder stages can be swapped with an ImageNet-pretrained ResNet or ConvNeXt backbone for dramatically faster convergence on small segmentation datasets.',
        'MaxPool discards exact sub-pixel coordinates; strided convolutions or anti-aliased BlurPool preserve shift consistency better.',
      ],
    },
    {
      id: 'unet-bottleneck',
      label: 'Bottleneck',
      operation: 'Deepest Semantic Context Block',
      outputShape: '(B, 512, 32, 32)',
      accent: 'amber',
      mentalModel:
        'At the bottom of the U, spatial dimensions are tiny (e.g., 32×32 or 16×16) while channel depth is widest (512 or 1024). Every single spatial cell at the bottleneck sees a huge portion of the input image, encoding global semantic context ("this region is a lung / road / cell nucleus").',
      shapeTrace: [
        'Pooled encoder output: (B, 256, 32, 32)',
        'Bottleneck DoubleConv(256 -> 512): (B, 512, 32, 32)',
      ],
      mathLatex: `$$
B_{\\text{neck}} = \\text{DoubleConv}\\big(\\text{Pool}(E_S)\\big) \\in \\mathbb{R}^{B \\times C_{\\text{max}} \\times H_{\\text{min}} \\times W_{\\text{min}}}
$$

- High channel capacity $C_{\\text{max}}$ compensates for compressed spatial dimensions $H_{\\text{min}} \\times W_{\\text{min}}$.`,
      pytorchCode: `import torch
import torch.nn as nn

bottleneck = nn.Sequential(
    nn.Conv2d(256, 512, 3, padding=1),
    nn.ReLU(inplace=True),
    nn.Conv2d(512, 512, 3, padding=1),
    nn.ReLU(inplace=True),
)
z = bottleneck(torch.randn(2, 256, 32, 32))
print("Bottleneck:", tuple(z.shape))`,
      researchTradeoffs: [
        'Adding Atrous Spatial Pyramid Pooling (ASPP, DeepLab) or multi-head self-attention (TransUNet) at the bottleneck captures global multi-scale context cheaply because H_min × W_min is small.',
        'Without skip connections, trying to reconstruct crisp pixel borders from the bottleneck alone fails due to the severe spatial information bottleneck.',
      ],
    },
    {
      id: 'unet-skip',
      label: 'Cross-Stage Skip (Concat)',
      operation: 'Channel Concat [Enc_s ; Upsampled_s]',
      outputShape: '(B, 2C_s, H_s, W_s)',
      accent: 'sage',
      mentalModel:
        'Upsampling solely from the bottleneck blurs fine object edges because pooling discarded exact spatial locations. U-Net solves this by piping high-resolution encoder maps horizontally across the U and concatenating them channel-wise with the upsampled decoder features—fusing "where the exact pixel edge is" (encoder) with "what object it belongs to" (decoder).',
      shapeTrace: [
        'Upsampled decoder feature: (B, 128, 128, 128)',
        'Matching encoder skip feature e2: (B, 128, 128, 128)',
        'torch.cat([up, e2], dim=1): (B, 256, 128, 128)',
      ],
      mathLatex: `$$
D_s^{\\text{cat}} = \\big[ \\text{Up}(D_{s+1}) \\,\\Vert\\, E_s \\big] \\in \\mathbb{R}^{B \\times (C_{\\text{up}} + C_s) \\times H_s \\times W_s}
$$

- $\\Vert$: channel concatenation along \`dim=1\` (preserving both raw edge features and upsampled semantic features separately).`,
      pytorchCode: `import torch

up = torch.randn(2, 128, 128, 128)
enc_skip = torch.randn(2, 128, 128, 128)
fused = torch.cat([up, enc_skip], dim=1)
print("Concat skip tensor:", tuple(fused.shape))`,
      researchTradeoffs: [
        'Concatenation (U-Net) keeps encoder and decoder channels distinct so the next conv learns how to blend them, at higher memory cost than ResNet/FPN addition.',
        'If input H or W is not divisible by 2^depth (e.g., 16), encoder and decoder tensors differ by 1 pixel; pad input or bilinearly interpolate up to match e_s.shape[-2:].',
      ],
    },
    {
      id: 'unet-decoder',
      label: 'Decoder Upsampling',
      operation: 'ConvTranspose2d / Bilinear + DoubleConv',
      outputShape: '(B, 64, 256, 256)',
      accent: 'secondary',
      mentalModel:
        'Each decoder stage doubles spatial resolution back toward the original image size and then runs a DoubleConv over the concatenated skip+semantic tensor to refine object boundaries. Repeating this upward climb restores sharp pixel-level contours.',
      shapeTrace: [
        'Bottleneck (B, 512, 32, 32) -> UpSample/ConvT -> (B, 256, 64, 64)',
        'Concat with e3 (B, 256, 64, 64) -> (B, 512, 64, 64) -> DoubleConv -> (B, 256, 64, 64)',
        'Continue up to full input resolution: (B, 64, 256, 256)',
      ],
      mathLatex: `$$
D_s = \\text{DoubleConv}_s\\Big( \\big[ \\text{Up}(D_{s+1}) \\,\\Vert\\, E_s \\big] \\Big) \\in \\mathbb{R}^{B \\times C_s \\times H_s \\times W_s}
$$`,
      pytorchCode: `import torch
import torch.nn as nn

up = nn.ConvTranspose2d(512, 256, kernel_size=2, stride=2)
refine = nn.Conv2d(512, 256, kernel_size=3, padding=1)
b_neck = torch.randn(2, 512, 32, 32)
enc3 = torch.randn(2, 256, 64, 64)
d3 = refine(torch.cat([up(b_neck), enc3], dim=1))
print("Decoder stage out:", tuple(d3.shape))`,
      researchTradeoffs: [
        'ConvTranspose2d with odd kernel/stride can create checkerboard artifacts; Bilinear Upsample + 3×3 Conv2d eliminates checkerboards cleanly.',
        'Decoder compute is heavy at full resolution (256×256 or 512×512), so keeping channels lean (64→32) at the top stage speeds up inference.',
      ],
    },
    {
      id: 'unet-head',
      label: '1×1 Segmentation Head',
      operation: 'Conv2d(64, num_classes, k=1)',
      outputShape: '(B, K, 256, 256)',
      accent: 'sage',
      mentalModel:
        'At full image resolution, every (h, w) pixel now holds a rich 64-D descriptor combining global object semantics and local edge sharpness. A 1×1 convolution acts as an independent linear classifier applied at every pixel simultaneously to emit K class logits per pixel.',
      shapeTrace: [
        'Top decoder feature map: (B, 64, 256, 256)',
        'Conv2d(64, K=4, kernel_size=1): (B, 4, 256, 256)',
        'Argmax(dim=1) for predicted mask: (B, 256, 256)',
      ],
      mathLatex: `$$
\\hat{Y} = \\text{Conv}_{1\\times 1}(D_1) \\in \\mathbb{R}^{B \\times K \\times H \\times W}, \\qquad \\mathcal{L} = \\mathcal{L}_{\\text{CE}}(\\hat{Y}, Y) + \\lambda \\, \\mathcal{L}_{\\text{Dice}}(\\hat{Y}, Y)
$$

- $K$: number of semantic classes (for binary masks, $K=1$ with \`BCEWithLogitsLoss\`).
- Combining Cross-Entropy with Dice Loss prevents tiny foreground masks (e.g., tumors) from being drowned out by background pixels.`,
      pytorchCode: `import torch
import torch.nn as nn

d1 = torch.randn(2, 64, 256, 256)
seg_head = nn.Conv2d(64, 4, kernel_size=1)
logits = seg_head(d1)
pred_mask = logits.argmax(dim=1)
print("Segmentation logits:", tuple(logits.shape), "| mask:", tuple(pred_mask.shape))`,
      researchTradeoffs: [
        'Always leave logits unnormalized (no Softmax/Sigmoid in forward) when training with CrossEntropyLoss or BCEWithLogitsLoss.',
        'For imbalanced medical masks, Dice + Focal/BCE loss vastly outperforms plain pixel-wise Cross-Entropy.',
      ],
    },
  ],
};
