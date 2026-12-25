import { describe, expect, it } from 'vitest';
import { EXAMPLE_PRESETS } from '../../model/examples';
import type { GlyphDocument } from '../../model/types';
import { layoutDocument, measureNode } from '../elkLayout';

function byId<T extends { id: string }>(items: T[], id: string): T {
  const found = items.find((item) => item.id === id);
  if (!found) {
    throw new Error(`Missing item with id "${id}"`);
  }
  return found;
}

describe('measureNode', () => {
  it('applies a sizing boost for primary importance nodes without explicit size', () => {
    const normal = measureNode({ id: 'a', label: 'Core Service', kind: 'process' });
    const primary = measureNode({
      id: 'b',
      label: 'Core Service',
      kind: 'process',
      importance: 'primary',
    });
    const secondary = measureNode({
      id: 'c',
      label: 'Core Service',
      kind: 'process',
      importance: 'secondary',
    });

    expect(primary.width).toBe(normal.width + 16);
    expect(primary.height).toBe(normal.height + 8);
    expect(secondary).toEqual(normal);
  });

  it('respects explicit node.size even when importance is primary', () => {
    const sized = measureNode({
      id: 'a',
      label: 'Primary Hub',
      importance: 'primary',
      size: { width: 180, height: 64 },
    });

    expect(sized).toEqual({ width: 180, height: 64 });
  });
});

