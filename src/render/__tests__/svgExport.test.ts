import { describe, expect, it } from 'vitest';
import glycolysisPinned from '../../../examples/glycolysis-pinned.glyph.json';
import { layoutDocument } from '../../layout/elkLayout';
import type { GlyphDocument, LayoutResult } from '../../model/types';
import { buildStandaloneSvg } from '../svgExport';

function makeFixture(overrides?: Partial<GlyphDocument>): {
  doc: GlyphDocument;
  layout: LayoutResult;
} {
  const baseDoc: GlyphDocument = {
    version: '0.1',
    title: 'Semantic Test Diagram',
    theme: {
      accent: '#7c3aed',
    },
    groups: [
      { id: 'g-boundary', label: 'Boundary Box', kind: 'boundary' },
      { id: 'g-zone', label: 'Zone Area', kind: 'zone' },
      { id: 'g-cluster', label: 'Cluster Default', kind: 'cluster' },
      { id: 'g-implicit', label: 'Implicit Group' },
    ],
    nodes: [
      {
        id: 'n-primary',
        label: 'Primary Core',
        kind: 'process',
        importance: 'primary',
        description: 'Main orchestrator node',
      },
      {
        id: 'n-primary-custom-stroke',
        label: 'Custom Stroke',
        kind: 'decision',
        importance: 'primary',
        style: { stroke: '#dc2626' },
      },
      {
        id: 'n-secondary',
        label: 'Helper Node',
        kind: 'process',
        importance: 'secondary',
      },
      {
        id: 'n-normal',
        label: 'Normal Node',
        kind: 'process',
      },
    ],
    edges: [
      {
        id: 'e-feedback',
        source: 'n-primary',
        target: 'n-normal',
        role: 'feedback',
      },
      {
        id: 'e-async',
        source: 'n-primary',
        target: 'n-secondary',
        role: 'async',
      },
      {
        id: 'e-inhibit',
        source: 'n-secondary',
        target: 'n-primary',
        marker: 'inhibit',
      },
      {
        id: 'e-override',
        source: 'n-normal',
        target: 'n-secondary',
        role: 'feedback',
        kind: 'dotted',
        marker: 'arrow',
      },
    ],
  };

  const doc: GlyphDocument = { ...baseDoc, ...overrides };

  const layout: LayoutResult = {
    width: 800,
    height: 600,
    groups: [
      {
        id: 'g-boundary',
        group: doc.groups![0],
        x: 20,
        y: 20,
        width: 240,
        height: 160,
      },
      {
        id: 'g-zone',
        group: doc.groups![1],
        x: 280,
        y: 20,
        width: 240,
        height: 160,
      },
      {
        id: 'g-cluster',
        group: doc.groups![2],
        x: 20,
        y: 200,
        width: 240,
        height: 160,
      },
      {
        id: 'g-implicit',
        group: doc.groups![3],
        x: 280,
        y: 200,
        width: 240,
        height: 160,
      },
    ],
    nodes: [
      {
        id: 'n-primary',
        node: doc.nodes[0],
        x: 40,
        y: 60,
        width: 140,
        height: 60,
        pinned: false,
      },
      {
        id: 'n-primary-custom-stroke',
        node: doc.nodes[1],
        x: 300,
        y: 60,
        width: 140,
        height: 80,
        pinned: false,
      },
      {
        id: 'n-secondary',
        node: doc.nodes[2],
        x: 40,
        y: 240,
        width: 140,
        height: 60,
        pinned: false,
      },
      {
        id: 'n-normal',
        node: doc.nodes[3],
        x: 300,
        y: 240,
        width: 140,
        height: 60,
        pinned: false,
      },
    ],
    edges: [
      {
        id: 'e-feedback',
        edge: doc.edges[0],
        points: [
          { x: 180, y: 90 },
          { x: 300, y: 270 },
        ],
        sourceSide: 'east',
        targetSide: 'west',
      },
      {
        id: 'e-async',
        edge: doc.edges[1],
        points: [
          { x: 110, y: 120 },
          { x: 110, y: 240 },
        ],
        sourceSide: 'south',
        targetSide: 'north',
      },
      {
        id: 'e-inhibit',
        edge: doc.edges[2],
        points: [
          { x: 90, y: 240 },
          { x: 90, y: 120 },
        ],
        sourceSide: 'north',
        targetSide: 'south',
      },
      {
        id: 'e-override',
        edge: doc.edges[3],
        points: [
          { x: 300, y: 270 },
          { x: 180, y: 270 },
        ],
        sourceSide: 'west',
        targetSide: 'east',
      },
    ],
  };

  return { doc, layout };
}

