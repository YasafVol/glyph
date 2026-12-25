import { describe, expect, it } from 'vitest';
import { layoutDocument } from '../../layout/elkLayout';
import type { GlyphDocument, LayoutResult } from '../../model/types';
import { inspectLayout } from '../inspect';

describe('inspectLayout', () => {
  it('reports a clean summary for a simple auto-laid-out pipeline', async () => {
    const doc: GlyphDocument = {
      version: '0.1',
      title: 'Simple Pipeline',
      layout: { direction: 'LR' },
      nodes: [
        { id: 'a', label: 'Start', kind: 'start' },
        { id: 'b', label: 'Process', kind: 'process' },
        { id: 'c', label: 'Done', kind: 'end' },
      ],
      edges: [
        { id: 'e1', source: 'a', target: 'b', label: 'next' },
        { id: 'e2', source: 'b', target: 'c', label: 'finish' },
      ],
    };

    const layout = await layoutDocument(doc);
    const report = inspectLayout(doc, layout);

    const allX = [
      ...layout.nodes.flatMap((n) => [n.x, n.x + n.width]),
      ...layout.edges.flatMap((e) => e.points.map((p) => p.x)),
    ];
    const allY = [
      ...layout.nodes.flatMap((n) => [n.y, n.y + n.height]),
      ...layout.edges.flatMap((e) => e.points.map((p) => p.y)),
    ];
    const expectedWidth =
      Math.ceil(Math.max(...allX) + 32) - Math.floor(Math.min(...allX) - 32);
    const expectedHeight =
      Math.ceil(Math.max(...allY) + 32) - Math.floor(Math.min(...allY) - 32);

    expect(report.canvas.width).toBe(expectedWidth);
    expect(report.canvas.height).toBe(expectedHeight);
    expect(report.canvas.aspectRatio).toBeCloseTo(
      expectedWidth / expectedHeight,
      2,
    );
    expect(report.metrics).toEqual({
      nodeCount: 3,
      edgeCount: 2,
      groupCount: 0,
      pinnedCount: 0,
      nodeOverlapCount: 0,
      edgeCrossingCount: 0,
      edgeNodeHitCount: 0,
      labelOverlapCount: 0,
      pinnedOutsideGroupCount: 0,
    });
    expect(report.issues).toEqual([]);
    expect(report.summary).toContain('Clean layout');
  });

  it('converts node Y coordinates from SVG Y-down back to canonical Cartesian Y-up', async () => {
    const doc: GlyphDocument = {
      version: '0.1',
      title: 'Pinned Coordinates',
      nodes: [
        {
          id: 'a',
          label: 'Origin',
          pinned: true,
          position: { x: 120, y: 240 },
        },
        {
          id: 'b',
          label: 'Zero Y',
          pinned: true,
          position: { x: 360, y: 0 },
        },
      ],
      edges: [{ id: 'e1', source: 'a', target: 'b' }],
    };

    const layout = await layoutDocument(doc);
    const report = inspectLayout(doc, layout);

    const nodeA = report.nodes.find((n) => n.id === 'a')!;
    const nodeB = report.nodes.find((n) => n.id === 'b')!;

    expect(nodeA.x).toBe(120);
    expect(nodeA.y).toBe(240);
    expect(nodeA.svgBounds.y).toBe(-240);
    expect(nodeA.pinned).toBe(true);

    expect(nodeB.x).toBe(360);
    expect(Object.is(nodeB.y, 0)).toBe(true);
    expect(nodeB.svgBounds.y).toBeCloseTo(0);
  });

  it('detects overlapping pinned nodes via real layoutDocument', async () => {
    const doc: GlyphDocument = {
      version: '0.1',
      title: 'Overlap Test',
      nodes: [
        { id: 'a', label: 'Node A', pinned: true, position: { x: 100, y: 200 } },
        { id: 'b', label: 'Node B', pinned: true, position: { x: 140, y: 190 } },
      ],
      edges: [],
    };

    const layout = await layoutDocument(doc);
    const report = inspectLayout(doc, layout);

    expect(report.metrics.nodeOverlapCount).toBe(1);
    expect(report.metrics.pinnedCount).toBe(2);
    const overlap = report.issues.find((i) => i.kind === 'node-overlap');
    expect(overlap).toBeDefined();
    expect(overlap?.severity).toBe('error');
    expect(overlap?.ids).toEqual(['a', 'b']);
    expect(report.summary).toContain('1 node overlap(s)');
  });

  it('does not flag nodes that merely touch within tolerance', () => {
    const doc: GlyphDocument = {
      version: '0.1',
      title: 'Touching Nodes',
      nodes: [
        { id: 'a', label: 'A' },
        { id: 'b', label: 'B' },
      ],
      edges: [{ id: 'e1', source: 'a', target: 'b' }],
    };

    const layout: LayoutResult = {
      width: 400,
      height: 300,
      nodes: [
        { id: 'a', node: doc.nodes[0], x: 0, y: 0, width: 100, height: 50, pinned: false },
        { id: 'b', node: doc.nodes[1], x: 100, y: 0, width: 100, height: 50, pinned: false },
      ],
      edges: [
        {
          id: 'e1',
          edge: doc.edges[0],
          points: [
            { x: 100, y: 25 },
            { x: 100, y: 25 },
          ],
          sourceSide: 'east',
          targetSide: 'west',
        },
      ],
      groups: [],
    };

    const report = inspectLayout(doc, layout);
    expect(report.metrics.nodeOverlapCount).toBe(0);
  });

  it('detects crossing edges while ignoring shared endpoints', () => {
    const doc: GlyphDocument = {
      version: '0.1',
      title: 'Edge Crossings',
      nodes: [
        { id: 's', label: 'S' },
        { id: 'a', label: 'A' },
        { id: 'b', label: 'B' },
        { id: 'c', label: 'C' },
        { id: 'd', label: 'D' },
      ],
      edges: [
        { id: 'shared1', source: 's', target: 'a' },
        { id: 'shared2', source: 's', target: 'b' },
        { id: 'cross1', source: 'a', target: 'd' },
        { id: 'cross2', source: 'b', target: 'c' },
      ],
    };

    const layout: LayoutResult = {
      width: 500,
      height: 400,
      nodes: [
        { id: 's', node: doc.nodes[0], x: 0, y: 100, width: 60, height: 40, pinned: false },
        { id: 'a', node: doc.nodes[1], x: 120, y: 0, width: 60, height: 40, pinned: false },
        { id: 'b', node: doc.nodes[2], x: 120, y: 200, width: 60, height: 40, pinned: false },
        { id: 'c', node: doc.nodes[3], x: 320, y: 0, width: 60, height: 40, pinned: false },
        { id: 'd', node: doc.nodes[4], x: 320, y: 200, width: 60, height: 40, pinned: false },
      ],
      edges: [
        {
          id: 'shared1',
          edge: doc.edges[0],
          points: [
            { x: 60, y: 120 },
            { x: 120, y: 20 },
          ],
          sourceSide: 'east',
          targetSide: 'west',
        },
        {
          id: 'shared2',
          edge: doc.edges[1],
          points: [
            { x: 60, y: 120 },
            { x: 120, y: 220 },
          ],
          sourceSide: 'east',
          targetSide: 'west',
        },
        {
          id: 'cross1',
          edge: doc.edges[2],
          points: [
            { x: 180, y: 20 },
            { x: 320, y: 220 },
          ],
          sourceSide: 'east',
          targetSide: 'west',
        },
        {
          id: 'cross2',
          edge: doc.edges[3],
          points: [
            { x: 180, y: 220 },
            { x: 320, y: 20 },
          ],
          sourceSide: 'east',
          targetSide: 'west',
        },
      ],
      groups: [],
    };

    const report = inspectLayout(doc, layout);
    expect(report.metrics.edgeCrossingCount).toBe(1);
    const crossing = report.issues.find((i) => i.kind === 'edge-crossing');
    expect(crossing?.severity).toBe('warning');
    expect(crossing?.ids).toEqual(['cross1', 'cross2']);
  });

  it('detects edge crossings on a real layoutDocument with pinned waypoints', async () => {
    const doc: GlyphDocument = {
      version: '0.1',
      title: 'Waypoint Crossing',
      nodes: [
        { id: 'a', label: 'A', pinned: true, position: { x: 0, y: 200 } },
        { id: 'b', label: 'B', pinned: true, position: { x: 0, y: 0 } },
        { id: 'c', label: 'C', pinned: true, position: { x: 300, y: 200 } },
        { id: 'd', label: 'D', pinned: true, position: { x: 300, y: 0 } },
      ],
      edges: [
        { id: 'e1', source: 'a', target: 'd', waypoints: [{ x: 220, y: 80 }] },
        { id: 'e2', source: 'b', target: 'c', waypoints: [{ x: 220, y: 80 }] },
      ],
    };

    // Waypoints forced to distinct crossing segments
    doc.edges[0].waypoints = [
      { x: 180, y: 180 },
      { x: 240, y: -20 },
    ];
    doc.edges[1].waypoints = [
      { x: 180, y: -20 },
      { x: 240, y: 180 },
    ];

    const layout = await layoutDocument(doc);
    const report = inspectLayout(doc, layout);

    expect(report.metrics.edgeCrossingCount).toBeGreaterThanOrEqual(1);
    expect(report.issues.some((i) => i.kind === 'edge-crossing')).toBe(true);
  });

  it('detects edge-node hits when an edge passes through a non-endpoint node', () => {
    const doc: GlyphDocument = {
      version: '0.1',
      title: 'Edge Node Hit',
      nodes: [
        { id: 'a', label: 'A' },
        { id: 'blocker', label: 'Blocker' },
        { id: 'c', label: 'C' },
      ],
      edges: [{ id: 'e1', source: 'a', target: 'c' }],
    };

    const layout: LayoutResult = {
      width: 600,
      height: 200,
      nodes: [
        { id: 'a', node: doc.nodes[0], x: 0, y: 50, width: 100, height: 50, pinned: false },
        { id: 'blocker', node: doc.nodes[1], x: 200, y: 50, width: 100, height: 50, pinned: false },
        { id: 'c', node: doc.nodes[2], x: 400, y: 50, width: 100, height: 50, pinned: false },
      ],
      edges: [
        {
          id: 'e1',
          edge: doc.edges[0],
          points: [
            { x: 100, y: 75 },
            { x: 400, y: 75 },
          ],
          sourceSide: 'east',
          targetSide: 'west',
        },
      ],
      groups: [],
    };

    const report = inspectLayout(doc, layout);
    expect(report.metrics.edgeNodeHitCount).toBe(1);
    const hit = report.issues.find((i) => i.kind === 'edge-node-hit');
    expect(hit?.severity).toBe('error');
    expect(hit?.ids).toEqual(['e1', 'blocker']);
  });

  it('detects label overlaps with non-endpoint nodes and other edge labels', () => {
    const doc: GlyphDocument = {
      version: '0.1',
      title: 'Label Overlaps',
      nodes: [
        { id: 'a', label: 'A' },
        { id: 'b', label: 'B' },
        { id: 'c', label: 'C' },
      ],
      edges: [
        { id: 'e1', source: 'a', target: 'b', label: 'first label' },
        { id: 'e2', source: 'b', target: 'c', label: 'second label' },
      ],
    };

    const layout: LayoutResult = {
      width: 600,
      height: 300,
      nodes: [
        { id: 'a', node: doc.nodes[0], x: 0, y: 0, width: 100, height: 50, pinned: false },
        { id: 'b', node: doc.nodes[1], x: 200, y: 0, width: 100, height: 50, pinned: false },
        { id: 'c', node: doc.nodes[2], x: 150, y: 120, width: 120, height: 50, pinned: false },
      ],
      edges: [
        {
          id: 'e1',
          edge: doc.edges[0],
          points: [
            { x: 50, y: 50 },
            { x: 250, y: 50 },
          ],
          sourceSide: 'south',
          targetSide: 'south',
          labelPosition: { x: 200, y: 140 },
        },
        {
          id: 'e2',
          edge: doc.edges[1],
          points: [
            { x: 250, y: 50 },
            { x: 210, y: 120 },
          ],
          sourceSide: 'south',
          targetSide: 'north',
          labelPosition: { x: 210, y: 145 },
        },
      ],
      groups: [],
    };

    const report = inspectLayout(doc, layout);
    const labelIssues = report.issues.filter((i) => i.kind === 'label-overlap');
    expect(report.metrics.labelOverlapCount).toBe(2);
    expect(labelIssues.some((i) => i.ids.includes('c'))).toBe(true);
    expect(
      labelIssues.some((i) => i.ids[0] === 'e1' && i.ids[1] === 'e2'),
    ).toBe(true);
  });

  it('detects pinned nodes placed far outside their declared group siblings', async () => {
    const doc: GlyphDocument = {
      version: '0.1',
      title: 'Pinned Outside Group',
      groups: [{ id: 'g1', label: 'Core' }],
      nodes: [
        { id: 'a', label: 'A', group: 'g1' },
        {
          id: 'b',
          label: 'B',
          group: 'g1',
          pinned: true,
          position: { x: 900, y: 500 },
        },
      ],
      edges: [{ id: 'e1', source: 'a', target: 'b' }],
    };

    const layout = await layoutDocument(doc);
    const report = inspectLayout(doc, layout);

    expect(report.metrics.groupCount).toBe(1);
    expect(report.metrics.pinnedOutsideGroupCount).toBe(1);
    const issue = report.issues.find((i) => i.kind === 'pinned-outside-group');
    expect(issue?.severity).toBe('warning');
    expect(issue?.ids).toEqual(['b', 'g1']);
  });

  it('flags orphan process nodes as info while excluding note nodes', async () => {
    const doc: GlyphDocument = {
      version: '0.1',
      title: 'Orphans',
      nodes: [
        { id: 'a', label: 'A' },
        { id: 'b', label: 'B' },
        { id: 'lonely', label: 'Lonely Step', kind: 'process' },
        { id: 'memo', label: 'Just a note', kind: 'note' },
      ],
      edges: [{ id: 'e1', source: 'a', target: 'b' }],
    };

    const layout = await layoutDocument(doc);
    const report = inspectLayout(doc, layout);

    const orphans = report.issues.filter((i) => i.kind === 'orphan-node');
    expect(orphans).toHaveLength(1);
    expect(orphans[0].severity).toBe('info');
    expect(orphans[0].ids).toEqual(['lonely']);
    expect(report.summary).toContain('Clean layout');
    expect(report.summary).toContain('1 info');
  });

  it('computes post-pin canvas bounds from positioned nodes, groups, and edge points', () => {
    const doc: GlyphDocument = {
      version: '0.1',
      title: 'All-Pinned Layout',
      groups: [{ id: 'g1', label: 'Core' }],
      nodes: [
        { id: 'a', label: 'A', pinned: true, position: { x: 100, y: 200 }, group: 'g1' },
        { id: 'b', label: 'B', pinned: true, position: { x: 500, y: 0 }, group: 'g1' },
      ],
      edges: [{ id: 'e1', source: 'a', target: 'b' }],
    };

    // Simulate ELK returning a much wider pre-pin bounding box than the actual pinned geometry
    const layout: LayoutResult = {
      width: 4208,
      height: 461,
      nodes: [
        { id: 'a', node: doc.nodes[0], x: 100, y: -200, width: 120, height: 60, pinned: true },
        { id: 'b', node: doc.nodes[1], x: 500, y: 0, width: 140, height: 60, pinned: true },
      ],
      groups: [
        { id: 'g1', group: doc.groups![0], x: 80, y: -230, width: 580, height: 310 },
      ],
      edges: [
        {
          id: 'e1',
          edge: doc.edges[0],
          points: [
            { x: 220, y: -170 },
            { x: 400, y: -300 },
            { x: 500, y: 30 },
          ],
          sourceSide: 'east',
          targetSide: 'west',
        },
      ],
    };

    const report = inspectLayout(doc, layout);

    // X extents: minX = 80 (group), maxX = 660 (group) => [48, 692] => width 644
    // Y extents: minY = -300 (edge waypoint), maxY = 80 (group) => [-332, 112] => height 444
    expect(report.canvas.width).toBe(644);
    expect(report.canvas.height).toBe(444);
    expect(report.canvas.aspectRatio).toBe(Math.round((644 / 444) * 100) / 100);
  });

  it('falls back to layout.width and layout.height when layout has no elements', () => {
    const doc: GlyphDocument = {
      version: '0.1',
      title: 'Empty Layout',
      nodes: [],
      edges: [],
    };
    const layout: LayoutResult = {
      width: 800,
      height: 600,
      nodes: [],
      edges: [],
      groups: [],
    };

    const report = inspectLayout(doc, layout);
    expect(report.canvas).toEqual({
      width: 800,
      height: 600,
      aspectRatio: Math.round((800 / 600) * 100) / 100,
    });
  });
});
