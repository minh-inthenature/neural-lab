import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
} from 'react';
import {
  BookOpen,
  Bot,
  Code2,
  Minus,
  Plus,
  RotateCcw,
  Route,
  Search,
  Sparkles,
  X,
} from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import { Badge } from '../common/Badge';
import {
  GRAPH_CANVAS_W,
  GRAPH_NODE_H,
  GRAPH_NODE_W,
  KNOWLEDGE_EDGES,
  KNOWLEDGE_NODES,
  TIER_LABELS,
  type GraphTrack,
  type KnowledgeNode,
} from '../../data/knowledgeGraph';
import { getLessonById } from '../../data/lessons';
import { useTutor } from '../../hooks/useTutor';
import {
  buildGraphWithCustomNodes,
  computeRoutedEdges,
  extractFirstPythonCode,
  traceLearningPath,
} from '../../services/graphRouting';
import type { MasteryEstimate } from '../../types/adaptive';
import type { DynamicModule } from '../../types/dynamicModule';

interface KnowledgeGraphViewProps {
  mastery: MasteryEstimate[];
  dynamicModules?: DynamicModule[];
  onGenerateTopic?: (topicTitle: string, parentNodeId: string) => void;
}

type GraphLens = 'mastery' | 'readiness';
type TrackFilter = 'all' | GraphTrack;

const MIN_ZOOM = 0.6;
const MAX_ZOOM = 1.6;
const CANVAS_HEIGHT_BASE = 610;
const CANVAS_HEIGHT_WITH_CUSTOM = 735;

