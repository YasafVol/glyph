import ELK, { type ElkExtendedEdge, type ElkNode } from 'elkjs/lib/elk.bundled.js';
import type {
  GlyphDocument,
  GlyphGroup,
  GlyphNode,
  LayoutDirection,
  LayoutResult,
  Point,
  PortSide,
  PositionedGroup,
  PositionedNode,
  RoutedEdge,
} from '../model/types';

const elk = new ELK();

const DIRECTION_MAP: Record<LayoutDirection, string> = {
  TB: 'DOWN',
  LR: 'RIGHT',
  BT: 'UP',
  RL: 'LEFT',
};

export function wrapLabelLines(label: string, maxChars = 26): string[] {
  const words = label.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return [''];
  const lines: string[] = [];
  let current = words[0];
  for (let i = 1; i < words.length; i += 1) {
    if (current.length + 1 + words[i].length <= maxChars) {
      current += ` ${words[i]}`;
    } else {
      lines.push(current);
      current = words[i];
    }
  }
  lines.push(current);
  return lines;
}

export function measureNode(node: GlyphNode): { width: number; height: number } {
  if (node.size) {
    return {
      width: Math.max(60, Math.round(node.size.width)),
      height: Math.max(32, Math.round(node.size.height)),
    };
  }

  const kind = node.kind ?? 'process';
  const maxChars = kind === 'decision' ? 20 : 26;
  const lines = wrapLabelLines(node.label, maxChars);
  const longestLine = Math.max(...lines.map((l) => l.length), 4);
  const extraHeight = Math.max(0, lines.length - 1) * 16;
  const charWidth = 7.6;
  const boostW = node.importance === 'primary' ? 16 : 0;
  const boostH = node.importance === 'primary' ? 8 : 0;

  if (kind === 'decision') {
    const width = Math.min(260, Math.max(136, Math.round(longestLine * charWidth + 56)));
    return { width: width + boostW, height: 74 + extraHeight + boostH };
  }
  if (kind === 'start' || kind === 'end') {
    const width = Math.min(240, Math.max(118, Math.round(longestLine * charWidth + 44)));
    return { width: width + boostW, height: 46 + extraHeight + boostH };
  }
  if (kind === 'note') {
    const width = Math.min(250, Math.max(120, Math.round(longestLine * charWidth + 36)));
    return { width: width + boostW, height: 48 + extraHeight + boostH };
  }
  const width = Math.min(260, Math.max(136, Math.round(longestLine * charWidth + 44)));
  return { width: width + boostW, height: 52 + extraHeight + boostH };
}

export interface LayoutOptions {
  fanSharedAnchors?: boolean;
}

function projectPointOntoDiamond(node: PositionedNode, pt: Point): Point {
  if ((node.node.kind ?? 'process') !== 'decision') return pt;
  const cx = node.x + node.width / 2;
  const cy = node.y + node.height / 2;
  const hw = node.width / 2;
  const hh = node.height / 2;

  const eps = 3;
  if (Math.abs(pt.y - node.y) <= eps) {
    const ratio = Math.min(0.92, Math.abs(pt.x - cx) / hw);
    return { x: Math.round(pt.x), y: Math.round(cy - hh * (1 - ratio)) };
  }
  if (Math.abs(pt.y - (node.y + node.height)) <= eps) {
    const ratio = Math.min(0.92, Math.abs(pt.x - cx) / hw);
    return { x: Math.round(pt.x), y: Math.round(cy + hh * (1 - ratio)) };
  }
  if (Math.abs(pt.x - node.x) <= eps) {
    const ratio = Math.min(0.92, Math.abs(pt.y - cy) / hh);
    return { x: Math.round(cx - hw * (1 - ratio)), y: Math.round(pt.y) };
  }
  if (Math.abs(pt.x - (node.x + node.width)) <= eps) {
    const ratio = Math.min(0.92, Math.abs(pt.y - cy) / hh);
    return { x: Math.round(cx + hw * (1 - ratio)), y: Math.round(pt.y) };
  }
  return pt;
}

