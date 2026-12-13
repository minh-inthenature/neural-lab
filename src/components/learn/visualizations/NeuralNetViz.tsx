import { useState } from 'react';

type ActivationId = 'relu' | 'leaky_relu' | 'sigmoid' | 'tanh' | 'gelu';

function evalActivation(kind: ActivationId, x: number, alpha: number): { y: number; dy: number } {
  if (kind === 'relu') {
    return { y: Math.max(0, x), dy: x > 0 ? 1 : 0 };
  }
  if (kind === 'leaky_relu') {
    return { y: x >= 0 ? x : alpha * x, dy: x >= 0 ? 1 : alpha };
  }
  if (kind === 'sigmoid') {
    const s = 1 / (1 + Math.exp(-x));
    return { y: s, dy: s * (1 - s) };
  }
  if (kind === 'tanh') {
    const t = Math.tanh(x);
    return { y: t, dy: 1 - t * t };
  }
  const c = Math.sqrt(2 / Math.PI);
  const inner = c * (x + 0.044715 * x * x * x);
  const t = Math.tanh(inner);
  const y = 0.5 * x * (1 + t);
  const dt = (1 - t * t) * c * (1 + 3 * 0.044715 * x * x);
  const dy = 0.5 * (1 + t) + 0.5 * x * dt;
  return { y, dy };
}

