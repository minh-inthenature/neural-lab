export type ArchitectureId =
  | 'vit'
  | 'mlp-backprop'
  | 'resnet-block'
  | 'unet'
  | 'fpn-detector'
  | 'mae'
  | 'clip-vlm';

export type BlockAccent = 'primary' | 'secondary' | 'sage' | 'amber' | 'neutral';

export interface ArchitectureBlock {
  id: string;
  label: string;
  operation: string;
  outputShape: string;
  group?: string;
  accent?: BlockAccent;
  /** Layer 1: 2-3 sentence analogy + exact bottleneck/failure mode that motivated it. */
  mentalModel: string;
  /** Layer 2: Explicit step-by-step tensor shape transitions with concrete dimensions. */
  shapeTrace: string[];
  /** Layer 3: Clean Markdown + KaTeX math mapping every symbol to physical role & tensor shape. */
  mathLatex: string;
  /** Layer 4a: Minimal, self-contained runnable PyTorch snippet. */
  pytorchCode: string;
  /** Layer 4b: 2-3 practical/research takeaways (scaling, gradients, inductive bias, ablations). */
  researchTradeoffs: string[];
}

export interface ArchitectureBlueprint {
  id: ArchitectureId;
  modelName: string;
  shortTitle: string;
  subtitle: string;
  lessonId: string;
  blocks: ArchitectureBlock[];
}
