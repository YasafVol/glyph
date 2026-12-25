import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Circle,
  Diamond,
  Maximize2,
  Minus,
  MousePointer2,
  Pin,
  Plus,
  Redo2,
  RotateCcw,
  Square,
  StickyNote,
  Undo2,
} from 'lucide-react';
import type {
  EditorSettings,
  GlyphGroup,
  LayoutResult,
  NodeKind,
  Point,
  PortSide,
  PositionedNode,
  Selection,
  Size,
} from '../model/types';
import { wrapLabelLines } from '../layout/elkLayout';
import {
  buildRoughEdgePaths,
  buildRoughGroupPaths,
  buildRoughNodePaths,
} from '../render/roughRenderer';
import {
  buildEdgePath,
  getNodePalette,
  pointsToSvgPath,
} from '../render/svgExport';
import {
  SelectionToolbar,
  type AnchorRect,
  type SelectionToolbarActions,
} from './SelectionToolbar';

export type CanvasTool =
  | 'select'
  | 'process'
  | 'decision'
  | 'start'
  | 'io'
  | 'note';

interface DiagramCanvasProps extends SelectionToolbarActions {
  groups: GlyphGroup[];
  layout: LayoutResult | null;
  selection: Selection;
  settings: EditorSettings;
  accent?: string;
  hasValidationErrors: boolean;
  fitSignal: number;
  canUndo: boolean;
  canRedo: boolean;
  onUndo: () => void;
  onRedo: () => void;
  onToggleSketch: () => void;
  onSelect: (selection: Selection) => void;
  onPlaceNode: (kind: NodeKind, position: Point) => void;
  onCreateEdge: (
    sourceId: string,
    targetId: string,
    sourceSide: PortSide,
    targetSide: PortSide,
  ) => void;
  onRenameLabel: (kind: 'node' | 'edge', id: string, label: string) => void;
  onPinNode: (nodeId: string, position: Point) => void;
  onUnpinNode: (nodeId: string) => void;
  onResizeNode: (nodeId: string, size: Size) => void;
  onSetEdgeSide: (
    edgeId: string,
    end: 'source' | 'target',
    side: PortSide,
  ) => void;
  onUpdateEdgeWaypoints: (edgeId: string, waypoints: Point[]) => void;
  onResetLayout: () => void;
}

interface ViewTransform {
  x: number;
  y: number;
  scale: number;
}

