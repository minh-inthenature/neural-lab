import type { TopicCategory } from '../types/adaptive';

export type GraphTrack = 'foundations' | 'computer-vision' | 'multimodal-edge';

export interface KnowledgeNode {
  id: string;
  label: string;
  shortLabel: string;
  category: TopicCategory;
  track: GraphTrack;
  tier: 0 | 1 | 2 | 3 | 4 | 5;
  x: number;
  y: number;
  estimatedMinutes: number;
  description: string;
  lessonId?: string;
  challengeId?: string;
  isCustom?: boolean;
  customModuleId?: string;
}

export interface KnowledgeEdge {
  from: string;
  to: string;
}

export const GRAPH_NODE_W = 128;
export const GRAPH_NODE_H = 54;
export const GRAPH_CANVAS_W = 720;

export const TIER_Y: Record<number, number> = {
  0: 68,
  1: 188,
  2: 308,
  3: 428,
  4: 548,
  5: 668,
};

export const TIER_LABELS: Array<{ tier: number; label: string; y: number }> = [
  { tier: 0, label: 'FOUNDATIONS', y: 24 },
  { tier: 1, label: 'ML & NEURAL NETWORKS', y: 144 },
  { tier: 2, label: 'CV FOUNDATIONS & ATTENTION', y: 264 },
  { tier: 3, label: 'DENSE VISION & EDGE AI', y: 384 },
  { tier: 4, label: 'MODERN VISION & MULTIMODAL', y: 504 },
];