export function KnowledgeGraphView({
  mastery,
  dynamicModules = [],
  onGenerateTopic,
}: KnowledgeGraphViewProps) {
  const navigate = useNavigate();
  const { openTutor } = useTutor();

  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [traceTargetId, setTraceTargetId] = useState<string | null>(null);
  const [lens, setLens] = useState<GraphLens>('mastery');
  const [trackFilter, setTrackFilter] = useState<TrackFilter>('all');
  const [jumpQuery, setJumpQuery] = useState('');
  const [jumpOpen, setJumpOpen] = useState(false);

  // Pan & Zoom state
  const viewportRef = useRef<HTMLDivElement | null>(null);
  const minZoomRef = useRef<number>(MIN_ZOOM);
  const [transform, setTransform] = useState({ x: 0, y: 12, scale: 0.78 });
  const [isDragging, setIsDragging] = useState(false);

  const pointersRef = useRef<Map<number, { x: number; y: number }>>(new Map());
  const dragOriginRef = useRef<{
    x: number;
    y: number;
    startX: number;
    startY: number;
    moved: boolean;
  } | null>(null);
  const pinchStartRef = useRef<{
    dist: number;
    scale: number;
    midX: number;
    midY: number;
    tx: number;
    ty: number;
  } | null>(null);
  const suppressClickRef = useRef(false);

  const masteryMap = useMemo(
    () => new Map(mastery.map((m) => [m.category, m])),
    [mastery]
  );

  const { nodes: allNodes, edges: allEdges } = useMemo(
    () => buildGraphWithCustomNodes(KNOWLEDGE_NODES, KNOWLEDGE_EDGES, dynamicModules),
    [dynamicModules]
  );

  const hasCustomNodes = allNodes.some((n) => n.isCustom);
  const canvasHeight = hasCustomNodes ? CANVAS_HEIGHT_WITH_CUSTOM : CANVAS_HEIGHT_BASE;

  const routedEdges = useMemo(
    () => computeRoutedEdges(allNodes, allEdges),
    [allNodes, allEdges]
  );

  const resetView = useCallback(() => {
    const el = viewportRef.current;
    if (el) {
      el.scrollLeft = 0;
      el.scrollTop = 0;
    }
    const width = el?.clientWidth || 360;
    const height = el?.clientHeight || 430;
    const fitScale = Math.min(
      1.0,
      Math.max(0.4, Math.min((width - 16) / GRAPH_CANVAS_W, (height - 20) / canvasHeight))
    );
    minZoomRef.current = Math.min(MIN_ZOOM, fitScale);
    const offsetX = (width - GRAPH_CANVAS_W * fitScale) / 2;
    const offsetY = Math.max(8, (height - canvasHeight * fitScale) / 2);
    setTransform({ x: offsetX, y: offsetY, scale: fitScale });
  }, [canvasHeight]);

  useEffect(() => {
    resetView();
  }, [resetView]);

  useEffect(() => {
    const el = viewportRef.current;
    if (!el) return;
    const onWheel = (e: globalThis.WheelEvent) => {
      e.preventDefault();
      const rect = el.getBoundingClientRect();
      const cx = e.clientX - rect.left;
      const cy = e.clientY - rect.top;
      const zoomFactor = e.deltaY < 0 ? 1.1 : 0.9;
      setTransform((prev) => {
        const nextScale = Math.min(
          MAX_ZOOM,
          Math.max(minZoomRef.current, prev.scale * zoomFactor)
        );
        const ratio = nextScale / prev.scale;
        return {
          scale: nextScale,
          x: cx - (cx - prev.x) * ratio,
          y: cy - (cy - prev.y) * ratio,
        };
      });
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, []);

  const centerOnNode = useCallback((node: KnowledgeNode, targetScale?: number) => {
    const el = viewportRef.current;
    if (!el) return;
    el.scrollLeft = 0;
    el.scrollTop = 0;
    const w = el.clientWidth;
    const h = el.clientHeight;
    setTransform((prev) => {
      const nextScale = Math.min(
        MAX_ZOOM,
        Math.max(minZoomRef.current, targetScale ?? Math.max(prev.scale, 0.88))
      );
      return {
        scale: nextScale,
        x: w / 2 - node.x * nextScale,
        y: h * 0.42 - node.y * nextScale,
      };
    });
  }, []);

  const ensureNodeVisibleAndSelect = useCallback(
    (node: KnowledgeNode, recenter = false) => {
      setSelectedId(node.id);
      const el = viewportRef.current;
      if (!el) return;
      if (recenter) {
        centerOnNode(node);
        return;
      }
      const screenX = node.x * transform.scale + transform.x;
      const screenY = node.y * transform.scale + transform.y;
      const w = el.clientWidth;
      const h = el.clientHeight;
      if (screenX < 56 || screenX > w - 56 || screenY < 48 || screenY > h - 90) {
        centerOnNode(node);
      }
    },
    [centerOnNode, transform]
  );

  // Recommended Next nodes (unmastered nodes whose incoming prereqs have progress or are roots)
  const recommendedNodeIds = useMemo(
    () =>
      new Set(
        allNodes
          .filter((node) => {
            if (node.isCustom) return false;
            const m = masteryMap.get(node.category);
            if (m?.status === 'strong') return false;
            const incoming = allEdges.filter((e) => e.to === node.id).map((e) => e.from);
            if (incoming.length === 0) return true;
            return incoming.some((pid) => {
              const pn = allNodes.find((n) => n.id === pid);
              const pm = pn ? masteryMap.get(pn.category) : undefined;
              return pm && (pm.status === 'strong' || pm.status === 'developing');
            });
          })
          .slice(0, 3)
          .map((n) => n.id)
      ),
    [allNodes, allEdges, masteryMap]
  );

  const selectedNode = useMemo(
    () => (selectedId ? allNodes.find((n) => n.id === selectedId) ?? null : null),
    [allNodes, selectedId]
  );

  const tracePath = useMemo(
    () => (traceTargetId ? traceLearningPath(traceTargetId, allNodes, allEdges) : null),
    [traceTargetId, allNodes, allEdges]
  );

  const traceWeakCount = useMemo(() => {
    if (!tracePath) return 0;
    return tracePath.orderedNodes.filter(
      (n) => masteryMap.get(n.category)?.status === 'weak'
    ).length;
  }, [tracePath, masteryMap]);

  const prereqNodes = useMemo(() => {
    if (!selectedNode) return [];
    const ids = new Set(allEdges.filter((e) => e.to === selectedNode.id).map((e) => e.from));
    return allNodes.filter((n) => ids.has(n.id));
  }, [selectedNode, allEdges, allNodes]);

  const unlockNodes = useMemo(() => {
    if (!selectedNode) return [];
    const ids = new Set(allEdges.filter((e) => e.from === selectedNode.id).map((e) => e.to));
    return allNodes.filter((n) => ids.has(n.id));
  }, [selectedNode, allEdges, allNodes]);

  const jumpMatches = useMemo(() => {
    const q = jumpQuery.trim().toLowerCase();
    if (!q) return allNodes.slice(0, 8);
    return allNodes
      .filter(
        (n) =>
          n.label.toLowerCase().includes(q) ||
          n.shortLabel.toLowerCase().includes(q) ||
          n.category.toLowerCase().includes(q)
      )
      .slice(0, 8);
  }, [jumpQuery, allNodes]);

  // Pointer Pan & Pinch Handlers
  const handlePointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).closest('button')) return;
    pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    (e.currentTarget as HTMLDivElement).setPointerCapture?.(e.pointerId);

    if (pointersRef.current.size === 1) {
      dragOriginRef.current = {
        x: transform.x,
        y: transform.y,
        startX: e.clientX,
        startY: e.clientY,
        moved: false,
      };
      pinchStartRef.current = null;
    } else if (pointersRef.current.size === 2) {
      const pts = Array.from(pointersRef.current.values());
      const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
      const rect = viewportRef.current?.getBoundingClientRect();
      const midX = (pts[0].x + pts[1].x) / 2 - (rect?.left ?? 0);
      const midY = (pts[0].y + pts[1].y) / 2 - (rect?.top ?? 0);
      pinchStartRef.current = {
        dist,
        scale: transform.scale,
        midX,
        midY,
        tx: transform.x,
        ty: transform.y,
      };
      dragOriginRef.current = null;
      setIsDragging(true);
    }
  };

  const handlePointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (!pointersRef.current.has(e.pointerId)) return;
    pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });

    if (pointersRef.current.size === 2 && pinchStartRef.current) {
      const pts = Array.from(pointersRef.current.values());
      const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
      const p = pinchStartRef.current;
      const nextScale = Math.min(
        MAX_ZOOM,
        Math.max(minZoomRef.current, p.scale * (dist / Math.max(1, p.dist)))
      );
      const ratio = nextScale / p.scale;
      setTransform({
        scale: nextScale,
        x: p.midX - (p.midX - p.tx) * ratio,
        y: p.midY - (p.midY - p.ty) * ratio,
      });
      suppressClickRef.current = true;
      return;
    }

    if (pointersRef.current.size === 1 && dragOriginRef.current) {
      const dx = e.clientX - dragOriginRef.current.startX;
      const dy = e.clientY - dragOriginRef.current.startY;
      if (!dragOriginRef.current.moved && Math.hypot(dx, dy) > 5) {
        dragOriginRef.current.moved = true;
        suppressClickRef.current = true;
        setIsDragging(true);
      }
      if (dragOriginRef.current.moved) {
        setTransform((prev) => ({
          ...prev,
          x: dragOriginRef.current!.x + dx,
          y: dragOriginRef.current!.y + dy,
        }));
      }
    }
  };

  const handlePointerUp = (e: ReactPointerEvent<HTMLDivElement>) => {
    pointersRef.current.delete(e.pointerId);
    if (pointersRef.current.size < 2) {
      pinchStartRef.current = null;
    }
    if (pointersRef.current.size === 0) {
      dragOriginRef.current = null;
      setIsDragging(false);
      setTimeout(() => {
        suppressClickRef.current = false;
      }, 40);
    }
  };

  const zoomBy = (factor: number) => {
    const el = viewportRef.current;
    const cx = (el?.clientWidth ?? 360) / 2;
    const cy = (el?.clientHeight ?? 400) / 2;
    setTransform((prev) => {
      const nextScale = Math.min(
        MAX_ZOOM,
        Math.max(minZoomRef.current, prev.scale * factor)
      );
      const ratio = nextScale / prev.scale;
      return {
        scale: nextScale,
        x: cx - (cx - prev.x) * ratio,
        y: cy - (cy - prev.y) * ratio,
      };
    });
  };

  const getNodeVisuals = (node: KnowledgeNode) => {
    const m = masteryMap.get(node.category);
    const hasLesson = Boolean(
      node.customModuleId || (node.lessonId && getLessonById(node.lessonId))
    );
    const isTraceWeak = Boolean(tracePath?.nodeIds.has(node.id) && m?.status === 'weak');

    if (isTraceWeak) {
      return {
        fill: 'var(--accent-primary-soft)',
        stroke: 'var(--accent-primary)',
        text: 'var(--accent-primary-ink)',
        dot: 'var(--accent-primary)',
        dashed: false,
      };
    }

    if (lens === 'readiness') {
      if (node.isCustom) {
        return {
          fill: 'var(--accent-secondary-soft)',
          stroke: 'var(--accent-secondary)',
          text: 'var(--accent-secondary-ink)',
          dot: 'var(--accent-secondary)',
          dashed: false,
        };
      }
      if (hasLesson) {
        return {
          fill: 'var(--accent-sage-soft)',
          stroke: 'var(--accent-sage)',
          text: 'var(--accent-sage-ink)',
          dot: 'var(--accent-sage)',
          dashed: false,
        };
      }
      return {
        fill: 'var(--bg-subtle)',
        stroke: 'var(--border-strong)',
        text: 'var(--text-secondary)',
        dot: 'var(--border-strong)',
        dashed: true,
      };
    }

    // Mastery Lens (clean single border + subtle tint + 8px corner dot)
    if (m?.status === 'strong') {
      return {
        fill: 'var(--accent-sage-soft)',
        stroke: 'var(--accent-sage)',
        text: 'var(--accent-sage-ink)',
        dot: 'var(--accent-sage)',
        dashed: false,
      };
    }
    if (m?.status === 'weak') {
      return {
        fill: 'var(--accent-primary-soft)',
        stroke: 'var(--accent-primary)',
        text: 'var(--accent-primary-ink)',
        dot: 'var(--accent-primary)',
        dashed: false,
      };
    }
    if (m?.status === 'developing') {
      return {
        fill: 'var(--accent-amber-soft)',
        stroke: 'var(--accent-amber)',
        text: 'var(--accent-amber-ink)',
        dot: 'var(--accent-amber)',
        dashed: false,
      };
    }
    if (node.isCustom) {
      return {
        fill: 'var(--accent-secondary-soft)',
        stroke: 'var(--accent-secondary)',
        text: 'var(--accent-secondary-ink)',
        dot: 'var(--accent-secondary)',
        dashed: false,
      };
    }
    return {
      fill: 'var(--bg-card)',
      stroke: recommendedNodeIds.has(node.id) ? 'var(--text-primary)' : 'var(--border-strong)',
      text: 'var(--text-primary)',
      dot: 'var(--border-strong)',
      dashed: false,
    };
  };

  const selectedMastery = selectedNode ? masteryMap.get(selectedNode.category) : undefined;
  const selectedHasFullLesson = Boolean(
    selectedNode?.customModuleId ||
      (selectedNode?.lessonId && getLessonById(selectedNode.lessonId))
  );
  const selectedPythonCode = selectedNode
    ? extractFirstPythonCode(selectedNode.lessonId, selectedNode.challengeId)
    : null;

  return (
    <div className="space-y-3.5">
      {/* Control Strip: Lens + Quick Jump + Track Filter */}
      <div className="nl-card p-3.5 space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          {/* Lens Toggle */}
          <div className="inline-flex rounded-full border border-[var(--border-subtle)] bg-[var(--bg-muted)] p-0.5">
            {(
              [
                ['mastery', 'Mastery'],
                ['readiness', 'Readiness'],
              ] as Array<[GraphLens, string]>
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setLens(key)}
                className={`min-h-[30px] rounded-full px-3 text-[11px] font-medium transition ${
                  lens === key
                    ? 'bg-[var(--bg-card)] text-[var(--text-primary)] shadow-xs'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          {/* Quick Jump Search */}
          <div className="relative min-w-[175px] flex-1 sm:max-w-[230px]">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--text-muted)]" />
            <input
              type="search"
              value={jumpQuery}
              onFocus={() => setJumpOpen(true)}
              onBlur={() => setTimeout(() => setJumpOpen(false), 160)}
              onChange={(e) => {
                setJumpQuery(e.target.value);
                setJumpOpen(true);
              }}
              placeholder="Jump to concept..."
              className="min-h-[32px] w-full rounded-full border border-[var(--border-strong)] bg-[var(--bg-subtle)] pl-8 pr-3 text-xs text-[var(--text-primary)] placeholder-[var(--text-muted)] focus:border-[var(--text-primary)] focus:bg-[var(--bg-card)] focus:outline-none"
            />
            {jumpOpen && jumpMatches.length > 0 && (
              <div className="absolute right-0 top-9 z-30 max-h-56 w-full min-w-[210px] overflow-y-auto rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-1 shadow-lg">
                {jumpMatches.map((node) => (
                  <button
                    key={node.id}
                    type="button"
                    onMouseDown={(e) => {
                      e.preventDefault();
                      setJumpQuery('');
                      setJumpOpen(false);
                      setTrackFilter('all');
                      ensureNodeVisibleAndSelect(node, true);
                    }}
                    className="flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs hover:bg-[var(--bg-subtle)]"
                  >
                    <span className="truncate font-medium text-[var(--text-primary)]">
                      {node.label}
                    </span>
                    <span className="shrink-0 font-mono tabular-nums text-[10px] text-[var(--text-muted)]">
                      T{node.tier}
                    </span>
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Track Filter Pills */}
        <div className="flex flex-wrap gap-1.5">
          {(
            [
              ['all', 'All'],
              ['foundations', 'Foundations'],
              ['computer-vision', 'Computer Vision'],
              ['multimodal-edge', 'Multimodal & Edge'],
            ] as Array<[TrackFilter, string]>
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setTrackFilter(key)}
              className={`min-h-[28px] shrink-0 rounded-full border px-3 text-[11px] font-medium transition ${
                trackFilter === key
                  ? 'border-[var(--text-primary)] bg-[var(--btn-primary-bg)] text-[var(--btn-primary-text)]'
                  : 'border-[var(--border-subtle)] bg-[var(--bg-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* Trace Path Banner */}
      {tracePath && traceTargetId && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[var(--accent-primary-border)] bg-[var(--accent-primary-soft)] px-4 py-2.5 text-xs">
          <div className="flex items-center gap-2 text-[var(--text-primary)]">
            <Route className="h-4 w-4 shrink-0 text-[var(--accent-primary)]" />
            <span>
              <strong>
                Target: {allNodes.find((n) => n.id === traceTargetId)?.shortLabel}
              </strong>{' '}
              · {tracePath.orderedNodes.length} steps · ~{tracePath.totalMinutes} min total
              {traceWeakCount > 0 && (
                <span className="ml-1.5 font-medium text-[var(--accent-primary-ink)]">
                  ({traceWeakCount} weak bottleneck{traceWeakCount > 1 ? 's' : ''})
                </span>
              )}
            </span>
          </div>
          <button
            type="button"
            onClick={() => setTraceTargetId(null)}
            className="inline-flex min-h-[28px] items-center gap-1 rounded-full border border-[var(--border-strong)] bg-[var(--bg-card)] px-3 text-[11px] font-medium text-[var(--text-primary)] hover:bg-[var(--bg-subtle)]"
          >
            <X className="h-3 w-3" />
            Exit Path
          </button>
        </div>
      )}

      {/* Interactive Pan/Zoom Graph Canvas */}
      <div className="nl-card overflow-hidden p-3 space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2 px-1">
          <div className="flex flex-wrap gap-3 text-[10px] font-medium text-[var(--text-secondary)]">
            {lens === 'mastery' ? (
              <>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2 w-2 rounded-full bg-[var(--accent-sage)]" /> Strong
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2 w-2 rounded-full bg-[var(--accent-amber)]" /> Developing
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2 w-2 rounded-full bg-[var(--accent-primary)]" /> Weak
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2 w-2 rounded-full bg-[var(--btn-primary-bg)]" /> Next
                </span>
              </>
            ) : (
              <>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2 w-2 rounded-full bg-[var(--accent-sage)]" /> Full Lesson
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2 w-2 rounded-full border border-dashed border-[var(--text-muted)]" />{' '}
                  Roadmap Stub
                </span>
              </>
            )}
          </div>
          <span className="text-[10px] text-[var(--text-muted)]">
            Drag to pan · Scroll/pinch to zoom · Tap node
          </span>
        </div>

        <div
          ref={viewportRef}
          onScroll={(e) => {
            if (e.currentTarget.scrollLeft !== 0) e.currentTarget.scrollLeft = 0;
            if (e.currentTarget.scrollTop !== 0) e.currentTarget.scrollTop = 0;
          }}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
          onClick={() => {
            if (!suppressClickRef.current) {
              setSelectedId(null);
            }
          }}
          className="relative h-[430px] w-full touch-none overflow-hidden rounded-xl border border-[var(--border-divider)] bg-[var(--bg-subtle)] select-none sm:h-[490px]"
          style={{ cursor: isDragging ? 'grabbing' : 'grab' }}
        >
          <div
            className="absolute left-0 top-0"
            style={{
              width: GRAPH_CANVAS_W,
              height: canvasHeight,
              transform: `translate(${transform.x}px, ${transform.y}px) scale(${transform.scale})`,
              transformOrigin: '0 0',
              transition: isDragging ? 'none' : 'transform 200ms cubic-bezier(0.22, 1, 0.36, 1)',
            }}
          >
            <svg
              width={GRAPH_CANVAS_W}
              height={canvasHeight}
              viewBox={`0 0 ${GRAPH_CANVAS_W} ${canvasHeight}`}
              role="img"
              aria-label="Interactive Deep Learning knowledge graph"
            >
              <defs>
                <marker
                  id="kg-arrow"
                  markerWidth="6"
                  markerHeight="6"
                  refX="5"
                  refY="3"
                  orient="auto"
                >
                  <path d="M0,0 L6,3 L0,6 Z" fill="var(--text-secondary)" />
                </marker>
                <marker
                  id="kg-arrow-active"
                  markerWidth="6"
                  markerHeight="6"
                  refX="5"
                  refY="3"
                  orient="auto"
                >
                  <path d="M0,0 L6,3 L0,6 Z" fill="var(--text-primary)" />
                </marker>
                <marker
                  id="kg-arrow-trace"
                  markerWidth="6"
                  markerHeight="6"
                  refX="5"
                  refY="3"
                  orient="auto"
                >
                  <path d="M0,0 L6,3 L0,6 Z" fill="var(--accent-primary)" />
                </marker>
              </defs>

              {/* Tier Headers */}
              {TIER_LABELS.map((tl) => (
                <text
                  key={tl.tier}
                  x="16"
                  y={tl.y}
                  fill="var(--text-muted)"
                  fontSize="10"
                  fontWeight="600"
                  letterSpacing="0.06em"
                >
                  {tl.label}
                </text>
              ))}
              {hasCustomNodes && (
                <text
                  x="16"
                  y="624"
                  fill="var(--accent-secondary)"
                  fontSize="10"
                  fontWeight="600"
                  letterSpacing="0.06em"
                >
                  CUSTOM GENERATED MODULES
                </text>
              )}

              {/* Routed Edges */}
              {routedEdges.map((edge) => {
                const isTraceEdge = Boolean(tracePath?.edgeKeys.has(edge.key));
                const isSelectedEdge =
                  selectedNode &&
                  (edge.from === selectedNode.id || edge.to === selectedNode.id);
                const fromNode = allNodes.find((n) => n.id === edge.from);
                const toNode = allNodes.find((n) => n.id === edge.to);
                const matchesTrack =
                  trackFilter === 'all' ||
                  fromNode?.track === trackFilter ||
                  toNode?.track === trackFilter;

                let opacity = 0.25;
                if (tracePath) {
                  opacity = isTraceEdge ? 1.0 : 0.15;
                } else if (selectedNode) {
                  opacity = isSelectedEdge ? 1.0 : 0.15;
                } else if (trackFilter !== 'all') {
                  opacity = matchesTrack ? 0.55 : 0.12;
                }

                const stroke = isTraceEdge
                  ? 'var(--accent-primary)'
                  : isSelectedEdge
                  ? 'var(--text-primary)'
                  : 'var(--text-secondary)';

                const markerEnd = isTraceEdge
                  ? 'url(#kg-arrow-trace)'
                  : isSelectedEdge
                  ? 'url(#kg-arrow-active)'
                  : 'url(#kg-arrow)';

                return (
                  <path
                    key={edge.key}
                    d={edge.path}
                    fill="none"
                    stroke={stroke}
                    strokeWidth={isTraceEdge || isSelectedEdge ? 2.1 : 1.4}
                    strokeOpacity={opacity}
                    markerEnd={markerEnd}
                    style={{ transition: 'stroke-opacity 180ms ease, stroke 180ms ease' }}
                  />
                );
              })}

              {/* Single-Border Concept Nodes */}
              {allNodes.map((node) => {
                const colors = getNodeVisuals(node);
                const isSelected = selectedNode?.id === node.id;
                const isNeighbor =
                  selectedNode &&
                  allEdges.some(
                    (e) =>
                      (e.from === selectedNode.id && e.to === node.id) ||
                      (e.to === selectedNode.id && e.from === node.id)
                  );
                const inTrace = Boolean(tracePath?.nodeIds.has(node.id));
                const matchesTrack =
                  trackFilter === 'all' || node.track === trackFilter;

                let nodeOpacity = 1;
                if (tracePath) {
                  nodeOpacity = inTrace ? 1 : 0.15;
                } else if (selectedNode) {
                  nodeOpacity = isSelected || isNeighbor ? 1 : 0.15;
                } else if (trackFilter !== 'all') {
                  nodeOpacity = matchesTrack ? 1 : 0.22;
                }

                const hasFullLesson = Boolean(
                  node.customModuleId || (node.lessonId && getLessonById(node.lessonId))
                );
                const isWeakTrace =
                  inTrace && masteryMap.get(node.category)?.status === 'weak';
                const badgeText = node.isCustom
                  ? 'Custom'
                  : isWeakTrace
                  ? 'Weak'
                  : lens === 'mastery' && recommendedNodeIds.has(node.id)
                  ? 'Next'
                  : null;

                const subText =
                  lens === 'readiness'
                    ? node.isCustom
                      ? 'Custom'
                      : hasFullLesson
                      ? `Lesson · ${node.estimatedMinutes}m`
                      : 'Roadmap'
                    : `~${node.estimatedMinutes}m`;

                const x0 = node.x - GRAPH_NODE_W / 2;
                const y0 = node.y - GRAPH_NODE_H / 2;

                return (
                  <g
                    key={node.id}
                    opacity={nodeOpacity}
                    onClick={(e) => {
                      e.stopPropagation();
                      if (suppressClickRef.current) return;
                      ensureNodeVisibleAndSelect(node);
                    }}
                    style={{
                      cursor: 'pointer',
                      transition: 'opacity 180ms ease',
                    }}
                  >
                    {/* Single clean card border */}
                    <rect
                      x={x0}
                      y={y0}
                      width={GRAPH_NODE_W}
                      height={GRAPH_NODE_H}
                      rx="12"
                      fill={colors.fill}
                      stroke={isSelected ? 'var(--text-primary)' : colors.stroke}
                      strokeWidth={isSelected ? 2.25 : 1.5}
                      strokeDasharray={colors.dashed ? '4 3' : undefined}
                    />

                    {/* 8px Status Dot */}
                    <circle cx={x0 + 12} cy={y0 + 13} r="4" fill={colors.dot} />

                    {/* Optional Top-Right Mini Pill */}
                    {badgeText && (
                      <g>
                        <rect
                          x={x0 + GRAPH_NODE_W - 44}
                          y={y0 + 6}
                          width="37"
                          height="14"
                          rx="7"
                          fill={
                            badgeText === 'Weak'
                              ? 'var(--accent-primary)'
                              : badgeText === 'Custom'
                              ? 'var(--accent-secondary)'
                              : 'var(--text-primary)'
                          }
                        />
                        <text
                          x={x0 + GRAPH_NODE_W - 25.5}
                          y={y0 + 15.5}
                          textAnchor="middle"
                          fill="var(--btn-primary-text)"
                          fontSize="8.5"
                          fontWeight="600"
                        >
                          {badgeText}
                        </text>
                      </g>
                    )}

                    {/* Title */}
                    <text
                      x={node.x}
                      y={node.y + 4}
                      textAnchor="middle"
                      fill={colors.text}
                      fontSize="11.5"
                      fontWeight="600"
                    >
                      {node.shortLabel}
                    </text>

                    {/* Subtitle / Time */}
                    <text
                      x={node.x}
                      y={node.y + 18}
                      textAnchor="middle"
                      fill="var(--text-secondary)"
                      fontSize="9.5"
                    >
                      {subText}
                    </text>
                  </g>
                );
              })}
            </svg>
          </div>

          {/* Bottom-Right Floating Zoom & Reset View Controls */}
          <div className="absolute bottom-3 right-3 z-20 flex items-center gap-1 rounded-full border border-[var(--border-strong)] bg-[var(--bg-card)]/95 p-1 shadow-sm backdrop-blur-xs">
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                zoomBy(0.85);
              }}
              aria-label="Zoom out"
              className="flex h-7 w-7 items-center justify-center rounded-full text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
            >
              <Minus className="h-3.5 w-3.5" />
            </button>
            <span className="min-w-[36px] text-center font-mono text-[10px] text-[var(--text-secondary)]">
              {Math.round(transform.scale * 100)}%
            </span>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                zoomBy(1.18);
              }}
              aria-label="Zoom in"
              className="flex h-7 w-7 items-center justify-center rounded-full text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
            >
              <Plus className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                resetView();
              }}
              className="inline-flex h-7 items-center gap-1 rounded-full bg-[var(--bg-subtle)] px-2.5 text-[10px] font-medium text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
            >
              <RotateCcw className="h-3 w-3" />
              Reset View
            </button>
          </div>
        </div>
      </div>

      {/* Connected Dynamic Modules quick list */}
      {dynamicModules.length > 0 && !selectedNode && (
        <div className="nl-card overflow-hidden">
          <div className="border-b border-[var(--border-divider)] px-4 py-2.5 text-[11px] font-semibold uppercase tracking-wider text-[var(--accent-primary-ink)]">
            Custom Graph Modules ({dynamicModules.length})
          </div>
          <div className="divide-y divide-[var(--border-divider)]">
            {dynamicModules.map((mod) => (
              <Link
                key={mod.id}
                to={`/learn/module/${mod.id}`}
                className="flex min-h-[46px] items-center justify-between gap-2 px-4 py-2.5 text-xs transition hover:bg-[var(--bg-subtle)]"
              >
                <div className="min-w-0">
                  <div className="truncate font-semibold text-[var(--text-primary)]">{mod.title}</div>
                  <div className="text-[11px] text-[var(--text-secondary)]">
                    {mod.topicCategory} · {mod.lessons.length} lessons
                  </div>
                </div>
                <Badge variant="muted">Custom</Badge>
              </Link>
            ))}
          </div>
        </div>
      )}

      {/* Interactive Node Inspector Bottom Sheet */}
      {selectedNode && (
        <div
          className="fixed inset-x-0 bottom-0 z-40 pb-safe"
          role="dialog"
          aria-label={`Inspect ${selectedNode.label}`}
        >
          <div className="mx-auto max-w-2xl rounded-t-3xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-5 shadow-2xl space-y-3.5">
            {/* Header */}
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-1.5">
                  <Badge variant="accent">
                    {selectedNode.isCustom ? 'Custom Module' : `Tier ${selectedNode.tier}`}
                  </Badge>
                  <Badge variant="muted">{selectedNode.category}</Badge>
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
                    {selectedMastery?.status === 'unassessed' || !selectedMastery
                      ? 'Unassessed'
                      : `${selectedMastery.score}% ${selectedMastery.status}`}
                  </Badge>
                  <span className="font-mono text-[11px] text-[var(--text-muted)]">
                    ~{selectedNode.estimatedMinutes}m
                  </span>
                </div>
                <h3 className="mt-1.5 font-serif text-lg font-semibold leading-[1.22] tracking-[-0.02em] text-[var(--text-primary)]">
                  {selectedNode.label}
                </h3>
              </div>

              <button
                type="button"
                onClick={() => setSelectedId(null)}
                aria-label="Close Node Inspector"
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <p className="text-xs leading-relaxed text-[var(--text-secondary)]">
              {selectedNode.description}
            </p>

            {/* Clickable Prerequisites & Unlocks Chips */}
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              <div className="rounded-xl border border-[var(--border-divider)] bg-[var(--bg-subtle)] p-2.5">
                <div className="text-[10px] font-semibold uppercase tracking-wider text-[var(--accent-primary-ink)]">
                  Prerequisites
                </div>
                <div className="mt-1.5 flex flex-wrap gap-1.5">
                  {prereqNodes.length === 0 ? (
                    <span className="text-[11px] text-[var(--text-muted)]">Entry concept</span>
                  ) : (
                    prereqNodes.map((p) => (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => ensureNodeVisibleAndSelect(p, true)}
                        className="rounded-full border border-[var(--border-strong)] bg-[var(--bg-card)] px-2.5 py-0.5 text-[11px] font-medium text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
                      >
                        {p.shortLabel}
                      </button>
                    ))
                  )}
                </div>
              </div>

              <div className="rounded-xl border border-[var(--border-divider)] bg-[var(--bg-subtle)] p-2.5">
                <div className="text-[10px] font-semibold uppercase tracking-wider text-[var(--accent-secondary-ink)]">
                  Unlocks
                </div>
                <div className="mt-1.5 flex flex-wrap gap-1.5">
                  {unlockNodes.length === 0 ? (
                    <span className="text-[11px] text-[var(--text-muted)]">Capstone concept</span>
                  ) : (
                    unlockNodes.map((u) => (
                      <button
                        key={u.id}
                        type="button"
                        onClick={() => ensureNodeVisibleAndSelect(u, true)}
                        className="rounded-full border border-[var(--border-strong)] bg-[var(--bg-card)] px-2.5 py-0.5 text-[11px] font-medium text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
                      >
                        {u.shortLabel}
                      </button>
                    ))
                  )}
                </div>
              </div>
            </div>

            {/* Action Buttons */}
            <div className="flex flex-wrap gap-2 pt-0.5">
              {selectedHasFullLesson ? (
                <Link
                  to={
                    selectedNode.customModuleId
                      ? `/learn/module/${selectedNode.customModuleId}`
                      : `/learn/${selectedNode.lessonId}`
                  }
                  className="inline-flex min-h-[40px] flex-1 items-center justify-center gap-1.5 rounded-full bg-[var(--btn-primary-bg)] px-4 text-xs font-medium text-[var(--btn-primary-text)] hover:bg-[var(--btn-primary-hover)]"
                >
                  <BookOpen className="h-3.5 w-3.5" />
                  Open Lesson
                </Link>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    onGenerateTopic?.(selectedNode.label, selectedNode.id);
                    setSelectedId(null);
                  }}
                  className="inline-flex min-h-[40px] flex-1 items-center justify-center gap-1.5 rounded-full bg-[var(--btn-primary-bg)] px-4 text-xs font-medium text-[var(--btn-primary-text)] hover:bg-[var(--btn-primary-hover)]"
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  Generate Lesson with AI
                </button>
              )}

              <button
                type="button"
                onClick={() =>
                  setTraceTargetId((prev) =>
                    prev === selectedNode.id ? null : selectedNode.id
                  )
                }
                className={`inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-full border px-3.5 text-xs font-medium transition ${
                  traceTargetId === selectedNode.id
                    ? 'border-[var(--accent-primary)] bg-[var(--accent-primary-soft)] text-[var(--accent-primary-ink)]'
                    : 'border-[var(--border-strong)] bg-[var(--bg-card)] text-[var(--text-primary)] hover:bg-[var(--bg-subtle)]'
                }`}
              >
                <Route className="h-3.5 w-3.5" />
                {traceTargetId === selectedNode.id ? 'Exit Path' : 'Trace Learning Path'}
              </button>

              {selectedPythonCode && (
                <button
                  type="button"
                  onClick={() =>
                    navigate('/lab', {
                      state: {
                        preloadCode: selectedPythonCode,
                        preloadTitle: selectedNode.label,
                      },
                    })
                  }
                  className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-full border border-[var(--border-strong)] bg-[var(--bg-card)] px-3.5 text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--bg-subtle)]"
                >
                  <Code2 className="h-3.5 w-3.5 text-[var(--accent-secondary)]" />
                  Open in Python Lab
                </button>
              )}

              <button
                type="button"
                onClick={() =>
                  openTutor({
                    source: 'lesson',
                    lessonId: selectedNode.lessonId,
                    title: selectedNode.label,
                    summary: selectedNode.description,
                  })
                }
                className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-full border border-[var(--border-strong)] bg-[var(--bg-card)] px-3.5 text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--bg-subtle)]"
              >
                <Bot className="h-3.5 w-3.5 text-[var(--accent-primary)]" />
                Ask AI Tutor
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
