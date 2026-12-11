import type {
  GlyphDocument,
  LayoutResult,
  NodeKind,
  Point,
  PositionedNode,
} from '../model/types';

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

function renderNodeShapeXml(pn: PositionedNode): string {
  const kind = pn.node.kind ?? 'process';
  const palette = getNodePalette(kind);
  const fill = pn.node.style?.fill ?? palette.fill;
  const stroke = pn.node.style?.stroke ?? palette.stroke;
  const { x, y, width, height } = pn;

  if (kind === 'decision') {
    const cx = x + width / 2;
    const cy = y + height / 2;
    const pts = `${cx},${y} ${x + width},${cy} ${cx},${y + height} ${x},${cy}`;
    return `<polygon points="${pts}" fill="${escapeXml(fill)}" stroke="${escapeXml(stroke)}" stroke-width="1.6" />`;
  }
  if (kind === 'io') {
    const skew = 14;
    const pts = `${x + skew},${y} ${x + width},${y} ${x + width - skew},${y + height} ${x},${y + height}`;
    return `<polygon points="${pts}" fill="${escapeXml(fill)}" stroke="${escapeXml(stroke)}" stroke-width="1.6" />`;
  }
  if (kind === 'start' || kind === 'end') {
    const r = height / 2;
    return `<rect x="${x}" y="${y}" width="${width}" height="${height}" rx="${r}" ry="${r}" fill="${escapeXml(fill)}" stroke="${escapeXml(stroke)}" stroke-width="1.8" />`;
  }
  if (kind === 'note') {
    return `<rect x="${x}" y="${y}" width="${width}" height="${height}" rx="6" fill="${escapeXml(fill)}" stroke="${escapeXml(stroke)}" stroke-width="1.5" stroke-dasharray="5 3" />`;
  }
  return `<rect x="${x}" y="${y}" width="${width}" height="${height}" rx="8" fill="${escapeXml(fill)}" stroke="${escapeXml(stroke)}" stroke-width="1.6" />`;
}

export function buildStandaloneSvg(
  doc: GlyphDocument,
  layout: LayoutResult,
): string {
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
  if (allX.length > 0 && allY.length > 0) {
    minX = Math.floor(Math.min(...allX) - 32);
    minY = Math.floor(Math.min(...allY) - 32);
    maxX = Math.ceil(Math.max(...allX) + 32);
    maxY = Math.ceil(Math.max(...allY) + 32);
  }

  const vbW = Math.max(200, maxX - minX);
  const vbH = Math.max(160, maxY - minY);

  const groupsXml = layout.groups
    .map(
      (g) => `  <g data-group-id="${escapeXml(g.id)}">
    <rect x="${g.x}" y="${g.y}" width="${g.width}" height="${g.height}" rx="10" fill="#f8fafc" stroke="#cbd5e1" stroke-width="1.4" stroke-dasharray="4 3" />
    <text x="${g.x + 12}" y="${g.y + 20}" font-family="system-ui, -apple-system, sans-serif" font-size="11" font-weight="600" fill="#475569">${escapeXml(g.group.label)}</text>
  </g>`,
    )
    .join('\n');

  const edgesXml = layout.edges
    .map((re) => {
      const d = pointsToSvgPath(re.points);
      const dash =
        re.edge.kind === 'dashed'
          ? ' stroke-dasharray="6 4"'
          : re.edge.kind === 'dotted'
            ? ' stroke-dasharray="2 4"'
            : '';
      const labelXml =
        re.edge.label && re.labelPosition
          ? `\n    <rect x="${Math.round(re.labelPosition.x - (re.edge.label.length * 3.8 + 8))}" y="${Math.round(re.labelPosition.y - 10)}" width="${Math.round(re.edge.label.length * 7.6 + 16)}" height="20" rx="4" fill="#ffffff" stroke="#e2e8f0" stroke-width="1" />
    <text x="${Math.round(re.labelPosition.x)}" y="${Math.round(re.labelPosition.y + 4)}" text-anchor="middle" font-family="system-ui, -apple-system, sans-serif" font-size="11" font-weight="500" fill="#334155">${escapeXml(re.edge.label)}</text>`
          : '';
      return `  <g data-edge-id="${escapeXml(re.id)}">
    <path d="${d}" fill="none" stroke="#64748b" stroke-width="1.6"${dash} marker-end="url(#glyph-arrow)" />${labelXml}
  </g>`;
    })
    .join('\n');

  const nodesXml = layout.nodes
    .map((pn) => {
      const palette = getNodePalette(pn.node.kind);
      const textColor = pn.node.style?.textColor ?? palette.text;
      const cx = Math.round(pn.x + pn.width / 2);
      const cy = Math.round(pn.y + pn.height / 2 + 4);
      return `  <g data-node-id="${escapeXml(pn.id)}">
    ${renderNodeShapeXml(pn)}
    <text x="${cx}" y="${cy}" text-anchor="middle" font-family="system-ui, -apple-system, sans-serif" font-size="12.5" font-weight="600" fill="${escapeXml(textColor)}">${escapeXml(pn.node.label)}</text>
  </g>`;
    })
    .join('\n');

  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" viewBox="${minX} ${minY} ${vbW} ${vbH}" width="${vbW}" height="${vbH}">
  <title>${escapeXml(doc.title)}</title>
  <defs>
    <marker id="glyph-arrow" viewBox="0 0 10 10" refX="8.5" refY="5" markerWidth="6.5" markerHeight="6.5" orient="auto-start-reverse">
      <path d="M 1 1.5 L 9 5 L 1 8.5 z" fill="#64748b" />
    </marker>
  </defs>
  <rect x="${minX}" y="${minY}" width="${vbW}" height="${vbH}" fill="#ffffff" />
${groupsXml}
${edgesXml}
${nodesXml}
</svg>
`;
}
