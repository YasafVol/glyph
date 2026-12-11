import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Maximize2, Minus, Pin, Plus, RotateCcw } from 'lucide-react';
import type {
  EditorSettings,
  LayoutResult,
  Point,
  PortSide,
  PositionedNode,
  Selection,
} from '../model/types';
import { getNodePalette, pointsToSvgPath } from '../render/svgExport';

interface DiagramCanvasProps {
  layout: LayoutResult | null;
  selection: Selection;
  settings: EditorSettings;
  hasValidationErrors: boolean;
  fitSignal: number;
  onSelect: (selection: Selection) => void;
  onPinNode: (nodeId: string, position: Point) => void;
  onSetEdgeSide: (
    edgeId: string,
    end: 'source' | 'target',
    side: PortSide,
  ) => void;
  onResetLayout: () => void;
}

interface ViewTransform {
  x: number;
  y: number;
  scale: number;
}

interface DragState {
  mode: 'pan' | 'node' | 'edge-end';
  startClientX: number;
  startClientY: number;
  startViewX: number;
  startViewY: number;
  nodeId?: string;
  startNodeX?: number;
  startNodeY?: number;
  edgeId?: string;
  edgeEnd?: 'source' | 'target';
  anchorNodeId?: string;
  moved: boolean;
}

const RULER_TOP = 22;
const RULER_LEFT = 26;
const MINIMAP_W = 168;
const MINIMAP_H = 112;

function pickTickStep(scale: number): { major: number; minor: number } {
  if (scale >= 1.5) return { major: 50, minor: 25 };
  if (scale >= 0.65) return { major: 100, minor: 50 };
  if (scale >= 0.32) return { major: 200, minor: 100 };
  return { major: 500, minor: 250 };
}

function getCardinalPoints(node: PositionedNode): Record<PortSide, Point> {
  return {
    north: { x: node.x + node.width / 2, y: node.y },
    east: { x: node.x + node.width, y: node.y + node.height / 2 },
    south: { x: node.x + node.width / 2, y: node.y + node.height },
    west: { x: node.x, y: node.y + node.height / 2 },
  };
}

function nearestSide(node: PositionedNode, worldPt: Point): PortSide {
  const pts = getCardinalPoints(node);
  let bestSide: PortSide = 'north';
  let bestDist = Infinity;
  for (const side of ['north', 'east', 'south', 'west'] as PortSide[]) {
    const d = Math.hypot(worldPt.x - pts[side].x, worldPt.y - pts[side].y);
    if (d < bestDist) {
      bestDist = d;
      bestSide = side;
    }
  }
  return bestSide;
}

