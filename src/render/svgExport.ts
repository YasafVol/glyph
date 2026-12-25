import { wrapLabelLines } from '../layout/elkLayout';
import type {
  EdgeRoutingStyle,
  GlyphDocument,
  LayoutResult,
  NodeKind,
  Point,
  PortSide,
  PositionedNode,
  RenderStyle,
  RoutedEdge,
} from '../model/types';
import {
  buildRoughEdgePaths,
  buildRoughGroupPaths,
  buildRoughNodePaths,
  type RoughPathSpec,
} from './roughRenderer';

function escapeXml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

export function pointsToSvgPath(points: Point[]): string {
  if (points.length === 0) return '';
  if (points.length === 1) return `M ${points[0].x} ${points[0].y}`;
  const [first, ...rest] = points;
  return `M ${Math.round(first.x)} ${Math.round(first.y)} ${rest
    .map((p) => `L ${Math.round(p.x)} ${Math.round(p.y)}`)
    .join(' ')}`;
}

export function pointsToRoundedPath(points: Point[], radius = 10): string {
  if (points.length <= 2) return pointsToSvgPath(points);

  const parts: string[] = [`M ${Math.round(points[0].x)} ${Math.round(points[0].y)}`];
  for (let i = 1; i < points.length - 1; i += 1) {
    const prev = points[i - 1];
    const curr = points[i];
    const next = points[i + 1];

    const v1x = curr.x - prev.x;
    const v1y = curr.y - prev.y;
    const v2x = next.x - curr.x;
    const v2y = next.y - curr.y;

    const len1 = Math.hypot(v1x, v1y);
    const len2 = Math.hypot(v2x, v2y);

    if (len1 < 1 || len2 < 1) {
      parts.push(`L ${Math.round(curr.x)} ${Math.round(curr.y)}`);
      continue;
    }

    const r = Math.min(radius, len1 / 2, len2 / 2);
    const p1x = curr.x - (v1x / len1) * r;
    const p1y = curr.y - (v1y / len1) * r;
    const p2x = curr.x + (v2x / len2) * r;
    const p2y = curr.y + (v2y / len2) * r;

    parts.push(`L ${p1x.toFixed(1)} ${p1y.toFixed(1)}`);
    parts.push(`Q ${curr.x.toFixed(1)} ${curr.y.toFixed(1)} ${p2x.toFixed(1)} ${p2y.toFixed(1)}`);
  }

  const last = points[points.length - 1];
  parts.push(`L ${Math.round(last.x)} ${Math.round(last.y)}`);
  return parts.join(' ');
}