function getSideAnchor(
  node: PositionedNode,
  side: PortSide,
  slotIndex = 0,
  slotCount = 1,
): Point {
  // Distribute multiple edges along a shared side cleanly without hitting corners
  const t =
    slotCount <= 1
      ? 0.5
      : 0.25 + (0.5 * slotIndex) / Math.max(1, slotCount - 1);

  let pt: Point;
  switch (side) {
    case 'north':
      pt = { x: node.x + node.width * t, y: node.y };
      break;
    case 'south':
      pt = { x: node.x + node.width * t, y: node.y + node.height };
      break;
    case 'west':
      pt = { x: node.x, y: node.y + node.height * t };
      break;
    case 'east':
      pt = { x: node.x + node.width, y: node.y + node.height * t };
      break;
  }
  return projectPointOntoDiamond(node, pt);
}

function getSideNormal(side: PortSide): Point {
  switch (side) {
    case 'north':
      return { x: 0, y: -1 };
    case 'south':
      return { x: 0, y: 1 };
    case 'west':
      return { x: -1, y: 0 };
    case 'east':
      return { x: 1, y: 0 };
  }
}

function inferSides(
  from: PositionedNode,
  to: PositionedNode,
  direction: LayoutDirection,
): { sourceSide: PortSide; targetSide: PortSide } {
  const fc = { x: from.x + from.width / 2, y: from.y + from.height / 2 };
  const tc = { x: to.x + to.width / 2, y: to.y + to.height / 2 };
  const dx = tc.x - fc.x;
  const dy = tc.y - fc.y;

  const isHorizontalPref = direction === 'LR' || direction === 'RL';
  const useHorizontal = isHorizontalPref
    ? Math.abs(dx) >= Math.abs(dy) * 0.5
    : Math.abs(dx) > Math.abs(dy) * 1.4;

  if (useHorizontal) {
    return dx >= 0
      ? { sourceSide: 'east', targetSide: 'west' }
      : { sourceSide: 'west', targetSide: 'east' };
  }
  return dy >= 0
    ? { sourceSide: 'south', targetSide: 'north' }
    : { sourceSide: 'north', targetSide: 'south' };
}

function simplifyOrthogonal(points: Point[]): Point[] {
  const cleaned: Point[] = [];
  for (const p of points) {
    const rounded = { x: Math.round(p.x), y: Math.round(p.y) };
    const prev = cleaned[cleaned.length - 1];
    if (!prev || prev.x !== rounded.x || prev.y !== rounded.y) {
      cleaned.push(rounded);
    }
  }
  const result: Point[] = [];
  for (let i = 0; i < cleaned.length; i += 1) {
    if (i === 0 || i === cleaned.length - 1) {
      result.push(cleaned[i]);
      continue;
    }
    const a = result[result.length - 1];
    const b = cleaned[i];
    const c = cleaned[i + 1];
    const collinearX = a.x === b.x && b.x === c.x;
    const collinearY = a.y === b.y && b.y === c.y;
    if (!collinearX && !collinearY) {
      result.push(b);
    }
  }
  return result;
}

function segmentIntersectsBox(
  a: Point,
  b: Point,
  box: { minX: number; minY: number; maxX: number; maxY: number },
): boolean {
  const segMinX = Math.min(a.x, b.x);
  const segMaxX = Math.max(a.x, b.x);
  const segMinY = Math.min(a.y, b.y);
  const segMaxY = Math.max(a.y, b.y);
  if (
    segMaxX <= box.minX ||
    segMinX >= box.maxX ||
    segMaxY <= box.minY ||
    segMinY >= box.maxY
  ) {
    return false;
  }
  // Orthogonal segment inside box bounds
  return true;
}

function scoreRoute(
  points: Point[],
  obstacles: { minX: number; minY: number; maxX: number; maxY: number }[],
): number {
  let score = 0;
  for (let i = 0; i < points.length - 1; i += 1) {
    const a = points[i];
    const b = points[i + 1];
    score += Math.abs(b.x - a.x) + Math.abs(b.y - a.y);
    // Skip very first/last stub touching source/target boundary
    for (const box of obstacles) {
      if (segmentIntersectsBox(a, b, box)) {
        score += 10000;
      }
    }
  }
  score += Math.max(0, points.length - 2) * 28;
  return score;
}