export const DiagramCanvas: React.FC<DiagramCanvasProps> = ({
  layout,
  selection,
  settings,
  hasValidationErrors,
  fitSignal,
  onSelect,
  onPinNode,
  onSetEdgeSide,
  onResetLayout,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [viewport, setViewport] = useState<{ width: number; height: number }>({
    width: 800,
    height: 600,
  });
  const [view, setView] = useState<ViewTransform>({ x: 56, y: 56, scale: 1 });
  const [drag, setDrag] = useState<DragState | null>(null);
  const [dragOffset, setDragOffset] = useState<{
    nodeId: string;
    x: number;
    y: number;
  } | null>(null);
  const [edgeSnapPreview, setEdgeSnapPreview] = useState<{
    edgeId: string;
    end: 'source' | 'target';
    nodeId: string;
    side: PortSide;
    cursor: Point;
  } | null>(null);
  const [cursorWorld, setCursorWorld] = useState<Point | null>(null);
  const [minimapDragging, setMinimapDragging] = useState(false);

  const rulerLeft = settings.showRulers ? RULER_LEFT : 0;
  const rulerTop = settings.showRulers ? RULER_TOP : 0;

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const updateSize = () => {
      const rect = el.getBoundingClientRect();
      setViewport({ width: rect.width, height: rect.height });
    };
    updateSize();
    const ro = new ResizeObserver(updateSize);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const contentBounds = useMemo(() => {
    if (!layout) return { minX: 0, minY: -300, maxX: 400, maxY: 0 };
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
    if (allX.length === 0 || allY.length === 0) {
      return { minX: 0, minY: -300, maxX: 400, maxY: 0 };
    }
    return {
      minX: Math.min(...allX),
      minY: Math.min(...allY),
      maxX: Math.max(...allX),
      maxY: Math.max(...allY),
    };
  }, [layout]);

  const fitToView = useCallback(() => {
    if (!layout || !containerRef.current) return;
    const rect = containerRef.current.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return;

    const { minX, minY, maxX, maxY } = contentBounds;
    const contentW = Math.max(120, maxX - minX);
    const contentH = Math.max(100, maxY - minY);

    const pad = 64;
    const availW = Math.max(100, rect.width - rulerLeft - pad * 2);
    const availH = Math.max(100, rect.height - rulerTop - pad * 2);
    const scale = Math.min(
      1.25,
      Math.max(0.25, Math.min(availW / contentW, availH / contentH)),
    );

    const centerX = rulerLeft + (rect.width - rulerLeft) / 2;
    const centerY = rulerTop + (rect.height - rulerTop) / 2;
    const x = centerX - (minX + contentW / 2) * scale;
    const y = centerY - (minY + contentH / 2) * scale;

    setView({ x, y, scale });
  }, [contentBounds, layout, rulerLeft, rulerTop]);

  useEffect(() => {
    fitToView();
  }, [fitSignal, fitToView]);

  const handleWheel = (e: React.WheelEvent<SVGSVGElement>) => {
    e.preventDefault();
    if (!containerRef.current) return;
    const rect = containerRef.current.getBoundingClientRect();
    const mouseX = e.clientX - rect.left;
    const mouseY = e.clientY - rect.top;

    const factor = e.deltaY < 0 ? 1.1 : 0.91;
    setView((prev) => {
      const nextScale = Math.min(3, Math.max(0.2, prev.scale * factor));
      const worldX = (mouseX - prev.x) / prev.scale;
      const worldY = (mouseY - prev.y) / prev.scale;
      return {
        scale: nextScale,
        x: mouseX - worldX * nextScale,
        y: mouseY - worldY * nextScale,
      };
    });
  };

  const handleCanvasPointerDown = (e: React.PointerEvent<SVGSVGElement>) => {
    if (e.button !== 0 && e.button !== 1) return;
    (e.currentTarget as Element).setPointerCapture(e.pointerId);
    setDrag({
      mode: 'pan',
      startClientX: e.clientX,
      startClientY: e.clientY,
      startViewX: view.x,
      startViewY: view.y,
      moved: false,
    });
  };

  const handleNodePointerDown = (
    e: React.PointerEvent<SVGGElement>,
    pn: PositionedNode,
  ) => {
    if (e.button !== 0) return;
    e.stopPropagation();
    onSelect({ kind: 'node', id: pn.id });
    setDrag({
      mode: 'node',
      startClientX: e.clientX,
      startClientY: e.clientY,
      startViewX: view.x,
      startViewY: view.y,
      nodeId: pn.id,
      startNodeX: pn.x,
      startNodeY: pn.y,
      moved: false,
    });
  };

  const handleEdgeEndPointerDown = (
    e: React.PointerEvent<SVGCircleElement>,
    edgeId: string,
    end: 'source' | 'target',
    anchorNodeId: string,
  ) => {
    if (e.button !== 0) return;
    e.stopPropagation();
    setDrag({
      mode: 'edge-end',
      startClientX: e.clientX,
      startClientY: e.clientY,
      startViewX: view.x,
      startViewY: view.y,
      edgeId,
      edgeEnd: end,
      anchorNodeId,
      moved: false,
    });
  };

  const handlePointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    let worldSvg: Point | null = null;
    if (containerRef.current) {
      const rect = containerRef.current.getBoundingClientRect();
      const svgX = (e.clientX - rect.left - view.x) / view.scale;
      const svgY = (e.clientY - rect.top - view.y) / view.scale;
      worldSvg = { x: svgX, y: svgY };
      setCursorWorld({
        x: Math.round(svgX),
        y: Math.round(-svgY),
      });
    }

    if (!drag) return;
    const dx = e.clientX - drag.startClientX;
    const dy = e.clientY - drag.startClientY;
    const moved = drag.moved || Math.hypot(dx, dy) > 3;

    if (drag.mode === 'pan') {
      if (moved) {
        setView((prev) => ({
          ...prev,
          x: drag.startViewX + dx,
          y: drag.startViewY + dy,
        }));
      }
      if (!drag.moved && moved) {
        setDrag({ ...drag, moved: true });
      }
      return;
    }

    if (drag.mode === 'node' && drag.nodeId !== undefined) {
      if (moved) {
        const nextX = Math.round((drag.startNodeX ?? 0) + dx / view.scale);
        const nextY = Math.round((drag.startNodeY ?? 0) + dy / view.scale);
        setDragOffset({ nodeId: drag.nodeId, x: nextX, y: nextY });
      }
      if (!drag.moved && moved) {
        setDrag({ ...drag, moved: true });
      }
      return;
    }

    if (
      drag.mode === 'edge-end' &&
      drag.edgeId &&
      drag.edgeEnd &&
      drag.anchorNodeId &&
      worldSvg &&
      layout
    ) {
      const anchorNode = layout.nodes.find((n) => n.id === drag.anchorNodeId);
      if (anchorNode) {
        const side = nearestSide(anchorNode, worldSvg);
        setEdgeSnapPreview({
          edgeId: drag.edgeId,
          end: drag.edgeEnd,
          nodeId: anchorNode.id,
          side,
          cursor: worldSvg,
        });
      }
      if (!drag.moved && moved) {
        setDrag({ ...drag, moved: true });
      }
    }
  };

  const handlePointerUp = () => {
    if (!drag) return;
    if (drag.mode === 'pan' && !drag.moved) {
      onSelect({ kind: 'document' });
    }
    if (drag.mode === 'node' && drag.moved && dragOffset && drag.nodeId) {
      onPinNode(drag.nodeId, { x: dragOffset.x, y: -dragOffset.y });
    }
    if (drag.mode === 'edge-end' && edgeSnapPreview) {
      onSetEdgeSide(
        edgeSnapPreview.edgeId,
        edgeSnapPreview.end,
        edgeSnapPreview.side,
      );
    }
    setDrag(null);
    setDragOffset(null);
    setEdgeSnapPreview(null);
  };

  const zoomBy = (factor: number) => {
    if (!containerRef.current) return;
    const rect = containerRef.current.getBoundingClientRect();
    const cx = rect.width / 2;
    const cy = rect.height / 2;
    setView((prev) => {
      const nextScale = Math.min(3, Math.max(0.2, prev.scale * factor));
      const worldX = (cx - prev.x) / prev.scale;
      const worldY = (cy - prev.y) / prev.scale;
      return {
        scale: nextScale,
        x: cx - worldX * nextScale,
        y: cy - worldY * nextScale,
      };
    });
  };

  // Compute subtle XY ruler ticks
  const { xTicks, yTicks } = useMemo(() => {
    if (!settings.showRulers) return { xTicks: [], yTicks: [] };
    const { major, minor } = pickTickStep(view.scale);
    const minWorldX =
      Math.floor((RULER_LEFT - view.x) / view.scale / minor) * minor;
    const maxWorldX =
      Math.ceil((viewport.width - view.x) / view.scale / minor) * minor;
    const minWorldY =
      Math.floor((RULER_TOP - view.y) / view.scale / minor) * minor;
    const maxWorldY =
      Math.ceil((viewport.height - view.y) / view.scale / minor) * minor;

    const xs: { world: number; screen: number; isMajor: boolean }[] = [];
    for (let w = minWorldX; w <= maxWorldX; w += minor) {
      const screen = w * view.scale + view.x;
      if (screen >= RULER_LEFT && screen <= viewport.width) {
        xs.push({ world: w, screen, isMajor: w % major === 0 });
      }
    }

    const ys: { world: number; screen: number; isMajor: boolean }[] = [];
    for (let w = minWorldY; w <= maxWorldY; w += minor) {
      const screen = w * view.scale + view.y;
      if (screen >= RULER_TOP && screen <= viewport.height) {
        const cartesianY = w === 0 ? 0 : -w;
        ys.push({ world: cartesianY, screen, isMajor: w % major === 0 });
      }
    }

    return { xTicks: xs, yTicks: ys };
  }, [
    settings.showRulers,
    view.scale,
    view.x,
    view.y,
    viewport.height,
    viewport.width,
  ]);

  const activeNodeMarker = useMemo(() => {
    if (!layout) return null;
    if (dragOffset) {
      return {
        x: dragOffset.x,
        svgY: dragOffset.y,
        y: dragOffset.y === 0 ? 0 : -dragOffset.y,
        isDragging: true,
      };
    }
    if (selection.kind === 'node') {
      const found = layout.nodes.find((n) => n.id === selection.id);
      if (found) {
        return {
          x: found.x,
          svgY: found.y,
          y: found.y === 0 ? 0 : -found.y,
          isDragging: false,
        };
      }
    }
    return null;
  }, [dragOffset, layout, selection]);

  // Minimap transform
  const minimap = useMemo(() => {
    const pad = 48;
    const minX = contentBounds.minX - pad;
    const minY = contentBounds.minY - pad;
    const w = Math.max(200, contentBounds.maxX - contentBounds.minX + pad * 2);
    const h = Math.max(140, contentBounds.maxY - contentBounds.minY + pad * 2);
    const scale = Math.min((MINIMAP_W - 12) / w, (MINIMAP_H - 12) / h);
    const ox = (MINIMAP_W - w * scale) / 2 - minX * scale;
    const oy = (MINIMAP_H - h * scale) / 2 - minY * scale;

    const viewWorldLeft = (rulerLeft - view.x) / view.scale;
    const viewWorldTop = (rulerTop - view.y) / view.scale;
    const viewWorldW = (viewport.width - rulerLeft) / view.scale;
    const viewWorldH = (viewport.height - rulerTop) / view.scale;

    return {
      scale,
      ox,
      oy,
      vpRect: {
        x: viewWorldLeft * scale + ox,
        y: viewWorldTop * scale + oy,
        width: viewWorldW * scale,
        height: viewWorldH * scale,
      },
    };
  }, [
    contentBounds,
    rulerLeft,
    rulerTop,
    view.scale,
    view.x,
    view.y,
    viewport.height,
    viewport.width,
  ]);

  const panFromMinimap = (e: React.PointerEvent<SVGSVGElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const mx = e.clientX - rect.left;
    const my = e.clientY - rect.top;
    const worldX = (mx - minimap.ox) / minimap.scale;
    const worldY = (my - minimap.oy) / minimap.scale;
    const centerX = rulerLeft + (viewport.width - rulerLeft) / 2;
    const centerY = rulerTop + (viewport.height - rulerTop) / 2;
    setView((prev) => ({
      ...prev,
      x: centerX - worldX * prev.scale,
      y: centerY - worldY * prev.scale,
    }));
  };

  const renderNodeShape = (pn: PositionedNode, isSelected: boolean) => {
    const kind = pn.node.kind ?? 'process';
    const palette = getNodePalette(kind);
    const fill = pn.node.style?.fill ?? palette.fill;
    const stroke = isSelected
      ? '#2563eb'
      : (pn.node.style?.stroke ?? palette.stroke);
    const strokeWidth = isSelected ? 2.4 : 1.6;
    const { width, height } = pn;

    if (kind === 'decision') {
      const cx = width / 2;
      const cy = height / 2;
      return (
        <polygon
          points={`${cx},0 ${width},${cy} ${cx},${height} 0,${cy}`}
          fill={fill}
          stroke={stroke}
          strokeWidth={strokeWidth}
        />
      );
    }
    if (kind === 'io') {
      const skew = 14;
      return (
        <polygon
          points={`${skew},0 ${width},0 ${width - skew},${height} 0,${height}`}
          fill={fill}
          stroke={stroke}
          strokeWidth={strokeWidth}
        />
      );
    }
    if (kind === 'start' || kind === 'end') {
      return (
        <rect
          x={0}
          y={0}
          width={width}
          height={height}
          rx={height / 2}
          ry={height / 2}
          fill={fill}
          stroke={stroke}
          strokeWidth={strokeWidth}
        />
      );
    }
    if (kind === 'note') {
      return (
        <rect
          x={0}
          y={0}
          width={width}
          height={height}
          rx={6}
          fill={fill}
          stroke={stroke}
          strokeWidth={strokeWidth}
          strokeDasharray="5 3"
        />
      );
    }
    return (
      <rect
        x={0}
        y={0}
        width={width}
        height={height}
        rx={8}
        fill={fill}
        stroke={stroke}
        strokeWidth={strokeWidth}
      />
    );
  };

  const activeScreenX = activeNodeMarker
    ? activeNodeMarker.x * view.scale + view.x
    : null;
  const activeScreenY = activeNodeMarker
    ? activeNodeMarker.svgY * view.scale + view.y
    : null;

  const selectedEdgeObj =
    selection.kind === 'edge' && layout
      ? layout.edges.find((e) => e.id === selection.id)
      : undefined;

  return (
    <div className="canvas-shell" ref={containerRef}>
      {hasValidationErrors && (
        <div className="canvas-stale-banner">
          Showing last valid diagram — fix JSON diagnostics to update
        </div>
      )}

      {/* Minimap */}
      {settings.showMinimap && layout && (
        <div className="minimap-card" aria-label="Diagram minimap">
          <svg
            width={MINIMAP_W}
            height={MINIMAP_H}
            className="minimap-svg"
            onPointerDown={(e) => {
              e.stopPropagation();
              (e.currentTarget as Element).setPointerCapture(e.pointerId);
              setMinimapDragging(true);
              panFromMinimap(e);
            }}
            onPointerMove={(e) => {
              if (!minimapDragging) return;
              panFromMinimap(e);
            }}
            onPointerUp={() => setMinimapDragging(false)}
            onPointerCancel={() => setMinimapDragging(false)}
          >
            <g transform={`translate(${minimap.ox}, ${minimap.oy}) scale(${minimap.scale})`}>
              {layout.groups.map((g) => (
                <rect
                  key={g.id}
                  x={g.x}
                  y={g.y}
                  width={g.width}
                  height={g.height}
                  rx={8}
                  fill="#e2e8f0"
                  fillOpacity={0.5}
                  stroke="#94a3b8"
                  strokeWidth={1 / minimap.scale}
                />
              ))}
              {layout.edges.map((re) => (
                <path
                  key={re.id}
                  d={pointsToSvgPath(re.points)}
                  fill="none"
                  stroke={
                    selection.kind === 'edge' && selection.id === re.id
                      ? '#2563eb'
                      : '#94a3b8'
                  }
                  strokeWidth={1.2 / minimap.scale}
                />
              ))}
              {layout.nodes.map((n) => (
                <rect
                  key={n.id}
                  x={n.x}
                  y={n.y}
                  width={n.width}
                  height={n.height}
                  rx={6}
                  fill={
                    selection.kind === 'node' && selection.id === n.id
                      ? '#2563eb'
                      : n.pinned
                        ? '#f59e0b'
                        : '#64748b'
                  }
                  fillOpacity={0.85}
                />
              ))}
            </g>
            <rect
              x={minimap.vpRect.x}
              y={minimap.vpRect.y}
              width={Math.max(8, minimap.vpRect.width)}
              height={Math.max(8, minimap.vpRect.height)}
              fill="rgba(37, 99, 235, 0.1)"
              stroke="#2563eb"
              strokeWidth={1.2}
              rx={2}
            />
          </svg>
        </div>
      )}

      <div className="canvas-controls">
        <button
          type="button"
          className="icon-btn"
          title="Zoom out"
          onClick={() => zoomBy(0.85)}
        >
          <Minus size={14} />
        </button>
        <span className="zoom-readout">{Math.round(view.scale * 100)}%</span>
        <button
          type="button"
          className="icon-btn"
          title="Zoom in"
          onClick={() => zoomBy(1.18)}
        >
          <Plus size={14} />
        </button>
        <button
          type="button"
          className="icon-btn"
          title="Fit to view"
          onClick={fitToView}
        >
          <Maximize2 size={14} />
        </button>
        <button
          type="button"
          className="icon-btn"
          title="Re-run auto-layout (unpin all)"
          onClick={onResetLayout}
        >
          <RotateCcw size={14} />
        </button>
      </div>

      <div
        className="canvas-footer-left"
        style={{ left: settings.showRulers ? 36 : 14 }}
      >
        {settings.showRulers && (
          <span className="coord-pill">
            {activeNodeMarker
              ? `Node X:${activeNodeMarker.x} Y:${activeNodeMarker.y}`
              : cursorWorld
                ? `X:${cursorWorld.x} Y:${cursorWorld.y}`
                : 'X:0 Y:0'}
          </span>
        )}
        <span className="canvas-hint">
          Drag background to pan · Scroll to zoom · Drag nodes to pin
          {settings.edgeEndpointDrag ? ' · Drag selected edge tips to snap side' : ''}
        </span>
      </div>

      <svg
        className={`canvas-svg ${drag?.mode === 'pan' ? 'is-panning' : ''}`}
        onWheel={handleWheel}
        onPointerDown={handleCanvasPointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        onPointerLeave={() => setCursorWorld(null)}
      >
        <defs>
          <pattern
            id="glyph-grid"
            width={25 * view.scale}
            height={25 * view.scale}
            patternUnits="userSpaceOnUse"
            x={view.x % (25 * view.scale)}
            y={view.y % (25 * view.scale)}
          >
            <circle cx="1" cy="1" r="1" fill="#cbd5e1" opacity="0.6" />
          </pattern>
          <marker
            id="canvas-arrow"
            viewBox="0 0 10 10"
            refX="8.5"
            refY="5"
            markerWidth="6.5"
            markerHeight="6.5"
            orient="auto-start-reverse"
          >
            <path d="M 1 1.5 L 9 5 L 1 8.5 z" fill="#64748b" />
          </marker>
          <marker
            id="canvas-arrow-selected"
            viewBox="0 0 10 10"
            refX="8.5"
            refY="5"
            markerWidth="6.5"
            markerHeight="6.5"
            orient="auto-start-reverse"
          >
            <path d="M 1 1.5 L 9 5 L 1 8.5 z" fill="#2563eb" />
          </marker>
        </defs>

        <rect width="100%" height="100%" fill="url(#glyph-grid)" />

        {/* Subtle origin axes (x=0, y=0) */}
        {settings.showRulers && (
          <g pointerEvents="none" opacity={0.45}>
            {view.x >= RULER_LEFT && view.x <= viewport.width && (
              <line
                x1={view.x}
                y1={RULER_TOP}
                x2={view.x}
                y2={viewport.height}
                stroke="#94a3b8"
                strokeWidth={1}
                strokeDasharray="4 4"
              />
            )}
            {view.y >= RULER_TOP && view.y <= viewport.height && (
              <line
                x1={RULER_LEFT}
                y1={view.y}
                x2={viewport.width}
                y2={view.y}
                stroke="#94a3b8"
                strokeWidth={1}
                strokeDasharray="4 4"
              />
            )}
          </g>
        )}

        {/* Subtle alignment guides to rulers for selected/dragged node */}
        {settings.showRulers &&
          activeNodeMarker &&
          activeScreenX !== null &&
          activeScreenY !== null && (
            <g
              pointerEvents="none"
              opacity={activeNodeMarker.isDragging ? 0.55 : 0.28}
            >
              <line
                x1={activeScreenX}
                y1={RULER_TOP}
                x2={activeScreenX}
                y2={activeScreenY}
                stroke="#2563eb"
                strokeWidth={1}
                strokeDasharray="3 3"
              />
              <line
                x1={RULER_LEFT}
                y1={activeScreenY}
                x2={activeScreenX}
                y2={activeScreenY}
                stroke="#2563eb"
                strokeWidth={1}
                strokeDasharray="3 3"
              />
            </g>
          )}

        {layout && (
          <g transform={`translate(${view.x}, ${view.y}) scale(${view.scale})`}>
            {/* Groups */}
            {layout.groups.map((pg) => {
              const isSelected =
                selection.kind === 'group' && selection.id === pg.id;
              return (
                <g
                  key={pg.id}
                  onPointerDown={(e) => {
                    e.stopPropagation();
                    onSelect({ kind: 'group', id: pg.id });
                  }}
                  style={{ cursor: 'pointer' }}
                >
                  <rect
                    x={pg.x}
                    y={pg.y}
                    width={pg.width}
                    height={pg.height}
                    rx={10}
                    fill="#f8fafc"
                    fillOpacity={0.75}
                    stroke={isSelected ? '#2563eb' : '#94a3b8'}
                    strokeWidth={isSelected ? 2 : 1.4}
                    strokeDasharray="5 4"
                  />
                  <text
                    x={pg.x + 12}
                    y={pg.y + 21}
                    fontSize={11.5}
                    fontWeight={600}
                    fill="#475569"
                  >
                    {pg.group.label}
                  </text>
                </g>
              );
            })}

            {/* Edges */}
            {layout.edges.map((re) => {
              const isSelected =
                selection.kind === 'edge' && selection.id === re.id;
              const d = pointsToSvgPath(re.points);
              const dash =
                re.edge.kind === 'dashed'
                  ? '6 4'
                  : re.edge.kind === 'dotted'
                    ? '2 4'
                    : undefined;
              return (
                <g
                  key={re.id}
                  onPointerDown={(e) => {
                    e.stopPropagation();
                    onSelect({ kind: 'edge', id: re.id });
                  }}
                  style={{ cursor: 'pointer' }}
                >
                  <path
                    d={d}
                    fill="none"
                    stroke="transparent"
                    strokeWidth={14}
                  />
                  <path
                    d={d}
                    fill="none"
                    stroke={isSelected ? '#2563eb' : '#64748b'}
                    strokeWidth={isSelected ? 2.4 : 1.6}
                    strokeDasharray={dash}
                    markerEnd={
                      isSelected
                        ? 'url(#canvas-arrow-selected)'
                        : 'url(#canvas-arrow)'
                    }
                  />
                  {re.edge.label && re.labelPosition && (
                    <g>
                      <rect
                        x={
                          re.labelPosition.x -
                          (re.edge.label.length * 3.8 + 8)
                        }
                        y={re.labelPosition.y - 10}
                        width={re.edge.label.length * 7.6 + 16}
                        height={20}
                        rx={4}
                        fill="#ffffff"
                        stroke={isSelected ? '#2563eb' : '#cbd5e1'}
                        strokeWidth={1}
                      />
                      <text
                        x={re.labelPosition.x}
                        y={re.labelPosition.y + 4}
                        textAnchor="middle"
                        fontSize={11}
                        fontWeight={500}
                        fill={isSelected ? '#1d4ed8' : '#334155'}
                      >
                        {re.edge.label}
                      </text>
                    </g>
                  )}
                </g>
              );
            })}

            {/* Nodes */}
            {layout.nodes.map((pn) => {
              const isSelected =
                selection.kind === 'node' && selection.id === pn.id;
              const isSnapNode = edgeSnapPreview?.nodeId === pn.id;
              const isDraggingThis = dragOffset?.nodeId === pn.id;
              const drawX = isDraggingThis ? dragOffset.x : pn.x;
              const drawY = isDraggingThis ? dragOffset.y : pn.y;
              const palette = getNodePalette(pn.node.kind);
              const textColor = pn.node.style?.textColor ?? palette.text;
              const cardinals = getCardinalPoints({
                ...pn,
                x: 0,
                y: 0,
              });

              return (
                <g
                  key={pn.id}
                  transform={`translate(${drawX}, ${drawY})`}
                  onPointerDown={(e) => handleNodePointerDown(e, pn)}
                  style={{ cursor: isDraggingThis ? 'grabbing' : 'grab' }}
                >
                  {isSelected && (
                    <rect
                      x={-4}
                      y={-4}
                      width={pn.width + 8}
                      height={pn.height + 8}
                      rx={11}
                      fill="none"
                      stroke="#3b82f6"
                      strokeOpacity={0.35}
                      strokeWidth={3}
                    />
                  )}
                  {renderNodeShape(pn, isSelected)}
                  <text
                    x={pn.width / 2}
                    y={pn.height / 2 + 4}
                    textAnchor="middle"
                    fontSize={12.5}
                    fontWeight={600}
                    fill={textColor}
                    style={{ userSelect: 'none', pointerEvents: 'none' }}
                  >
                    {pn.node.label}
                  </text>

                  {/* Cardinal anchor dots when node is selected or being snapped to */}
                  {(isSelected || isSnapNode) && (
                    <g pointerEvents="none">
                      {(['north', 'east', 'south', 'west'] as PortSide[]).map(
                        (side) => {
                          const pt = cardinals[side];
                          const highlighted =
                            isSnapNode && edgeSnapPreview?.side === side;
                          return (
                            <circle
                              key={side}
                              cx={pt.x}
                              cy={pt.y}
                              r={highlighted ? 6 : 3.2}
                              fill={highlighted ? '#2563eb' : '#ffffff'}
                              stroke="#2563eb"
                              strokeWidth={highlighted ? 2 : 1.5}
                            />
                          );
                        },
                      )}
                    </g>
                  )}

                  {pn.pinned && (
                    <g
                      transform={`translate(${pn.width - 18}, -7)`}
                      aria-label="Pinned node"
                    >
                      <circle
                        cx={9}
                        cy={9}
                        r={9}
                        fill="#f59e0b"
                        stroke="#ffffff"
                        strokeWidth={1.5}
                      />
                      <Pin
                        x={4}
                        y={4}
                        size={10}
                        color="#ffffff"
                        strokeWidth={2.4}
                      />
                    </g>
                  )}
                </g>
              );
            })}

            {/* Draggable endpoint handles for selected edge */}
            {settings.edgeEndpointDrag &&
              selectedEdgeObj &&
              selectedEdgeObj.points.length >= 2 && (
                <g>
                  {(() => {
                    const startPt = selectedEdgeObj.points[0];
                    const endPt =
                      selectedEdgeObj.points[selectedEdgeObj.points.length - 1];
                    return (
                      <>
                        <circle
                          cx={startPt.x}
                          cy={startPt.y}
                          r={6}
                          fill="#ffffff"
                          stroke="#2563eb"
                          strokeWidth={2.2}
                          style={{ cursor: 'crosshair' }}
                          onPointerDown={(e) =>
                            handleEdgeEndPointerDown(
                              e,
                              selectedEdgeObj.id,
                              'source',
                              selectedEdgeObj.edge.source,
                            )
                          }
                        >
                          <title>Drag to change Exit Side</title>
                        </circle>
                        <circle
                          cx={endPt.x}
                          cy={endPt.y}
                          r={6}
                          fill="#2563eb"
                          stroke="#ffffff"
                          strokeWidth={2}
                          style={{ cursor: 'crosshair' }}
                          onPointerDown={(e) =>
                            handleEdgeEndPointerDown(
                              e,
                              selectedEdgeObj.id,
                              'target',
                              selectedEdgeObj.edge.target,
                            )
                          }
                        >
                          <title>Drag to change Entry Side</title>
                        </circle>
                      </>
                    );
                  })()}
                </g>
              )}

            {/* Live snap line when dragging an edge endpoint */}
            {edgeSnapPreview &&
              (() => {
                const anchorNode = layout.nodes.find(
                  (n) => n.id === edgeSnapPreview.nodeId,
                );
                if (!anchorNode) return null;
                const snapPt =
                  getCardinalPoints(anchorNode)[edgeSnapPreview.side];
                return (
                  <line
                    x1={snapPt.x}
                    y1={snapPt.y}
                    x2={edgeSnapPreview.cursor.x}
                    y2={edgeSnapPreview.cursor.y}
                    stroke="#2563eb"
                    strokeWidth={1.6}
                    strokeDasharray="4 3"
                    pointerEvents="none"
                  />
                );
              })()}
          </g>
        )}

        {/* Subtle XY Rulers overlay */}
        {settings.showRulers && (
          <g pointerEvents="none">
            <rect
              x={RULER_LEFT}
              y={0}
              width={Math.max(0, viewport.width - RULER_LEFT)}
              height={RULER_TOP}
              fill="rgba(255, 255, 255, 0.9)"
            />
            <line
              x1={RULER_LEFT}
              y1={RULER_TOP}
              x2={viewport.width}
              y2={RULER_TOP}
              stroke="#e2e8f0"
              strokeWidth={1}
            />
            {xTicks.map((t) => (
              <g key={`x-${t.world}`}>
                <line
                  x1={t.screen}
                  y1={t.isMajor ? 10 : 16}
                  x2={t.screen}
                  y2={RULER_TOP}
                  stroke={t.world === 0 ? '#64748b' : '#cbd5e1'}
                  strokeWidth={1}
                />
                {t.isMajor && (
                  <text
                    x={t.screen + 3}
                    y={10}
                    fontSize={9.5}
                    fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace"
                    fill={t.world === 0 ? '#475569' : '#94a3b8'}
                  >
                    {t.world}
                  </text>
                )}
              </g>
            ))}

            <rect
              x={0}
              y={RULER_TOP}
              width={RULER_LEFT}
              height={Math.max(0, viewport.height - RULER_TOP)}
              fill="rgba(255, 255, 255, 0.9)"
            />
            <line
              x1={RULER_LEFT}
              y1={RULER_TOP}
              x2={RULER_LEFT}
              y2={viewport.height}
              stroke="#e2e8f0"
              strokeWidth={1}
            />
            {yTicks.map((t) => (
              <g key={`y-${t.world}`}>
                <line
                  x1={t.isMajor ? 14 : 20}
                  y1={t.screen}
                  x2={RULER_LEFT}
                  y2={t.screen}
                  stroke={t.world === 0 ? '#64748b' : '#cbd5e1'}
                  strokeWidth={1}
                />
                {t.isMajor && (
                  <text
                    x={11}
                    y={t.screen + 3}
                    fontSize={9.5}
                    fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace"
                    fill={t.world === 0 ? '#475569' : '#94a3b8'}
                    textAnchor="middle"
                    transform={`rotate(-90 11 ${t.screen + 3})`}
                  >
                    {t.world}
                  </text>
                )}
              </g>
            ))}

            {activeNodeMarker &&
              activeScreenX !== null &&
              activeScreenX >= RULER_LEFT &&
              activeScreenX <= viewport.width && (
                <g>
                  <line
                    x1={activeScreenX}
                    y1={0}
                    x2={activeScreenX}
                    y2={RULER_TOP}
                    stroke="#2563eb"
                    strokeWidth={1.5}
                  />
                  <rect
                    x={activeScreenX - 15}
                    y={2}
                    width={30}
                    height={14}
                    rx={3}
                    fill="#2563eb"
                  />
                  <text
                    x={activeScreenX}
                    y={12}
                    textAnchor="middle"
                    fontSize={9}
                    fontWeight={600}
                    fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace"
                    fill="#ffffff"
                  >
                    {activeNodeMarker.x}
                  </text>
                </g>
              )}

            {activeNodeMarker &&
              activeScreenY !== null &&
              activeScreenY >= RULER_TOP &&
              activeScreenY <= viewport.height && (
                <g>
                  <line
                    x1={0}
                    y1={activeScreenY}
                    x2={RULER_LEFT}
                    y2={activeScreenY}
                    stroke="#2563eb"
                    strokeWidth={1.5}
                  />
                  <rect
                    x={1}
                    y={activeScreenY - 7}
                    width={24}
                    height={14}
                    rx={3}
                    fill="#2563eb"
                  />
                  <text
                    x={13}
                    y={activeScreenY + 3}
                    textAnchor="middle"
                    fontSize={8.5}
                    fontWeight={600}
                    fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace"
                    fill="#ffffff"
                  >
                    {activeNodeMarker.y}
                  </text>
                </g>
              )}

            <rect
              x={0}
              y={0}
              width={RULER_LEFT}
              height={RULER_TOP}
              fill="#f8fafc"
              stroke="#e2e8f0"
              strokeWidth={1}
            />
            <text
              x={RULER_LEFT / 2}
              y={14}
              textAnchor="middle"
              fontSize={8.5}
              fontWeight={600}
              fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace"
              fill="#94a3b8"
            >
              XY
            </text>
          </g>
        )}
      </svg>
    </div>
  );
};
