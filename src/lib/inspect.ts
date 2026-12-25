import type {
  GlyphDocument,
  LayoutResult,
  Point,
  PositionedNode,
} from '../model/types';

export type InspectionIssueKind =
  | 'node-overlap'
  | 'edge-crossing'
  | 'edge-node-hit'
  | 'label-overlap'
  | 'pinned-outside-group'
  | 'orphan-node';

export type InspectionIssueSeverity = 'error' | 'warning' | 'info';

export interface InspectionIssue {
  kind: InspectionIssueKind;
  severity: InspectionIssueSeverity;
  message: string;
  ids: string[];
}

export interface InspectedNode {
  id: string;
  label: string;
  x: number;
  y: number;
  width: number;
  height: number;
  pinned: boolean;
  group?: string;
  svgBounds: {
    x: number;
    y: number;
    width: number;
    height: number;
  };
}

export interface LayoutInspectionMetrics {
  nodeCount: number;
  edgeCount: number;
  groupCount: number;
  pinnedCount: number;
  nodeOverlapCount: number;
  edgeCrossingCount: number;
  edgeNodeHitCount: number;
  labelOverlapCount: number;
  pinnedOutsideGroupCount: number;
}

export interface LayoutInspection {
  canvas: {
    width: number;
    height: number;
    aspectRatio: number;
  };
  nodes: InspectedNode[];
  metrics: LayoutInspectionMetrics;
  issues: InspectionIssue[];
  summary: string;
}

interface Box {
  x: number;
  y: number;
  width: number;
  height: number;
}

const NODE_OVERLAP_TOLERANCE = 2;
const EDGE_NODE_INSET = 2;
const SHARED_ENDPOINT_EPS = 1;
const PINNED_GROUP_GAP_THRESHOLD = 180;
const CANVAS_PADDING = 32;

function boxesOverlap(a: Box, b: Box, tolerance = 0): boolean {
  return (
    a.x < b.x + b.width - tolerance &&
    a.x + a.width > b.x + tolerance &&
    a.y < b.y + b.height - tolerance &&
    a.y + a.height > b.y + tolerance
  );
}

function pointsClose(a: Point, b: Point, eps = SHARED_ENDPOINT_EPS): boolean {
  return Math.abs(a.x - b.x) <= eps && Math.abs(a.y - b.y) <= eps;
}

function cross(o: Point, a: Point, b: Point): number {
  return (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x);
}

function segmentsProperlyIntersect(
  a1: Point,
  a2: Point,
  b1: Point,
  b2: Point,
): boolean {
  if (
    pointsClose(a1, b1) ||
    pointsClose(a1, b2) ||
    pointsClose(a2, b1) ||
    pointsClose(a2, b2)
  ) {
    return false;
  }

  const eps = 1e-6;
  const d1 = cross(b1, b2, a1);
  const d2 = cross(b1, b2, a2);
  const d3 = cross(a1, a2, b1);
  const d4 = cross(a1, a2, b2);

  return (
    ((d1 > eps && d2 < -eps) || (d1 < -eps && d2 > eps)) &&
    ((d3 > eps && d4 < -eps) || (d3 < -eps && d4 > eps))
  );
}

function segmentIntersectsBoxInterior(
  a: Point,
  b: Point,
  box: Box,
  inset = EDGE_NODE_INSET,
): boolean {
  const minX = box.x + inset;
  const minY = box.y + inset;
  const maxX = box.x + box.width - inset;
  const maxY = box.y + box.height - inset;
  if (maxX <= minX || maxY <= minY) return false;

  const dx = b.x - a.x;
  const dy = b.y - a.y;
  let t0 = 0;
  let t1 = 1;

  const p = [-dx, dx, -dy, dy];
  const q = [a.x - minX, maxX - a.x, a.y - minY, maxY - a.y];

  for (let i = 0; i < 4; i += 1) {
    if (p[i] === 0) {
      if (q[i] <= 0) return false;
    } else {
      const r = q[i] / p[i];
      if (p[i] < 0) {
        if (r > t1) return false;
        if (r > t0) t0 = r;
      } else {
        if (r < t0) return false;
        if (r < t1) t1 = r;
      }
    }
  }

  return t1 - t0 > 1e-6;
}

function boxGap(a: Box, b: Box): number {
  const dx = Math.max(0, b.x - (a.x + a.width), a.x - (b.x + b.width));
  const dy = Math.max(0, b.y - (a.y + a.height), a.y - (b.y + b.height));
  return Math.hypot(dx, dy);
}

function estimateLabelBox(pos: Point, label: string): Box {
  // Matches computeBestLabelPosition sizing in src/layout/elkLayout.ts
  const halfW = label.length * 3.8 + 10;
  const halfH = 12;
  return {
    x: pos.x - halfW,
    y: pos.y - halfH,
    width: halfW * 2,
    height: halfH * 2,
  };
}

function toCartesianY(svgY: number): number {
  const y = -svgY;
  return Object.is(y, -0) ? 0 : y;
}

