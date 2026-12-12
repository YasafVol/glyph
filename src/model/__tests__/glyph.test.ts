import { describe, expect, it } from 'vitest';
import { layoutDocument } from '../../layout/elkLayout';
import { buildStandaloneSvg } from '../../render/svgExport';
import { EXAMPLE_PRESETS } from '../examples';
import type { GlyphDocument } from '../types';
import {
  parseAndValidateJson,
  serializeDocument,
  validateDocumentObject,
} from '../validator';

describe('Glyph validator', () => {
  it('validates all shipped example presets with zero errors', () => {
    for (const preset of EXAMPLE_PRESETS) {
      const result = validateDocumentObject(preset.document);
      expect(result.ok).toBe(true);
      expect(
        result.diagnostics.filter((d) => d.severity === 'error'),
      ).toHaveLength(0);
    }
  });

  it('returns actionable syntax diagnostics for invalid JSON without throwing', () => {
    const result = parseAndValidateJson('{"version": "0.1", "title": ');
    expect(result.ok).toBe(false);
    expect(result.diagnostics).toHaveLength(1);
    expect(result.diagnostics[0].severity).toBe('error');
    expect(result.diagnostics[0].message).toContain('JSON syntax error');
  });

  it('catches duplicate IDs, dangling edge references, unknown groups, and missing pinned position', () => {
    const broken = {
      version: '0.1',
      title: 'Broken',
      nodes: [
        { id: 'a', label: 'A', pinned: true },
        { id: 'a', label: 'Duplicate A', group: 'missing_group' },
      ],
      edges: [
        { id: 'e1', source: 'a', target: 'nonexistent' },
        { id: 'e1', source: 'a', target: 'a' },
      ],
    };

    const result = validateDocumentObject(broken);
    expect(result.ok).toBe(false);
    const messages = result.diagnostics.map((d) => `${d.path}: ${d.message}`);
    expect(messages.some((m) => m.includes('Pinned node must define'))).toBe(true);
    expect(messages.some((m) => m.includes('Duplicate node id "a"'))).toBe(true);
    expect(messages.some((m) => m.includes('unknown group "missing_group"'))).toBe(
      true,
    );
    expect(messages.some((m) => m.includes('does not match any node id'))).toBe(
      true,
    );
    expect(messages.some((m) => m.includes('Duplicate edge id "e1"'))).toBe(true);
  });

  it('preserves canonical document losslessly across serialize and parse', () => {
    const original = EXAMPLE_PRESETS[1].document;
    const raw = serializeDocument(original);
    const reparsed = parseAndValidateJson(raw);
    expect(reparsed.ok).toBe(true);
    if (reparsed.ok) {
      expect(reparsed.document).toEqual(original);
    }
  });
});