function getGroupBlock(svg: string, attr: string, value: string): string {
  const regex = new RegExp(`<g[^>]*${attr}="${value}"[^>]*>[\\s\\S]*?<\\/g>`);
  const match = svg.match(regex);
  expect(match, `expected <g ${attr}="${value}"> to exist`).not.toBeNull();
  return match![0];
}

describe('buildStandaloneSvg semantic rendering', () => {
  describe.each(['clean', 'sketch'] as const)('renderStyle=%s', (renderStyle) => {
    it('renders node importance, theme accent, and descriptions', () => {
      const { doc, layout } = makeFixture();
      const svg = buildStandaloneSvg(doc, layout, { renderStyle });

      const primary = getGroupBlock(svg, 'data-node-id', 'n-primary');
      expect(primary).toContain('data-importance="primary"');
      expect(primary).toContain('stroke-width="2.6"');
      expect(primary).toContain('stroke="#7c3aed"');
      expect(primary).toContain('stroke-opacity="0.3"');
      expect(primary).toContain('font-weight="700"');
      expect(primary).toContain('<title>Primary Core</title>');
      expect(primary).toContain('<desc>Main orchestrator node</desc>');

      const customPrimary = getGroupBlock(svg, 'data-node-id', 'n-primary-custom-stroke');
      expect(customPrimary).toContain('data-importance="primary"');
      expect(customPrimary).toContain('stroke="#dc2626"');
      expect(customPrimary).not.toContain('stroke="#7c3aed"');
      expect(customPrimary).not.toContain('<desc>');

      const secondary = getGroupBlock(svg, 'data-node-id', 'n-secondary');
      expect(secondary).toContain('data-importance="secondary"');
      expect(secondary).toContain('opacity="0.8"');
      expect(secondary).toContain('stroke-width="1.1"');
      expect(secondary).toContain('fill="#64748b"');
      expect(secondary).toContain('font-weight="500"');

      const normal = getGroupBlock(svg, 'data-node-id', 'n-normal');
      expect(normal).not.toContain('data-importance=');
      expect(normal).not.toContain('opacity="0.8"');
      expect(normal).toContain('stroke-width="1.6"');
      expect(normal).toContain('font-weight="500"');
    });

    it('renders edge roles, explicit kind overrides, and inhibit markers', () => {
      const { doc, layout } = makeFixture();
      const svg = buildStandaloneSvg(doc, layout, { renderStyle });

      expect(svg).toContain('<marker id="glyph-arrow"');
      expect(svg).toContain('refX="10" refY="5"');
      expect(svg).toContain('<marker id="glyph-inhibit"');
      expect(svg).toContain('viewBox="0 0 10 14" refX="6" refY="7"');
      expect(svg).toContain('x1="3" y1="1.5" x2="3" y2="12.5"');
      expect(svg).toContain('stroke-width="2.4" stroke-linecap="round"');

      const feedback = getGroupBlock(svg, 'data-edge-id', 'e-feedback');
      expect(feedback).toContain('data-role="feedback"');
      expect(feedback).toContain('stroke-dasharray="6 4"');
      expect(feedback).toContain('marker-end="url(#glyph-arrow)"');

      const asyncEdge = getGroupBlock(svg, 'data-edge-id', 'e-async');
      expect(asyncEdge).toContain('data-role="async"');
      expect(asyncEdge).toContain('stroke-dasharray="2 4"');

      const inhibit = getGroupBlock(svg, 'data-edge-id', 'e-inhibit');
      expect(inhibit).toContain('data-marker="inhibit"');
      expect(inhibit).toContain('marker-end="url(#glyph-inhibit)"');
      expect(inhibit).not.toContain('marker-end="url(#glyph-arrow)"');

      const override = getGroupBlock(svg, 'data-edge-id', 'e-override');
      expect(override).toContain('data-role="feedback"');
      expect(override).toContain('data-marker="arrow"');
      expect(override).toContain('stroke-dasharray="2 4"');
    });

    it('renders group kinds with distinct styling', () => {
      const { doc, layout } = makeFixture();
      const svg = buildStandaloneSvg(doc, layout, { renderStyle });

      const boundary = getGroupBlock(svg, 'data-group-id', 'g-boundary');
      expect(boundary).toContain('data-group-kind="boundary"');
      expect(boundary).toContain('stroke-dasharray="8 4"');
      expect(boundary).toContain('stroke-width="1.8"');
      expect(boundary).toContain('font-weight="700"');

      const zone = getGroupBlock(svg, 'data-group-id', 'g-zone');
      expect(zone).toContain('data-group-kind="zone"');
      expect(zone).toContain('rgba(226, 232, 240, 0.35)');
      expect(zone).toContain('stroke-width="1.1"');

      const cluster = getGroupBlock(svg, 'data-group-id', 'g-cluster');
      expect(cluster).toContain('data-group-kind="cluster"');
      expect(cluster).toContain('stroke-width="1.4"');

      const implicit = getGroupBlock(svg, 'data-group-id', 'g-implicit');
      expect(implicit).not.toContain('data-group-kind=');
      expect(implicit).toContain('stroke-width="1.4"');
    });
  });
});

