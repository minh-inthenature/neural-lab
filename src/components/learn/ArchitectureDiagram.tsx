import { useId } from 'react';
import { ChevronRight, MousePointerClick } from 'lucide-react';
import { getArchitectureById } from '../../data/architectures';
import type { ArchitectureBlock, BlockAccent } from '../../types/architecture';

interface ArchitectureDiagramProps {
  architectureId: string;
  onSelectBlock?: (archId: string, blockId: string) => void;
}

function getAccentStyles(accent: BlockAccent = 'neutral') {
  switch (accent) {
    case 'primary':
      return {
        border: 'border-[var(--accent-primary-border)] hover:border-[var(--accent-primary)]',
        badge: 'bg-[var(--accent-primary-soft)] text-[var(--accent-primary-ink)] border-[var(--accent-primary-border)]',
        dot: 'bg-[var(--accent-primary)]',
      };
    case 'secondary':
      return {
        border: 'border-[var(--accent-secondary-border)] hover:border-[var(--accent-secondary)]',
        badge: 'bg-[var(--accent-secondary-soft)] text-[var(--accent-secondary-ink)] border-[var(--accent-secondary-border)]',
        dot: 'bg-[var(--accent-secondary)]',
      };
    case 'sage':
      return {
        border: 'border-[var(--accent-sage-border)] hover:border-[var(--accent-sage)]',
        badge: 'bg-[var(--accent-sage-soft)] text-[var(--accent-sage-ink)] border-[var(--accent-sage-border)]',
        dot: 'bg-[var(--accent-sage)]',
      };
    case 'amber':
      return {
        border: 'border-[var(--accent-amber-border)] hover:border-[var(--accent-amber)]',
        badge: 'bg-[var(--accent-amber-soft)] text-[var(--accent-amber-ink)] border-[var(--accent-amber-border)]',
        dot: 'bg-[var(--accent-amber)]',
      };
    default:
      return {
        border: 'border-[var(--border-strong)] hover:border-[var(--accent-primary)]',
        badge: 'bg-[var(--bg-muted)] text-[var(--text-secondary)] border-[var(--border-subtle)]',
        dot: 'bg-[var(--text-secondary)]',
      };
  }
}

function BlockNode({
  block,
  onClick,
  compact = false,
}: {
  block: ArchitectureBlock;
  onClick: () => void;
  compact?: boolean;
}) {
  const styles = getAccentStyles(block.accent);

  return (
    <button
      type="button"
      onClick={onClick}
      className={`group relative w-full rounded-xl border bg-[var(--bg-card)] text-left transition-all duration-150 hover:-translate-y-0.5 hover:shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-primary)] active:scale-[0.99] ${styles.border} ${
        compact ? 'px-3 py-2.5' : 'px-3.5 py-3'
      }`}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5">
            <span className={`h-2 w-2 shrink-0 rounded-full ${styles.dot}`} />
            <span className="truncate text-xs font-semibold text-[var(--text-primary)]">
              {block.label}
            </span>
          </div>
          <div className="mt-1 text-[11px] leading-snug text-[var(--text-secondary)]">
            {block.operation}
          </div>
        </div>
        <ChevronRight className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--text-muted)] transition-transform group-hover:translate-x-0.5 group-hover:text-[var(--accent-primary)]" />
      </div>

      <div className="mt-2 flex items-center justify-between gap-2">
        <span
          className={`inline-block max-w-full truncate rounded-md border px-2 py-0.5 font-mono text-[10px] font-medium ${styles.badge}`}
        >
          {block.outputShape}
        </span>
      </div>
    </button>
  );
}

