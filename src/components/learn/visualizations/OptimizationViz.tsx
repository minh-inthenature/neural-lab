import { useState } from 'react';

type PrecisionMode = 'FP32' | 'FP16' | 'INT8' | 'INT4';

const BITS_PER_PARAM: Record<PrecisionMode, number> = {
  FP32: 32,
  FP16: 16,
  INT8: 8,
  INT4: 4,
};

const SAMPLE_WEIGHTS = [-0.82, -0.31, 0.04, 0.45, 0.91, 1.18];

export function OptimizationViz() {
  const [paramsMillions, setParamsMillions] = useState(110);
  const [precision, setPrecision] = useState<PrecisionMode>('INT8');
  const [sparsityPct, setSparsityPct] = useState(30);
  const [distillFactor, setDistillFactor] = useState<1 | 2 | 4>(1);

  const effectiveParams = paramsMillions / distillFactor;
  const rawFp32Mb = paramsMillions * 4;
  const quantizedMb =
    ((effectiveParams * BITS_PER_PARAM[precision]) / 8) *
    (1 - (sparsityPct / 100) * 0.65);
  const compressionRatio = rawFp32Mb / Math.max(0.5, quantizedMb);
  const relativeSpeedup =
    (32 / BITS_PER_PARAM[precision]) *
    (1 + (sparsityPct / 100) * 0.5) *
    (distillFactor === 1 ? 1 : distillFactor * 0.85);

  const levels =
    precision === 'INT4' ? 7 : precision === 'INT8' ? 127 : 32767;
  const maxAbs = Math.max(...SAMPLE_WEIGHTS.map((w) => Math.abs(w)));
  const scale = maxAbs / levels;
  const mse =
    precision === 'FP32'
      ? 0
      : SAMPLE_WEIGHTS.reduce((acc, w) => {
          const q = Math.round(w / scale) * scale;
          return acc + (w - q) ** 2;
        }, 0) / SAMPLE_WEIGHTS.length;

  return (
    <div className="space-y-4">
      <section className="nl-card p-4 space-y-3.5">
        <div className="flex items-center justify-between gap-2">
          <h3 className="font-sans text-[15px] font-semibold text-[var(--text-primary)]">
            Quantization, Pruning &amp; Distillation
          </h3>
          <span className="font-mono text-[11px] font-medium text-[var(--accent-sage-ink)]">
            {compressionRatio.toFixed(1)}× smaller
          </span>
        </div>

        <div className="grid grid-cols-4 gap-1.5">
          {(['FP32', 'FP16', 'INT8', 'INT4'] as PrecisionMode[]).map((mode) => (
            <button
              key={mode}
              type="button"
              onClick={() => setPrecision(mode)}
              className={`min-h-[36px] rounded-full border text-xs font-semibold ${
                precision === mode
                  ? 'border-[var(--text-primary)] bg-[var(--btn-primary-bg)] text-[var(--btn-primary-text)]'
                  : 'border-[var(--border-subtle)] bg-[var(--bg-subtle)] text-[var(--text-secondary)]'
              }`}
            >
              {mode}
            </button>
          ))}
        </div>

        <div className="space-y-2.5 text-xs">
          <label className="flex items-center justify-between gap-3">
            <span className="text-[var(--text-secondary)]">Base model: {paramsMillions}M params</span>
            <input
              type="range"
              min="10"
              max="500"
              step="10"
              value={paramsMillions}
              onChange={(e) => setParamsMillions(Number(e.target.value))}
              className="w-40 accent-[var(--text-primary)]"
            />
          </label>
          <label className="flex items-center justify-between gap-3">
            <span className="text-[var(--text-secondary)]">Pruning sparsity: {sparsityPct}%</span>
            <input
              type="range"
              min="0"
              max="80"
              step="10"
              value={sparsityPct}
              onChange={(e) => setSparsityPct(Number(e.target.value))}
              className="w-40 accent-[var(--text-primary)]"
            />
          </label>
          <div className="flex items-center justify-between gap-2">
            <span className="text-[var(--text-secondary)]">Knowledge Distillation</span>
            <div className="flex gap-1.5">
              {([1, 2, 4] as const).map((f) => (
                <button
                  key={f}
                  type="button"
                  onClick={() => setDistillFactor(f)}
                  className={`rounded-full border px-2.5 py-1 text-[11px] font-medium ${
                    distillFactor === f
                      ? 'border-[var(--text-primary)] bg-[var(--btn-primary-bg)] text-[var(--btn-primary-text)]'
                      : 'border-[var(--border-subtle)] bg-[var(--bg-subtle)] text-[var(--text-secondary)]'
                  }`}
                >
                  {f === 1 ? 'Teacher' : `${f}× Student`}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="grid grid-cols-3 gap-2 rounded-xl border border-[var(--border-divider)] bg-[var(--bg-subtle)] p-3 text-center">
          <div>
            <div className="text-[10px] text-[var(--text-secondary)]">Size (Est.)</div>
            <div className="mt-0.5 font-mono text-sm font-semibold text-[var(--text-primary)]">
              {quantizedMb.toFixed(1)} MB
            </div>
            <div className="text-[10px] text-[var(--text-muted)]">vs {rawFp32Mb} MB</div>
          </div>
          <div>
            <div className="text-[10px] text-[var(--text-secondary)]">Est. Speedup</div>
            <div className="mt-0.5 font-mono text-sm font-semibold text-[var(--accent-sage-ink)]">
              {relativeSpeedup.toFixed(1)}×
            </div>
            <div className="text-[10px] text-[var(--text-muted)]">relative MACs</div>
          </div>
          <div>
            <div className="text-[10px] text-[var(--text-secondary)]">Quant MSE</div>
            <div className="mt-0.5 font-mono text-sm font-semibold text-[var(--accent-primary-ink)]">
              {mse === 0 ? '0' : mse.toExponential(1)}
            </div>
            <div className="text-[10px] text-[var(--text-muted)]">rounding error</div>
          </div>
        </div>
      </section>
    </div>
  );
}
