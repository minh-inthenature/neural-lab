import type { ChallengeCollection } from '../types/adaptive';

export const CHALLENGE_COLLECTIONS: ChallengeCollection[] = [
  {
    id: 'backprop-week',
    title: 'Backpropagation Week',
    subtitle: 'Chain rule derivatives, linear MSE gradients, activation roles, and skip-connection flow.',
    estimatedMinutes: 20,
    accentTag: 'Gradients',
    challengeIds: [
      'math-chain-rule',
      'code-backprop-linear',
      'concept-activations',
      'research-resnet-skip',
    ],
  },
  {
    id: 'cnn-fundamentals',
    title: 'CNN Fundamentals',
    subtitle: 'Spatial output dimensions, pooling tradeoffs, PyTorch Conv2d shapes, and ResNet residuals.',
    estimatedMinutes: 17,
    accentTag: 'Vision',
    challengeIds: [
      'math-conv-output',
      'concept-pooling',
      'debug-pytorch-shape',
      'research-resnet-skip',
    ],
  },
  {
    id: 'transformer-fundamentals',
    title: 'Transformer Fundamentals',
    subtitle: 'Scaled softmax stability, attention score shapes, head splitting, and ViT vs CNN priors.',
    estimatedMinutes: 22,
    accentTag: 'Attention',
    challengeIds: [
      'code-softmax',
      'math-matmul-shapes',
      'debug-tensor-reshape',
      'math-positional-encoding',
      'concept-cnn-vit',
    ],
  },
  {
    id: 'pytorch-tensor-ops',
    title: 'PyTorch Tensor Operations',
    subtitle: 'Broadcasting, axis alignment, multi-head transposes, and debugging layer shape mismatches.',
    estimatedMinutes: 22,
    accentTag: 'Tensors',
    challengeIds: [
      'debug-numpy-broadcast',
      'math-matmul-shapes',
      'debug-tensor-reshape',
      'debug-pytorch-shape',
    ],
  },
  {
    id: 'cv-mathematics',
    title: 'Computer Vision Mathematics',
    subtitle: 'Bounding box IoU geometry, Conv2D output sizing, and symmetric INT8 edge quantization.',
    estimatedMinutes: 19,
    accentTag: 'CV Math',
    challengeIds: [
      'code-iou',
      'math-conv-output',
      'code-int8-quantize',
    ],
  },
];
