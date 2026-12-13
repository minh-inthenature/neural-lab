import { useState } from 'react';

const SAMPLE_IMAGE = [
  [10, 10, 10, 90, 90],
  [10, 10, 10, 90, 90],
  [10, 10, 90, 90, 90],
  [10, 10, 90, 90, 10],
  [10, 10, 10, 10, 10],
];

const KERNEL_PRESETS: Record<string, { label: string; k: number[][] }> = {
  vertical: {
    label: 'Vertical Edge',
    k: [
      [-1, 0, 1],
      [-2, 0, 2],
      [-1, 0, 1],
    ],
  },
  horizontal: {
    label: 'Horizontal Edge',
    k: [
      [-1, -2, -1],
      [0, 0, 0],
      [1, 2, 1],
    ],
  },
  sharpen: {
    label: 'Sharpen',
    k: [
      [0, -1, 0],
      [-1, 5, -1],
      [0, -1, 0],
    ],
  },
  blur: {
    label: 'Box Blur (÷9)',
    k: [
      [1, 1, 1],
      [1, 1, 1],
      [1, 1, 1],
    ],
  },
};

export function ConvolutionViz() {
  const [preset, setPreset] = useState<string>('vertical');
  const [stride, setStride] = useState<1 | 2>(1);
  const [padding, setPadding] = useState<0 | 1>(0);
  const [selectedCell, setSelectedCell] = useState<{ r: number; c: number }>({
    r: 0,
    c: 1,
  });

  const kernel = KERNEL_PRESETS[preset].k;
  const N = 5;
  const K = 3;
  const outDim = Math.floor((N + 2 * padding - K) / stride) + 1;

  const getPaddedPixel = (r: number, c: number) => {
    const ir = r - padding;
    const ic = c - padding;
    if (ir < 0 || ir >= N || ic < 0 || ic >= N) return 0;
    return SAMPLE_IMAGE[ir][ic];
  };

  const featureMap: number[][] = [];
  for (let r = 0; r < outDim; r++) {
    const row: number[] = [];
    for (let c = 0; c < outDim; c++) {
      let acc = 0;
      for (let u = 0; u < 3; u++) {
        for (let v = 0; v < 3; v++) {
          acc += getPaddedPixel(r * stride + u, c * stride + v) * kernel[u][v];
        }
      }
      row.push(preset === 'blur' ? Math.round(acc / 9) : acc);
    }
    featureMap.push(row);
  }

  const safeR = Math.min(selectedCell.r, outDim - 1);
  const safeC = Math.min(selectedCell.c, outDim - 1);
  const maxAbs = Math.max(1, ...featureMap.flat().map((v) => Math.abs(v)));

  const poolDim = Math.floor(outDim / 2);
  const pooledMap: number[][] = [];
  for (let r = 0; r < poolDim; r++) {
    const row: number[] = [];
    for (let c = 0; c < poolDim; c++) {
      const vals = [
        featureMap[r * 2][c * 2],
        featureMap[r * 2][c * 2 + 1],
        featureMap[r * 2 + 1][c * 2],
        featureMap[r * 2 + 1][c * 2 + 1],
      ];
      row.push(Math.max(...vals));
    }
    pooledMap.push(row);
  }

  return (
    <div className="space-y-4">
      <section className="nl-card p-4 space-y-3.5">
        <div className="flex items-center justify-between gap-2">
          <h3 className="font-sans text-[15px] font-semibold text-[var(--text-primary)]">
            2D Convolution &amp; Pooling Explorer
          </h3>
          <span className="font-mono text-[11px] text-[var(--accent-primary-ink)]">
            Out: {outDim}×{outDim}
          </span>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {Object.entries(KERNEL_PRESETS).map(([id, item]) => (
            <button
              key={id}
              type="button"
              onClick={() => setPreset(id)}
              className={`min-h-[32px] rounded-full border px-3 text-xs font-medium ${
                preset === id
                  ? 'border-[var(--text-primary)] bg-[var(--btn-primary-bg)] text-[var(--btn-primary-text)]'
                  : 'border-[var(--border-subtle)] bg-[var(--bg-subtle)] text-[var(--text-secondary)]'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        <div className="grid grid-cols-2 gap-2 text-xs">
          <div className="flex items-center justify-between rounded-xl border border-[var(--border-divider)] bg-[var(--bg-subtle)] px-3 py-2">
            <span className="text-[var(--text-secondary)]">Stride S</span>
            <div className="flex gap-1">
              {[1, 2].map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => setStride(s as 1 | 2)}
                  className={`h-7 w-7 rounded-lg font-mono font-semibold ${
                    stride === s
                      ? 'bg-[var(--btn-primary-bg)] text-[var(--btn-primary-text)]'
                      : 'border border-[var(--border-strong)] bg-[var(--bg-card)] text-[var(--text-secondary)]'
                  }`}
                >
                  {s}
                </button>
              ))}
            </div>
          </div>
          <div className="flex items-center justify-between rounded-xl border border-[var(--border-divider)] bg-[var(--bg-subtle)] px-3 py-2">
            <span className="text-[var(--text-secondary)]">Padding P</span>
            <div className="flex gap-1">
              {[0, 1].map((p) => (
                <button
                  key={p}
                  type="button"
                  onClick={() => setPadding(p as 0 | 1)}
                  className={`h-7 w-7 rounded-lg font-mono font-semibold ${
                    padding === p
                      ? 'bg-[var(--btn-primary-bg)] text-[var(--btn-primary-text)]'
                      : 'border border-[var(--border-strong)] bg-[var(--bg-card)] text-[var(--text-secondary)]'
                  }`}
                >
                  {p}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 rounded-xl border border-[var(--border-divider)] bg-[var(--bg-subtle)] p-3 sm:grid-cols-2">
          <div>
            <div className="mb-1.5 text-[11px] font-medium text-[var(--text-secondary)]">
              Input ({N + 2 * padding}×{N + 2 * padding} padded)
            </div>
            <div
              className="grid gap-1"
              style={{
                gridTemplateColumns: `repeat(${N + 2 * padding}, minmax(0, 1fr))`,
              }}
            >
              {Array.from({ length: N + 2 * padding }).map((_, r) =>
                Array.from({ length: N + 2 * padding }).map((__, c) => {
                  const val = getPaddedPixel(r, c);
                  const inField =
                    r >= safeR * stride &&
                    r < safeR * stride + 3 &&
                    c >= safeC * stride &&
                    c < safeC * stride + 3;
                  const isPad =
                    r < padding || r >= N + padding || c < padding || c >= N + padding;
                  return (
                    <div
                      key={`${r}-${c}`}
                      className={`flex h-7 items-center justify-center rounded font-mono text-[10px] ${
                        inField
                          ? 'border border-[var(--accent-primary)] bg-[var(--accent-primary-soft)] font-semibold text-[var(--accent-primary-ink)]'
                          : isPad
                          ? 'border border-dashed border-[var(--border-strong)] bg-[var(--bg-card)] text-[var(--text-muted)]'
                          : 'border border-[var(--border-subtle)] bg-[var(--bg-card)] text-[var(--text-primary)]'
                      }`}
                    >
                      {val}
                    </div>
                  );
                })
              )}
            </div>
          </div>

          <div>
            <div className="mb-1.5 text-[11px] font-medium text-[var(--accent-sage-ink)]">
              Feature Map ({outDim}×{outDim}) — tap cell
            </div>
            <div
              className="grid gap-1"
              style={{
                gridTemplateColumns: `repeat(${outDim}, minmax(0, 1fr))`,
              }}
            >
              {featureMap.map((row, r) =>
                row.map((val, c) => {
                  const selected = r === safeR && c === safeC;
                  const intensity = Math.min(1, Math.abs(val) / maxAbs);
                  return (
                    <button
                      key={`f-${r}-${c}`}
                      type="button"
                      onClick={() => setSelectedCell({ r, c })}
                      style={{
                        backgroundColor:
                          val >= 0
                            ? `rgba(74, 124, 89, ${0.08 + intensity * 0.28})`
                            : `rgba(200, 109, 81, ${0.08 + intensity * 0.28})`,
                      }}
                      className={`flex h-9 items-center justify-center rounded font-mono text-[11px] font-semibold text-[var(--text-primary)] ${
                        selected ? 'ring-2 ring-[var(--text-primary)]' : 'border border-[var(--border-strong)]'
                      }`}
                    >
                      {val}
                    </button>
                  );
                })
              )}
            </div>

            {poolDim > 0 && (
              <div className="mt-3">
                <div className="mb-1 text-[10px] font-medium text-[var(--accent-secondary-ink)]">
                  After 2×2 MaxPool ({poolDim}×{poolDim})
                </div>
                <div
                  className="grid gap-1"
                  style={{
                    gridTemplateColumns: `repeat(${poolDim}, minmax(0, 1fr))`,
                  }}
                >
                  {pooledMap.map((row, r) =>
                    row.map((v, c) => (
                      <div
                        key={`p-${r}-${c}`}
                        className="flex h-7 items-center justify-center rounded border border-[var(--accent-secondary-border)] bg-[var(--accent-secondary-soft)] font-mono text-[10px] text-[var(--accent-secondary-ink)]"
                      >
                        {v}
                      </div>
                    ))
                  )}
                </div>
              </div>
            )}
          </div>
        </div>

        <div className="rounded-xl border border-[var(--border-divider)] bg-[var(--bg-subtle)] p-2.5 font-mono text-[11px] text-[var(--text-prose)]">
          N_out = floor(({N} + 2·{padding} − {K}) / {stride}) + 1 = {outDim} · Selected cell [{safeR},{safeC}] = {featureMap[safeR]?.[safeC]}
        </div>
      </section>
    </div>
  );
}