function computeCanvasBounds(layout: LayoutResult): {
  width: number;
  height: number;
  aspectRatio: number;
} {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;

  const include = (x: number, y: number) => {
    if (x < minX) minX = x;
    if (y < minY) minY = y;
    if (x > maxX) maxX = x;
    if (y > maxY) maxY = y;
  };

  for (const n of layout.nodes) {
    include(n.x, n.y);
    include(n.x + n.width, n.y + n.height);
  }
  for (const g of layout.groups) {
    include(g.x, g.y);
    include(g.x + g.width, g.y + g.height);
  }
  for (const e of layout.edges) {
    for (const p of e.points) {
      include(p.x, p.y);
    }
  }

  let width: number;
  let height: number;
  if (Number.isFinite(minX) && Number.isFinite(minY)) {
    width = Math.ceil(maxX + CANVAS_PADDING) - Math.floor(minX - CANVAS_PADDING);
    height = Math.ceil(maxY + CANVAS_PADDING) - Math.floor(minY - CANVAS_PADDING);
  } else {
    width = layout.width;
    height = layout.height;
  }

  const aspectRatio =
    height > 0 ? Math.round((width / height) * 100) / 100 : 0;

  return { width, height, aspectRatio };
}

function buildSummary(
  metrics: LayoutInspectionMetrics,
  issues: InspectionIssue[],
): string {
  const errorCount = issues.filter((i) => i.severity === 'error').length;
  const warningCount = issues.filter((i) => i.severity === 'warning').length;
  const infoCount = issues.filter((i) => i.severity === 'info').length;

  if (errorCount === 0 && warningCount === 0) {
    const infoSuffix = infoCount > 0 ? ` (${infoCount} info)` : '';
    return `Clean layout: ${metrics.nodeCount} nodes, ${metrics.edgeCount} edges, 0 errors, 0 warnings${infoSuffix}.`;
  }

  const parts: string[] = [];
  if (metrics.nodeOverlapCount > 0) {
    parts.push(`${metrics.nodeOverlapCount} node overlap(s)`);
  }
  if (metrics.edgeNodeHitCount > 0) {
    parts.push(`${metrics.edgeNodeHitCount} edge-node hit(s)`);
  }
  if (metrics.edgeCrossingCount > 0) {
    parts.push(`${metrics.edgeCrossingCount} edge crossing(s)`);
  }
  if (metrics.labelOverlapCount > 0) {
    parts.push(`${metrics.labelOverlapCount} label overlap(s)`);
  }
  if (metrics.pinnedOutsideGroupCount > 0) {
    parts.push(`${metrics.pinnedOutsideGroupCount} pinned outside group`);
  }

  return `${errorCount} error(s), ${warningCount} warning(s) across ${metrics.nodeCount} nodes and ${metrics.edgeCount} edges: ${parts.join(', ')}.`;
}