describe('ELK layout & SVG export', () => {
  it('produces deterministic layout across repeated runs', async () => {
    const doc = EXAMPLE_PRESETS[0].document;
    const run1 = await layoutDocument(doc);
    const run2 = await layoutDocument(doc);
    expect(run1.nodes.map((n) => [n.id, n.x, n.y])).toEqual(
      run2.nodes.map((n) => [n.id, n.x, n.y]),
    );
    expect(run1.edges).toHaveLength(doc.edges.length);
  });

  it('honors exact pinned coordinates and renders standalone SVG', async () => {
    const doc: GlyphDocument = EXAMPLE_PRESETS[1].document;
    const layout = await layoutDocument(doc);

    const pinned = layout.nodes.find((n) => n.id === 'guardrail_note');
    expect(pinned).toBeDefined();
    expect(pinned?.pinned).toBe(true);
    expect(pinned?.x).toBe(420);
    // Canonical position.y = +280 maps to SVG y = -280 (Quadrant I Cartesian Y-up)
    expect(pinned?.y).toBe(-280);

    // Every unpinned auto-laid-out node also sits in Quadrant I (+X, +Y => svgY <= 0)
    for (const n of layout.nodes) {
      expect(n.x).toBeGreaterThanOrEqual(0);
      expect(-n.y).toBeGreaterThanOrEqual(0);
    }

    const svg = buildStandaloneSvg(doc, layout);
    expect(svg).toContain('<svg ');
    expect(svg).toContain('data-node-id="guardrail_note"');
    expect(svg).toContain('AI Agent Execution Loop');
  });

  it('validates and routes explicit edge sourceSide and targetSide anchors', async () => {
    const doc: GlyphDocument = {
      version: '0.1',
      title: 'Side Anchors Test',
      nodes: [
        { id: 'a', label: 'Node A', pinned: true, position: { x: 100, y: 100 } },
        { id: 'b', label: 'Node B', pinned: true, position: { x: 340, y: 240 } },
      ],
      edges: [
        {
          id: 'e1',
          source: 'a',
          target: 'b',
          sourceSide: 'east',
          targetSide: 'north',
        },
      ],
    };

    const valid = validateDocumentObject(doc);
    expect(valid.ok).toBe(true);

    const layout = await layoutDocument(doc);
    const nodeA = layout.nodes.find((n) => n.id === 'a')!;
    const nodeB = layout.nodes.find((n) => n.id === 'b')!;
    const edge = layout.edges[0];

    expect(edge.points[0]).toEqual({
      x: Math.round(nodeA.x + nodeA.width),
      y: Math.round(nodeA.y + nodeA.height / 2),
    });
    expect(edge.points[edge.points.length - 1]).toEqual({
      x: Math.round(nodeB.x + nodeB.width / 2),
      y: Math.round(nodeB.y),
    });

    const invalid = validateDocumentObject({
      ...doc,
      edges: [{ id: 'e1', source: 'a', target: 'b', sourceSide: 'diagonal' }],
    });
    expect(invalid.ok).toBe(false);
    expect(
      invalid.diagnostics.some((d) => d.path === '$.edges[0].sourceSide'),
    ).toBe(true);
  });

  it('fans multiple edges sharing the same node side when fanSharedAnchors is enabled', async () => {
    const doc: GlyphDocument = {
      version: '0.1',
      title: 'Shared Anchor Fanning',
      nodes: [
        { id: 'a', label: 'A', pinned: true, position: { x: 40, y: 240 } },
        { id: 'b', label: 'B', pinned: true, position: { x: 260, y: 240 } },
        { id: 'c', label: 'Target', pinned: true, position: { x: 150, y: 80 } },
      ],
      edges: [
        { id: 'e1', source: 'a', target: 'c', sourceSide: 'south', targetSide: 'north' },
        { id: 'e2', source: 'b', target: 'c', sourceSide: 'south', targetSide: 'north' },
      ],
    };

    const fanned = await layoutDocument(doc, { fanSharedAnchors: true });
    const end1 = fanned.edges[0].points[fanned.edges[0].points.length - 1];
    const end2 = fanned.edges[1].points[fanned.edges[1].points.length - 1];
    expect(end1.x).not.toBe(end2.x);

    const unfanned = await layoutDocument(doc, { fanSharedAnchors: false });
    const uEnd1 = unfanned.edges[0].points[unfanned.edges[0].points.length - 1];
    const uEnd2 = unfanned.edges[1].points[unfanned.edges[1].points.length - 1];
    expect(uEnd1.x).toBe(uEnd2.x);
  });

  it('supports manual waypoints, obstacle avoidance, curved paths, and sketchy SVG export', async () => {
    const doc: GlyphDocument = {
      version: '0.1',
      title: 'Sketch & Routing Test',
      nodes: [
        { id: 'top', label: 'Top', pinned: true, position: { x: 100, y: 320 } },
        { id: 'blocker', label: 'Blocker', pinned: true, position: { x: 100, y: 200 } },
        { id: 'bottom', label: 'Bottom', pinned: true, position: { x: 100, y: 80 } },
      ],
      edges: [
        {
          id: 'e_avoid',
          source: 'top',
          target: 'bottom',
          sourceSide: 'south',
          targetSide: 'north',
        },
        {
          id: 'e_wp',
          source: 'top',
          target: 'blocker',
          waypoints: [{ x: 320, y: 260 }],
        },
      ],
    };

    expect(validateDocumentObject(doc).ok).toBe(true);

    const layout = await layoutDocument(doc);
    // e_wp should include the Cartesian Y-up waypoint converted to SVG y = -260
    const wpEdge = layout.edges.find((e) => e.id === 'e_wp')!;
    expect(wpEdge.points.some((p) => p.x === 320 && p.y === -260)).toBe(true);

    // e_avoid should detour around 'blocker' rather than cutting straight through x ~ 168
    const avoidEdge = layout.edges.find((e) => e.id === 'e_avoid')!;
    const blocker = layout.nodes.find((n) => n.id === 'blocker')!;
    const hasDetourOutsideBlocker = avoidEdge.points.some(
      (p) => p.x < blocker.x || p.x > blocker.x + blocker.width,
    );
    expect(hasDetourOutsideBlocker).toBe(true);

    // Sketch + curved SVG export
    const sketchSvg = buildStandaloneSvg(doc, layout, {
      renderStyle: 'sketch',
      edgeRouting: 'curved',
    });
    expect(sketchSvg).toContain('<svg ');
    expect(sketchSvg).toContain('data-node-id="blocker"');
    expect(sketchSvg).toContain('<path ');
  });

  it('validates and honors explicit node size in layout', async () => {
    const doc: GlyphDocument = {
      version: '0.1',
      title: 'Custom Node Size',
      nodes: [
        { id: 'big', label: 'Big Box', size: { width: 280, height: 110 } },
      ],
      edges: [],
    };
    expect(validateDocumentObject(doc).ok).toBe(true);

    const layout = await layoutDocument(doc);
    expect(layout.nodes[0].width).toBe(280);
    expect(layout.nodes[0].height).toBe(110);

    const invalid = validateDocumentObject({
      ...doc,
      nodes: [{ id: 'tiny', label: 'Tiny', size: { width: 20, height: 10 } }],
    });
    expect(invalid.ok).toBe(false);
    expect(invalid.diagnostics.some((d) => d.path === '$.nodes[0].size')).toBe(
      true,
    );
  });
});