function DownArrow({ markerId, label }: { markerId: string; label?: string }) {
  return (
    <div className="flex flex-col items-center py-0.5">
      <svg width="24" height="22" viewBox="0 0 24 22" className="overflow-visible" aria-hidden="true">
        <defs>
          <marker id={markerId} markerWidth="7" markerHeight="7" refX="5" refY="3.5" orient="auto">
            <path d="M0,0.5 L6,3.5 L0,6.5 Z" fill="var(--text-muted)" />
          </marker>
        </defs>
        <line
          x1="12"
          y1="0"
          x2="12"
          y2="16"
          stroke="var(--border-strong)"
          strokeWidth="1.75"
          markerEnd={`url(#${markerId})`}
        />
      </svg>
      {label && (
        <span className="mt-0.5 font-mono text-[10px] text-[var(--text-muted)]">{label}</span>
      )}
    </div>
  );
}

export function ArchitectureDiagram({ architectureId, onSelectBlock }: ArchitectureDiagramProps) {
  const uid = useId().replace(/:/g, '');
  const blueprint = getArchitectureById(architectureId);

  if (!blueprint) return null;

  const byId = Object.fromEntries(blueprint.blocks.map((b) => [b.id, b])) as Record<
    string,
    ArchitectureBlock
  >;

  const handleSelect = (blockId: string) => {
    onSelectBlock?.(blueprint.id, blockId);
  };

  return (
    <figure className="my-5 overflow-hidden rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)] p-4 sm:p-5">
      {/* Diagram Header + Tap Prompt */}
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-divider)] pb-3">
        <div>
          <div className="text-[11px] font-semibold uppercase tracking-wider text-[var(--accent-primary-ink)]">
            {blueprint.shortTitle}
          </div>
          <p className="mt-0.5 text-xs text-[var(--text-secondary)]">{blueprint.subtitle}</p>
        </div>
        <span className="inline-flex items-center gap-1.5 rounded-full border border-[var(--accent-primary-border)] bg-[var(--accent-primary-soft)] px-2.5 py-1 text-[11px] font-medium text-[var(--accent-primary-ink)]">
          <MousePointerClick className="h-3 w-3" />
          Tap any block to inspect
        </span>
      </div>

      {/* 1. ViT Flagship Blueprint */}
      {blueprint.id === 'vit' && (
        <div className="mx-auto max-w-xl space-y-1">
          <BlockNode block={byId['vit-input']} onClick={() => handleSelect('vit-input')} />
          <DownArrow markerId={`arr-vit-1-${uid}`} />
          <BlockNode block={byId['vit-patch-embed']} onClick={() => handleSelect('vit-patch-embed')} />
          <DownArrow markerId={`arr-vit-2-${uid}`} />
          <BlockNode block={byId['vit-cls-pos']} onClick={() => handleSelect('vit-cls-pos')} />
          <DownArrow markerId={`arr-vit-3-${uid}`} />

          {/* Encoder Block Header */}
          <BlockNode
            block={byId['vit-encoder-block']}
            onClick={() => handleSelect('vit-encoder-block')}
          />

          {/* Expanded Transformer Encoder Block Internals with Residual Skip Curves */}
          <div className="mt-2 rounded-2xl border border-dashed border-[var(--accent-amber-border)] bg-[var(--bg-muted)]/60 p-3 sm:p-4">
            <div className="mb-2.5 flex items-center justify-between">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--accent-amber-ink)]">
                Inside Transformer Encoder Block (×L)
              </span>
              <span className="font-mono text-[10px] text-[var(--text-muted)]">
                Pre-Norm Residual Stream
              </span>
            </div>

            <div className="grid grid-cols-[1fr_28px] items-stretch gap-1.5">
              {/* Sub-block 1: LN1 -> MHSA -> Res1 */}
              <div className="space-y-1">
                <BlockNode compact block={byId['vit-ln1']} onClick={() => handleSelect('vit-ln1')} />
                <DownArrow markerId={`arr-vit-in1-${uid}`} />
                <BlockNode compact block={byId['vit-mhsa']} onClick={() => handleSelect('vit-mhsa')} />
                <DownArrow markerId={`arr-vit-in2-${uid}`} />
                <BlockNode compact block={byId['vit-res1']} onClick={() => handleSelect('vit-res1')} />
              </div>

              {/* Curved SVG Skip Connection 1 */}
              <div className="flex items-center">
                <svg viewBox="0 0 28 210" className="h-full w-7" aria-hidden="true">
                  <defs>
                    <marker
                      id={`skip-vit-1-${uid}`}
                      markerWidth="6"
                      markerHeight="6"
                      refX="4.5"
                      refY="3"
                      orient="auto"
                    >
                      <path d="M0,0 L6,3 L0,6 Z" fill="var(--accent-sage)" />
                    </marker>
                  </defs>
                  <path
                    d="M 2 14 C 24 14, 24 185, 4 185"
                    fill="none"
                    stroke="var(--accent-sage)"
                    strokeWidth="2"
                    strokeDasharray="4 3"
                    markerEnd={`url(#skip-vit-1-${uid})`}
                  />
                  <text
                    x="19"
                    y="102"
                    fill="var(--accent-sage-ink)"
                    fontSize="9"
                    fontWeight="600"
                    transform="rotate(90 19 102)"
                    textAnchor="middle"
                  >
                    + skip
                  </text>
                </svg>
              </div>
            </div>

            <DownArrow markerId={`arr-vit-mid-${uid}`} />

            <div className="grid grid-cols-[1fr_28px] items-stretch gap-1.5">
              {/* Sub-block 2: LN2 -> FFN -> Res2 */}
              <div className="space-y-1">
                <BlockNode compact block={byId['vit-ln2']} onClick={() => handleSelect('vit-ln2')} />
                <DownArrow markerId={`arr-vit-in3-${uid}`} />
                <BlockNode compact block={byId['vit-ffn']} onClick={() => handleSelect('vit-ffn')} />
                <DownArrow markerId={`arr-vit-in4-${uid}`} />
                <BlockNode compact block={byId['vit-res2']} onClick={() => handleSelect('vit-res2')} />
              </div>

              {/* Curved SVG Skip Connection 2 */}
              <div className="flex items-center">
                <svg viewBox="0 0 28 210" className="h-full w-7" aria-hidden="true">
                  <defs>
                    <marker
                      id={`skip-vit-2-${uid}`}
                      markerWidth="6"
                      markerHeight="6"
                      refX="4.5"
                      refY="3"
                      orient="auto"
                    >
                      <path d="M0,0 L6,3 L0,6 Z" fill="var(--accent-sage)" />
                    </marker>
                  </defs>
                  <path
                    d="M 2 14 C 24 14, 24 185, 4 185"
                    fill="none"
                    stroke="var(--accent-sage)"
                    strokeWidth="2"
                    strokeDasharray="4 3"
                    markerEnd={`url(#skip-vit-2-${uid})`}
                  />
                  <text
                    x="19"
                    y="102"
                    fill="var(--accent-sage-ink)"
                    fontSize="9"
                    fontWeight="600"
                    transform="rotate(90 19 102)"
                    textAnchor="middle"
                  >
                    + skip
                  </text>
                </svg>
              </div>
            </div>
          </div>

          <DownArrow markerId={`arr-vit-4-${uid}`} />
          <BlockNode block={byId['vit-mlp-head']} onClick={() => handleSelect('vit-mlp-head')} />
        </div>
      )}

      {/* 2. MLP & Backprop Flow */}
      {blueprint.id === 'mlp-backprop' && (
        <div className="mx-auto max-w-xl">
          <div className="grid grid-cols-[1fr_42px] items-stretch gap-2">
            <div className="space-y-1">
              <BlockNode block={byId['mlp-input']} onClick={() => handleSelect('mlp-input')} />
              <DownArrow markerId={`arr-mlp-1-${uid}`} />
              <BlockNode block={byId['mlp-linear']} onClick={() => handleSelect('mlp-linear')} />
              <DownArrow markerId={`arr-mlp-2-${uid}`} />
              <BlockNode
                block={byId['mlp-activation']}
                onClick={() => handleSelect('mlp-activation')}
              />
              <DownArrow markerId={`arr-mlp-3-${uid}`} />
              <BlockNode block={byId['mlp-loss']} onClick={() => handleSelect('mlp-loss')} />
            </div>

            {/* Reverse-mode backprop vertical arrow */}
            <div className="flex flex-col items-center justify-center">
              <svg viewBox="0 0 42 300" className="h-full w-10" aria-hidden="true">
                <defs>
                  <marker
                    id={`arr-mlp-rev-${uid}`}
                    markerWidth="7"
                    markerHeight="7"
                    refX="5"
                    refY="3.5"
                    orient="auto"
                  >
                    <path d="M0,0.5 L6,3.5 L0,6.5 Z" fill="var(--accent-primary)" />
                  </marker>
                </defs>
                <path
                  d="M 10 278 C 36 278, 36 24, 10 24"
                  fill="none"
                  stroke="var(--accent-primary)"
                  strokeWidth="2"
                  strokeDasharray="5 4"
                  markerEnd={`url(#arr-mlp-rev-${uid})`}
                />
                <text
                  x="27"
                  y="150"
                  fill="var(--accent-primary-ink)"
                  fontSize="10"
                  fontWeight="600"
                  transform="rotate(-90 27 150)"
                  textAnchor="middle"
                >
                  ← ∂L/∂θ VJP Sweep
                </text>
              </svg>
            </div>
          </div>

          <DownArrow markerId={`arr-mlp-4-${uid}`} />
          <BlockNode block={byId['mlp-backprop']} onClick={() => handleSelect('mlp-backprop')} />
        </div>
      )}

      {/* 3. ResNet Residual Block */}
      {blueprint.id === 'resnet-block' && (
        <div className="mx-auto max-w-xl space-y-2">
          <BlockNode block={byId['res-input']} onClick={() => handleSelect('res-input')} />

          {/* Split arrow SVG */}
          <svg viewBox="0 0 360 32" className="mx-auto h-8 w-full" aria-hidden="true">
            <defs>
              <marker id={`res-l-${uid}`} markerWidth="6" markerHeight="6" refX="4" refY="3" orient="auto">
                <path d="M0,0 L6,3 L0,6 Z" fill="var(--accent-primary)" />
              </marker>
              <marker id={`res-r-${uid}`} markerWidth="6" markerHeight="6" refX="4" refY="3" orient="auto">
                <path d="M0,0 L6,3 L0,6 Z" fill="var(--accent-secondary)" />
              </marker>
            </defs>
            <path d="M 180 2 L 90 28" fill="none" stroke="var(--accent-primary)" strokeWidth="1.75" markerEnd={`url(#res-l-${uid})`} />
            <path d="M 180 2 L 270 28" fill="none" stroke="var(--accent-secondary)" strokeWidth="1.75" strokeDasharray="4 3" markerEnd={`url(#res-r-${uid})`} />
          </svg>

          <div className="grid gap-3 sm:grid-cols-2">
            {/* Main Conv Branch */}
            <div className="space-y-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-muted)]/40 p-2.5">
              <div className="text-[10px] font-semibold uppercase tracking-wider text-[var(--accent-primary-ink)]">
                Main Residual Branch F(x)
              </div>
              <BlockNode compact block={byId['res-conv1']} onClick={() => handleSelect('res-conv1')} />
              <DownArrow markerId={`arr-res-1-${uid}`} />
              <BlockNode compact block={byId['res-conv2']} onClick={() => handleSelect('res-conv2')} />
            </div>

            {/* Shortcut Path */}
            <div className="flex flex-col justify-center space-y-1 rounded-xl border border-dashed border-[var(--accent-secondary-border)] bg-[var(--accent-secondary-soft)]/40 p-2.5">
              <div className="text-[10px] font-semibold uppercase tracking-wider text-[var(--accent-secondary-ink)]">
                Skip Highway S(x)
              </div>
              <BlockNode compact block={byId['res-shortcut']} onClick={() => handleSelect('res-shortcut')} />
              <div className="pt-1 text-center font-mono text-[10px] text-[var(--text-muted)]">
                Direct gradient path (I)
              </div>
            </div>
          </div>

          {/* Merge arrow SVG */}
          <svg viewBox="0 0 360 32" className="mx-auto h-8 w-full" aria-hidden="true">
            <defs>
              <marker id={`res-m-${uid}`} markerWidth="6" markerHeight="6" refX="4" refY="3" orient="auto">
                <path d="M0,0 L6,3 L0,6 Z" fill="var(--accent-sage)" />
              </marker>
            </defs>
            <path d="M 90 2 L 175 28" fill="none" stroke="var(--accent-sage)" strokeWidth="1.75" markerEnd={`url(#res-m-${uid})`} />
            <path d="M 270 2 L 185 28" fill="none" stroke="var(--accent-sage)" strokeWidth="1.75" strokeDasharray="4 3" markerEnd={`url(#res-m-${uid})`} />
          </svg>

          <BlockNode block={byId['res-add']} onClick={() => handleSelect('res-add')} />
          <DownArrow markerId={`arr-res-2-${uid}`} />
          <BlockNode block={byId['res-relu']} onClick={() => handleSelect('res-relu')} />
        </div>
      )}

      {/* 4. U-Net Encoder-Decoder */}
      {blueprint.id === 'unet' && (
        <div className="mx-auto max-w-xl space-y-2">
          <div className="grid items-center gap-2 sm:grid-cols-[1fr_auto_1fr]">
            <BlockNode block={byId['unet-encoder']} onClick={() => handleSelect('unet-encoder')} />
            <div className="flex flex-col items-center px-1">
              <span className="font-mono text-[10px] font-semibold text-[var(--accent-sage-ink)]">
                Skip →
              </span>
              <BlockNode compact block={byId['unet-skip']} onClick={() => handleSelect('unet-skip')} />
            </div>
            <BlockNode block={byId['unet-decoder']} onClick={() => handleSelect('unet-decoder')} />
          </div>

          {/* Down to bottleneck & up to decoder SVG */}
          <svg viewBox="0 0 360 34" className="mx-auto h-8 w-full" aria-hidden="true">
            <defs>
              <marker id={`unet-b-${uid}`} markerWidth="6" markerHeight="6" refX="4" refY="3" orient="auto">
                <path d="M0,0 L6,3 L0,6 Z" fill="var(--accent-amber)" />
              </marker>
              <marker id={`unet-u-${uid}`} markerWidth="6" markerHeight="6" refX="4" refY="3" orient="auto">
                <path d="M0,0 L6,3 L0,6 Z" fill="var(--accent-secondary)" />
              </marker>
            </defs>
            <path d="M 65 2 L 155 28" fill="none" stroke="var(--accent-amber)" strokeWidth="1.75" markerEnd={`url(#unet-b-${uid})`} />
            <path d="M 205 28 L 295 2" fill="none" stroke="var(--accent-secondary)" strokeWidth="1.75" markerEnd={`url(#unet-u-${uid})`} />
          </svg>

          <BlockNode block={byId['unet-bottleneck']} onClick={() => handleSelect('unet-bottleneck')} />
          <DownArrow markerId={`arr-unet-head-${uid}`} label="Decoder Full-Res Out →" />
          <BlockNode block={byId['unet-head']} onClick={() => handleSelect('unet-head')} />
        </div>
      )}

      {/* 5. Modern Object Detector (FPN + Head) */}
      {blueprint.id === 'fpn-detector' && (
        <div className="mx-auto max-w-xl space-y-1">
          <BlockNode block={byId['fpn-backbone']} onClick={() => handleSelect('fpn-backbone')} />
          <DownArrow markerId={`arr-fpn-1-${uid}`} label="C3, C4, C5 multi-scale" />
          <BlockNode block={byId['fpn-fusion']} onClick={() => handleSelect('fpn-fusion')} />
          <DownArrow markerId={`arr-fpn-2-${uid}`} label="Unified P3, P4, P5 (256-ch)" />
          <BlockNode block={byId['fpn-heads']} onClick={() => handleSelect('fpn-heads')} />
          <DownArrow markerId={`arr-fpn-3-${uid}`} label="8,400 dense predictions" />
          <BlockNode block={byId['fpn-nms']} onClick={() => handleSelect('fpn-nms')} />
        </div>
      )}

      {/* 6. Masked Autoencoder (MAE) */}
      {blueprint.id === 'mae' && (
        <div className="mx-auto max-w-xl space-y-1">
          <BlockNode block={byId['mae-mask']} onClick={() => handleSelect('mae-mask')} />
          <DownArrow markerId={`arr-mae-1-${uid}`} label="Visible 25% (49 tokens) only" />
          <BlockNode block={byId['mae-encoder']} onClick={() => handleSelect('mae-encoder')} />
          <DownArrow markerId={`arr-mae-2-${uid}`} label="+ 147 [MASK] tokens & unshuffle" />
          <BlockNode block={byId['mae-unshuffle']} onClick={() => handleSelect('mae-unshuffle')} />
          <DownArrow markerId={`arr-mae-3-${uid}`} />
          <BlockNode block={byId['mae-decoder']} onClick={() => handleSelect('mae-decoder')} />
          <DownArrow markerId={`arr-mae-4-${uid}`} label="Evaluate only on masked 75%" />
          <BlockNode block={byId['mae-loss']} onClick={() => handleSelect('mae-loss')} />
        </div>
      )}

      {/* 7. CLIP & VLM */}
      {blueprint.id === 'clip-vlm' && (
        <div className="mx-auto max-w-xl space-y-2">
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-muted)]/40 p-2.5">
              <div className="text-[10px] font-semibold uppercase tracking-wider text-[var(--accent-primary-ink)]">
                Visual Stream
              </div>
              <BlockNode compact block={byId['vlm-vision']} onClick={() => handleSelect('vlm-vision')} />
              <DownArrow markerId={`arr-vlm-1-${uid}`} />
              <BlockNode compact block={byId['vlm-projector']} onClick={() => handleSelect('vlm-projector')} />
            </div>

            <div className="flex flex-col justify-center space-y-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-muted)]/40 p-2.5">
              <div className="text-[10px] font-semibold uppercase tracking-wider text-[var(--accent-secondary-ink)]">
                Language / LLM Stream
              </div>
              <BlockNode compact block={byId['vlm-text']} onClick={() => handleSelect('vlm-text')} />
              <div className="pt-1 text-center font-mono text-[10px] text-[var(--text-muted)]">
                Concat [H_v ; H_text] or Contrastive Tower
              </div>
            </div>
          </div>

          <svg viewBox="0 0 360 28" className="mx-auto h-7 w-full" aria-hidden="true">
            <defs>
              <marker id={`vlm-m-${uid}`} markerWidth="6" markerHeight="6" refX="4" refY="3" orient="auto">
                <path d="M0,0 L6,3 L0,6 Z" fill="var(--accent-sage)" />
              </marker>
            </defs>
            <path d="M 90 2 L 175 24" fill="none" stroke="var(--accent-sage)" strokeWidth="1.75" markerEnd={`url(#vlm-m-${uid})`} />
            <path d="M 270 2 L 185 24" fill="none" stroke="var(--accent-sage)" strokeWidth="1.75" markerEnd={`url(#vlm-m-${uid})`} />
          </svg>

          <BlockNode block={byId['vlm-loss']} onClick={() => handleSelect('vlm-loss')} />
        </div>
      )}
    </figure>
  );
}
