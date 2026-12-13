import { ArrowLeft, ArrowRight, Bot, Layers, Sparkles } from 'lucide-react';
import { useTutor } from '../../hooks/useTutor';
import type { ArchitectureBlock, ArchitectureBlueprint } from '../../types/architecture';
import { Badge } from '../common/Badge';
import { MarkdownRenderer } from '../common/MarkdownRenderer';

interface ComponentExplainViewProps {
  blueprint: ArchitectureBlueprint;
  activeBlockId: string;
  onSelectBlock: (blockId: string) => void;
  onBack: () => void;
}

export function ComponentExplainView({
  blueprint,
  activeBlockId,
  onSelectBlock,
  onBack,
}: ComponentExplainViewProps) {
  const { openTutor } = useTutor();
  const activeIdx = blueprint.blocks.findIndex((b) => b.id === activeBlockId);
  const block: ArchitectureBlock = blueprint.blocks[activeIdx] ?? blueprint.blocks[0];
  const prevBlock = activeIdx > 0 ? blueprint.blocks[activeIdx - 1] : null;
  const nextBlock =
    activeIdx >= 0 && activeIdx < blueprint.blocks.length - 1
      ? blueprint.blocks[activeIdx + 1]
      : null;

  return (
    <div className="space-y-5">
      {/* Persistent Back + Ask AI Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex min-h-[38px] items-center gap-1.5 rounded-full border border-[var(--border-strong)] bg-[var(--bg-card)] px-3.5 text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--bg-subtle)]"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to {blueprint.modelName} Diagram
        </button>

        <button
          type="button"
          onClick={() =>
            openTutor({
              source: 'lesson',
              lessonId: blueprint.lessonId,
              title: `${blueprint.modelName} — ${block.label}`,
              summary: `${block.operation} (${block.outputShape}). ${block.mentalModel}`,
            })
          }
          className="inline-flex min-h-[38px] items-center gap-1.5 rounded-full border border-[var(--accent-primary-border)] bg-[var(--accent-primary-soft)] px-3.5 text-xs font-medium text-[var(--accent-primary-ink)] hover:opacity-90"
        >
          <Bot className="h-3.5 w-3.5" />
          Ask AI About This Block
        </button>
      </div>

      {/* Sibling Block Switcher Pills */}
      <div className="nl-card p-3.5">
        <div className="mb-2 flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
          <Layers className="h-3 w-3" />
          Component Explain Switcher ({blueprint.blocks.length} blocks)
        </div>
        <div className="flex gap-1.5 overflow-x-auto pb-1">
          {blueprint.blocks.map((sibling) => {
            const isActive = sibling.id === block.id;
            return (
              <button
                key={sibling.id}
                type="button"
                onClick={() => onSelectBlock(sibling.id)}
                className={`shrink-0 rounded-full border px-3 py-1.5 text-[11px] font-medium transition ${
                  isActive
                    ? 'border-[var(--accent-primary)] bg-[var(--btn-primary-bg)] text-[var(--btn-primary-text)]'
                    : 'border-[var(--border-subtle)] bg-[var(--bg-subtle)] text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]'
                }`}
              >
                {sibling.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Component Header Card */}
      <header className="nl-card p-5">
        <div className="flex flex-wrap items-center gap-2">
          <Badge variant="accent">Component Explain</Badge>
          {block.group && <Badge variant="default">{block.group}</Badge>}
          <span className="rounded-md border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-2 py-0.5 font-mono text-[11px] text-[var(--accent-primary-ink)]">
            Output: {block.outputShape}
          </span>
        </div>
        <h1 className="mt-3 font-serif text-2xl font-semibold leading-[1.22] tracking-[-0.02em] text-[var(--text-primary)]">
          {block.label}
        </h1>
        <p className="mt-1 font-mono text-xs text-[var(--text-secondary)]">{block.operation}</p>
      </header>

      {/* Layer 1: Mental Model & Failure Mode */}
      <section className="nl-card p-5">
        <div className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-wider text-[var(--accent-primary-ink)]">
          <Sparkles className="h-3.5 w-3.5" />
          1. Mental Model & Failure Mode
        </div>
        <p className="mt-2.5 text-sm leading-relaxed text-[var(--text-prose)]">
          {block.mentalModel}
        </p>
      </section>

      {/* Layer 2: Step-by-Step Tensor Shape Trace */}
      <section className="nl-card p-5">
        <div className="text-[11px] font-semibold uppercase tracking-wider text-[var(--accent-secondary-ink)]">
          2. Step-by-Step Tensor Shape Trace
        </div>
        <ol className="mt-3 space-y-2">
          {block.shapeTrace.map((step, idx) => (
            <li
              key={step}
              className="flex items-start gap-2.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-3 py-2 text-xs text-[var(--text-primary)]"
            >
              <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[var(--accent-secondary-soft)] font-mono text-[10px] font-semibold text-[var(--accent-secondary-ink)]">
                {idx + 1}
              </span>
              <span className="font-mono leading-relaxed">{step}</span>
            </li>
          ))}
        </ol>
      </section>

      {/* Layer 3: Annotated Mathematics */}
      <section className="nl-card p-5">
        <div className="text-[11px] font-semibold uppercase tracking-wider text-[var(--accent-amber-ink)]">
          3. Annotated Mathematics
        </div>
        <div className="mt-2">
          <MarkdownRenderer content={block.mathLatex} />
        </div>
      </section>

      {/* Layer 4: Minimal PyTorch & Research Tradeoffs */}
      <section className="nl-card p-5">
        <div className="text-[11px] font-semibold uppercase tracking-wider text-[var(--accent-sage-ink)]">
          4. Minimal PyTorch & Research Tradeoffs
        </div>
        <MarkdownRenderer content={`\`\`\`python\n${block.pytorchCode}\n\`\`\``} />

        <div className="mt-4 rounded-xl border border-[var(--accent-sage-border)] bg-[var(--accent-sage-soft)] p-4">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-[var(--accent-sage-ink)]">
            Research & Ablation Takeaways
          </div>
          <ul className="mt-2 space-y-2 text-xs leading-relaxed text-[var(--text-prose)]">
            {block.researchTradeoffs.map((note) => (
              <li key={note} className="flex items-start gap-2">
                <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[var(--accent-sage)]" />
                <span>{note}</span>
              </li>
            ))}
          </ul>
        </div>
      </section>

      {/* Previous / Next Sibling Block Footer */}
      <div className="flex items-center justify-between gap-3 pt-1">
        {prevBlock ? (
          <button
            type="button"
            onClick={() => onSelectBlock(prevBlock.id)}
            className="inline-flex min-h-[42px] items-center gap-1.5 rounded-full border border-[var(--border-strong)] bg-[var(--bg-card)] px-4 text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--bg-subtle)]"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            {prevBlock.label}
          </button>
        ) : (
          <span />
        )}
        {nextBlock && (
          <button
            type="button"
            onClick={() => onSelectBlock(nextBlock.id)}
            className="inline-flex min-h-[42px] items-center gap-1.5 rounded-full bg-[var(--btn-primary-bg)] px-4 text-xs font-medium text-[var(--btn-primary-text)] hover:bg-[var(--btn-primary-hover)]"
          >
            {nextBlock.label}
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        )}
      </div>
    </div>
  );
}