function buildSideAnchoredRoute(
  from: PositionedNode,
  to: PositionedNode,
  direction: LayoutDirection,
  allNodes: PositionedNode[],
  explicitSourceSide?: PortSide,
  explicitTargetSide?: PortSide,
  sourceSlot: { index: number; count: number } = { index: 0, count: 1 },
  targetSlot: { index: number; count: number } = { index: 0, count: 1 },
): Point[] {
  const inferred = inferSides(from, to, direction);
  const sourceSide = explicitSourceSide ?? inferred.sourceSide;
  const targetSide = explicitTargetSide ?? inferred.targetSide;

  if (from.id === to.id) {
    const start = getSideAnchor(from, sourceSide);
    const n1 = getSideNormal(sourceSide);
    const end = getSideAnchor(to, targetSide === sourceSide ? 'south' : targetSide);
    const n2 = getSideNormal(targetSide === sourceSide ? 'south' : targetSide);
    const stub = 28;
    const p1 = { x: start.x + n1.x * stub, y: start.y + n1.y * stub };
    const p2 = { x: end.x + n2.x * stub, y: end.y + n2.y * stub };
    return simplifyOrthogonal([start, p1, { x: p1.x, y: p2.y }, p2, end]);
  }

  const start = getSideAnchor(from, sourceSide, sourceSlot.index, sourceSlot.count);
  const end = getSideAnchor(to, targetSide, targetSlot.index, targetSlot.count);
  const nStart = getSideNormal(sourceSide);
  const nEnd = getSideNormal(targetSide);

  const stub = 22;
  const s1 = { x: start.x + nStart.x * stub, y: start.y + nStart.y * stub };
  const e1 = { x: end.x + nEnd.x * stub, y: end.y + nEnd.y * stub };

  const pad = 14;
  const obstacles = allNodes
    .filter((n) => n.id !== from.id && n.id !== to.id)
    .map((n) => ({
      minX: n.x - pad,
      minY: n.y - pad,
      maxX: n.x + n.width + pad,
      maxY: n.y + n.height + pad,
    }));

  const allMinX = Math.min(...allNodes.map((n) => n.x)) - 32;
  const allMaxX = Math.max(...allNodes.map((n) => n.x + n.width)) + 32;
  const allMinY = Math.min(...allNodes.map((n) => n.y)) - 32;
  const allMaxY = Math.max(...allNodes.map((n) => n.y + n.height)) + 32;

  const localTop = Math.min(from.y, to.y) - 28;
  const localBottom = Math.max(from.y + from.height, to.y + to.height) + 28;
  const localLeft = Math.min(from.x, to.x) - 28;
  const localRight = Math.max(from.x + from.width, to.x + to.width) + 28;

  const startHoriz = sourceSide === 'east' || sourceSide === 'west';
  const endHoriz = targetSide === 'east' || targetSide === 'west';

  const candidates: Point[][] = [];

  if (sourceSide === targetSide) {
    const clearances = [0, 16, 32, 48, 72];
    if (sourceSide === 'north') {
      const baseRail = Math.min(s1.y, e1.y, from.y - stub, to.y - stub);
      const minX = Math.min(start.x, end.x);
      const maxX = Math.max(start.x, end.x);
      const rails = new Set<number>(clearances.map((c) => baseRail - c));
      for (const box of obstacles) {
        if (box.maxX > minX && box.minX < maxX && box.minY < baseRail) {
          rails.add(box.minY - 4);
        }
      }
      rails.add(Math.min(baseRail, allMinY));
      for (const railY of rails) {
        candidates.push(
          simplifyOrthogonal([start, { x: start.x, y: railY }, { x: end.x, y: railY }, end]),
        );
      }
    } else if (sourceSide === 'south') {
      const baseRail = Math.max(
        s1.y,
        e1.y,
        from.y + from.height + stub,
        to.y + to.height + stub,
      );
      const minX = Math.min(start.x, end.x);
      const maxX = Math.max(start.x, end.x);
      const rails = new Set<number>(clearances.map((c) => baseRail + c));
      for (const box of obstacles) {
        if (box.maxX > minX && box.minX < maxX && box.maxY > baseRail) {
          rails.add(box.maxY + 4);
        }
      }
      rails.add(Math.max(baseRail, allMaxY));
      for (const railY of rails) {
        candidates.push(
          simplifyOrthogonal([start, { x: start.x, y: railY }, { x: end.x, y: railY }, end]),
        );
      }
    } else if (sourceSide === 'west') {
      const baseRail = Math.min(s1.x, e1.x, from.x - stub, to.x - stub);
      const minY = Math.min(start.y, end.y);
      const maxY = Math.max(start.y, end.y);
      const rails = new Set<number>(clearances.map((c) => baseRail - c));
      for (const box of obstacles) {
        if (box.maxY > minY && box.minY < maxY && box.minX < baseRail) {
          rails.add(box.minX - 4);
        }
      }
      rails.add(Math.min(baseRail, allMinX));
      for (const railX of rails) {
        candidates.push(
          simplifyOrthogonal([start, { x: railX, y: start.y }, { x: railX, y: end.y }, end]),
        );
      }
    } else {
      const baseRail = Math.max(
        s1.x,
        e1.x,
        from.x + from.width + stub,
        to.x + to.width + stub,
      );
      const minY = Math.min(start.y, end.y);
      const maxY = Math.max(start.y, end.y);
      const rails = new Set<number>(clearances.map((c) => baseRail + c));
      for (const box of obstacles) {
        if (box.maxY > minY && box.minY < maxY && box.maxX > baseRail) {
          rails.add(box.maxX + 4);
        }
      }
      rails.add(Math.max(baseRail, allMaxX));
      for (const railX of rails) {
        candidates.push(
          simplifyOrthogonal([start, { x: railX, y: start.y }, { x: railX, y: end.y }, end]),
        );
      }
    }
  }

  if (startHoriz && endHoriz) {
    const midX = (s1.x + e1.x) / 2;
    const facing =
      (sourceSide === 'east' && targetSide === 'west' && s1.x <= e1.x) ||
      (sourceSide === 'west' && targetSide === 'east' && s1.x >= e1.x);
    if (facing) {
      candidates.push(
        simplifyOrthogonal([start, s1, { x: midX, y: s1.y }, { x: midX, y: e1.y }, e1, end]),
      );
    }
    for (const y of [localTop, localBottom, allMinY, allMaxY]) {
      candidates.push(
        simplifyOrthogonal([start, s1, { x: s1.x, y }, { x: e1.x, y }, e1, end]),
      );
    }
  } else if (!startHoriz && !endHoriz) {
    const midY = (s1.y + e1.y) / 2;
    const facing =
      (sourceSide === 'south' && targetSide === 'north' && s1.y <= e1.y) ||
      (sourceSide === 'north' && targetSide === 'south' && s1.y >= e1.y);
    if (facing) {
      candidates.push(
        simplifyOrthogonal([start, s1, { x: s1.x, y: midY }, { x: e1.x, y: midY }, e1, end]),
      );
    }
    for (const x of [localRight, localLeft, allMaxX, allMinX]) {
      candidates.push(
        simplifyOrthogonal([start, s1, { x, y: s1.y }, { x, y: e1.y }, e1, end]),
      );
    }
  } else if (startHoriz && !endHoriz) {
    candidates.push(simplifyOrthogonal([start, s1, { x: e1.x, y: s1.y }, e1, end]));
    candidates.push(
      simplifyOrthogonal([start, s1, { x: s1.x, y: e1.y }, e1, end]),
    );
    for (const y of [localTop, localBottom, allMinY, allMaxY]) {
      candidates.push(
        simplifyOrthogonal([start, s1, { x: s1.x, y }, { x: e1.x, y }, e1, end]),
      );
    }
  } else {
    candidates.push(simplifyOrthogonal([start, s1, { x: s1.x, y: e1.y }, e1, end]));
    candidates.push(
      simplifyOrthogonal([start, s1, { x: e1.x, y: s1.y }, e1, end]),
    );
    for (const x of [localLeft, localRight, allMinX, allMaxX]) {
      candidates.push(
        simplifyOrthogonal([start, s1, { x, y: s1.y }, { x, y: e1.y }, e1, end]),
      );
    }
  }

  let best = candidates[0];
  let bestScore = scoreRoute(best, obstacles);
  for (let i = 1; i < candidates.length; i += 1) {
    const s = scoreRoute(candidates[i], obstacles);
    if (s < bestScore) {
      bestScore = s;
      best = candidates[i];
    }
  }
  return best;
}

