import { useState } from 'react';
import { ConvolutionViz } from './ConvolutionViz';
import { NeuralNetViz } from './NeuralNetViz';
import { OptimizationViz } from './OptimizationViz';
import { TransformerViz } from './TransformerViz';

type VizTab = 'nn' | 'vision' | 'transformers' | 'optimization';

const VIZ_TABS: Array<{ id: VizTab; label: string }> = [
  { id: 'nn', label: 'Neural Nets' },
  { id: 'vision', label: 'Vision' },
  { id: 'transformers', label: 'Transformers' },
  { id: 'optimization', label: 'Optimization' },
];

export function VisualLabsView() {
  const [tab, setTab] = useState<VizTab>('nn');

  return (
    <div className="space-y-4">
      <div className="flex gap-1.5 overflow-x-auto pb-1">
        {VIZ_TABS.map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setTab(item.id)}
            className={`min-h-[34px] shrink-0 rounded-full border px-3.5 text-xs font-medium transition ${
              tab === item.id
                ? 'border-[#191918] bg-[#191918] text-white'
                : 'border-[#E6E2D8] bg-white text-[#68655E] hover:text-[#191918]'
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      {tab === 'nn' && <NeuralNetViz />}
      {tab === 'vision' && <ConvolutionViz />}
      {tab === 'transformers' && <TransformerViz />}
      {tab === 'optimization' && <OptimizationViz />}
    </div>
  );
}