function parseViewBox(svg: string): { x: number; y: number; width: number; height: number } {
  const match = svg.match(/viewBox="([^"]+)"/);
  expect(match, 'expected SVG to have a viewBox attribute').not.toBeNull();
  const [x, y, width, height] = match![1].split(/\s+/).map(Number);
  return { x, y, width, height };
}

describe('buildStandaloneSvg viewBox bounds', () => {
  it('encloses out-of-bounds edge waypoints and edge labels with padding', () => {
    const doc: GlyphDocument = {
      version: '0.1',
      title: 'Out-of-bounds Edge Test',
      nodes: [
        { id: 'a', label: 'A' },
        { id: 'b', label: 'B' },
      ],
      edges: [
        {
          id: 'e-detour',
          source: 'a',
          target: 'b',
          label: 'High feedback arc',
        },
      ],
    };

    const layout: LayoutResult = {
      width: 400,
      height: 300,
      groups: [],
      nodes: [
        { id: 'a', node: doc.nodes[0], x: 50, y: 100, width: 100, height: 50, pinned: false },
        { id: 'b', node: doc.nodes[1], x: 250, y: 100, width: 100, height: 50, pinned: false },
      ],
      edges: [
        {
          id: 'e-detour',
          edge: doc.edges[0],
          points: [
            { x: 100, y: 100 },
            { x: -120, y: -200 },
            { x: 600, y: 450 },
            { x: 300, y: 100 },
          ],
          labelPosition: { x: 200, y: -210 },
          sourceSide: 'north',
          targetSide: 'north',
        },
      ],
    };

    const svg = buildStandaloneSvg(doc, layout);
    const vb = parseViewBox(svg);
    const vbMaxX = vb.x + vb.width;
    const vbMaxY = vb.y + vb.height;

    expect(vb.x).toBeLessThanOrEqual(-120 - 32);
    expect(vbMaxX).toBeGreaterThanOrEqual(600 + 32);
    expect(vbMaxY).toBeGreaterThanOrEqual(450 + 32);
    // Label center is y=-210, half-height 12 => top -222, plus 32px padding => -254
    expect(vb.y).toBeLessThanOrEqual(-210 - 12 - 32);
  });

  it('encloses all edge waypoints and label positions for glycolysis-pinned', async () => {
    const doc = glycolysisPinned as GlyphDocument;
    const layout = await layoutDocument(doc);
    const svg = buildStandaloneSvg(doc, layout);
    const vb = parseViewBox(svg);
    const vbMaxX = vb.x + vb.width;
    const vbMaxY = vb.y + vb.height;

    for (const edge of layout.edges) {
      for (const p of edge.points) {
        expect(vb.x).toBeLessThanOrEqual(p.x - 32);
        expect(vb.y).toBeLessThanOrEqual(p.y - 32);
        expect(vbMaxX).toBeGreaterThanOrEqual(p.x + 32);
        expect(vbMaxY).toBeGreaterThanOrEqual(p.y + 32);
      }
      if (edge.labelPosition) {
        expect(vb.x).toBeLessThanOrEqual(edge.labelPosition.x - 40 - 32);
        expect(vbMaxX).toBeGreaterThanOrEqual(edge.labelPosition.x + 40 + 32);
        expect(vb.y).toBeLessThanOrEqual(edge.labelPosition.y - 12 - 32);
        expect(vbMaxY).toBeGreaterThanOrEqual(edge.labelPosition.y + 12 + 32);
      }
    }
  });
});