export function inspectLayout(
  doc: GlyphDocument,
  layout: LayoutResult,
): LayoutInspection {
  const issues: InspectionIssue[] = [];

  const nodes: InspectedNode[] = layout.nodes.map((n) => ({
    id: n.id,
    label: n.node.label,
    x: n.x,
    y: toCartesianY(n.y),
    width: n.width,
    height: n.height,
    pinned: n.pinned,
    ...(n.node.group ? { group: n.node.group } : {}),
    svgBounds: {
      x: n.x,
      y: n.y,
      width: n.width,
      height: n.height,
    },
  }));

  // 1. Node overlaps
  let nodeOverlapCount = 0;
  for (let i = 0; i < layout.nodes.length; i += 1) {
    for (let j = i + 1; j < layout.nodes.length; j += 1) {
      const a = layout.nodes[i];
      const b = layout.nodes[j];
      if (boxesOverlap(a, b, NODE_OVERLAP_TOLERANCE)) {
        nodeOverlapCount += 1;
        issues.push({
          kind: 'node-overlap',
          severity: 'error',
          message: `Nodes "${a.id}" and "${b.id}" overlap.`,
          ids: [a.id, b.id],
        });
      }
    }
  }

  // 2. Edge crossings
  let edgeCrossingCount = 0;
  for (let i = 0; i < layout.edges.length; i += 1) {
    const e1 = layout.edges[i];
    for (let j = i + 1; j < layout.edges.length; j += 1) {
      const e2 = layout.edges[j];
      let crossed = false;
      for (let s1 = 0; s1 < e1.points.length - 1 && !crossed; s1 += 1) {
        for (let s2 = 0; s2 < e2.points.length - 1 && !crossed; s2 += 1) {
          if (
            segmentsProperlyIntersect(
              e1.points[s1],
              e1.points[s1 + 1],
              e2.points[s2],
              e2.points[s2 + 1],
            )
          ) {
            crossed = true;
          }
        }
      }
      if (crossed) {
        edgeCrossingCount += 1;
        issues.push({
          kind: 'edge-crossing',
          severity: 'warning',
          message: `Edges "${e1.id}" and "${e2.id}" cross.`,
          ids: [e1.id, e2.id],
        });
      }
    }
  }

  // 3. Edge-node hits (edge passing through a non-endpoint node)
  let edgeNodeHitCount = 0;
  for (const edge of layout.edges) {
    for (const node of layout.nodes) {
      if (node.id === edge.edge.source || node.id === edge.edge.target) {
        continue;
      }
      let hit = false;
      for (let s = 0; s < edge.points.length - 1; s += 1) {
        if (segmentIntersectsBoxInterior(edge.points[s], edge.points[s + 1], node)) {
          hit = true;
          break;
        }
      }
      if (hit) {
        edgeNodeHitCount += 1;
        issues.push({
          kind: 'edge-node-hit',
          severity: 'error',
          message: `Edge "${edge.id}" passes through node "${node.id}".`,
          ids: [edge.id, node.id],
        });
      }
    }
  }

  // 4. Label overlaps (label vs non-endpoint node, label vs label)
  let labelOverlapCount = 0;
  const labelEntries = layout.edges
    .filter((e) => Boolean(e.edge.label && e.labelPosition))
    .map((e) => ({
      id: e.id,
      source: e.edge.source,
      target: e.edge.target,
      box: estimateLabelBox(e.labelPosition!, e.edge.label!),
    }));

  for (const entry of labelEntries) {
    for (const node of layout.nodes) {
      if (node.id === entry.source || node.id === entry.target) {
        continue;
      }
      if (boxesOverlap(entry.box, node, 0)) {
        labelOverlapCount += 1;
        issues.push({
          kind: 'label-overlap',
          severity: 'warning',
          message: `Label on edge "${entry.id}" overlaps node "${node.id}".`,
          ids: [entry.id, node.id],
        });
      }
    }
  }

  for (let i = 0; i < labelEntries.length; i += 1) {
    for (let j = i + 1; j < labelEntries.length; j += 1) {
      const a = labelEntries[i];
      const b = labelEntries[j];
      if (boxesOverlap(a.box, b.box, 0)) {
        labelOverlapCount += 1;
        issues.push({
          kind: 'label-overlap',
          severity: 'warning',
          message: `Labels on edges "${a.id}" and "${b.id}" overlap.`,
          ids: [a.id, b.id],
        });
      }
    }
  }

  // 5. Pinned nodes far outside their declared group siblings
  let pinnedOutsideGroupCount = 0;
  const membersByGroup = new Map<string, PositionedNode[]>();
  for (const node of layout.nodes) {
    const groupId = node.node.group;
    if (!groupId) continue;
    const list = membersByGroup.get(groupId) ?? [];
    list.push(node);
    membersByGroup.set(groupId, list);
  }

  for (const node of layout.nodes) {
    if (!node.pinned || !node.node.group) continue;
    const groupId = node.node.group;
    const siblings = (membersByGroup.get(groupId) ?? []).filter(
      (s) => s.id !== node.id,
    );
    if (siblings.length === 0) continue;

    const minX = Math.min(...siblings.map((s) => s.x));
    const minY = Math.min(...siblings.map((s) => s.y));
    const maxX = Math.max(...siblings.map((s) => s.x + s.width));
    const maxY = Math.max(...siblings.map((s) => s.y + s.height));
    const siblingBox: Box = {
      x: minX,
      y: minY,
      width: maxX - minX,
      height: maxY - minY,
    };

    const gap = Math.round(boxGap(node, siblingBox));
    if (gap > PINNED_GROUP_GAP_THRESHOLD) {
      pinnedOutsideGroupCount += 1;
      issues.push({
        kind: 'pinned-outside-group',
        severity: 'warning',
        message: `Pinned node "${node.id}" sits ${gap}px away from its siblings in group "${groupId}".`,
        ids: [node.id, groupId],
      });
    }
  }

  // 6. Orphan nodes (0 incident edges, excluding note nodes)
  const connected = new Set<string>();
  for (const edge of doc.edges) {
    connected.add(edge.source);
    connected.add(edge.target);
  }
  for (const edge of layout.edges) {
    connected.add(edge.edge.source);
    connected.add(edge.edge.target);
  }

  for (const node of layout.nodes) {
    const kind = node.node.kind ?? 'process';
    if (!connected.has(node.id) && kind !== 'note') {
      issues.push({
        kind: 'orphan-node',
        severity: 'info',
        message: `Node "${node.id}" has no incident edges.`,
        ids: [node.id],
      });
    }
  }

  const metrics: LayoutInspectionMetrics = {
    nodeCount: layout.nodes.length,
    edgeCount: layout.edges.length,
    groupCount: layout.groups.length,
    pinnedCount: layout.nodes.filter((n) => n.pinned).length,
    nodeOverlapCount,
    edgeCrossingCount,
    edgeNodeHitCount,
    labelOverlapCount,
    pinnedOutsideGroupCount,
  };

  return {
    canvas: computeCanvasBounds(layout),
    nodes,
    metrics,
    issues,
    summary: buildSummary(metrics, issues),
  };
}
