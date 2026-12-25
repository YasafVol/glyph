import { describe, expect, it } from 'vitest';
import { EXAMPLE_PRESETS } from '../../model/examples';
import type { GlyphDocument, Point, PortSide, PositionedNode } from '../../model/types';
import { layoutDocument, measureNode } from '../elkLayout';

function byId<T extends { id: string }>(items: T[], id: string): T {
  const found = items.find((item) => item.id === id);
  if (!found) {
    throw new Error(`Missing item with id "${id}"`);
  }
  return found;
}

function segmentIntersectsNode(a: Point, b: Point, node: PositionedNode): boolean {
  const segMinX = Math.min(a.x, b.x);
  const segMaxX = Math.max(a.x, b.x);
  const segMinY = Math.min(a.y, b.y);
  const segMaxY = Math.max(a.y, b.y);
  return !(
    segMaxX <= node.x ||
    segMinX >= node.x + node.width ||
    segMaxY <= node.y ||
    segMinY >= node.y + node.height
  );
}

function assertOrthogonalNoCollisions(
  points: Point[],
  obstacles: PositionedNode[],
): void {
  for (let i = 0; i < points.length - 1; i += 1) {
    const a = points[i];
    const b = points[i + 1];
    expect(a.x === b.x || a.y === b.y).toBe(true);
    for (const obs of obstacles) {
      expect(segmentIntersectsNode(a, b, obs)).toBe(false);
    }
  }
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

  it.each<[PortSide, 'LR' | 'TB']>([
    ['north', 'LR'],
    ['south', 'LR'],
    ['east', 'TB'],
    ['west', 'TB'],
  ])(
    'routes same-side %s/%s edges as a clean 4-point U-shape with no overshoot or obstacle collisions',
    async (side, direction) => {
      const doc: GlyphDocument = {
        version: '0.1',
        title: `Same-side ${side}`,
        layout: { direction },
        nodes: [
          { id: 'a', label: 'Start' },
          { id: 'mid', label: 'Middle' },
          { id: 'c', label: 'End' },
        ],
        edges: [
          { id: 'f1', source: 'a', target: 'mid' },
          { id: 'f2', source: 'mid', target: 'c' },
          {
            id: 'loop',
            source: 'c',
            target: 'a',
            role: 'feedback',
            sourceSide: side,
            targetSide: side,
          },
        ],
      };

      const result = await layoutDocument(doc);
      const a = byId(result.nodes, 'a');
      const mid = byId(result.nodes, 'mid');
      const c = byId(result.nodes, 'c');
      const loop = byId(result.edges, 'loop');

      expect(loop.points).toHaveLength(4);
      assertOrthogonalNoCollisions(loop.points, [mid]);

      const [p0, p1, p2, p3] = loop.points;
      if (side === 'north' || side === 'south') {
        expect(p0.x).toBe(p1.x);
        expect(p1.y).toBe(p2.y);
        expect(p2.x).toBe(p3.x);
        const minX = Math.min(p0.x, p3.x);
        const maxX = Math.max(p0.x, p3.x);
        for (const pt of loop.points) {
          expect(pt.x).toBeGreaterThanOrEqual(minX);
          expect(pt.x).toBeLessThanOrEqual(maxX);
        }
        if (side === 'north') {
          expect(p1.y).toBeLessThan(Math.min(a.y, c.y));
        } else {
          expect(p1.y).toBeGreaterThan(Math.max(a.y + a.height, c.y + c.height));
        }
      } else {
        expect(p0.y).toBe(p1.y);
        expect(p1.x).toBe(p2.x);
        expect(p2.y).toBe(p3.y);
        const minY = Math.min(p0.y, p3.y);
        const maxY = Math.max(p0.y, p3.y);
        for (const pt of loop.points) {
          expect(pt.y).toBeGreaterThanOrEqual(minY);
          expect(pt.y).toBeLessThanOrEqual(maxY);
        }
        if (side === 'east') {
          expect(p1.x).toBeGreaterThan(Math.max(a.x + a.width, c.x + c.width));
        } else {
          expect(p1.x).toBeLessThan(Math.min(a.x, c.x));
        }
      }
    },
  );

  it('steps same-side U-shaped rail clearance past a protruding obstacle node', async () => {
    const doc: GlyphDocument = {
      version: '0.1',
      title: 'Same-side obstacle clearance',
      layout: { direction: 'LR' },
      nodes: [
        { id: 'left', label: 'Left', pinned: true, position: { x: 0, y: 200 }, size: { width: 120, height: 50 } },
        { id: 'blocker', label: 'Tall Blocker', pinned: true, position: { x: 180, y: 260 }, size: { width: 120, height: 140 } },
        { id: 'right', label: 'Right', pinned: true, position: { x: 360, y: 200 }, size: { width: 120, height: 50 } },
      ],
      edges: [
        {
          id: 'north-arc',
          source: 'right',
          target: 'left',
          sourceSide: 'north',
          targetSide: 'north',
        },
      ],
    };

    const result = await layoutDocument(doc);
    const blocker = byId(result.nodes, 'blocker');
    const arc = byId(result.edges, 'north-arc');

    expect(arc.points).toHaveLength(4);
    assertOrthogonalNoCollisions(arc.points, [blocker]);

    const [p0, p1, p2, p3] = arc.points;
    expect(p0.x).toBe(p1.x);
    expect(p1.y).toBe(p2.y);
    expect(p2.x).toBe(p3.x);
    expect(p1.y).toBeLessThan(blocker.y);
    const minX = Math.min(p0.x, p3.x);
    const maxX = Math.max(p0.x, p3.x);
    for (const pt of arc.points) {
      expect(pt.x).toBeGreaterThanOrEqual(minX);
      expect(pt.x).toBeLessThanOrEqual(maxX);
    }
  });
});
