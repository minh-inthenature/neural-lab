import { useState } from 'react';

const TOKENS = ['Neural', 'nets', 'attend', 'globally'];

const BASE_SCORES = [
  [2.4, 1.1, 0.4, 0.2],
  [1.2, 2.2, 0.7, 0.3],
  [0.5, 0.9, 2.5, 1.9],
  [0.2, 0.4, 1.8, 2.6],
];

function softmaxRow(row: number[]): number[] {
  const maxVal = Math.max(...row);
  const exps = row.map((v) => Math.exp(v - maxVal));
  const sum = exps.reduce((a, b) => a + b, 0);
  return exps.map((e) => e / sum);
}

export function TransformerViz() {
  const [dk, setDk] = useState(64);
  const [useScaling, setUseScaling] = useState(true);
  const [patchSize, setPatchSize] = useState<32 | 16 | 8>(16);

  const scaleMultiplier = Math.sqrt(dk / 8);
  const denom = useScaling ? Math.sqrt(dk) : 1;

  const weights = BASE_SCORES.map((row) =>
    softmaxRow(row.map((v) => (v * scaleMultiplier) / denom))
  );

  const patchesPerSide = 224 / patchSize;
  const numPatches = patchesPerSide * patchesPerSide;
  const totalTokens = numPatches + 1;
  const attnMatrixCells = totalTokens * totalTokens;

  return (
    <div className="space-y-5">
      <section className="nl-card p-4 space-y-3.5">
        <div className="flex items-center justify-between gap-2">
          <h3 className="font-sans text-[15px] font-semibold text-[var(--text-primary)]">
            Self-Attention &amp; √d_k Scaling
          </h3>
          <button
            type="button"
            onClick={() => setUseScaling((v) => !v)}
            className={`min-h-[32px] rounded-full border px-3 text-[11px] font-medium ${
              useScaling
                ? 'border-[var(--accent-sage-border)] bg-[var(--accent-sage-soft)] text-[var(--accent-sage-ink)]'
                : 'border-[var(--accent-amber-border)] bg-[var(--accent-amber-soft)] text-[var(--accent-amber-ink)]'
            }`}
          >
            {useScaling ? 'Scaled (÷ √d_k)' : 'Unscaled'}
          </button>
        </div>

        <label className="flex items-center justify-between gap-3 text-xs">
          <span className="text-[var(--text-secondary)]">Head dim d_k: {dk}</span>
          <input
            type="range"
            min="4"
            max="256"
            step="4"
            value={dk}
            onChange={(e) => setDk(Number(e.target.value))}
            className="w-44 accent-[var(--text-primary)]"
          />
        </label>

        <div className="overflow-x-auto rounded-xl border border-[var(--border-divider)] bg-[var(--bg-subtle)] p-3">
          <div className="grid grid-cols-5 gap-1.5 text-center text-[11px]">
            <div />
            {TOKENS.map((t) => (
              <div key={`col-${t}`} className="font-medium text-[var(--text-secondary)]">
                {t}
              </div>
            ))}
            {TOKENS.map((rowToken, r) => (
              <div key={`row-${rowToken}`} className="contents">
                <div className="flex items-center justify-end pr-1 font-medium text-[var(--text-secondary)]">
                  {rowToken}
                </div>
                {weights[r].map((w, c) => (
                  <div
                    key={`cell-${r}-${c}`}
                    style={{
                      backgroundColor: `rgba(200, 109, 81, ${0.06 + w * 0.48})`,
                    }}
                    className="flex h-9 items-center justify-center rounded-md border border-[var(--border-subtle)] font-mono text-[11px] font-medium text-[var(--text-primary)]"
                  >
                    {w.toFixed(2)}
                  </div>
                ))}
              </div>
            ))}
          </div>
        </div>

        <p className="text-[11px] leading-relaxed text-[var(--text-secondary)]">
          {useScaling
            ? 'Dividing by √d_k keeps attention distributions smooth and preserves healthy softmax gradients even at large d_k.'
            : 'Without √d_k scaling, large d_k pushes softmax toward near-1.0 one-hot spikes where gradients vanish!'}
        </p>
      </section>

      <section className="nl-card p-4 space-y-3.5">
        <div className="flex items-center justify-between gap-2">
          <h3 className="font-sans text-[15px] font-semibold text-[var(--text-primary)]">
            Vision Transformer Patch Size (224×224)
          </h3>
          <span className="font-mono text-[11px] text-[var(--accent-primary-ink)]">
            {totalTokens} tokens
          </span>
        </div>

        <div className="flex gap-2">
          {([32, 16, 8] as const).map((ps) => (
            <button
              key={ps}
              type="button"
              onClick={() => setPatchSize(ps)}
              className={`min-h-[34px] flex-1 rounded-full border text-xs font-medium ${
                patchSize === ps
                  ? 'border-[var(--text-primary)] bg-[var(--btn-primary-bg)] text-[var(--btn-primary-text)]'
                  : 'border-[var(--border-subtle)] bg-[var(--bg-subtle)] text-[var(--text-secondary)]'
              }`}
            >
              {ps}×{ps} patches
            </button>
          ))}
        </div>

        <div className="grid grid-cols-3 gap-2 rounded-xl border border-[var(--border-divider)] bg-[var(--bg-subtle)] p-3 text-center">
          <div>
            <div className="text-[10px] text-[var(--text-secondary)]">Grid</div>
            <div className="mt-0.5 font-mono text-sm font-semibold text-[var(--text-primary)]">
              {patchesPerSide}×{patchesPerSide}
            </div>
          </div>
          <div>
            <div className="text-[10px] text-[var(--text-secondary)]">Sequence N</div>
            <div className="mt-0.5 font-mono text-sm font-semibold text-[var(--accent-primary-ink)]">
              {totalTokens}
            </div>
          </div>
          <div>
            <div className="text-[10px] text-[var(--text-secondary)]">O(N²) Matrix</div>
            <div className="mt-0.5 font-mono text-sm font-semibold text-[var(--accent-secondary-ink)]">
              {(attnMatrixCells / 1000).toFixed(1)}k
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
