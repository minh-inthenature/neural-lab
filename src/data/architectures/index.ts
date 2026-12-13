import type { ArchitectureBlock, ArchitectureBlueprint, ArchitectureId } from '../../types/architecture';
import { mlpBackpropBlueprint, resnetBlockBlueprint, unetBlueprint } from './coreDlCnn';
import { clipVlmBlueprint, fpnDetectorBlueprint, maeBlueprint } from './modernVision';
import { vitBlueprint } from './vit';

export const ARCHITECTURE_BLUEPRINTS: Record<ArchitectureId, ArchitectureBlueprint> = {
  vit: vitBlueprint,
  'mlp-backprop': mlpBackpropBlueprint,
  'resnet-block': resnetBlockBlueprint,
  unet: unetBlueprint,
  'fpn-detector': fpnDetectorBlueprint,
  mae: maeBlueprint,
  'clip-vlm': clipVlmBlueprint,
};

export const ALL_ARCHITECTURE_BLUEPRINTS: ArchitectureBlueprint[] = Object.values(
  ARCHITECTURE_BLUEPRINTS
);

export function getArchitectureById(id: string): ArchitectureBlueprint | undefined {
  return ARCHITECTURE_BLUEPRINTS[id as ArchitectureId];
}

export function getArchitectureBlock(
  archId: string,
  blockId: string
): { blueprint: ArchitectureBlueprint; block: ArchitectureBlock } | undefined {
  const blueprint = getArchitectureById(archId);
  if (!blueprint) return undefined;
  const block = blueprint.blocks.find((b) => b.id === blockId);
  if (!block) return undefined;
  return { blueprint, block };
}
