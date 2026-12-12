import type { TopicCategory } from '../types/adaptive';

export interface KnowledgeNode {
  id: string;
  label: string;
  shortLabel: string;
  category: TopicCategory;
  tier: 0 | 1 | 2 | 3;
  x: number;
  y: number;
  description: string;
  lessonId?: string;
  challengeId?: string;
}

export interface KnowledgeEdge {
  from: string;
  to: string;
}

export const KNOWLEDGE_NODES: KnowledgeNode[] = [
  // Tier 0: Foundations
  {
    id: 'linear-algebra',
    label: 'Linear Algebra',
    shortLabel: 'LinAlg',
    category: 'Linear Algebra',
    tier: 0,
    x: 68,
    y: 44,
    description: 'Vectors, dot products, norms, and geometric projections.',
    lessonId: 'linear-algebra',
    challengeId: 'code-perceptron',
  },
  {
    id: 'matrix-ops',
    label: 'Matrix & Tensors',
    shortLabel: 'Matrices',
    category: 'Linear Algebra',
    tier: 0,
    x: 180,
    y: 44,
    description: 'Batched matrix multiplication, broadcasting, and tensor reshaping.',
    lessonId: 'matrix-operations',
    challengeId: 'debug-numpy-broadcast',
  },
  {
    id: 'calculus',
    label: 'Calculus & Chain Rule',
    shortLabel: 'Calculus',
    category: 'Calculus',
    tier: 0,
    x: 292,
    y: 44,
    description: 'Partial derivatives and composing slopes across graphs.',
    lessonId: 'calculus',
    challengeId: 'math-chain-rule',
  },

  // Tier 1: ML & Core Neural Networks
  {
    id: 'probability',
    label: 'Probability & Loss',
    shortLabel: 'Prob/Loss',
    category: 'Probability',
    tier: 1,
    x: 60,
    y: 138,
    description: 'Distributions, likelihood, and cross-entropy objectives.',
    lessonId: 'probability-statistics',
    challengeId: 'code-softmax',
  },
  {
    id: 'gradient-descent',
    label: 'Gradient Descent',
    shortLabel: 'GradDesc',
    category: 'Calculus',
    tier: 1,
    x: 145,
    y: 138,
    description: 'Iterative optimization using negative loss gradients.',
    lessonId: 'gradient-descent',
    challengeId: 'code-backprop-linear',
  },
  {
    id: 'neural-layers',
    label: 'NN Layers & MLP',
    shortLabel: 'MLP/ReLU',
    category: 'Neural Networks',
    tier: 1,
    x: 230,
    y: 138,
    description: 'Linear layers stacked with non-linear activations.',
    lessonId: 'mlp',
    challengeId: 'code-relu',
  },
  {
    id: 'backpropagation',
    label: 'Backpropagation',
    shortLabel: 'Backprop',
    category: 'Neural Networks',
    tier: 1,
    x: 306,
    y: 138,
    description: 'Reverse-mode automatic differentiation through layers.',
    lessonId: 'backpropagation',
    challengeId: 'code-backprop-linear',
  },

  // Tier 2: Vision & Transformers
  {
    id: 'convolution',
    label: 'Convolution',
    shortLabel: 'Conv2D',
    category: 'Computer Vision',
    tier: 2,
    x: 56,
    y: 236,
    description: 'Sliding spatial kernels, stride, padding, and receptive fields.',
    lessonId: 'convolution',
    challengeId: 'math-conv-output',
  },
  {
    id: 'cnn',
    label: 'CNN & Pooling',
    shortLabel: 'CNN',
    category: 'Computer Vision',
    tier: 2,
    x: 132,
    y: 236,
    description: 'Hierarchical visual feature extractors and pooling.',
    lessonId: 'cnn',
    challengeId: 'debug-pytorch-shape',
  },
  {
    id: 'resnet',
    label: 'ResNet',
    shortLabel: 'ResNet',
    category: 'Computer Vision',
    tier: 2,
    x: 204,
    y: 236,
    description: 'Identity skip connections enabling ultra-deep vision backbones.',
    lessonId: 'resnet',
    challengeId: 'research-resnet-skip',
  },
  {
    id: 'self-attention',
    label: 'Self-Attention',
    shortLabel: 'Attention',
    category: 'Transformers',
    tier: 2,
    x: 288,
    y: 236,
    description: 'Scaled Q/K/V token routing and multi-head projections.',
    lessonId: 'self-attention',
    challengeId: 'debug-tensor-reshape',
  },

  // Tier 3: Advanced & Edge
  {
    id: 'detection',
    label: 'Detection & IoU',
    shortLabel: 'Detection',
    category: 'Computer Vision',
    tier: 3,
    x: 56,
    y: 336,
    description: 'Bounding boxes, Intersection over Union, and dense prediction.',
    lessonId: 'object-detection',
    challengeId: 'code-iou',
  },
  {
    id: 'vit',
    label: 'Vision Transformer',
    shortLabel: 'ViT',
    category: 'Transformers',
    tier: 3,
    x: 138,
    y: 336,
    description: 'Patch embeddings and global attention for vision.',
    lessonId: 'vision-transformer',
    challengeId: 'concept-cnn-vit',
  },
  {
    id: 'multimodal',
    label: 'Multimodal AI',
    shortLabel: 'Multimodal',
    category: 'Multimodal Learning',
    tier: 3,
    x: 218,
    y: 336,
    description: 'Joint vision-language embeddings and contrastive alignment.',
    lessonId: 'multimodal-learning',
    challengeId: 'math-positional-encoding',
  },
  {
    id: 'quantization',
    label: 'Quantization & Edge',
    shortLabel: 'Quant/Edge',
    category: 'Edge AI',
    tier: 3,
    x: 302,
    y: 336,
    description: 'INT8/INT4 compression and pruning for mobile inference.',
    lessonId: 'quantization',
    challengeId: 'code-int8-quantize',
  },
];

export const KNOWLEDGE_EDGES: KnowledgeEdge[] = [
  { from: 'linear-algebra', to: 'matrix-ops' },
  { from: 'linear-algebra', to: 'probability' },
  { from: 'matrix-ops', to: 'neural-layers' },
  { from: 'calculus', to: 'gradient-descent' },
  { from: 'calculus', to: 'backpropagation' },
  { from: 'gradient-descent', to: 'backpropagation' },
  { from: 'neural-layers', to: 'backpropagation' },
  { from: 'matrix-ops', to: 'convolution' },
  { from: 'neural-layers', to: 'convolution' },
  { from: 'convolution', to: 'cnn' },
  { from: 'cnn', to: 'resnet' },
  { from: 'backpropagation', to: 'resnet' },
  { from: 'matrix-ops', to: 'self-attention' },
  { from: 'probability', to: 'self-attention' },
  { from: 'cnn', to: 'detection' },
  { from: 'resnet', to: 'vit' },
  { from: 'self-attention', to: 'vit' },
  { from: 'self-attention', to: 'multimodal' },
  { from: 'vit', to: 'multimodal' },
  { from: 'resnet', to: 'quantization' },
  { from: 'neural-layers', to: 'quantization' },
];