interface DragState {
  mode: 'pan' | 'node' | 'resize' | 'edge-end' | 'new-edge' | 'waypoint';
  clickedGroupId?: string;
  startClientX: number;
  startClientY: number;
  startViewX: number;
  startViewY: number;
  nodeId?: string;
  startNodeX?: number;
  startNodeY?: number;
  startNodeW?: number;
  startNodeH?: number;
  edgeId?: string;
  edgeEnd?: 'source' | 'target';
  anchorNodeId?: string;
  sourceSide?: PortSide;
  waypointIndex?: number;
  baseWaypoints?: Point[];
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

/** Point halfway along a polyline, measured by length. */
function polylineMidpoint(points: Point[]): Point | undefined {
  const lengths = points
    .slice(1)
    .map((p, i) => Math.hypot(p.x - points[i].x, p.y - points[i].y));
  let remaining = lengths.reduce((sum, l) => sum + l, 0) / 2;
  for (let i = 0; i < lengths.length; i += 1) {
    if (remaining <= lengths[i] && lengths[i] > 0) {
      const t = remaining / lengths[i];
      return {
        x: points[i].x + (points[i + 1].x - points[i].x) * t,
        y: points[i].y + (points[i + 1].y - points[i].y) * t,
      };
    }
    remaining -= lengths[i];
  }
  return points[0];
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
  accent,
  hasValidationErrors,
  fitSignal,
  canUndo,
  canRedo,
  onUndo,
  onRedo,
  onToggleSketch,
  onSelect,
  onPlaceNode,
  onCreateEdge,
  onRenameLabel,
  onPinNode,
  onUnpinNode,
  onResizeNode,
  onSetEdgeSide,
  onUpdateEdgeWaypoints,
  onResetLayout,
  groups,
  onUpdateNode,
  onUpdateEdge,
  onTogglePinNode,
  onDuplicateNode,
  onDeleteSelected,
  onClearEdgeWaypoints,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const topOverlayRef = useRef<HTMLDivElement | null>(null);
  const [viewport, setViewport] = useState<{ width: number; height: number }>({
    width: 800,
    height: 600,
  });
  const [view, setView] = useState<ViewTransform>({ x: 56, y: 56, scale: 1 });
  const [tool, setTool] = useState<CanvasTool>('select');
  const [drag, setDrag] = useState<DragState | null>(null);
  const [dragOffset, setDragOffset] = useState<{
    nodeId: string;
    x: number;
    y: number;
  } | null>(null);
  const [resizePreview, setResizePreview] = useState<{
    nodeId: string;
    width: number;
    height: number;
  } | null>(null);
  const [edgeSnapPreview, setEdgeSnapPreview] = useState<{
    edgeId: string;
    end: 'source' | 'target';
    nodeId: string;
    side: PortSide;
    cursor: Point;
  } | null>(null);
  const [newEdgePreview, setNewEdgePreview] = useState<{
    sourceId: string;
    sourceSide: PortSide;
    startPt: Point;
    cursor: Point;
    targetId?: string;
    targetSide?: PortSide;
  } | null>(null);
  const [waypointPreview, setWaypointPreview] = useState<{
    edgeId: string;
    waypointsSvg: Point[];
  } | null>(null);
  const [inlineEdit, setInlineEdit] = useState<{
    kind: 'node' | 'edge';
    id: string;
    value: string;
    screenX: number;
    screenY: number;
  } | null>(null);
  const [cursorWorld, setCursorWorld] = useState<Point | null>(null);
  const [hoveredNodeId, setHoveredNodeId] = useState<string | null>(null);
  const [minimapDragging, setMinimapDragging] = useState(false);

  const rulerLeft = settings.showRulers ? RULER_LEFT : 0;
  const rulerTop = settings.showRulers ? RULER_TOP : 0;
  const isSketch = settings.renderStyle === 'sketch';
  const canvasFont = isSketch
    ? "'Comic Sans MS', 'Bradley Hand', 'Segoe Print', cursive, sans-serif"
    : 'inherit';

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

    const padX = 36;
    const padTop = 64;
    const padBottom = 46;
    const availW = Math.max(100, rect.width - rulerLeft - padX * 2);
    const availH = Math.max(100, rect.height - rulerTop - padTop - padBottom);
    const scale = Math.min(
      1.25,
      Math.max(0.25, Math.min(availW / contentW, availH / contentH)),
    );

    const centerX = rulerLeft + (rect.width - rulerLeft) / 2;
    const centerY = rulerTop + padTop + (rect.height - rulerTop - padTop - padBottom) / 2;
    const x = centerX - (minX + contentW / 2) * scale;
    const y = centerY - (minY + contentH / 2) * scale;

    setView({ x, y, scale });
  }, [contentBounds, layout, rulerLeft, rulerTop]);

  useEffect(() => {
    fitToView();
  }, [fitSignal, fitToView]);

  // Canvas keyboard shortcuts: tool switching, Escape, Enter to edit, zoom-to-fit
  useEffect(() => {
    const isEditable = (target: EventTarget | null) => {
      if (!(target instanceof HTMLElement)) return false;
      const tag = target.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return true;
      return target.isContentEditable;
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (isEditable(e.target)) return;

      const mod = e.metaKey || e.ctrlKey;
      const lower = e.key.toLowerCase();

      // Zoom to fit: Shift+1 or Cmd/Ctrl+0
      if (
        (e.shiftKey && !mod && !e.altKey && (e.key === '!' || e.code === 'Digit1')) ||
        (mod && !e.altKey && !e.shiftKey && (e.key === '0' || e.code === 'Digit0'))
      ) {
        e.preventDefault();
        fitToView();
        return;
      }

      if (e.key === 'Escape') {
        if (inlineEdit) {
          e.preventDefault();
          setInlineEdit(null);
        } else if (tool !== 'select') {
          e.preventDefault();
          setTool('select');
        } else if (selection.kind !== 'document') {
          e.preventDefault();
          onSelect({ kind: 'document' });
        }
        return;
      }

      if (e.key === 'Enter' && !mod && !e.altKey && !inlineEdit && layout) {
        if (selection.kind === 'node') {
          const pn = layout.nodes.find((n) => n.id === selection.id);
          if (pn) {
            e.preventDefault();
            setInlineEdit({
              kind: 'node',
              id: pn.id,
              value: pn.node.label,
              screenX: (pn.x + pn.width / 2) * view.scale + view.x,
              screenY: (pn.y + pn.height / 2) * view.scale + view.y,
            });
          }
        } else if (selection.kind === 'edge') {
          const re = layout.edges.find((ed) => ed.id === selection.id);
          const mid =
            re?.labelPosition ??
            re?.points[Math.floor((re?.points.length ?? 0) / 2)];
          if (re && mid) {
            e.preventDefault();
            setInlineEdit({
              kind: 'edge',
              id: re.id,
              value: re.edge.label ?? '',
              screenX: mid.x * view.scale + view.x,
              screenY: mid.y * view.scale + view.y,
            });
          }
        }
        return;
      }

      // Single-key tool shortcuts (no modifiers)
      if (!mod && !e.altKey && !e.shiftKey) {
        if (lower === 'v' || e.key === '1') {
          e.preventDefault();
          setTool('select');
        } else if (lower === 'r' || e.key === '2') {
          e.preventDefault();
          setTool('process');
        } else if (lower === 'd' || e.key === '3') {
          e.preventDefault();
          setTool('decision');
        } else if (lower === 'o' || e.key === '4') {
          e.preventDefault();
          setTool('start');
        } else if (lower === 'i' || e.key === '5') {
          e.preventDefault();
          setTool('io');
        } else if (lower === 'n' || e.key === '6') {
          e.preventDefault();
          setTool('note');
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [fitToView, inlineEdit, layout, onSelect, selection, tool, view.scale, view.x, view.y]);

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

    // Click-to-place node when a creation tool is active
    if (tool !== 'select' && e.button === 0 && containerRef.current) {
      const rect = containerRef.current.getBoundingClientRect();
      const svgX = (e.clientX - rect.left - view.x) / view.scale;
      const svgY = (e.clientY - rect.top - view.y) / view.scale;
      onPlaceNode(tool, { x: Math.round(svgX - 70), y: Math.round(-(svgY - 26)) });
      setTool('select');
      return;
    }

    e.preventDefault();
    const clickedGroupId =
      (e.target as Element | null)
        ?.closest('[data-group-id]')
        ?.getAttribute('data-group-id') ?? undefined;

    (e.currentTarget as Element).setPointerCapture(e.pointerId);
    setDrag({
      mode: 'pan',
      clickedGroupId,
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
    if (e.button !== 0 || tool !== 'select') return;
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

  const handleNodeResizePointerDown = (
    e: React.PointerEvent<SVGRectElement>,
    pn: PositionedNode,
  ) => {
    if (e.button !== 0) return;
    e.stopPropagation();
    setDrag({
      mode: 'resize',
      startClientX: e.clientX,
      startClientY: e.clientY,
      startViewX: view.x,
      startViewY: view.y,
      nodeId: pn.id,
      startNodeW: pn.width,
      startNodeH: pn.height,
      moved: false,
    });
  };

  const handleAnchorStartNewEdge = (
    e: React.PointerEvent<SVGCircleElement>,
    pn: PositionedNode,
    side: PortSide,
  ) => {
    if (e.button !== 0) return;
    e.stopPropagation();
    const startPt = getCardinalPoints(pn)[side];
    setDrag({
      mode: 'new-edge',
      startClientX: e.clientX,
      startClientY: e.clientY,
      startViewX: view.x,
      startViewY: view.y,
      nodeId: pn.id,
      sourceSide: side,
      moved: false,
    });
    setNewEdgePreview({
      sourceId: pn.id,
      sourceSide: side,
      startPt,
      cursor: startPt,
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

  const handleWaypointPointerDown = (
    e: React.PointerEvent<SVGGElement | SVGCircleElement>,
    edgeId: string,
    existingWaypointsSvg: Point[],
    index: number,
    insertNew: boolean,
  ) => {
    if (e.button !== 0) return;
    e.stopPropagation();
    const base = [...existingWaypointsSvg];
    if (insertNew && containerRef.current) {
      const rect = containerRef.current.getBoundingClientRect();
      const svgX = Math.round((e.clientX - rect.left - view.x) / view.scale);
      const svgY = Math.round((e.clientY - rect.top - view.y) / view.scale);
      base.splice(index, 0, { x: svgX, y: svgY });
    }
    setDrag({
      mode: 'waypoint',
      startClientX: e.clientX,
      startClientY: e.clientY,
      startViewX: view.x,
      startViewY: view.y,
      edgeId,
      waypointIndex: index,
      baseWaypoints: base,
      moved: insertNew,
    });
    setWaypointPreview({ edgeId, waypointsSvg: base });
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
      if (!drag.moved && moved) setDrag({ ...drag, moved: true });
      return;
    }

    if (drag.mode === 'node' && drag.nodeId !== undefined) {
      if (moved) {
        const nextX = Math.round((drag.startNodeX ?? 0) + dx / view.scale);
        const nextY = Math.round((drag.startNodeY ?? 0) + dy / view.scale);
        setDragOffset({ nodeId: drag.nodeId, x: nextX, y: nextY });
      }
      if (!drag.moved && moved) setDrag({ ...drag, moved: true });
      return;
    }

    if (drag.mode === 'resize' && drag.nodeId !== undefined) {
      if (moved) {
        const nextW = Math.max(
          60,
          Math.round((drag.startNodeW ?? 140) + dx / view.scale),
        );
        const nextH = Math.max(
          32,
          Math.round((drag.startNodeH ?? 52) + dy / view.scale),
        );
        setResizePreview({ nodeId: drag.nodeId, width: nextW, height: nextH });
      }
      if (!drag.moved && moved) setDrag({ ...drag, moved: true });
      return;
    }

    if (
      drag.mode === 'new-edge' &&
      drag.nodeId &&
      drag.sourceSide &&
      worldSvg &&
      layout
    ) {
      const hovered = layout.nodes.find(
        (n) =>
          n.id !== drag.nodeId &&
          worldSvg!.x >= n.x - 16 &&
          worldSvg!.x <= n.x + n.width + 16 &&
          worldSvg!.y >= n.y - 16 &&
          worldSvg!.y <= n.y + n.height + 16,
      );
      const sourceNode = layout.nodes.find((n) => n.id === drag.nodeId);
      if (sourceNode) {
        setNewEdgePreview({
          sourceId: drag.nodeId,
          sourceSide: drag.sourceSide,
          startPt: getCardinalPoints(sourceNode)[drag.sourceSide],
          cursor: worldSvg,
          targetId: hovered?.id,
          targetSide: hovered ? nearestSide(hovered, worldSvg) : undefined,
        });
      }
      if (!drag.moved && moved) setDrag({ ...drag, moved: true });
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
      if (!drag.moved && moved) setDrag({ ...drag, moved: true });
      return;
    }

    if (
      drag.mode === 'waypoint' &&
      drag.edgeId &&
      drag.waypointIndex !== undefined &&
      drag.baseWaypoints &&
      worldSvg
    ) {
      const updated = drag.baseWaypoints.map((pt, idx) =>
        idx === drag.waypointIndex
          ? { x: Math.round(worldSvg!.x), y: Math.round(worldSvg!.y) }
          : pt,
      );
      setWaypointPreview({ edgeId: drag.edgeId, waypointsSvg: updated });
      if (!drag.moved && moved) setDrag({ ...drag, moved: true });
    }
  };

  const handlePointerUp = () => {
    if (!drag) return;
    if (drag.mode === 'pan' && !drag.moved) {
      if (drag.clickedGroupId) {
        onSelect({ kind: 'group', id: drag.clickedGroupId });
      } else {
        onSelect({ kind: 'document' });
      }
    }
    if (drag.mode === 'node' && drag.moved && dragOffset && drag.nodeId) {
      onPinNode(drag.nodeId, { x: dragOffset.x, y: -dragOffset.y });
    }
    if (drag.mode === 'resize' && drag.moved && resizePreview && drag.nodeId) {
      onResizeNode(drag.nodeId, {
        width: resizePreview.width,
        height: resizePreview.height,
      });
    }
    if (drag.mode === 'edge-end' && edgeSnapPreview) {
      onSetEdgeSide(
        edgeSnapPreview.edgeId,
        edgeSnapPreview.end,
        edgeSnapPreview.side,
      );
    }
    if (
      drag.mode === 'new-edge' &&
      newEdgePreview?.targetId &&
      newEdgePreview.targetSide
    ) {
      onCreateEdge(
        newEdgePreview.sourceId,
        newEdgePreview.targetId,
        newEdgePreview.sourceSide,
        newEdgePreview.targetSide,
      );
    }
    if (drag.mode === 'waypoint' && drag.moved && waypointPreview) {
      onUpdateEdgeWaypoints(
        waypointPreview.edgeId,
        waypointPreview.waypointsSvg.map((p) => ({ x: p.x, y: -p.y })),
      );
    }
    setDrag(null);
    setDragOffset(null);
    setResizePreview(null);
    setEdgeSnapPreview(null);
    setNewEdgePreview(null);
    setWaypointPreview(null);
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

  const renderNodeHalo = (pn: PositionedNode, stroke: string) => {
    const kind = pn.node.kind ?? 'process';
    const { width, height } = pn;
    const pad = 4;
    if (kind === 'decision') {
      const cx = width / 2;
      const cy = height / 2;
      return (
        <polygon
          points={`${cx},${-pad} ${width + pad},${cy} ${cx},${height + pad} ${-pad},${cy}`}
          fill="none"
          stroke={stroke}
          strokeWidth={1.5}
          strokeOpacity={0.3}
        />
      );
    }
    if (kind === 'io') {
      const skew = 14;
      return (
        <polygon
          points={`${skew - pad},${-pad} ${width + pad},${-pad} ${width - skew + pad},${height + pad} ${-pad},${height + pad}`}
          fill="none"
          stroke={stroke}
          strokeWidth={1.5}
          strokeOpacity={0.3}
        />
      );
    }
    if (kind === 'start' || kind === 'end') {
      const r = (height + pad * 2) / 2;
      return (
        <rect
          x={-pad}
          y={-pad}
          width={width + pad * 2}
          height={height + pad * 2}
          rx={r}
          ry={r}
          fill="none"
          stroke={stroke}
          strokeWidth={1.5}
          strokeOpacity={0.3}
        />
      );
    }
    const rx = kind === 'note' ? 9 : 11;
    return (
      <rect
        x={-pad}
        y={-pad}
        width={width + pad * 2}
        height={height + pad * 2}
        rx={rx}
        fill="none"
        stroke={stroke}
        strokeWidth={1.5}
        strokeOpacity={0.3}
      />
    );
  };

  const renderNodeShape = (pn: PositionedNode, isSelected: boolean) => {
    const kind = pn.node.kind ?? 'process';
    const importance = pn.node.importance ?? 'normal';
    const palette = getNodePalette(kind);
    const fill = pn.node.style?.fill ?? palette.fill;
    const baseStroke =
      pn.node.style?.stroke ??
      (importance === 'primary' && accent ? accent : palette.stroke);
    const stroke = isSelected ? '#2563eb' : baseStroke;
    const baseStrokeWidth =
      kind === 'start' || kind === 'end' ? 1.8 : kind === 'note' ? 1.5 : 1.6;
    const strokeWidth = isSelected
      ? 2.4
      : importance === 'primary'
        ? 2.6
        : importance === 'secondary'
          ? 1.1
          : baseStrokeWidth;
    const { width, height } = pn;
    const halo =
      !isSelected && importance === 'primary'
        ? renderNodeHalo(pn, stroke)
        : null;

    if (isSketch) {
      const specs = buildRoughNodePaths(pn, fill, stroke, strokeWidth, true);
      return (
        <g>
          {halo}
          {specs.map((s, idx) => (
            <path
              key={idx}
              d={s.d}
              fill={s.fill}
              stroke={s.stroke}
              strokeWidth={s.strokeWidth}
              strokeDasharray={s.strokeDasharray}
            />
          ))}
        </g>
      );
    }

    if (kind === 'decision') {
      const cx = width / 2;
      const cy = height / 2;
      return (
        <>
          {halo}
          <polygon
            points={`${cx},0 ${width},${cy} ${cx},${height} 0,${cy}`}
            fill={fill}
            stroke={stroke}
            strokeWidth={strokeWidth}
          />
        </>
      );
    }
    if (kind === 'io') {
      const skew = 14;
      return (
        <>
          {halo}
          <polygon
            points={`${skew},0 ${width},0 ${width - skew},${height} 0,${height}`}
            fill={fill}
            stroke={stroke}
            strokeWidth={strokeWidth}
          />
        </>
      );
    }
    if (kind === 'start' || kind === 'end') {
      return (
        <>
          {halo}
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
        </>
      );
    }
    if (kind === 'note') {
      return (
        <>
          {halo}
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
        </>
      );
    }
    return (
      <>
        {halo}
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
      </>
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

  // Floating selection toolbar: hidden while placing, editing, or dragging
  // (a bare press on empty canvas is not a drag until the pointer moves).
  const toolbarSelection = (() => {
    if (!layout || tool !== 'select' || inlineEdit) return null;
    if (drag && (drag.mode !== 'pan' || drag.moved)) return null;

    const toScreen = (left: number, top: number, w = 0, h = 0): AnchorRect => ({
      left: left * view.scale + view.x,
      top: top * view.scale + view.y,
      right: (left + w) * view.scale + view.x,
      bottom: (top + h) * view.scale + view.y,
    });
    const onScreen = (r: AnchorRect) =>
      r.right >= rulerLeft &&
      r.left <= viewport.width &&
      r.bottom >= rulerTop &&
      r.top <= viewport.height;

    if (selection.kind === 'node') {
      const pn = layout.nodes.find((n) => n.id === selection.id);
      if (!pn) return null;
      const anchor = toScreen(pn.x, pn.y, pn.width, pn.height);
      return onScreen(anchor)
        ? { target: { kind: 'node' as const, node: pn.node }, anchor }
        : null;
    }
    if (selectedEdgeObj) {
      const mid =
        selectedEdgeObj.labelPosition ??
        polylineMidpoint(selectedEdgeObj.points);
      if (!mid) return null;
      // Pad by half a label so the pill clears the label and bend handle.
      const anchor = toScreen(mid.x, mid.y - 10, 0, 20);
      return onScreen(anchor)
        ? {
            target: { kind: 'edge' as const, edge: selectedEdgeObj.edge },
            anchor,
          }
        : null;
    }
    return null;
  })();

  return (
    <div className="canvas-shell" ref={containerRef}>
      {/* Excalidraw-style Floating Canvas Toolbar & Stale Banner */}
      <div
        ref={topOverlayRef}
        className="canvas-top-overlay"
        style={{ top: settings.showRulers ? 32 : 12 }}
      >
        <div
          className="canvas-toolbar"
          role="toolbar"
          aria-label="Canvas drawing tools"
        >
        <button
          type="button"
          className={`tool-btn ${tool === 'select' ? 'is-active' : ''}`}
          onClick={() => setTool('select')}
          title="Select / Pan (V)"
        >
          <MousePointer2 size={14} />
        </button>
        <button
          type="button"
          className={`tool-btn ${tool === 'process' ? 'is-active' : ''}`}
          onClick={() => setTool('process')}
          title="Process (R)"
        >
          <Square size={14} />
        </button>
        <button
          type="button"
          className={`tool-btn ${tool === 'decision' ? 'is-active' : ''}`}
          onClick={() => setTool('decision')}
          title="Decision (D)"
        >
          <Diamond size={14} />
        </button>
        <button
          type="button"
          className={`tool-btn ${tool === 'start' ? 'is-active' : ''}`}
          onClick={() => setTool('start')}
          title="Start / End (O)"
        >
          <Circle size={14} />
        </button>
        <button
          type="button"
          className={`tool-btn ${tool === 'io' ? 'is-active' : ''}`}
          onClick={() => setTool('io')}
          title="I/O (I)"
          aria-label="Place Input / Output parallelogram"
        >
          <svg
            width="14"
            height="14"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <polygon points="6,5 22,5 18,19 2,19" />
          </svg>
        </button>
        <button
          type="button"
          className={`tool-btn ${tool === 'note' ? 'is-active' : ''}`}
          onClick={() => setTool('note')}
          title="Note (N)"
        >
          <StickyNote size={14} />
        </button>

        <span className="tool-sep" />

        <button
          type="button"
          className="tool-btn"
          onClick={onUndo}
          disabled={!canUndo}
          title="Undo (Cmd/Ctrl+Z)"
        >
          <Undo2 size={14} />
        </button>
        <button
          type="button"
          className="tool-btn"
          onClick={onRedo}
          disabled={!canRedo}
          title="Redo (Cmd/Ctrl+Shift+Z)"
        >
          <Redo2 size={14} />
        </button>

        <span className="tool-sep" />

        <button
          type="button"
          className={`tool-btn ${isSketch ? 'is-active' : ''}`}
          onClick={onToggleSketch}
          title={
            isSketch
              ? 'Line quality: Sketchy (click for Clean)'
              : 'Line quality: Clean (click for Sketchy)'
          }
          aria-label="Toggle line quality between Clean and Sketchy"
        >
          {isSketch ? (
            <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
              <path
                d="M 1.5 9.5 C 3.5 4.5, 5.5 13, 8 8 C 10.2 3.8, 12.2 12, 14.5 6.8"
                stroke="currentColor"
                strokeWidth="1.7"
                strokeLinecap="round"
              />
            </svg>
          ) : (
            <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
              <path
                d="M 2 8 L 14 8"
                stroke="currentColor"
                strokeWidth="1.7"
                strokeLinecap="round"
              />
            </svg>
          )}
        </button>
      </div>

        {hasValidationErrors && (
          <div className="canvas-stale-banner">
            Showing last valid diagram — fix JSON diagnostics to update
          </div>
        )}
      </div>

      {toolbarSelection && (
        <SelectionToolbar
          {...toolbarSelection}
          groups={groups}
          viewport={viewport}
          insetLeft={rulerLeft}
          insetTop={rulerTop}
          avoidRef={topOverlayRef}
          onUpdateNode={onUpdateNode}
          onUpdateEdge={onUpdateEdge}
          onTogglePinNode={onTogglePinNode}
          onDuplicateNode={onDuplicateNode}
          onDeleteSelected={onDeleteSelected}
          onClearEdgeWaypoints={onClearEdgeWaypoints}
        />
      )}

      {/* Inline label editor overlay */}
      {inlineEdit && (
        <input
          type="text"
          className="inline-label-input"
          autoFocus
          style={{
            left: Math.max(40, inlineEdit.screenX - 80),
            top: Math.max(36, inlineEdit.screenY - 15),
          }}
          value={inlineEdit.value}
          onChange={(e) =>
            setInlineEdit({ ...inlineEdit, value: e.target.value })
          }
          onBlur={() => {
            onRenameLabel(inlineEdit.kind, inlineEdit.id, inlineEdit.value);
            setInlineEdit(null);
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              e.stopPropagation();
              e.nativeEvent.stopPropagation();
              onRenameLabel(inlineEdit.kind, inlineEdit.id, inlineEdit.value);
              setInlineEdit(null);
            } else if (e.key === 'Escape') {
              e.preventDefault();
              e.stopPropagation();
              e.nativeEvent.stopPropagation();
              setInlineEdit(null);
            }
          }}
        />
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
            <g
              transform={`translate(${minimap.ox}, ${minimap.oy}) scale(${minimap.scale})`}
            >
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
          title="Fit to view (Shift+1)"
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
          {tool !== 'select'
            ? `Click anywhere on canvas to place ${tool} node`
            : 'Double-click to edit · Drag dots to connect · Drag edge midpoints to bend'}
        </span>
      </div>

      <svg
        className={`canvas-svg ${drag?.mode === 'pan' ? 'is-panning' : ''} ${
          tool !== 'select' ? 'is-placing' : ''
        }`}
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
          <marker
            id="glyph-canvas-inhibit"
            viewBox="0 0 10 12"
            refX="5"
            refY="6"
            markerWidth="7"
            markerHeight="9"
            orient="auto-start-reverse"
          >
            <line
              x1="5"
              y1="1"
              x2="5"
              y2="11"
              stroke="#64748b"
              strokeWidth="2.2"
              strokeLinecap="round"
            />
          </marker>
          <marker
            id="glyph-canvas-inhibit-selected"
            viewBox="0 0 10 12"
            refX="5"
            refY="6"
            markerWidth="7"
            markerHeight="9"
            orient="auto-start-reverse"
          >
            <line
              x1="5"
              y1="1"
              x2="5"
              y2="11"
              stroke="#2563eb"
              strokeWidth="2.2"
              strokeLinecap="round"
            />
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

        {/* Subtle alignment guides to rulers */}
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
              const groupKind = pg.group.kind ?? 'cluster';
              const isBoundary = groupKind === 'boundary';
              const isZone = groupKind === 'zone';
              const fill = isZone ? 'rgba(226, 232, 240, 0.35)' : '#f8fafc';
              const baseStroke = isBoundary
                ? '#64748b'
                : isZone
                  ? '#cbd5e1'
                  : '#94a3b8';
              const stroke = isSelected ? '#2563eb' : baseStroke;
              const baseStrokeWidth = isBoundary ? 1.8 : isZone ? 1.1 : 1.4;
              const strokeWidth = isSelected ? 2 : baseStrokeWidth;
              const strokeDasharray = isBoundary
                ? '8 4'
                : isZone
                  ? '2 3'
                  : '5 4';
              const labelWeight = isBoundary ? 700 : 600;
              return (
                <g
                  key={pg.id}
                  data-group-id={pg.id}
                  data-group-kind={pg.group.kind}
                  style={{ cursor: drag?.mode === 'pan' ? 'grabbing' : 'grab' }}
                >
                  {isSketch ? (
                    buildRoughGroupPaths(
                      pg.id,
                      pg.x,
                      pg.y,
                      pg.width,
                      pg.height,
                      stroke,
                      strokeWidth,
                      fill,
                      strokeDasharray,
                    ).map((s, idx) => (
                      <path
                        key={idx}
                        d={s.d}
                        fill={s.fill}
                        fillOpacity={isZone ? 1 : 0.7}
                        stroke={s.stroke}
                        strokeWidth={s.strokeWidth}
                        strokeDasharray={s.strokeDasharray}
                      />
                    ))
                  ) : (
                    <rect
                      x={pg.x}
                      y={pg.y}
                      width={pg.width}
                      height={pg.height}
                      rx={10}
                      fill={fill}
                      fillOpacity={isZone ? 1 : 0.75}
                      stroke={stroke}
                      strokeWidth={strokeWidth}
                      strokeDasharray={strokeDasharray}
                    />
                  )}
                  <text
                    x={pg.x + 12}
                    y={pg.y + 21}
                    fontSize={11.5}
                    fontWeight={labelWeight}
                    fontFamily={canvasFont}
                    fill="#475569"
                    style={{ userSelect: 'none' }}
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
              const effectiveRe =
                waypointPreview?.edgeId === re.id && re.points.length >= 2
                  ? {
                      ...re,
                      edge: {
                        ...re.edge,
                        waypoints: waypointPreview.waypointsSvg.map((p) => ({
                          x: p.x,
                          y: -p.y,
                        })),
                      },
                      points: [
                        re.points[0],
                        ...waypointPreview.waypointsSvg,
                        re.points[re.points.length - 1],
                      ],
                    }
                  : re;
              const d = buildEdgePath(effectiveRe, settings.edgeRouting);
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
              const stroke = isSelected ? '#2563eb' : '#64748b';
              const strokeWidth = isSelected ? 2.4 : 1.6;
              const marker =
                re.edge.marker === 'inhibit'
                  ? isSelected
                    ? 'url(#glyph-canvas-inhibit-selected)'
                    : 'url(#glyph-canvas-inhibit)'
                  : isSelected
                    ? 'url(#canvas-arrow-selected)'
                    : 'url(#canvas-arrow)';

              return (
                <g
                  key={re.id}
                  onPointerDown={(e) => {
                    e.stopPropagation();
                    onSelect({ kind: 'edge', id: re.id });
                  }}
                  onDoubleClick={(e) => {
                    e.stopPropagation();
                    const mid =
                      re.labelPosition ??
                      re.points[Math.floor(re.points.length / 2)];
                    if (!mid) return;
                    setInlineEdit({
                      kind: 'edge',
                      id: re.id,
                      value: re.edge.label ?? '',
                      screenX: mid.x * view.scale + view.x,
                      screenY: mid.y * view.scale + view.y,
                    });
                  }}
                  style={{ cursor: 'pointer' }}
                >
                  <path
                    d={d}
                    fill="none"
                    stroke="transparent"
                    strokeWidth={14}
                  />
                  {isSketch ? (
                    buildRoughEdgePaths(re.id, d, stroke, strokeWidth, dash).map(
                      (s, idx, arr) => (
                        <path
                          key={idx}
                          d={s.d}
                          fill="none"
                          stroke={s.stroke}
                          strokeWidth={s.strokeWidth}
                          strokeDasharray={s.strokeDasharray}
                          markerEnd={idx === arr.length - 1 ? marker : undefined}
                        />
                      ),
                    )
                  ) : (
                    <path
                      d={d}
                      fill="none"
                      stroke={stroke}
                      strokeWidth={strokeWidth}
                      strokeDasharray={dash}
                      markerEnd={marker}
                    />
                  )}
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
                        fontFamily={canvasFont}
                        fill={isSelected ? '#1d4ed8' : '#334155'}
                        style={{ userSelect: 'none', pointerEvents: 'none' }}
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
              const isSnapNode =
                edgeSnapPreview?.nodeId === pn.id ||
                newEdgePreview?.targetId === pn.id;
              const isDraggingThis = dragOffset?.nodeId === pn.id;
              const isResizingThis = resizePreview?.nodeId === pn.id;
              const drawX = isDraggingThis ? dragOffset.x : pn.x;
              const drawY = isDraggingThis ? dragOffset.y : pn.y;
              const drawW = isResizingThis ? resizePreview.width : pn.width;
              const drawH = isResizingThis ? resizePreview.height : pn.height;
              const effectivePn: PositionedNode =
                isResizingThis
                  ? { ...pn, width: drawW, height: drawH }
                  : pn;
              const palette = getNodePalette(pn.node.kind);
              const importance = pn.node.importance;
              const textColor =
                pn.node.style?.textColor ??
                (importance === 'secondary' ? '#64748b' : palette.text);
              const fontWeight = importance === 'primary' ? 700 : 600;
              const cardinals = getCardinalPoints({
                ...effectivePn,
                x: 0,
                y: 0,
              });

              return (
                <g
                  key={pn.id}
                  data-importance={importance}
                  opacity={importance === 'secondary' ? 0.8 : undefined}
                  transform={`translate(${drawX}, ${drawY})`}
                  onPointerDown={(e) => handleNodePointerDown(e, pn)}
                  onPointerEnter={() => setHoveredNodeId(pn.id)}
                  onPointerLeave={() =>
                    setHoveredNodeId((prev) => (prev === pn.id ? null : prev))
                  }
                  onDoubleClick={(e) => {
                    e.stopPropagation();
                    setInlineEdit({
                      kind: 'node',
                      id: pn.id,
                      value: pn.node.label,
                      screenX: (drawX + drawW / 2) * view.scale + view.x,
                      screenY: (drawY + drawH / 2) * view.scale + view.y,
                    });
                  }}
                  style={{ cursor: isDraggingThis ? 'grabbing' : 'grab' }}
                >
                  {isSelected && (
                    <rect
                      x={-4}
                      y={-4}
                      width={drawW + 8}
                      height={drawH + 8}
                      rx={11}
                      fill="none"
                      stroke="#3b82f6"
                      strokeOpacity={0.35}
                      strokeWidth={3}
                    />
                  )}
                  {renderNodeShape(effectivePn, isSelected)}
                  {(() => {
                    const maxChars =
                      (pn.node.kind ?? 'process') === 'decision' ? 20 : 26;
                    const lines = wrapLabelLines(pn.node.label, maxChars);
                    const lineHeight = 16;
                    const startY =
                      drawH / 2 - ((lines.length - 1) * lineHeight) / 2 + 4;
                    return (
                      <text
                        x={drawW / 2}
                        y={startY}
                        textAnchor="middle"
                        fontSize={12.5}
                        fontWeight={fontWeight}
                        fontFamily={canvasFont}
                        fill={textColor}
                        style={{ userSelect: 'none', pointerEvents: 'none' }}
                      >
                        {lines.map((line, i) => (
                          <tspan
                            key={i}
                            x={drawW / 2}
                            dy={i === 0 ? 0 : lineHeight}
                          >
                            {line}
                          </tspan>
                        ))}
                      </text>
                    );
                  })()}

                  {/* Bottom-right resize handle when node is selected */}
                  {isSelected && (
                    <rect
                      x={drawW - 2}
                      y={drawH - 2}
                      width={9}
                      height={9}
                      rx={2}
                      fill="#ffffff"
                      stroke="#2563eb"
                      strokeWidth={1.8}
                      style={{ cursor: 'nwse-resize' }}
                      onPointerDown={(e) => handleNodeResizePointerDown(e, pn)}
                    >
                      <title>Drag to resize node ({drawW} × {drawH})</title>
                    </rect>
                  )}

                  {/* Interactive cardinal anchor dots: drag to draw a new edge! */}
                  {(isSelected || isSnapNode || hoveredNodeId === pn.id) && (
                    <g
                      opacity={
                        !isSelected && !isSnapNode && hoveredNodeId === pn.id
                          ? 0.65
                          : 1
                      }
                    >
                      {(['north', 'east', 'south', 'west'] as PortSide[]).map(
                        (side) => {
                          const pt = cardinals[side];
                          const highlighted =
                            (edgeSnapPreview?.nodeId === pn.id &&
                              edgeSnapPreview.side === side) ||
                            (newEdgePreview?.targetId === pn.id &&
                              newEdgePreview.targetSide === side);
                          return (
                            <circle
                              key={side}
                              cx={pt.x}
                              cy={pt.y}
                              r={highlighted ? 6 : 4.2}
                              fill={highlighted ? '#2563eb' : '#ffffff'}
                              stroke="#2563eb"
                              strokeWidth={highlighted ? 2 : 1.6}
                              style={{ cursor: 'crosshair' }}
                              onPointerDown={(e) =>
                                handleAnchorStartNewEdge(e, pn, side)
                              }
                            >
                              <title>Drag from {side} to connect a new edge</title>
                            </circle>
                          );
                        },
                      )}
                    </g>
                  )}

                  {pn.pinned && (
                    <g
                      transform={`translate(${pn.width - 18}, -7)`}
                      aria-label="Pinned node — click to release to auto-layout"
                      style={{ cursor: 'pointer' }}
                      onPointerDown={(e) => e.stopPropagation()}
                      onClick={(e) => {
                        e.stopPropagation();
                        onUnpinNode(pn.id);
                      }}
                    >
                      <title>Pinned — click to release to auto-layout (P)</title>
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

            {/* Selected edge handles: endpoint dragging + waypoint bending */}
            {selectedEdgeObj && selectedEdgeObj.points.length >= 2 && (
              <g>
                {(() => {
                  const activeWaypointsSvg =
                    waypointPreview?.edgeId === selectedEdgeObj.id
                      ? waypointPreview.waypointsSvg
                      : (selectedEdgeObj.edge.waypoints ?? []).map((p) => ({
                          x: p.x,
                          y: -p.y,
                        }));
                  const pts =
                    waypointPreview?.edgeId === selectedEdgeObj.id
                      ? [
                          selectedEdgeObj.points[0],
                          ...waypointPreview.waypointsSvg,
                          selectedEdgeObj.points[
                            selectedEdgeObj.points.length - 1
                          ],
                        ]
                      : selectedEdgeObj.points;

                  const startPt = pts[0];
                  const endPt = pts[pts.length - 1];

                  // Midpoint ghost handles to add a new bend waypoint
                  const midHandles: { x: number; y: number; insertAt: number }[] =
                    [];
                  const segPoints =
                    activeWaypointsSvg.length > 0
                      ? [startPt, ...activeWaypointsSvg, endPt]
                      : [startPt, endPt];
                  for (let i = 0; i < segPoints.length - 1; i += 1) {
                    const a = segPoints[i];
                    const b = segPoints[i + 1];
                    if (Math.hypot(b.x - a.x, b.y - a.y) > 36) {
                      midHandles.push({
                        x: (a.x + b.x) / 2,
                        y: (a.y + b.y) / 2,
                        insertAt: i,
                      });
                    }
                  }

                  return (
                    <>
                      {/* Ghost midpoint handles for inserting new waypoints */}
                      {midHandles.map((mh) => (
                        <circle
                          key={`mid-${mh.insertAt}`}
                          cx={mh.x}
                          cy={mh.y}
                          r={4.5}
                          fill="#ffffff"
                          fillOpacity={0.9}
                          stroke="#3b82f6"
                          strokeWidth={1.4}
                          strokeDasharray="2 1"
                          style={{ cursor: 'move' }}
                          onPointerDown={(e) =>
                            handleWaypointPointerDown(
                              e,
                              selectedEdgeObj.id,
                              activeWaypointsSvg,
                              mh.insertAt,
                              true,
                            )
                          }
                        >
                          <title>Drag to add bend waypoint</title>
                        </circle>
                      ))}

                      {/* Existing editable waypoints (drag to move, double-click to remove) */}
                      {activeWaypointsSvg.map((wp, idx) => (
                        <circle
                          key={`wp-${idx}`}
                          cx={wp.x}
                          cy={wp.y}
                          r={5.5}
                          fill="#f59e0b"
                          stroke="#ffffff"
                          strokeWidth={1.8}
                          style={{ cursor: 'move' }}
                          onPointerDown={(e) =>
                            handleWaypointPointerDown(
                              e,
                              selectedEdgeObj.id,
                              activeWaypointsSvg,
                              idx,
                              false,
                            )
                          }
                          onDoubleClick={(e) => {
                            e.stopPropagation();
                            const next = activeWaypointsSvg
                              .filter((_, i) => i !== idx)
                              .map((p) => ({ x: p.x, y: -p.y }));
                            onUpdateEdgeWaypoints(selectedEdgeObj.id, next);
                          }}
                        >
                          <title>Drag to move · Double-click to remove waypoint</title>
                        </circle>
                      ))}

                      {/* Endpoint snap handles */}
                      {settings.edgeEndpointDrag && (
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
                      )}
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

            {/* Live preview arrow when dragging from a node anchor to create a new edge */}
            {newEdgePreview && (
              <line
                x1={newEdgePreview.startPt.x}
                y1={newEdgePreview.startPt.y}
                x2={newEdgePreview.cursor.x}
                y2={newEdgePreview.cursor.y}
                stroke="#2563eb"
                strokeWidth={2}
                strokeDasharray="5 4"
                markerEnd="url(#canvas-arrow-selected)"
                pointerEvents="none"
              />
            )}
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