function sideNormal(side: PortSide): Point {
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

export function pointsToCurvedPath(
  points: Point[],
  sourceSide: PortSide,
  targetSide: PortSide,
  hasWaypoints = false,
): string {
  if (points.length < 2) return pointsToSvgPath(points);

  if (!hasWaypoints) {
    const start = points[0];
    const end = points[points.length - 1];
    const dist = Math.hypot(end.x - start.x, end.y - start.y);
    const handle = Math.min(130, Math.max(38, dist * 0.4));
    const n1 = sideNormal(sourceSide);
    const n2 = sideNormal(targetSide);
    const c1 = { x: start.x + n1.x * handle, y: start.y + n1.y * handle };
    const c2 = { x: end.x + n2.x * handle, y: end.y + n2.y * handle };
    return `M ${start.x.toFixed(1)} ${start.y.toFixed(1)} C ${c1.x.toFixed(1)} ${c1.y.toFixed(1)}, ${c2.x.toFixed(1)} ${c2.y.toFixed(1)}, ${end.x.toFixed(1)} ${end.y.toFixed(1)}`;
  }

  // Smooth quadratic midpoint spline through user waypoints
  const parts: string[] = [`M ${points[0].x.toFixed(1)} ${points[0].y.toFixed(1)}`];
  if (points.length === 2) {
    parts.push(`L ${points[1].x.toFixed(1)} ${points[1].y.toFixed(1)}`);
    return parts.join(' ');
  }
  for (let i = 1; i < points.length - 1; i += 1) {
    const curr = points[i];
    const next = points[i + 1];
    const midX = (curr.x + next.x) / 2;
    const midY = (curr.y + next.y) / 2;
    parts.push(
      `Q ${curr.x.toFixed(1)} ${curr.y.toFixed(1)} ${midX.toFixed(1)} ${midY.toFixed(1)}`,
    );
  }
  const last = points[points.length - 1];
  parts.push(`L ${last.x.toFixed(1)} ${last.y.toFixed(1)}`);
  return parts.join(' ');
}

export function buildEdgePath(
  re: RoutedEdge,
  routing: EdgeRoutingStyle = 'orthogonal',
): string {
  const hasWaypoints = Boolean(re.edge.waypoints && re.edge.waypoints.length > 0);
  if (routing === 'curved') {
    return pointsToCurvedPath(re.points, re.sourceSide, re.targetSide, hasWaypoints);
  }
  return pointsToRoundedPath(re.points, 10);
}

export function getNodePalette(kind: NodeKind = 'process'): {
  fill: string;
  stroke: string;
  text: string;
} {
  switch (kind) {
    case 'start':
      return { fill: '#ecfdf5', stroke: '#10b981', text: '#065f46' };
    case 'end':
      return { fill: '#fef2f2', stroke: '#ef4444', text: '#991b1b' };
    case 'decision':
      return { fill: '#eff6ff', stroke: '#3b82f6', text: '#1e3a8a' };
    case 'io':
      return { fill: '#f5f3ff', stroke: '#8b5cf6', text: '#4c1d95' };
    case 'note':
      return { fill: '#fffbeb', stroke: '#f59e0b', text: '#78350f' };
    case 'process':
    default:
      return { fill: '#ffffff', stroke: '#64748b', text: '#0f172a' };
  }
}

function roughSpecsToXml(specs: RoughPathSpec[]): string {
  return specs
    .map(
      (s) =>
        `<path d="${escapeXml(s.d)}" fill="${escapeXml(s.fill)}" stroke="${escapeXml(s.stroke)}" stroke-width="${s.strokeWidth}"${s.strokeDasharray ? ` stroke-dasharray="${s.strokeDasharray}"` : ''} />`,
    )
    .join('\n    ');
}

function renderNodeHaloXml(
  pn: PositionedNode,
  stroke: string,
): string {
  const kind = pn.node.kind ?? 'process';
  const { x, y, width, height } = pn;
  const pad = 4;
  if (kind === 'decision') {
    const cx = x + width / 2;
    const cy = y + height / 2;
    const pts = `${cx},${y - pad} ${x + width + pad},${cy} ${cx},${y + height + pad} ${x - pad},${cy}`;
    return `<polygon points="${pts}" fill="none" stroke="${escapeXml(stroke)}" stroke-width="1.5" stroke-opacity="0.3" />`;
  }
  if (kind === 'io') {
    const skew = 14;
    const pts = `${x + skew - pad},${y - pad} ${x + width + pad},${y - pad} ${x + width - skew + pad},${y + height + pad} ${x - pad},${y + height + pad}`;
    return `<polygon points="${pts}" fill="none" stroke="${escapeXml(stroke)}" stroke-width="1.5" stroke-opacity="0.3" />`;
  }
  if (kind === 'start' || kind === 'end') {
    const r = (height + pad * 2) / 2;
    return `<rect x="${x - pad}" y="${y - pad}" width="${width + pad * 2}" height="${height + pad * 2}" rx="${r}" ry="${r}" fill="none" stroke="${escapeXml(stroke)}" stroke-width="1.5" stroke-opacity="0.3" />`;
  }
  const rx = kind === 'note' ? 9 : 11;
  return `<rect x="${x - pad}" y="${y - pad}" width="${width + pad * 2}" height="${height + pad * 2}" rx="${rx}" fill="none" stroke="${escapeXml(stroke)}" stroke-width="1.5" stroke-opacity="0.3" />`;
}

function renderNodeShapeXml(
  pn: PositionedNode,
  renderStyle: RenderStyle,
  accent?: string,
): string {
  const kind = pn.node.kind ?? 'process';
  const importance = pn.node.importance ?? 'normal';
  const palette = getNodePalette(kind);
  const fill = pn.node.style?.fill ?? palette.fill;
  const stroke =
    pn.node.style?.stroke ??
    (importance === 'primary' && accent ? accent : palette.stroke);
  const { x, y, width, height } = pn;

  const baseStrokeWidth =
    kind === 'start' || kind === 'end' ? 1.8 : kind === 'note' ? 1.5 : 1.6;
  const strokeWidth =
    importance === 'primary'
      ? 2.6
      : importance === 'secondary'
        ? 1.1
        : baseStrokeWidth;

  const haloXml =
    importance === 'primary' ? `${renderNodeHaloXml(pn, stroke)}\n    ` : '';

  if (renderStyle === 'sketch') {
    return `${haloXml}${roughSpecsToXml(buildRoughNodePaths(pn, fill, stroke, strokeWidth, false))}`;
  }

  if (kind === 'decision') {
    const cx = x + width / 2;
    const cy = y + height / 2;
    const pts = `${cx},${y} ${x + width},${cy} ${cx},${y + height} ${x},${cy}`;
    return `${haloXml}<polygon points="${pts}" fill="${escapeXml(fill)}" stroke="${escapeXml(stroke)}" stroke-width="${strokeWidth}" />`;
  }
  if (kind === 'io') {
    const skew = 14;
    const pts = `${x + skew},${y} ${x + width},${y} ${x + width - skew},${y + height} ${x},${y + height}`;
    return `${haloXml}<polygon points="${pts}" fill="${escapeXml(fill)}" stroke="${escapeXml(stroke)}" stroke-width="${strokeWidth}" />`;
  }
  if (kind === 'start' || kind === 'end') {
    const r = height / 2;
    return `${haloXml}<rect x="${x}" y="${y}" width="${width}" height="${height}" rx="${r}" ry="${r}" fill="${escapeXml(fill)}" stroke="${escapeXml(stroke)}" stroke-width="${strokeWidth}" />`;
  }
  if (kind === 'note') {
    return `${haloXml}<rect x="${x}" y="${y}" width="${width}" height="${height}" rx="6" fill="${escapeXml(fill)}" stroke="${escapeXml(stroke)}" stroke-width="${strokeWidth}" stroke-dasharray="5 3" />`;
  }
  return `${haloXml}<rect x="${x}" y="${y}" width="${width}" height="${height}" rx="8" fill="${escapeXml(fill)}" stroke="${escapeXml(stroke)}" stroke-width="${strokeWidth}" />`;
}

export interface SvgExportOptions {
  renderStyle?: RenderStyle;
  edgeRouting?: EdgeRoutingStyle;
}

export function buildStandaloneSvg(
  doc: GlyphDocument,
  layout: LayoutResult,
  options: SvgExportOptions = {},
): string {
  const renderStyle = options.renderStyle ?? 'clean';
  const edgeRouting = options.edgeRouting ?? doc.layout?.edgeRouting ?? 'orthogonal';
  const fontFamily =
    renderStyle === 'sketch'
      ? "'Comic Sans MS', 'Bradley Hand', 'Segoe Print', cursive, sans-serif"
      : 'system-ui, -apple-system, sans-serif';

  let minX = 0;
  let minY = 0;
  let maxX = layout.width;
  let maxY = layout.height;

  const allX: number[] = [];
  const allY: number[] = [];
  for (const n of layout.nodes) {
    allX.push(n.x, n.x + n.width);
    allY.push(n.y, n.y + n.height);
  }
  for (const g of layout.groups) {
    allX.push(g.x, g.x + g.width);
    allY.push(g.y, g.y + g.height);
  }
  for (const e of layout.edges) {
    for (const p of e.points) {
      allX.push(p.x);
      allY.push(p.y);
    }
    if (e.labelPosition) {
      const halfW = e.edge.label
        ? Math.max(40, e.edge.label.length * 3.8 + 8)
        : 40;
      allX.push(e.labelPosition.x - halfW, e.labelPosition.x + halfW);
      allY.push(e.labelPosition.y - 12, e.labelPosition.y + 12);
    }
  }
  if (allX.length > 0 && allY.length > 0) {
    minX = Math.floor(Math.min(...allX) - 32);
    minY = Math.floor(Math.min(...allY) - 32);
    maxX = Math.ceil(Math.max(...allX) + 32);
    maxY = Math.ceil(Math.max(...allY) + 32);
  }

  const vbW = Math.max(200, maxX - minX);
  const vbH = Math.max(160, maxY - minY);

  const accent = doc.theme?.accent;

  const groupsXml = layout.groups
    .map((g) => {
      const groupKind = g.group.kind ?? 'cluster';
      const isBoundary = groupKind === 'boundary';
      const isZone = groupKind === 'zone';
      const fill = isZone ? 'rgba(226, 232, 240, 0.35)' : '#f8fafc';
      const stroke = isBoundary
        ? '#64748b'
        : isZone
          ? '#cbd5e1'
          : '#cbd5e1';
      const sketchStroke = isBoundary
        ? '#64748b'
        : isZone
          ? '#cbd5e1'
          : '#94a3b8';
      const strokeWidth = isBoundary ? 1.8 : isZone ? 1.1 : 1.4;
      const strokeDasharray = isBoundary ? '8 4' : isZone ? '2 3' : '4 3';
      const sketchDash = isBoundary ? '8 4' : isZone ? '2 3' : '5 4';
      const labelWeight = isBoundary ? '700' : '600';
      const kindAttr = g.group.kind
        ? ` data-group-kind="${escapeXml(g.group.kind)}"`
        : '';

      const boxXml =
        renderStyle === 'sketch'
          ? roughSpecsToXml(
              buildRoughGroupPaths(
                g.id,
                g.x,
                g.y,
                g.width,
                g.height,
                sketchStroke,
                strokeWidth,
                fill,
                sketchDash,
              ),
            )
          : `<rect x="${g.x}" y="${g.y}" width="${g.width}" height="${g.height}" rx="10" fill="${escapeXml(fill)}" stroke="${escapeXml(stroke)}" stroke-width="${strokeWidth}" stroke-dasharray="${strokeDasharray}" />`;
      return `  <g data-group-id="${escapeXml(g.id)}"${kindAttr}>
    ${boxXml}
    <text x="${g.x + 12}" y="${g.y + 20}" font-family="${fontFamily}" font-size="11" font-weight="${labelWeight}" fill="#475569">${escapeXml(g.group.label)}</text>
  </g>`;
    })
    .join('\n');

  const edgesXml = layout.edges
    .map((re) => {
      const d = buildEdgePath(re, edgeRouting);
      const effectiveKind =
        re.edge.kind ??
        (re.edge.role === 'feedback'
          ? 'dashed'
          : re.edge.role === 'async'
            ? 'dotted'
            : undefined);
      const dash =
        effectiveKind === 'dashed'
          ? '6 4'
          : effectiveKind === 'dotted'
            ? '2 4'
            : undefined;
      const markerEnd =
        re.edge.marker === 'inhibit'
          ? 'url(#glyph-inhibit)'
          : 'url(#glyph-arrow)';
      const roleAttr = re.edge.role
        ? ` data-role="${escapeXml(re.edge.role)}"`
        : '';
      const markerAttr = re.edge.marker
        ? ` data-marker="${escapeXml(re.edge.marker)}"`
        : '';
      const edgePathXml =
        renderStyle === 'sketch'
          ? buildRoughEdgePaths(re.id, d, '#64748b', 1.6, dash)
              .map(
                (s, idx, arr) =>
                  `<path d="${escapeXml(s.d)}" fill="none" stroke="${escapeXml(s.stroke)}" stroke-width="${s.strokeWidth}"${s.strokeDasharray ? ` stroke-dasharray="${s.strokeDasharray}"` : ''}${idx === arr.length - 1 ? ` marker-end="${markerEnd}"` : ''} />`,
              )
              .join('\n    ')
          : `<path d="${d}" fill="none" stroke="#64748b" stroke-width="1.6"${dash ? ` stroke-dasharray="${dash}"` : ''} marker-end="${markerEnd}" />`;
      const labelXml =
        re.edge.label && re.labelPosition
          ? `\n    <rect x="${Math.round(re.labelPosition.x - (re.edge.label.length * 3.8 + 8))}" y="${Math.round(re.labelPosition.y - 10)}" width="${Math.round(re.edge.label.length * 7.6 + 16)}" height="20" rx="4" fill="#ffffff" stroke="#e2e8f0" stroke-width="1" />
    <text x="${Math.round(re.labelPosition.x)}" y="${Math.round(re.labelPosition.y + 4)}" text-anchor="middle" font-family="${fontFamily}" font-size="11" font-weight="500" fill="#334155">${escapeXml(re.edge.label)}</text>`
          : '';
      return `  <g data-edge-id="${escapeXml(re.id)}"${roleAttr}${markerAttr}>
    ${edgePathXml}${labelXml}
  </g>`;
    })
    .join('\n');

  const nodesXml = layout.nodes
    .map((pn) => {
      const importance = pn.node.importance;
      const palette = getNodePalette(pn.node.kind);
      const textColor =
        pn.node.style?.textColor ??
        (importance === 'secondary' ? '#64748b' : palette.text);
      const fontWeight = importance === 'primary' ? '700' : '500';
      const importanceAttr = importance
        ? ` data-importance="${escapeXml(importance)}"`
        : '';
      const opacityAttr = importance === 'secondary' ? ' opacity="0.8"' : '';
      const metaXml = pn.node.description
        ? `\n    <title>${escapeXml(pn.node.label)}</title>\n    <desc>${escapeXml(pn.node.description)}</desc>`
        : '';
      const cx = Math.round(pn.x + pn.width / 2);
      const maxChars = (pn.node.kind ?? 'process') === 'decision' ? 20 : 26;
      const lines = wrapLabelLines(pn.node.label, maxChars);
      const lineHeight = 16;
      const startY = Math.round(
        pn.y + pn.height / 2 - ((lines.length - 1) * lineHeight) / 2 + 4,
      );
      const tspans = lines
        .map(
          (line, i) =>
            `<tspan x="${cx}" dy="${i === 0 ? 0 : lineHeight}">${escapeXml(line)}</tspan>`,
        )
        .join('');
      return `  <g data-node-id="${escapeXml(pn.id)}"${importanceAttr}${opacityAttr}>${metaXml}
    ${renderNodeShapeXml(pn, renderStyle, accent)}
    <text x="${cx}" y="${startY}" text-anchor="middle" font-family="${fontFamily}" font-size="12.5" font-weight="${fontWeight}" fill="${escapeXml(textColor)}">${tspans}</text>
  </g>`;
    })
    .join('\n');

  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" viewBox="${minX} ${minY} ${vbW} ${vbH}" width="${vbW}" height="${vbH}">
  <title>${escapeXml(doc.title)}</title>
  <defs>
    <marker id="glyph-arrow" viewBox="0 0 10 10" refX="10" refY="5" markerWidth="6.5" markerHeight="6.5" orient="auto-start-reverse">
      <path d="M 1 1.5 L 9 5 L 1 8.5 z" fill="#64748b" />
    </marker>
    <marker id="glyph-inhibit" viewBox="0 0 10 14" refX="6" refY="7" markerWidth="7" markerHeight="10" orient="auto-start-reverse">
      <line x1="3" y1="1.5" x2="3" y2="12.5" stroke="#64748b" stroke-width="2.4" stroke-linecap="round" />
    </marker>
  </defs>
  <rect x="${minX}" y="${minY}" width="${vbW}" height="${vbH}" fill="#ffffff" />
${groupsXml}
${edgesXml}
${nodesXml}
</svg>
`;
}