export const KNOWLEDGE_NODES: KnowledgeNode[] = [
  // Tier 0: Foundations
  {
    id: 'linear-algebra',
    label: 'Linear Algebra',
    shortLabel: 'Linear Algebra',
    category: 'Linear Algebra',
    track: 'foundations',
    tier: 0,
    x: 110,
    y: 68,
    estimatedMinutes: 8,
    description: 'Vectors, dot products, norms, and geometric projections.',
    lessonId: 'linear-algebra',
    challengeId: 'code-perceptron',
  },
  {
    id: 'matrix-ops',
    label: 'Matrix & Tensors',
    shortLabel: 'Matrix Ops',
    category: 'Linear Algebra',
    track: 'foundations',
    tier: 0,
    x: 276,
    y: 68,
    estimatedMinutes: 7,
    description: 'Batched matrix multiplication, broadcasting, and tensor reshaping.',
    lessonId: 'matrix-operations',
    challengeId: 'debug-numpy-broadcast',
  },
  {
    id: 'calculus',
    label: 'Calculus & Chain Rule',
    shortLabel: 'Calculus',
    category: 'Calculus',
    track: 'foundations',
    tier: 0,
    x: 444,
    y: 68,
    estimatedMinutes: 8,
    description: 'Partial derivatives and composing slopes across graphs.',
    lessonId: 'calculus',
    challengeId: 'math-chain-rule',
  },
  {
    id: 'probability',
    label: 'Probability & Loss',
    shortLabel: 'Probability',
    category: 'Probability',
    track: 'foundations',
    tier: 0,
    x: 610,
    y: 68,
    estimatedMinutes: 9,
    description: 'Distributions, likelihood, and cross-entropy objectives.',
    lessonId: 'probability-statistics',
    challengeId: 'code-softmax',
  },

  // Tier 1: ML & Core Neural Networks
  {
    id: 'gradient-descent',
    label: 'Gradient Descent',
    shortLabel: 'Grad Descent',
    category: 'Calculus',
    track: 'foundations',
    tier: 1,
    x: 166,
    y: 188,
    estimatedMinutes: 8,
    description: 'Iterative optimization using negative loss gradients.',
    lessonId: 'gradient-descent',
    challengeId: 'code-backprop-linear',
  },
  {
    id: 'neural-layers',
    label: 'NN Layers & MLP',
    shortLabel: 'MLP & ReLU',
    category: 'Neural Networks',
    track: 'foundations',
    tier: 1,
    x: 360,
    y: 188,
    estimatedMinutes: 8,
    description: 'Linear layers stacked with non-linear activations.',
    lessonId: 'mlp',
    challengeId: 'code-relu',
  },
  {
    id: 'backpropagation',
    label: 'Backpropagation',
    shortLabel: 'Backprop',
    category: 'Neural Networks',
    track: 'foundations',
    tier: 1,
    x: 554,
    y: 188,
    estimatedMinutes: 10,
    description: 'Reverse-mode automatic differentiation through layers.',
    lessonId: 'backpropagation',
    challengeId: 'code-backprop-linear',
  },

  // Tier 2: CV Module A & Self-Attention
  {
    id: 'image-tensors',
    label: 'Image Tensors & Spatial Ops',
    shortLabel: 'Image Tensors',
    category: 'Computer Vision',
    track: 'computer-vision',
    tier: 2,
    x: 110,
    y: 308,
    estimatedMinutes: 9,
    description: '(B, C, H, W) layout, normalization, and receptive field growth.',
    lessonId: 'image-representation',
    challengeId: 'debug-pytorch-shape',
  },
  {
    id: 'convolution',
    label: '2D Convolutions & Pooling',
    shortLabel: 'Conv2D & Pool',
    category: 'Computer Vision',
    track: 'computer-vision',
    tier: 2,
    x: 276,
    y: 308,
    estimatedMinutes: 10,
    description: 'Sliding spatial kernels, stride, padding, dilation, and GAP.',
    lessonId: 'convolution',
    challengeId: 'math-conv-output',
  },
  {
    id: 'resnet',
    label: 'Classic & Residual CNNs',
    shortLabel: 'ResNet & CNN',
    category: 'Computer Vision',
    track: 'computer-vision',
    tier: 2,
    x: 444,
    y: 308,
    estimatedMinutes: 11,
    description: 'Skip connections, BatchNorm/LayerNorm, and depthwise separable convs.',
    lessonId: 'resnet',
    challengeId: 'research-resnet-skip',
  },
  {
    id: 'self-attention',
    label: 'Self-Attention',
    shortLabel: 'Self-Attention',
    category: 'Transformers',
    track: 'foundations',
    tier: 2,
    x: 610,
    y: 308,
    estimatedMinutes: 10,
    description: 'Scaled Q/K/V token routing and multi-head projections.',
    lessonId: 'self-attention',
    challengeId: 'debug-tensor-reshape',
  },

  // Tier 3: CV Module B (Dense Prediction) & Edge Quantization
  {
    id: 'detection',
    label: 'Object Detection Foundations',
    shortLabel: 'Detection',
    category: 'Computer Vision',
    track: 'computer-vision',
    tier: 3,
    x: 110,
    y: 428,
    estimatedMinutes: 11,
    description: 'Bounding boxes, IoU/GIoU, NMS, mAP, and anchor-free heads.',
    lessonId: 'object-detection',
    challengeId: 'code-iou',
  },
  {
    id: 'modern-detectors',
    label: 'Modern Detectors (FPN to YOLO)',
    shortLabel: 'FPN & YOLO',
    category: 'Computer Vision',
    track: 'computer-vision',
    tier: 3,
    x: 276,
    y: 428,
    estimatedMinutes: 11,
    description: 'Two-stage vs one-stage pipelines, FPN necks, and Focal Loss.',
    lessonId: 'modern-detectors',
    challengeId: 'code-iou',
  },
  {
    id: 'segmentation',
    label: 'Image Segmentation',
    shortLabel: 'Segmentation',
    category: 'Computer Vision',
    track: 'computer-vision',
    tier: 3,
    x: 444,
    y: 428,
    estimatedMinutes: 11,
    description: 'Semantic, instance & panoptic masks with U-Net, Mask R-CNN, and SAM.',
    lessonId: 'image-segmentation',
    challengeId: 'concept-pooling',
  },
  {
    id: 'quantization',
    label: 'Quantization & Edge',
    shortLabel: 'Quant & Edge',
    category: 'Edge AI',
    track: 'multimodal-edge',
    tier: 3,
    x: 610,
    y: 428,
    estimatedMinutes: 9,
    description: 'INT8/INT4 compression and pruning for mobile inference.',
    lessonId: 'quantization',
    challengeId: 'code-int8-quantize',
  },

  // Tier 4: CV Module C (Modern Vision & Multimodal)
  {
    id: 'vit',
    label: 'Vision Transformers (ViT)',
    shortLabel: 'Vision ViT',
    category: 'Computer Vision',
    track: 'computer-vision',
    tier: 4,
    x: 166,
    y: 548,
    estimatedMinutes: 11,
    description: 'Patch embeddings via Conv2d, [CLS] token, and global MHSA.',
    lessonId: 'vision-transformer',
    challengeId: 'concept-cnn-vit',
  },
  {
    id: 'ssl',
    label: 'Self-Supervised Vision (MAE & SSL)',
    shortLabel: 'MAE & SSL',
    category: 'Multimodal Learning',
    track: 'multimodal-edge',
    tier: 4,
    x: 360,
    y: 548,
    estimatedMinutes: 11,
    description: 'Masked Autoencoders (75% masking), SimCLR InfoNCE, and DINO.',
    lessonId: 'self-supervised-learning',
    challengeId: 'concept-cnn-vit',
  },
  {
    id: 'multimodal',
    label: 'Vision-Language & OCR (CLIP/VLM)',
    shortLabel: 'CLIP & OCR',
    category: 'Multimodal Learning',
    track: 'multimodal-edge',
    tier: 4,
    x: 554,
    y: 548,
    estimatedMinutes: 12,
    description: 'CLIP image-text alignment, VLM projectors, CRNN, and CTC loss.',
    lessonId: 'multimodal-learning',
    challengeId: 'math-positional-encoding',
  },
];

export const KNOWLEDGE_EDGES: KnowledgeEdge[] = [
  { from: 'linear-algebra', to: 'matrix-ops' },
  { from: 'linear-algebra', to: 'probability' },
  { from: 'matrix-ops', to: 'neural-layers' },
  { from: 'matrix-ops', to: 'image-tensors' },
  { from: 'matrix-ops', to: 'self-attention' },
  { from: 'probability', to: 'self-attention' },
  { from: 'calculus', to: 'gradient-descent' },
  { from: 'calculus', to: 'backpropagation' },
  { from: 'gradient-descent', to: 'backpropagation' },
  { from: 'neural-layers', to: 'backpropagation' },
  { from: 'neural-layers', to: 'quantization' },
  { from: 'image-tensors', to: 'convolution' },
  { from: 'convolution', to: 'resnet' },
  { from: 'backpropagation', to: 'resnet' },
  { from: 'resnet', to: 'detection' },
  { from: 'resnet', to: 'segmentation' },
  { from: 'resnet', to: 'vit' },
  { from: 'resnet', to: 'quantization' },
  { from: 'detection', to: 'modern-detectors' },
  { from: 'detection', to: 'segmentation' },
  { from: 'self-attention', to: 'vit' },
  { from: 'vit', to: 'ssl' },
  { from: 'vit', to: 'multimodal' },
  { from: 'ssl', to: 'multimodal' },
];