function computePolylineMidpoint(points: Point[]): Point | undefined {
  if (points.length === 0) return undefined;
  if (points.length === 1) return points[0];

  let total = 0;
  const segLengths: number[] = [];
  for (let i = 0; i < points.length - 1; i += 1) {
    const len = Math.hypot(
      points[i + 1].x - points[i].x,
      points[i + 1].y - points[i].y,
    );
    segLengths.push(len);
    total += len;
  }

  if (total === 0) return points[0];
  let target = total / 2;
  for (let i = 0; i < segLengths.length; i += 1) {
    if (target <= segLengths[i]) {
      const t = segLengths[i] === 0 ? 0 : target / segLengths[i];
      return {
        x: points[i].x + (points[i + 1].x - points[i].x) * t,
        y: points[i].y + (points[i + 1].y - points[i].y) * t,
      };
    }
    target -= segLengths[i];
  }
  return points[Math.floor(points.length / 2)];
}

function computeBestLabelPosition(
  points: Point[],
  label: string,
  allNodes: PositionedNode[],
): Point | undefined {
  if (points.length < 2) return computePolylineMidpoint(points);
  const halfW = label.length * 3.8 + 10;
  const halfH = 12;

  let bestPt: Point | undefined;
  let bestScore = -Infinity;

  for (let i = 0; i < points.length - 1; i += 1) {
    const a = points[i];
    const b = points[i + 1];
    const len = Math.hypot(b.x - a.x, b.y - a.y);
    if (len < 20) continue;

    for (const frac of [0.5, 0.35, 0.65]) {
      const mx = a.x + (b.x - a.x) * frac;
      const my = a.y + (b.y - a.y) * frac;
      let overlapsNode = false;
      for (const n of allNodes) {
        if (
          mx + halfW > n.x - 6 &&
          mx - halfW < n.x + n.width + 6 &&
          my + halfH > n.y - 6 &&
          my - halfH < n.y + n.height + 6
        ) {
          overlapsNode = true;
          break;
        }
      }
      const centerBonus = frac === 0.5 ? 20 : 0;
      const score = len + centerBonus - (overlapsNode ? 10000 : 0);
      if (score > bestScore) {
        bestScore = score;
        bestPt = { x: Math.round(mx), y: Math.round(my) };
      }
    }
  }

  return bestPt ?? computePolylineMidpoint(points);
}

