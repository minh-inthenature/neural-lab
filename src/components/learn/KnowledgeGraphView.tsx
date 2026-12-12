import { useState } from 'react';
import { ArrowRight, BookOpen, Compass, Target } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Badge } from '../common/Badge';
import { getLessonById } from '../../data/lessons';
import {
  KNOWLEDGE_EDGES,
  KNOWLEDGE_NODES,
  type KnowledgeNode,
} from '../../data/knowledgeGraph';
import type { MasteryEstimate } from '../../types/adaptive';
import type { DynamicModule } from '../../types/dynamicModule';

interface KnowledgeGraphViewProps {
  mastery: MasteryEstimate[];
  dynamicModules?: DynamicModule[];
}

export function KnowledgeGraphView({
  mastery,
  dynamicModules = [],
}: KnowledgeGraphViewProps) {
  const [selectedId, setSelectedId] = useState<string>('backpropagation');
  const masteryMap = new Map(mastery.map((m) => [m.category, m]));

  const selectedNode =
    KNOWLEDGE_NODES.find((n) => n.id === selectedId) ?? KNOWLEDGE_NODES[0];

  const prereqIds = new Set(
    KNOWLEDGE_EDGES.filter((e) => e.to === selectedNode.id).map((e) => e.from)
  );
  const nextIds = new Set(
    KNOWLEDGE_EDGES.filter((e) => e.from === selectedNode.id).map((e) => e.to)
  );

  const recommendedNodeIds = new Set(
    KNOWLEDGE_NODES.filter((node) => {
      const m = masteryMap.get(node.category);
      if (m?.status === 'strong') return false;
      const incoming = KNOWLEDGE_EDGES.filter((e) => e.to === node.id).map(
        (e) => e.from
      );
      if (incoming.length === 0) return true;
      return incoming.some((pid) => {
        const pn = KNOWLEDGE_NODES.find((n) => n.id === pid);
        const pm = pn ? masteryMap.get(pn.category) : undefined;
        return pm && (pm.status === 'strong' || pm.status === 'developing');
      });
    })
      .slice(0, 3)
      .map((n) => n.id)
  );

  const getNodeColors = (node: KnowledgeNode) => {
    const m = masteryMap.get(node.category);
    if (m?.status === 'strong') {
      return { fill: '#EEF5F0', stroke: '#4A7C59', text: '#356343' };
    }
    if (m?.status === 'weak') {
      return { fill: '#F8EFEA', stroke: '#C86D51', text: '#9E472A' };
    }
    if (m?.status === 'developing') {
      return { fill: '#EDF3F6', stroke: '#3B6E8C', text: '#2B5973' };
    }
    if (recommendedNodeIds.has(node.id)) {
      return { fill: '#FAF8F4', stroke: '#191918', text: '#191918' };
    }
    return { fill: '#FFFFFF', stroke: '#DCD7CD', text: '#68655E' };
  };

  const selectedMastery = masteryMap.get(selectedNode.category);
  const hasFullLesson = Boolean(
    selectedNode.lessonId && getLessonById(selectedNode.lessonId)
  );

  return (
    <div className="space-y-5">
      <div className="nl-card p-4">
        <div>
          <h2 className="font-serif text-base font-medium text-[#191918]">
            Deep Learning Knowledge Map
          </h2>
          <p className="text-[11px] text-[#68655E]">
            Tap any concept to inspect prerequisites, mastery, and next steps.
          </p>
        </div>

        {/* Legend */}
        <div className="mt-2.5 flex flex-wrap gap-3 text-[10px] font-medium text-[#68655E]">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-[#4A7C59]" /> Strong
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-[#3B6E8C]" /> Developing
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-[#C86D51]" /> Weak
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-[#191918]" /> Recommended Next
          </span>
        </div>

        {/* Interactive SVG */}
        <div className="mt-3 overflow-hidden rounded-xl border border-[#EFECE6] bg-[#FAF8F4]">
          <svg
            viewBox="0 0 360 382"
            className="h-auto w-full select-none"
            role="img"
            aria-label="Interactive Deep Learning knowledge graph"
          >
            <defs>
              <marker id="kg-arrow" markerWidth="6" markerHeight="6" refX="5" refY="3" orient="auto">
                <path d="M0,0 L6,3 L0,6 Z" fill="#C7C1B5" />
              </marker>
              <marker id="kg-arrow-active" markerWidth="6" markerHeight="6" refX="5" refY="3" orient="auto">
                <path d="M0,0 L6,3 L0,6 Z" fill="#191918" />
              </marker>
            </defs>

            <text x="10" y="16" fill="#9C988E" fontSize="9" fontWeight="600">
              FOUNDATIONS
            </text>
            <text x="10" y="108" fill="#9C988E" fontSize="9" fontWeight="600">
              ML &amp; NEURAL NETS
            </text>
            <text x="10" y="205" fill="#9C988E" fontSize="9" fontWeight="600">
              VISION &amp; ATTENTION
            </text>
            <text x="10" y="305" fill="#9C988E" fontSize="9" fontWeight="600">
              ADVANCED &amp; EDGE AI
            </text>

            {KNOWLEDGE_EDGES.map((edge) => {
              const from = KNOWLEDGE_NODES.find((n) => n.id === edge.from);
              const to = KNOWLEDGE_NODES.find((n) => n.id === edge.to);
              if (!from || !to) return null;
              const isHighlighted =
                edge.from === selectedNode.id || edge.to === selectedNode.id;

              return (
                <line
                  key={`${edge.from}-${edge.to}`}
                  x1={from.x}
                  y1={from.y + 18}
                  x2={to.x}
                  y2={to.y - 22}
                  stroke={isHighlighted ? '#191918' : '#DCD7CD'}
                  strokeWidth={isHighlighted ? 1.75 : 1.1}
                  markerEnd={isHighlighted ? 'url(#kg-arrow-active)' : 'url(#kg-arrow)'}
                />
              );
            })}

            {KNOWLEDGE_NODES.map((node) => {
              const colors = getNodeColors(node);
              const isSelected = node.id === selectedNode.id;
              const isPrereq = prereqIds.has(node.id);
              const isNext = nextIds.has(node.id);

              return (
                <g
                  key={node.id}
                  onClick={() => setSelectedId(node.id)}
                  className="cursor-pointer"
                >
                  {(isSelected || isPrereq || isNext) && (
                    <rect
                      x={node.x - 36}
                      y={node.y - 20}
                      width="72"
                      height="38"
                      rx="11"
                      fill="none"
                      stroke={
                        isSelected ? '#191918' : isPrereq ? '#C86D51' : '#3B6E8C'
                      }
                      strokeWidth={isSelected ? 1.75 : 1.25}
                      strokeDasharray={isSelected ? undefined : '3 2'}
                    />
                  )}
                  <rect
                    x={node.x - 33}
                    y={node.y - 17}
                    width="66"
                    height="32"
                    rx="9"
                    fill={colors.fill}
                    stroke={colors.stroke}
                    strokeWidth="1.5"
                  />
                  <text
                    x={node.x}
                    y={node.y + 3}
                    textAnchor="middle"
                    fill={colors.text}
                    fontSize="10"
                    fontWeight="600"
                  >
                    {node.shortLabel}
                  </text>
                </g>
              );
            })}
          </svg>
        </div>
      </div>

      {/* Selected Concept Detail Card */}
      <div className="nl-card p-5 space-y-3.5">
        <div className="flex items-start justify-between gap-2">
          <div>
            <div className="flex flex-wrap items-center gap-1.5">
              <Badge variant="accent">{selectedNode.category}</Badge>
              <Badge
                variant={
                  selectedMastery?.status === 'strong'
                    ? 'success'
                    : selectedMastery?.status === 'weak'
                    ? 'danger'
                    : selectedMastery?.status === 'developing'
                    ? 'default'
                    : 'muted'
                }
              >
                {selectedMastery?.status === 'unassessed'
                  ? 'Unassessed'
                  : `${selectedMastery?.score ?? 0}% mastery`}
              </Badge>
            </div>
            <h3 className="mt-2 font-serif text-lg font-medium text-[#191918]">
              {selectedNode.label}
            </h3>
          </div>
          <Compass className="h-5 w-5 shrink-0 text-[#9C988E]" />
        </div>

        <p className="text-xs leading-relaxed text-[#68655E]">
          {selectedNode.description}
        </p>

        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
          <div className="rounded-xl border border-[#EFECE6] bg-[#FAF8F4] p-3">
            <div className="text-[10px] font-semibold uppercase tracking-wider text-[#9E472A]">
              Prerequisites
            </div>
            <div className="mt-1.5 flex flex-wrap gap-1.5">
              {prereqIds.size === 0 ? (
                <span className="text-[11px] text-[#9C988E]">Entry concept</span>
              ) : (
                Array.from(prereqIds).map((pid) => {
                  const p = KNOWLEDGE_NODES.find((n) => n.id === pid);
                  if (!p) return null;
                  return (
                    <button
                      key={pid}
                      type="button"
                      onClick={() => setSelectedId(pid)}
                      className="rounded-full border border-[#DCD7CD] bg-white px-2.5 py-0.5 text-[11px] text-[#191918] hover:bg-[#F3F0E9]"
                    >
                      {p.shortLabel}
                    </button>
                  );
                })
              )}
            </div>
          </div>

          <div className="rounded-xl border border-[#EFECE6] bg-[#FAF8F4] p-3">
            <div className="text-[10px] font-semibold uppercase tracking-wider text-[#2B5973]">
              Recommended Next
            </div>
            <div className="mt-1.5 flex flex-wrap gap-1.5">
              {nextIds.size === 0 ? (
                <span className="text-[11px] text-[#9C988E]">Capstone topic</span>
              ) : (
                Array.from(nextIds).map((nid) => {
                  const n = KNOWLEDGE_NODES.find((item) => item.id === nid);
                  if (!n) return null;
                  return (
                    <button
                      key={nid}
                      type="button"
                      onClick={() => setSelectedId(nid)}
                      className="rounded-full border border-[#DCD7CD] bg-white px-2.5 py-0.5 text-[11px] text-[#191918] hover:bg-[#F3F0E9]"
                    >
                      {n.shortLabel}
                    </button>
                  );
                })
              )}
            </div>
          </div>
        </div>

        <div className="flex flex-wrap gap-2 pt-1">
          {hasFullLesson && selectedNode.lessonId && (
            <Link
              to={`/learn/${selectedNode.lessonId}`}
              className="inline-flex min-h-[42px] flex-1 items-center justify-center gap-1.5 rounded-full bg-[#191918] px-4 text-xs font-medium text-white hover:bg-[#2F2F2D]"
            >
              <BookOpen className="h-3.5 w-3.5" />
              Open Lesson
            </Link>
          )}
          {selectedNode.challengeId && (
            <Link
              to={`/practice/${selectedNode.challengeId}`}
              className="inline-flex min-h-[42px] flex-1 items-center justify-center gap-1.5 rounded-full border border-[#DCD7CD] bg-white px-4 text-xs font-medium text-[#191918] hover:bg-[#FAF8F4]"
            >
              <Target className="h-3.5 w-3.5 text-[#4A7C59]" />
              Practice
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          )}
        </div>
      </div>

      {/* Connected Dynamic Modules */}
      {dynamicModules.length > 0 && (
        <div className="nl-card overflow-hidden">
          <div className="border-b border-[#EFECE6] px-4 py-3 text-[11px] font-semibold uppercase tracking-wider text-[#9E472A]">
            Connected Dynamic Modules ({dynamicModules.length})
          </div>
          <div className="divide-y divide-[#EFECE6]">
            {dynamicModules.map((mod) => {
              const relatedToSelected =
                mod.topicCategory === selectedNode.category ||
                (selectedNode.lessonId &&
                  mod.relatedCurriculumIds.includes(selectedNode.lessonId));
              return (
                <Link
                  key={mod.id}
                  to={`/learn/module/${mod.id}`}
                  className={`flex min-h-[50px] items-center justify-between gap-2 px-4 py-3 text-xs transition hover:bg-[#FAF9F6] ${
                    relatedToSelected ? 'bg-[#F8EFEA]/50' : ''
                  }`}
                >
                  <div className="min-w-0">
                    <div className="truncate font-semibold text-[#191918]">
                      {mod.title}
                    </div>
                    <div className="text-[11px] text-[#68655E]">
                      {mod.topicCategory} · {mod.lessons.length} lessons
                    </div>
                  </div>
                  <ArrowRight className="h-4 w-4 shrink-0 text-[#9C988E]" />
                </Link>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
