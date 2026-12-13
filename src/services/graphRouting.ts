import { CHALLENGES } from '../data/challenges';
import {
  GRAPH_CANVAS_W,
  GRAPH_NODE_H,
  GRAPH_NODE_W,
  TIER_Y,
  type KnowledgeEdge,
  type KnowledgeNode,
} from '../data/knowledgeGraph';
import { getLessonById } from '../data/lessons';
import type { DynamicModule } from '../types/dynamicModule';

export interface Point {
  x: number;
  y: number;
}

export interface Rect {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

export interface RoutedEdge extends KnowledgeEdge {
  key: string;
  path: string;
  segments: Array<[Point, Point]>;
}

export interface LearningPathResult {
  nodeIds: Set<string>;
  edgeKeys: Set<string>;
  orderedNodes: KnowledgeNode[];
  totalMinutes: number;
}

export function getNodeRect(node: KnowledgeNode, padding = 0): Rect {
  const hw = GRAPH_NODE_W / 2 + padding;
  const hh = GRAPH_NODE_H / 2 + padding;
  return {
    left: node.x - hw,
    top: node.y - hh,
    right: node.x + hw,
    bottom: node.y + hh,
  };
}

/**
 * Checks whether an axis-aligned or diagonal line segment intersects an axis-aligned rectangle.
 */
export function segmentIntersectsRect(p1: Point, p2: Point, rect: Rect): boolean {
  const minX = Math.min(p1.x, p2.x);
  const maxX = Math.max(p1.x, p2.x);
  const minY = Math.min(p1.y, p2.y);
  const maxY = Math.max(p1.y, p2.y);

  if (maxX <= rect.left || minX >= rect.right || maxY <= rect.top || minY >= rect.bottom) {
    return false;
  }

  // Axis-aligned fast path
  if (Math.abs(p1.x - p2.x) < 1e-6 || Math.abs(p1.y - p2.y) < 1e-6) {
    return true;
  }

  // Liang-Barsky clipping for general segments
  const dx = p2.x - p1.x;
  const dy = p2.y - p1.y;
  let t0 = 0;
  let t1 = 1;
  const checks: Array<[number, number]> = [
    [-dx, p1.x - rect.left],
    [dx, rect.right - p1.x],
    [-dy, p1.y - rect.top],
    [dy, rect.bottom - p1.y],
  ];

  for (const [p, q] of checks) {
    if (Math.abs(p) < 1e-6) {
      if (q <= 0) return false;
    } else {
      const r = q / p;
      if (p < 0) {
        if (r > t1) return false;
        if (r > t0) t0 = r;
      } else {
        if (r < t0) return false;
        if (r < t1) t1 = r;
      }
    }
  }
  return t0 < t1;
}

/**
 * Builds a smooth SVG path from orthogonal/piecewise waypoints with quadratic corner rounding.
 */
function buildRoundedPath(points: Point[], radius = 8): string {
  if (points.length === 0) return '';
  if (points.length === 1) return `M ${points[0].x} ${points[0].y}`;
  if (points.length === 2) {
    return `M ${points[0].x} ${points[0].y} L ${points[1].x} ${points[1].y}`;
  }

  const parts: string[] = [`M ${points[0].x} ${points[0].y}`];
  for (let i = 1; i < points.length - 1; i++) {
    const prev = points[i - 1];
    const curr = points[i];
    const next = points[i + 1];

    const v1x = curr.x - prev.x;
    const v1y = curr.y - prev.y;
    const v2x = next.x - curr.x;
    const v2y = next.y - curr.y;

    const len1 = Math.hypot(v1x, v1y);
    const len2 = Math.hypot(v2x, v2y);

    if (len1 < 1e-3 || len2 < 1e-3) {
      parts.push(`L ${curr.x} ${curr.y}`);
      continue;
    }

    const r = Math.min(radius, len1 / 2, len2 / 2);
    const pInX = curr.x - (v1x / len1) * r;
    const pInY = curr.y - (v1y / len1) * r;
    const pOutX = curr.x + (v2x / len2) * r;
    const pOutY = curr.y + (v2y / len2) * r;

    parts.push(`L ${pInX.toFixed(1)} ${pInY.toFixed(1)}`);
    parts.push(`Q ${curr.x.toFixed(1)} ${curr.y.toFixed(1)} ${pOutX.toFixed(1)} ${pOutY.toFixed(1)}`);
  }

  const last = points[points.length - 1];
  parts.push(`L ${last.x.toFixed(1)} ${last.y.toFixed(1)}`);
  return parts.join(' ');
}

function toSegments(points: Point[]): Array<[Point, Point]> {
  const segs: Array<[Point, Point]> = [];
  for (let i = 0; i < points.length - 1; i++) {
    segs.push([points[i], points[i + 1]]);
  }
  return segs;
}

/**
 * Finds clear vertical corridor x-coordinates across tiers strictly between minTier and maxTier.
 */
function findClearCorridors(
  nodes: KnowledgeNode[],
  minTier: number,
  maxTier: number
): Array<{ x: number; halfWidth: number }> {
  const blocked: Array<[number, number]> = [];
  const margin = 8;

  for (const n of nodes) {
    if (n.tier > minTier && n.tier < maxTier) {
      blocked.push([n.x - GRAPH_NODE_W / 2 - margin, n.x + GRAPH_NODE_W / 2 + margin]);
    }
  }

  blocked.sort((a, b) => a[0] - b[0]);
  const merged: Array<[number, number]> = [];
  for (const iv of blocked) {
    if (merged.length === 0 || iv[0] > merged[merged.length - 1][1]) {
      merged.push([...iv]);
    } else {
      merged[merged.length - 1][1] = Math.max(merged[merged.length - 1][1], iv[1]);
    }
  }

  const minX = 16;
  const maxX = GRAPH_CANVAS_W - 16;
  const corridors: Array<{ x: number; halfWidth: number }> = [];
  let cursor = minX;

  for (const [bStart, bEnd] of merged) {
    if (bStart - cursor >= 12) {
      corridors.push({
        x: (cursor + bStart) / 2,
        halfWidth: (bStart - cursor) / 2,
      });
    }
    cursor = Math.max(cursor, bEnd);
  }

  if (maxX - cursor >= 12) {
    corridors.push({
      x: (cursor + maxX) / 2,
      halfWidth: (maxX - cursor) / 2,
    });
  }

  if (corridors.length === 0) {
    corridors.push({ x: 20, halfWidth: 8 }, { x: GRAPH_CANVAS_W - 20, halfWidth: 8 });
  }
  return corridors;
}

/**
 * Computes zero-overlap smart corridor paths for all graph edges.
 */
export function computeRoutedEdges(
  nodes: KnowledgeNode[],
  edges: KnowledgeEdge[]
): RoutedEdge[] {
  const nodeMap = new Map(nodes.map((n) => [n.id, n]));
  const hw = GRAPH_NODE_W / 2;
  const hh = GRAPH_NODE_H / 2;
  const arrowPad = 5;

  const sameRowSkipCount = new Map<number, number>();
  const crossGutterCount = new Map<string, number>();
  const corridorUsage = new Map<number, number>();

  return edges
    .map((edge): RoutedEdge | null => {
      const from = nodeMap.get(edge.from);
      const to = nodeMap.get(edge.to);
      if (!from || !to) return null;

      const key = `${edge.from}->${edge.to}`;
      let points: Point[];

      if (from.tier === to.tier) {
        const minX = Math.min(from.x, to.x);
        const maxX = Math.max(from.x, to.x);
        const hasIntermediate = nodes.some(
          (n) => n.tier === from.tier && n.id !== from.id && n.id !== to.id && n.x > minX && n.x < maxX
        );

        if (!hasIntermediate) {
          // Adjacent same-row: straight horizontal port-to-port
          const goingRight = to.x >= from.x;
          const startX = goingRight ? from.x + hw : from.x - hw;
          const endX = goingRight ? to.x - hw - arrowPad : to.x + hw + arrowPad;
          points = [
            { x: startX, y: from.y },
            { x: endX, y: to.y },
          ];
        } else {
          // Non-adjacent same-row: route smoothly through bottom gutter below the row
          const lane = sameRowSkipCount.get(from.tier) ?? 0;
          sameRowSkipCount.set(from.tier, lane + 1);
          const gutterY = from.y + hh + 18 + lane * 8;
          points = [
            { x: from.x, y: from.y + hh },
            { x: from.x, y: gutterY },
            { x: to.x, y: gutterY },
            { x: to.x, y: to.y + hh + arrowPad },
          ];
        }
      } else if (to.tier === from.tier + 1) {
        // Adjacent-tier downward edge via horizontal gutter
        const gKey = `${from.tier}->${to.tier}`;
        const lane = crossGutterCount.get(gKey) ?? 0;
        crossGutterCount.set(gKey, lane + 1);

        const start: Point = { x: from.x, y: from.y + hh };
        const end: Point = { x: to.x, y: to.y - hh - arrowPad };

        if (Math.abs(from.x - to.x) < 10) {
          points = [start, end];
        } else {
          const midGutter = (from.y + hh + (to.y - hh)) / 2;
          const offset = ((lane % 5) - 2) * 6;
          const gutterY = midGutter + offset;
          points = [
            start,
            { x: from.x, y: gutterY },
            { x: to.x, y: gutterY },
            end,
          ];
        }
      } else if (to.tier > from.tier + 1) {
        // Multi-tier skip edge: route through verified node-free vertical corridor
        const corridors = findClearCorridors(nodes, from.tier, to.tier);
        const targetMidX = (from.x + to.x) / 2;

        // Sort corridors by closeness to midpoint, preferring ones with fewer edges
        const sorted = [...corridors].sort((a, b) => {
          const distA = Math.abs(a.x - targetMidX) + (corridorUsage.get(Math.round(a.x)) ?? 0) * 18;
          const distB = Math.abs(b.x - targetMidX) + (corridorUsage.get(Math.round(b.x)) ?? 0) * 18;
          return distA - distB;
        });

        const chosen = sorted[0];
        const bucket = Math.round(chosen.x);
        const useCount = corridorUsage.get(bucket) ?? 0;
        corridorUsage.set(bucket, useCount + 1);

        const maxShift = Math.max(0, chosen.halfWidth - 6);
        const shiftDir = useCount % 2 === 0 ? 1 : -1;
        const shiftAmt = Math.min(maxShift, Math.ceil(useCount / 2) * 5) * shiftDir;
        const corridorX = chosen.x + shiftAmt;

        const gStartKey = `${from.tier}->${from.tier + 1}`;
        const laneStart = crossGutterCount.get(gStartKey) ?? 0;
        crossGutterCount.set(gStartKey, laneStart + 1);

        const gEndKey = `${to.tier - 1}->${to.tier}`;
        const laneEnd = crossGutterCount.get(gEndKey) ?? 0;
        crossGutterCount.set(gEndKey, laneEnd + 1);

        const yStart = from.y + hh + 20 + (laneStart % 4) * 6;
        const yEnd = to.y - hh - 20 - (laneEnd % 4) * 6;

        points = [
          { x: from.x, y: from.y + hh },
          { x: from.x, y: yStart },
          { x: corridorX, y: yStart },
          { x: corridorX, y: yEnd },
          { x: to.x, y: yEnd },
          { x: to.x, y: to.y - hh - arrowPad },
        ];
      } else {
        // Fallback upward edge (if ever added)
        const corridors = findClearCorridors(nodes, to.tier, from.tier);
        const corridorX = corridors[0].x;
        const yStart = from.y - hh - 18;
        const yEnd = to.y + hh + 18;
        points = [
          { x: from.x, y: from.y - hh },
          { x: from.x, y: yStart },
          { x: corridorX, y: yStart },
          { x: corridorX, y: yEnd },
          { x: to.x, y: yEnd },
          { x: to.x, y: to.y + hh + arrowPad },
        ];
      }

      return {
        ...edge,
        key,
        path: buildRoundedPath(points, 8),
        segments: toSegments(points),
      };
    })
    .filter((e): e is RoutedEdge => e !== null);
}

/**
 * Appends custom DynamicModule nodes (tier 5) linked to their parentNodeId or first related curriculum node.
 */
export function buildGraphWithCustomNodes(
  baseNodes: KnowledgeNode[],
  baseEdges: KnowledgeEdge[],
  dynamicModules: DynamicModule[]
): { nodes: KnowledgeNode[]; edges: KnowledgeEdge[] } {
  if (!dynamicModules || dynamicModules.length === 0) {
    return { nodes: baseNodes, edges: baseEdges };
  }

  const baseIdSet = new Set(baseNodes.map((n) => n.id));
  const lessonToNodeId = new Map<string, string>();
  for (const n of baseNodes) {
    if (n.lessonId) lessonToNodeId.set(n.lessonId, n.id);
  }

  const linkedModules = dynamicModules
    .map((mod) => {
      let parentId = mod.parentNodeId && baseIdSet.has(mod.parentNodeId) ? mod.parentNodeId : undefined;
      if (!parentId && Array.isArray(mod.relatedCurriculumIds)) {
        for (const lid of mod.relatedCurriculumIds) {
          const matched = lessonToNodeId.get(lid);
          if (matched) {
            parentId = matched;
            break;
          }
        }
      }
      if (!parentId) return null;
      return { mod, parentId };
    })
    .filter((item): item is { mod: DynamicModule; parentId: string } => item !== null);

  if (linkedModules.length === 0) {
    return { nodes: baseNodes, edges: baseEdges };
  }

  const customNodes: KnowledgeNode[] = [];
  const customEdges: KnowledgeEdge[] = [];
  const count = linkedModules.length;
  const tier5Y = TIER_Y[5] ?? 668;

  linkedModules.forEach(({ mod, parentId }, idx) => {
    const step = GRAPH_CANVAS_W / (count + 1);
    const x = Math.round(
      Math.max(84, Math.min(GRAPH_CANVAS_W - 84, step * (idx + 1)))
    );
    const shortTitle =
      mod.title.length > 16 ? `${mod.title.slice(0, 15).trim()}…` : mod.title;
    const nodeId = `custom-${mod.id}`;
    const parentNode = baseNodes.find((n) => n.id === parentId);

    customNodes.push({
      id: nodeId,
      label: mod.title,
      shortLabel: shortTitle,
      category: mod.topicCategory,
      track: parentNode?.track ?? 'multimodal-edge',
      tier: 5,
      x,
      y: tier5Y,
      estimatedMinutes: mod.estimatedMinutes,
      description: mod.description,
      isCustom: true,
      customModuleId: mod.id,
    });

    customEdges.push({ from: parentId, to: nodeId });
  });

  return {
    nodes: [...baseNodes, ...customNodes],
    edges: [...baseEdges, ...customEdges],
  };
}

/**
 * Computes all transitive prerequisites leading to targetId in topological order.
 */
export function traceLearningPath(
  targetId: string,
  nodes: KnowledgeNode[],
  edges: KnowledgeEdge[]
): LearningPathResult {
  const nodeMap = new Map(nodes.map((n) => [n.id, n]));
  const nodeIds = new Set<string>();
  const edgeKeys = new Set<string>();

  if (!nodeMap.has(targetId)) {
    return { nodeIds, edgeKeys, orderedNodes: [], totalMinutes: 0 };
  }

  const queue: string[] = [targetId];
  nodeIds.add(targetId);

  while (queue.length > 0) {
    const curr = queue.shift()!;
    for (const edge of edges) {
      if (edge.to === curr) {
        edgeKeys.add(`${edge.from}->${edge.to}`);
        if (!nodeIds.has(edge.from) && nodeMap.has(edge.from)) {
          nodeIds.add(edge.from);
          queue.push(edge.from);
        }
      }
    }
  }

  const orderedNodes = Array.from(nodeIds)
    .map((id) => nodeMap.get(id)!)
    .sort((a, b) => (a.tier !== b.tier ? a.tier - b.tier : a.x - b.x));

  const totalMinutes = orderedNodes.reduce((sum, n) => sum + (n.estimatedMinutes || 8), 0);

  return {
    nodeIds,
    edgeKeys,
    orderedNodes,
    totalMinutes,
  };
}

/**
 * Extracts the first fenced Python snippet from a lesson or linked coding challenge for Python Lab.
 */
export function extractFirstPythonCode(
  lessonId?: string,
  challengeId?: string
): string | null {
  if (lessonId) {
    const lesson = getLessonById(lessonId);
    if (lesson?.content) {
      const match = lesson.content.match(/```python\s*\n([\s\S]*?)```/i);
      if (match && match[1].trim()) {
        return match[1].trim();
      }
    }
  }

  if (challengeId) {
    const ch = CHALLENGES.find((c) => c.id === challengeId);
    if (ch && ch.mode === 'python' && ch.starterCode.trim()) {
      return ch.starterCode.trim();
    }
  }

  return null;
}