export async function layoutDocument(
  doc: GlyphDocument,
  options: LayoutOptions = {},
): Promise<LayoutResult> {
  const fanSharedAnchors = options.fanSharedAnchors ?? true;
  const direction: LayoutDirection = doc.layout?.direction ?? 'TB';
  const nodeSpacing = doc.layout?.nodeSpacing ?? 40;
  const rankSpacing = doc.layout?.rankSpacing ?? 60;

  const nodeMap = new Map<string, GlyphNode>();
  doc.nodes.forEach((n) => nodeMap.set(n.id, n));

  const groupMap = new Map<string, GlyphGroup>();
  (doc.groups ?? []).forEach((g) => groupMap.set(g.id, g));

  const validGroupParent = new Map<string, string>();
  for (const group of doc.groups ?? []) {
    if (!group.parent || !groupMap.has(group.parent) || group.parent === group.id) {
      continue;
    }
    const visited = new Set<string>([group.id]);
    let cur: string | undefined = group.parent;
    let hasCycle = false;
    while (cur) {
      if (visited.has(cur)) {
        hasCycle = true;
        break;
      }
      visited.add(cur);
      cur = groupMap.get(cur)?.parent;
    }
    if (!hasCycle) {
      validGroupParent.set(group.id, group.parent);
    }
  }

  function findLowestCommonGroup(
    groupA?: string,
    groupB?: string,
  ): string | undefined {
    if (!groupA || !groupB) return undefined;
    if (!groupMap.has(groupA) || !groupMap.has(groupB)) return undefined;
    const ancestorsA = new Set<string>();
    let cur: string | undefined = groupA;
    while (cur) {
      ancestorsA.add(cur);
      cur = validGroupParent.get(cur);
    }
    cur = groupB;
    while (cur) {
      if (ancestorsA.has(cur)) return cur;
      cur = validGroupParent.get(cur);
    }
    return undefined;
  }

  const hasNumericRank = doc.nodes.some((n) => typeof n.rank === 'number');
  const hasFeedbackEdge = doc.edges.some((e) => e.role === 'feedback');

  const elkGroupNodes = new Map<string, ElkNode>();
  for (const group of doc.groups ?? []) {
    elkGroupNodes.set(group.id, {
      id: `group:${group.id}`,
      children: [],
      layoutOptions: {
        'elk.padding': '[top=36,left=20,bottom=20,right=20]',
        'elk.spacing.nodeNode': String(nodeSpacing),
        'elk.layered.spacing.nodeNodeBetweenLayers': String(rankSpacing),
        'elk.direction': DIRECTION_MAP[direction],
      },
    });
  }

  const topLevelChildren: ElkNode[] = [];

  for (const node of doc.nodes) {
    const { width, height } = measureNode(node);
    const nodeLayoutOptions: Record<string, string> = {};
    if (node.rank === 'first') {
      nodeLayoutOptions['elk.layered.layering.layerConstraint'] = 'FIRST';
    } else if (node.rank === 'last') {
      nodeLayoutOptions['elk.layered.layering.layerConstraint'] = 'LAST';
    } else if (typeof node.rank === 'number') {
      nodeLayoutOptions['elk.partitioning.partition'] = String(node.rank);
    }

    const elkNode: ElkNode = {
      id: node.id,
      width,
      height,
      ...(Object.keys(nodeLayoutOptions).length > 0
        ? { layoutOptions: nodeLayoutOptions }
        : {}),
    };
    if (node.group && elkGroupNodes.has(node.group)) {
      elkGroupNodes.get(node.group)!.children!.push(elkNode);
    } else {
      topLevelChildren.push(elkNode);
    }
  }

  for (const group of doc.groups ?? []) {
    const elkGroup = elkGroupNodes.get(group.id)!;
    const parentId = validGroupParent.get(group.id);
    if (parentId && elkGroupNodes.has(parentId)) {
      elkGroupNodes.get(parentId)!.children!.push(elkGroup);
    } else {
      topLevelChildren.push(elkGroup);
    }
  }

  const elkEdges: ElkExtendedEdge[] = doc.edges.map((edge) => ({
    id: edge.id,
    sources: [edge.source],
    targets: [edge.target],
    ...(hasFeedbackEdge
      ? {
          layoutOptions: {
            'elk.layered.priority.direction':
              edge.role === 'feedback' ? '0' : '10',
          },
        }
      : {}),
    ...(edge.label
      ? {
          labels: [
            {
              text: edge.label,
              width: Math.max(32, edge.label.length * 7 + 12),
              height: 20,
            },
          ],
        }
      : {}),
  }));

  const graph: ElkNode = {
    id: 'root',
    layoutOptions: {
      'elk.algorithm': 'layered',
      'elk.direction': DIRECTION_MAP[direction],
      'elk.spacing.nodeNode': String(nodeSpacing),
      'elk.layered.spacing.nodeNodeBetweenLayers': String(rankSpacing),
      'elk.edgeRouting': 'ORTHOGONAL',
      'elk.hierarchyHandling': 'INCLUDE_CHILDREN',
      'elk.padding': '[top=36,left=36,bottom=36,right=36]',
      'elk.layered.considerModelOrder.strategy': 'NODES_AND_EDGES',
      'elk.layered.crossingMinimization.strategy': 'LAYER_SWEEP',
      'elk.layered.nodePlacement.strategy': 'BRANDES_KOEPF',
      'elk.layered.cycleBreaking.strategy': hasFeedbackEdge
        ? 'GREEDY_MODEL_ORDER'
        : 'DEPTH_FIRST',
      ...(hasNumericRank ? { 'elk.partitioning.activate': 'true' } : {}),
    },
    children: topLevelChildren,
    edges: elkEdges,
  };

  const laidOut = await elk.layout(graph);

  // Shift ELK's Y-down output upward by its total height so all auto-laid-out
  // nodes sit in Quadrant I (+X, +Y in Cartesian Y-up coordinates).
  const elkTotalHeight = Math.round(laidOut.height ?? 300);
  const yShift = -elkTotalHeight;

  const positionedNodesMap = new Map<string, PositionedNode>();
  const positionedGroups: PositionedGroup[] = [];
  const containerOffsets = new Map<string, Point>();

  function walk(parent: ElkNode, offsetX: number, offsetY: number) {
    for (const child of parent.children ?? []) {
      const absX = Math.round((child.x ?? 0) + offsetX);
      const absY = Math.round((child.y ?? 0) + offsetY);

      if (child.id.startsWith('group:')) {
        const groupId = child.id.slice('group:'.length);
        const group = groupMap.get(groupId);
        containerOffsets.set(child.id, { x: absX, y: absY });
        if (group) {
          positionedGroups.push({
            id: groupId,
            group,
            x: absX,
            y: absY,
            width: Math.round(child.width ?? 160),
            height: Math.round(child.height ?? 100),
          });
        }
        walk(child, absX, absY);
      } else {
        const node = nodeMap.get(child.id);
        if (node) {
          const isPinned = Boolean(node.pinned && node.position);
          const finalX = isPinned ? Math.round(node.position!.x) : absX;
          // Canonical position.y uses Cartesian Y-up; SVG space is Y-down
          const finalY = isPinned ? Math.round(-node.position!.y) : absY;
          positionedNodesMap.set(node.id, {
            id: node.id,
            node,
            x: finalX,
            y: finalY,
            width: Math.round(child.width ?? measureNode(node).width),
            height: Math.round(child.height ?? measureNode(node).height),
            pinned: isPinned,
          });
        }
      }
    }
  }

  walk(laidOut, 0, yShift);

  // If any member of a group (or nested child group) is pinned, expand/adjust the group bounds bottom-up
  const adjustedGroups = new Set<string>();
  for (let i = positionedGroups.length - 1; i >= 0; i -= 1) {
    const pg = positionedGroups[i];
    const memberNodes = Array.from(positionedNodesMap.values()).filter(
      (pn) => pn.node.group === pg.id,
    );
    const childGroups = positionedGroups.filter(
      (cg) => validGroupParent.get(cg.id) === pg.id,
    );
    const hasPinned =
      memberNodes.some((m) => m.pinned) ||
      childGroups.some((cg) => adjustedGroups.has(cg.id));
    const boxes = [...memberNodes, ...childGroups];
    if (hasPinned && boxes.length > 0) {
      const minX = Math.min(...boxes.map((b) => b.x)) - 20;
      const minY = Math.min(...boxes.map((b) => b.y)) - 36;
      const maxX = Math.max(...boxes.map((b) => b.x + b.width)) + 20;
      const maxY = Math.max(...boxes.map((b) => b.y + b.height)) + 20;
      pg.x = Math.round(minX);
      pg.y = Math.round(minY);
      pg.width = Math.round(maxX - minX);
      pg.height = Math.round(maxY - minY);
      adjustedGroups.add(pg.id);
    }
  }

  // Extract routed edges (and re-route any edge incident to a pinned node)
  const elkEdgeMap = new Map<string, { edge: ElkExtendedEdge; offset: Point }>();
  function collectEdges(parent: ElkNode, offsetX: number, offsetY: number) {
    for (const edge of parent.edges ?? []) {
      elkEdgeMap.set(edge.id, { edge, offset: { x: offsetX, y: offsetY } });
    }
    for (const child of parent.children ?? []) {
      if (child.id.startsWith('group:')) {
        const off = containerOffsets.get(child.id) ?? { x: offsetX, y: offsetY };
        collectEdges(child, off.x, off.y);
      }
    }
  }
  collectEdges(laidOut, 0, yShift);

  // Pre-compute shared side anchor slots for custom-routed edges
  const allPositionedNodes = Array.from(positionedNodesMap.values());
  const sideBuckets = new Map<string, string[]>();
  const edgeSides = new Map<
    string,
    { sourceSide: PortSide; targetSide: PortSide; custom: boolean }
  >();

  for (const edge of doc.edges) {
    const sourceNode = positionedNodesMap.get(edge.source);
    const targetNode = positionedNodesMap.get(edge.target);
    if (!sourceNode || !targetNode) continue;
    const hasExplicitSides = Boolean(edge.sourceSide || edge.targetSide);
    const hasWaypoints = Boolean(edge.waypoints && edge.waypoints.length > 0);
    const usesPinned = sourceNode.pinned || targetNode.pinned;
    const inferred = inferSides(sourceNode, targetNode, direction);
    const sourceSide = edge.sourceSide ?? inferred.sourceSide;
    const targetSide = edge.targetSide ?? inferred.targetSide;
    const custom = hasExplicitSides || hasWaypoints || usesPinned;
    edgeSides.set(edge.id, { sourceSide, targetSide, custom });

    if (fanSharedAnchors && custom) {
      const sKey = `${edge.source}:${sourceSide}`;
      const tKey = `${edge.target}:${targetSide}`;
      sideBuckets.set(sKey, [...(sideBuckets.get(sKey) ?? []), `s:${edge.id}`]);
      sideBuckets.set(tKey, [...(sideBuckets.get(tKey) ?? []), `t:${edge.id}`]);
    }
  }

  const routedEdges: RoutedEdge[] = [];
  for (const edge of doc.edges) {
    const sourceNode = positionedNodesMap.get(edge.source);
    const targetNode = positionedNodesMap.get(edge.target);
    if (!sourceNode || !targetNode) continue;

    let points: Point[] = [];
    const meta = edgeSides.get(edge.id)!;

    if (edge.waypoints && edge.waypoints.length > 0) {
      const sBucket = sideBuckets.get(`${edge.source}:${meta.sourceSide}`) ?? [];
      const tBucket = sideBuckets.get(`${edge.target}:${meta.targetSide}`) ?? [];
      const sIdx = Math.max(0, sBucket.indexOf(`s:${edge.id}`));
      const tIdx = Math.max(0, tBucket.indexOf(`t:${edge.id}`));
      const startPt = getSideAnchor(
        sourceNode,
        meta.sourceSide,
        fanSharedAnchors ? sIdx : 0,
        fanSharedAnchors ? Math.max(1, sBucket.length) : 1,
      );
      const endPt = getSideAnchor(
        targetNode,
        meta.targetSide,
        fanSharedAnchors ? tIdx : 0,
        fanSharedAnchors ? Math.max(1, tBucket.length) : 1,
      );
      points = [
        startPt,
        ...edge.waypoints.map((wp) => ({ x: Math.round(wp.x), y: Math.round(-wp.y) })),
        endPt,
      ];
    } else if (!meta.custom) {
      const found = elkEdgeMap.get(edge.id);
      const section = found?.edge.sections?.[0];
      if (section) {
        const commonGroup = findLowestCommonGroup(
          sourceNode.node.group,
          targetNode.node.group,
        );
        const groupOffset = commonGroup
          ? containerOffsets.get(`group:${commonGroup}`)
          : undefined;
        const ox = groupOffset ? groupOffset.x : found!.offset.x;
        const oy = groupOffset ? groupOffset.y : found!.offset.y;
        points.push({ x: section.startPoint.x + ox, y: section.startPoint.y + oy });
        for (const bp of section.bendPoints ?? []) {
          points.push({ x: bp.x + ox, y: bp.y + oy });
        }
        points.push({ x: section.endPoint.x + ox, y: section.endPoint.y + oy });

        // Project ELK endpoints onto diamond polygon edges if source/target is a decision diamond
        if (points.length >= 2) {
          points[0] = projectPointOntoDiamond(sourceNode, points[0]);
          points[points.length - 1] = projectPointOntoDiamond(
            targetNode,
            points[points.length - 1],
          );
        }
      }
    }

    if (points.length < 2) {
      const sBucket = sideBuckets.get(`${edge.source}:${meta.sourceSide}`) ?? [];
      const tBucket = sideBuckets.get(`${edge.target}:${meta.targetSide}`) ?? [];
      const sIdx = Math.max(0, sBucket.indexOf(`s:${edge.id}`));
      const tIdx = Math.max(0, tBucket.indexOf(`t:${edge.id}`));

      points = buildSideAnchoredRoute(
        sourceNode,
        targetNode,
        direction,
        allPositionedNodes,
        edge.sourceSide,
        edge.targetSide,
        fanSharedAnchors
          ? { index: sIdx, count: Math.max(1, sBucket.length) }
          : { index: 0, count: 1 },
        fanSharedAnchors
          ? { index: tIdx, count: Math.max(1, tBucket.length) }
          : { index: 0, count: 1 },
      );
    }

    routedEdges.push({
      id: edge.id,
      edge,
      points,
      sourceSide: meta.sourceSide,
      targetSide: meta.targetSide,
      labelPosition: edge.label
        ? computeBestLabelPosition(points, edge.label, allPositionedNodes)
        : undefined,
    });
  }

  const nodes = doc.nodes
    .map((n) => positionedNodesMap.get(n.id))
    .filter((n): n is PositionedNode => Boolean(n));

  // Compute overall bounding box
  let maxX = laidOut.width ?? 600;
  let maxY = laidOut.height ?? 400;
  for (const n of nodes) {
    maxX = Math.max(maxX, n.x + n.width + 48);
    maxY = Math.max(maxY, n.y + n.height + 48);
  }
  for (const g of positionedGroups) {
    maxX = Math.max(maxX, g.x + g.width + 48);
    maxY = Math.max(maxY, g.y + g.height + 48);
  }

  return {
    width: Math.max(400, Math.round(maxX)),
    height: Math.max(300, Math.round(maxY)),
    nodes,
    edges: routedEdges,
    groups: positionedGroups,
  };
}