export function NeuralNetViz() {
  const [activation, setActivation] = useState<ActivationId>('relu');
  const [alpha, setAlpha] = useState(0.1);
  const [probeX, setProbeX] = useState(1.0);

  const [lr, setLr] = useState(0.25);
  const [w0, setW0] = useState(-1.5);
  const [steps, setSteps] = useState(8);

  const xs = Array.from({ length: 81 }, (_, i) => -4 + i * 0.1);
  const mapX = (x: number) => 20 + ((x + 4) / 8) * 280;
  const mapY = (y: number) => 95 - Math.max(-2.2, Math.min(2.2, y)) * 34;

  const curvePts = xs
    .map((x) => `${mapX(x).toFixed(1)},${mapY(evalActivation(activation, x, alpha).y).toFixed(1)}`)
    .join(' ');
  const derivPts = xs
    .map((x) => `${mapX(x).toFixed(1)},${mapY(evalActivation(activation, x, alpha).dy).toFixed(1)}`)
    .join(' ');

  const probe = evalActivation(activation, probeX, alpha);

  const gdPoints: Array<{ step: number; w: number; loss: number }> = [];
  let w = w0;
  for (let s = 0; s <= steps; s++) {
    const loss = (w - 2) ** 2 + 0.5;
    gdPoints.push({ step: s, w, loss });
    const grad = 2 * (w - 2);
    w = Math.max(-6, Math.min(8, w - lr * grad));
  }
  const finalLoss = gdPoints[gdPoints.length - 1]?.loss ?? 0;
  const diverged = finalLoss > 20;

  const gdMapX = (wv: number) => 25 + ((Math.max(-3, Math.min(6, wv)) + 3) / 9) * 270;
  const gdMapY = (lv: number) => 130 - Math.min(18, lv) * 6;
  const parabolaPts = Array.from({ length: 61 }, (_, i) => {
    const wv = -3 + i * 0.15;
    return `${gdMapX(wv).toFixed(1)},${gdMapY((wv - 2) ** 2 + 0.5).toFixed(1)}`;
  }).join(' ');

  return (
    <div className="space-y-5">
      {/* Activation Functions Lab */}
      <section className="nl-card p-4 space-y-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="font-sans text-[15px] font-semibold text-[var(--text-primary)]">
            Activation Function &amp; Derivative
          </h3>
          <span className="font-mono text-[11px] text-[var(--accent-primary-ink)]">
            f({probeX.toFixed(1)}) = {probe.y.toFixed(3)} · f&apos; = {probe.dy.toFixed(3)}
          </span>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {(
            [
              ['relu', 'ReLU'],
              ['leaky_relu', 'Leaky ReLU'],
              ['sigmoid', 'Sigmoid'],
              ['tanh', 'Tanh'],
              ['gelu', 'GELU'],
            ] as Array<[ActivationId, string]>
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setActivation(id)}
              className={`min-h-[32px] rounded-full border px-3 text-xs font-medium ${
                activation === id
                  ? 'border-[var(--text-primary)] bg-[var(--btn-primary-bg)] text-[var(--btn-primary-text)]'
                  : 'border-[var(--border-subtle)] bg-[var(--bg-subtle)] text-[var(--text-secondary)]'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="overflow-hidden rounded-xl border border-[var(--border-divider)] bg-[var(--bg-subtle)]">
          <svg viewBox="0 0 320 175" className="h-auto w-full" role="img" aria-label="Activation plot">
            <line x1="20" y1="95" x2="300" y2="95" stroke="var(--border-strong)" strokeWidth="1" />
            <line x1="160" y1="15" x2="160" y2="165" stroke="var(--border-strong)" strokeWidth="1" />
            <polyline fill="none" stroke="var(--accent-sage)" strokeWidth="1.75" strokeDasharray="4 3" points={derivPts} />
            <polyline fill="none" stroke="var(--accent-primary)" strokeWidth="2.5" points={curvePts} />
            <circle cx={mapX(probeX)} cy={mapY(probe.y)} r="4.5" fill="var(--accent-primary)" stroke="var(--bg-card)" strokeWidth="1.5" />
            <circle cx={mapX(probeX)} cy={mapY(probe.dy)} r="3.5" fill="var(--accent-sage)" />
            <text x="24" y="24" fill="var(--accent-primary-ink)" fontSize="10" fontWeight="600">
              — f(x)
            </text>
            <text x="72" y="24" fill="var(--accent-sage-ink)" fontSize="10" fontWeight="600">
              --- f&apos;(x)
            </text>
          </svg>
        </div>

        <div className="space-y-2 text-xs">
          <label className="flex items-center justify-between gap-3">
            <span className="text-[var(--text-secondary)]">Input x: {probeX.toFixed(1)}</span>
            <input
              type="range"
              min="-3.5"
              max="3.5"
              step="0.1"
              value={probeX}
              onChange={(e) => setProbeX(Number(e.target.value))}
              className="w-44 accent-[var(--text-primary)]"
            />
          </label>
          {activation === 'leaky_relu' && (
            <label className="flex items-center justify-between gap-3">
              <span className="text-[var(--text-secondary)]">Negative slope α: {alpha.toFixed(2)}</span>
              <input
                type="range"
                min="0.01"
                max="0.5"
                step="0.01"
                value={alpha}
                onChange={(e) => setAlpha(Number(e.target.value))}
                className="w-44 accent-[var(--text-primary)]"
              />
            </label>
          )}
        </div>
      </section>

      {/* Gradient Descent & Learning Rate Lab */}
      <section className="nl-card p-4 space-y-3.5">
        <div className="flex items-center justify-between gap-2">
          <h3 className="font-sans text-[15px] font-semibold text-[var(--text-primary)]">
            Gradient Descent &amp; Learning Rate
          </h3>
          <span
            className={`font-mono text-[11px] ${
              diverged ? 'text-[var(--accent-danger)]' : lr > 0.55 ? 'text-[var(--accent-amber-ink)]' : 'text-[var(--accent-sage-ink)]'
            }`}
          >
            {diverged ? 'Diverging!' : lr > 0.55 ? 'Oscillating' : `Loss = ${finalLoss.toFixed(3)}`}
          </span>
        </div>

        <div className="overflow-hidden rounded-xl border border-[var(--border-divider)] bg-[var(--bg-subtle)]">
          <svg viewBox="0 0 320 155" className="h-auto w-full" role="img" aria-label="Gradient descent trajectory">
            <polyline fill="none" stroke="var(--text-muted)" strokeWidth="2" points={parabolaPts} />
            {gdPoints.slice(0, -1).map((pt, i) => {
              const nxt = gdPoints[i + 1];
              return (
                <line
                  key={pt.step}
                  x1={gdMapX(pt.w)}
                  y1={gdMapY(pt.loss)}
                  x2={gdMapX(nxt.w)}
                  y2={gdMapY(nxt.loss)}
                  stroke="var(--accent-secondary)"
                  strokeWidth="1.5"
                  strokeDasharray="3 2"
                />
              );
            })}
            {gdPoints.map((pt, idx) => (
              <circle
                key={pt.step}
                cx={gdMapX(pt.w)}
                cy={gdMapY(pt.loss)}
                r={idx === gdPoints.length - 1 ? 5 : 3.5}
                fill={idx === gdPoints.length - 1 ? 'var(--accent-sage)' : 'var(--accent-primary)'}
              />
            ))}
            <text x="175" y="144" fill="var(--text-secondary)" fontSize="10">
              Minimum w* = 2.0
            </text>
          </svg>
        </div>

        <div className="space-y-2 text-xs">
          <label className="flex items-center justify-between gap-3">
            <span className="text-[var(--text-secondary)]">Learning rate η: {lr.toFixed(2)}</span>
            <input
              type="range"
              min="0.02"
              max="1.05"
              step="0.01"
              value={lr}
              onChange={(e) => setLr(Number(e.target.value))}
              className="w-44 accent-[var(--text-primary)]"
            />
          </label>
          <label className="flex items-center justify-between gap-3">
            <span className="text-[var(--text-secondary)]">Start w₀: {w0.toFixed(1)}</span>
            <input
              type="range"
              min="-2.5"
              max="5.5"
              step="0.5"
              value={w0}
              onChange={(e) => setW0(Number(e.target.value))}
              className="w-44 accent-[var(--text-primary)]"
            />
          </label>
          <label className="flex items-center justify-between gap-3">
            <span className="text-[var(--text-secondary)]">Steps: {steps}</span>
            <input
              type="range"
              min="1"
              max="15"
              step="1"
              value={steps}
              onChange={(e) => setSteps(Number(e.target.value))}
              className="w-44 accent-[var(--text-primary)]"
            />
          </label>
        </div>
      </section>
    </div>
  );
}
