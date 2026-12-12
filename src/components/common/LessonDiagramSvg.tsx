interface LessonDiagramSvgProps {
  id: string;
  title?: string;
  caption?: string;
}

export function LessonDiagramSvg({ id, title, caption }: LessonDiagramSvgProps) {
  return (
    <figure className="my-5 overflow-hidden rounded-2xl border border-[#E6E2D8] bg-[#FAF8F4] p-4">
      {title && (
        <div className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-[#68655E]">
          {title}
        </div>
      )}
      <div className="w-full overflow-x-auto">
        {id === 'dot-product-projection' && (
          <svg viewBox="0 0 360 175" className="mx-auto h-auto w-full max-w-[360px]" role="img" aria-label="Dot product vector projection">
            <defs>
              <marker id="arrow-terracotta" markerWidth="8" markerHeight="8" refX="6" refY="3" orient="auto">
                <path d="M0,0 L6,3 L0,6 Z" fill="#C86D51" />
              </marker>
              <marker id="arrow-sage" markerWidth="8" markerHeight="8" refX="6" refY="3" orient="auto">
                <path d="M0,0 L6,3 L0,6 Z" fill="#4A7C59" />
              </marker>
            </defs>
            <line x1="40" y1="140" x2="320" y2="140" stroke="#DCD7CD" strokeWidth="1.5" />
            <line x1="40" y1="140" x2="40" y2="20" stroke="#DCD7CD" strokeWidth="1.5" />
            <line x1="215" y1="55" x2="215" y2="140" stroke="#9C988E" strokeWidth="1.5" strokeDasharray="4 4" />
            <line x1="40" y1="140" x2="285" y2="140" stroke="#4A7C59" strokeWidth="2.75" markerEnd="url(#arrow-sage)" />
            <text x="275" y="160" fill="#356343" fontSize="13" fontWeight="600">w</text>
            <line x1="40" y1="140" x2="215" y2="55" stroke="#C86D51" strokeWidth="2.75" markerEnd="url(#arrow-terracotta)" />
            <text x="205" y="43" fill="#9E472A" fontSize="13" fontWeight="600">x</text>
            <path d="M 92 140 A 52 52 0 0 0 85 118" fill="none" stroke="#68655E" strokeWidth="1.5" />
            <text x="98" y="128" fill="#191918" fontSize="12">θ</text>
            <rect x="42" y="145" width="173" height="3.5" rx="2" fill="#C86D51" opacity="0.5" />
            <text x="95" y="164" fill="#68655E" fontSize="11">||x|| cos(θ)</text>
          </svg>
        )}

        {id === 'gradient-descent-curve' && (
          <svg viewBox="0 0 360 175" className="mx-auto h-auto w-full max-w-[360px]" role="img" aria-label="Gradient descent steps">
            <path d="M 45 28 Q 180 195 315 28" fill="none" stroke="#9C988E" strokeWidth="2.25" />
            <circle cx="80" cy="70" r="5.5" fill="#C86D51" />
            <circle cx="118" cy="108" r="5.5" fill="#3B6E8C" />
            <circle cx="155" cy="127" r="5.5" fill="#191918" />
            <circle cx="180" cy="131" r="6" fill="#4A7C59" />
            <path d="M 86 76 L 112 102" stroke="#C86D51" strokeWidth="1.75" strokeDasharray="3 3" />
            <path d="M 124 112 L 149 124" stroke="#3B6E8C" strokeWidth="1.75" strokeDasharray="3 3" />
            <text x="64" y="54" fill="#9E472A" fontSize="11">θ₀</text>
            <text x="108" y="94" fill="#3B6E8C" fontSize="11">θ₁</text>
            <text x="148" y="114" fill="#191918" fontSize="11">θ₂</text>
            <text x="164" y="154" fill="#356343" fontSize="12" fontWeight="600">Minimum θ*</text>
            <text x="235" y="45" fill="#68655E" fontSize="11">L(θ)</text>
          </svg>
        )}

        {id === 'backprop-graph' && (
          <svg viewBox="0 0 360 160" className="mx-auto h-auto w-full max-w-[360px]" role="img" aria-label="Forward and backward computational graph">
            <rect x="18" y="52" width="66" height="44" rx="10" fill="#FFFFFF" stroke="#DCD7CD" strokeWidth="1.5" />
            <text x="51" y="78" textAnchor="middle" fill="#191918" fontSize="12" fontWeight="600">z = wx+b</text>
            <rect x="144" y="52" width="70" height="44" rx="10" fill="#FFFFFF" stroke="#3B6E8C" strokeWidth="1.5" />
            <text x="179" y="78" textAnchor="middle" fill="#2B5973" fontSize="12" fontWeight="600">ŷ = σ(z)</text>
            <rect x="274" y="52" width="68" height="44" rx="10" fill="#FFFFFF" stroke="#4A7C59" strokeWidth="1.5" />
            <text x="308" y="78" textAnchor="middle" fill="#356343" fontSize="12" fontWeight="600">Loss L</text>
            <line x1="84" y1="64" x2="142" y2="64" stroke="#3B6E8C" strokeWidth="2" />
            <line x1="214" y1="64" x2="272" y2="64" stroke="#3B6E8C" strokeWidth="2" />
            <text x="179" y="34" textAnchor="middle" fill="#2B5973" fontSize="11">Forward pass →</text>
            <line x1="272" y1="86" x2="216" y2="86" stroke="#C86D51" strokeWidth="2" strokeDasharray="4 3" />
            <line x1="142" y1="86" x2="86" y2="86" stroke="#C86D51" strokeWidth="2" strokeDasharray="4 3" />
            <text x="179" y="128" textAnchor="middle" fill="#9E472A" fontSize="11">← Backward pass (∂L/∂z = ∂L/∂ŷ · ∂ŷ/∂z)</text>
          </svg>
        )}

        {id === 'conv2d-sliding' && (
          <svg viewBox="0 0 360 165" className="mx-auto h-auto w-full max-w-[360px]" role="img" aria-label="2D convolution sliding window">
            <text x="72" y="20" textAnchor="middle" fill="#68655E" fontSize="11">Input (5×5)</text>
            {[0, 1, 2, 3, 4].map((r) =>
              [0, 1, 2, 3, 4].map((c) => (
                <rect
                  key={`${r}-${c}`}
                  x={22 + c * 20}
                  y={30 + r * 20}
                  width="18"
                  height="18"
                  rx="3"
                  fill={r < 3 && c < 3 ? '#F8EFEA' : '#FFFFFF'}
                  stroke={r < 3 && c < 3 ? '#C86D51' : '#DCD7CD'}
                />
              ))
            )}
            <text x="172" y="82" textAnchor="middle" fill="#191918" fontSize="13" fontWeight="600">* K(3×3) →</text>
            <text x="275" y="38" textAnchor="middle" fill="#356343" fontSize="11">Output (3×3)</text>
            {[0, 1, 2].map((r) =>
              [0, 1, 2].map((c) => (
                <rect
                  key={`o-${r}-${c}`}
                  x={245 + c * 20}
                  y={50 + r * 20}
                  width="18"
                  height="18"
                  rx="3"
                  fill={r === 0 && c === 0 ? '#EEF5F0' : '#FFFFFF'}
                  stroke={r === 0 && c === 0 ? '#4A7C59' : '#DCD7CD'}
                />
              ))
            )}
          </svg>
        )}

        {id === 'self-attention-flow' && (
          <svg viewBox="0 0 360 165" className="mx-auto h-auto w-full max-w-[360px]" role="img" aria-label="Self-Attention flow">
            <rect x="20" y="22" width="60" height="32" rx="8" fill="#FFFFFF" stroke="#C86D51" strokeWidth="1.5" />
            <text x="50" y="42" textAnchor="middle" fill="#9E472A" fontSize="12" fontWeight="600">Q</text>
            <rect x="20" y="66" width="60" height="32" rx="8" fill="#FFFFFF" stroke="#3B6E8C" strokeWidth="1.5" />
            <text x="50" y="86" textAnchor="middle" fill="#2B5973" fontSize="12" fontWeight="600">K^T</text>
            <rect x="20" y="110" width="60" height="32" rx="8" fill="#FFFFFF" stroke="#4A7C59" strokeWidth="1.5" />
            <text x="50" y="130" textAnchor="middle" fill="#356343" fontSize="12" fontWeight="600">V</text>

            <rect x="115" y="42" width="95" height="38" rx="10" fill="#FFFFFF" stroke="#191918" strokeWidth="1.5" />
            <text x="162" y="65" textAnchor="middle" fill="#191918" fontSize="11">QK^T / √d_k</text>

            <rect x="235" y="42" width="98" height="38" rx="10" fill="#FFFFFF" stroke="#C86D51" strokeWidth="1.5" />
            <text x="284" y="65" textAnchor="middle" fill="#191918" fontSize="11">Softmax(·) × V</text>

            <line x1="80" y1="38" x2="115" y2="55" stroke="#C86D51" strokeWidth="1.75" />
            <line x1="80" y1="82" x2="115" y2="66" stroke="#3B6E8C" strokeWidth="1.75" />
            <line x1="210" y1="61" x2="235" y2="61" stroke="#68655E" strokeWidth="1.75" />
            <path d="M 80 126 L 284 126 L 284 80" fill="none" stroke="#4A7C59" strokeWidth="1.75" />
          </svg>
        )}

        {id === 'quantization-mapping' && (
          <svg viewBox="0 0 360 150" className="mx-auto h-auto w-full max-w-[360px]" role="img" aria-label="FP32 to INT8 mapping">
            <text x="24" y="34" fill="#68655E" fontSize="11">FP32 Continuous</text>
            <line x1="24" y1="48" x2="336" y2="48" stroke="#191918" strokeWidth="2.5" />
            <circle cx="88" cy="48" r="5" fill="#3B6E8C" />
            <circle cx="195" cy="48" r="5" fill="#C86D51" />
            <circle cx="290" cy="48" r="5" fill="#4A7C59" />

            <line x1="88" y1="53" x2="88" y2="96" stroke="#9C988E" strokeDasharray="3 3" />
            <line x1="195" y1="53" x2="195" y2="96" stroke="#9C988E" strokeDasharray="3 3" />
            <line x1="290" y1="53" x2="290" y2="96" stroke="#9C988E" strokeDasharray="3 3" />

            <text x="24" y="128" fill="#68655E" fontSize="11">INT8 Grid [-128 … 127]</text>
            <line x1="24" y1="102" x2="336" y2="102" stroke="#DCD7CD" strokeWidth="2" />
            {[0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((i) => (
              <line key={i} x1={30 + i * 30} y1="95" x2={30 + i * 30} y2="109" stroke="#9C988E" strokeWidth="1.5" />
            ))}
            <circle cx="90" cy="102" r="5" fill="#3B6E8C" />
            <circle cx="180" cy="102" r="5" fill="#C86D51" />
            <circle cx="300" cy="102" r="5" fill="#4A7C59" />
          </svg>
        )}
      </div>
      {caption && <figcaption className="mt-2.5 text-xs leading-relaxed text-[#68655E]">{caption}</figcaption>}
    </figure>
  );
}