describe('layoutDocument', () => {
  it('honors rank "first" and "last" layer constraints', async () => {
    const doc: GlyphDocument = {
      version: '0.1',
      title: 'Rank First and Last',
      layout: { direction: 'LR' },
      nodes: [
        { id: 'mid', label: 'Middle' },
        { id: 'tail', label: 'Tail', rank: 'last' },
        { id: 'head', label: 'Head', rank: 'first' },
      ],
      edges: [
        { id: 'e1', source: 'head', target: 'mid' },
        { id: 'e2', source: 'mid', target: 'tail' },
      ],
    };

    const result = await layoutDocument(doc);
    const head = byId(result.nodes, 'head');
    const mid = byId(result.nodes, 'mid');
    const tail = byId(result.nodes, 'tail');

    expect(head.x).toBeLessThan(mid.x);
    expect(mid.x).toBeLessThan(tail.x);
  });

  it('honors numeric rank partitioning across disconnected or non-linear nodes', async () => {
    const doc: GlyphDocument = {
      version: '0.1',
      title: 'Numeric Partition Ordering',
      layout: { direction: 'LR' },
      nodes: [
        { id: 'stage2', label: 'Stage 2', rank: 2 },
        { id: 'stage0', label: 'Stage 0', rank: 0 },
        { id: 'stage1', label: 'Stage 1', rank: 1 },
      ],
      edges: [],
    };

    const result = await layoutDocument(doc);
    const s0 = byId(result.nodes, 'stage0');
    const s1 = byId(result.nodes, 'stage1');
    const s2 = byId(result.nodes, 'stage2');

    expect(s0.x).toBeLessThan(s1.x);
    expect(s1.x).toBeLessThan(s2.x);
  });

  it('preserves forward spine order when feedback back-edges are present', async () => {
    const doc: GlyphDocument = {
      version: '0.1',
      title: 'Feedback Loop Spine',
      layout: { direction: 'LR' },
      nodes: [
        { id: 'c', label: 'Enzyme C' },
        { id: 'b', label: 'Enzyme B' },
        { id: 'a', label: 'Enzyme A' },
      ],
      edges: [
        { id: 'fb1', source: 'c', target: 'a', role: 'feedback', marker: 'inhibit' },
        { id: 'fb2', source: 'c', target: 'b', role: 'feedback', marker: 'inhibit' },
        { id: 'fb3', source: 'b', target: 'a', role: 'feedback', marker: 'inhibit' },
        { id: 'f1', source: 'a', target: 'b', role: 'flow' },
        { id: 'f2', source: 'b', target: 'c', role: 'flow' },
      ],
    };

    const result = await layoutDocument(doc);
    const a = byId(result.nodes, 'a');
    const b = byId(result.nodes, 'b');
    const c = byId(result.nodes, 'c');

    expect(a.x).toBeLessThan(b.x);
    expect(b.x).toBeLessThan(c.x);
  });

  it('lays out nested group.parent hierarchies with valid bounding boxes and edges', async () => {
    const doc: GlyphDocument = {
      version: '0.1',
      title: 'Nested Groups',
      layout: { direction: 'TB' },
      groups: [
        { id: 'outer', label: 'Outer Boundary', kind: 'boundary' },
        { id: 'inner', label: 'Inner Zone', kind: 'zone', parent: 'outer' },
      ],
      nodes: [
        { id: 'entry', label: 'Entry', group: 'outer' },
        { id: 'step1', label: 'Step 1', group: 'inner' },
        { id: 'step2', label: 'Step 2', group: 'inner' },
        { id: 'outside', label: 'Outside' },
      ],
      edges: [
        { id: 'e1', source: 'entry', target: 'step1' },
        { id: 'e2', source: 'step1', target: 'step2' },
        { id: 'e3', source: 'step2', target: 'outside' },
      ],
    };

    const result = await layoutDocument(doc);
    const outer = byId(result.groups, 'outer');
    const inner = byId(result.groups, 'inner');
    const entry = byId(result.nodes, 'entry');
    const step1 = byId(result.nodes, 'step1');
    const step2 = byId(result.nodes, 'step2');

    // Outer group must contain inner group
    expect(outer.width).toBeGreaterThan(inner.width);
    expect(outer.height).toBeGreaterThan(inner.height);
    expect(inner.x).toBeGreaterThanOrEqual(outer.x);
    expect(inner.y).toBeGreaterThanOrEqual(outer.y);
    expect(inner.x + inner.width).toBeLessThanOrEqual(outer.x + outer.width);
    expect(inner.y + inner.height).toBeLessThanOrEqual(outer.y + outer.height);

    // Nodes must lie inside their owning groups
    expect(entry.x).toBeGreaterThanOrEqual(outer.x);
    expect(entry.y).toBeGreaterThanOrEqual(outer.y);
    expect(step1.x).toBeGreaterThanOrEqual(inner.x);
    expect(step1.y).toBeGreaterThanOrEqual(inner.y);
    expect(step2.x).toBeGreaterThanOrEqual(inner.x);
    expect(step2.y).toBeGreaterThanOrEqual(inner.y);
    expect(step2.x + step2.width).toBeLessThanOrEqual(inner.x + inner.width);
    expect(step2.y + step2.height).toBeLessThanOrEqual(inner.y + inner.height);

    // Cross-level edge (outer -> inner) must start near entry and end near step1
    const e1 = byId(result.edges, 'e1');
    expect(e1.points.length).toBeGreaterThanOrEqual(2);
    const start = e1.points[0];
    const end = e1.points[e1.points.length - 1];
    expect(start.x).toBeGreaterThanOrEqual(entry.x - 4);
    expect(start.x).toBeLessThanOrEqual(entry.x + entry.width + 4);
    expect(start.y).toBeGreaterThanOrEqual(entry.y - 4);
    expect(start.y).toBeLessThanOrEqual(entry.y + entry.height + 4);
    expect(end.x).toBeGreaterThanOrEqual(step1.x - 4);
    expect(end.x).toBeLessThanOrEqual(step1.x + step1.width + 4);
    expect(end.y).toBeGreaterThanOrEqual(step1.y - 4);
    expect(end.y).toBeLessThanOrEqual(step1.y + step1.height + 4);
  });

  it('lays out all existing example presets cleanly and deterministically', async () => {
    for (const preset of EXAMPLE_PRESETS) {
      const first = await layoutDocument(preset.document);
      const second = await layoutDocument(preset.document);

      expect(first.width).toBeGreaterThan(0);
      expect(first.height).toBeGreaterThan(0);
      expect(first.nodes).toHaveLength(preset.document.nodes.length);
      expect(first.edges).toHaveLength(preset.document.edges.length);
      expect(first.groups).toHaveLength(preset.document.groups?.length ?? 0);

      for (const node of first.nodes) {
        expect(Number.isFinite(node.x)).toBe(true);
        expect(Number.isFinite(node.y)).toBe(true);
        expect(node.width).toBeGreaterThan(0);
        expect(node.height).toBeGreaterThan(0);
      }

      for (const edge of first.edges) {
        expect(edge.points.length).toBeGreaterThanOrEqual(2);
      }

      expect(first).toEqual(second);
    }
  });
});
