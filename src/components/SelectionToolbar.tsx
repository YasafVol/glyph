import React, { useLayoutEffect, useRef, useState } from 'react';
import { Copy, Pin, PinOff, Spline, Star, Trash2 } from 'lucide-react';
import type {
  EdgeKind,
  EdgeRole,
  GlyphEdge,
  GlyphGroup,
  GlyphNode,
  NodeImportance,
  NodeKind,
} from '../model/types';

export type NodePatch = Partial<Omit<GlyphNode, 'id'>>;
export type EdgePatch = Partial<Omit<GlyphEdge, 'id'>>;

export interface SelectionToolbarActions {
  onUpdateNode: (nodeId: string, patch: NodePatch) => void;
  onUpdateEdge: (edgeId: string, patch: EdgePatch) => void;
  onTogglePinNode: (nodeId: string) => void;
  onDuplicateNode: (nodeId: string) => void;
  onDeleteSelected: () => void;
  onClearEdgeWaypoints: (edgeId: string) => void;
}

/** Bounding box of the selected element, in canvas viewport pixels. */
export interface AnchorRect {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

interface SelectionToolbarProps extends SelectionToolbarActions {
  target: { kind: 'node'; node: GlyphNode } | { kind: 'edge'; edge: GlyphEdge };
  groups: GlyphGroup[];
  anchor: AnchorRect;
  viewport: { width: number; height: number };
  insetLeft: number;
  insetTop: number;
  /** Top overlay (drawing toolbar + banner) the pill must not cover. */
  avoidRef: React.RefObject<HTMLDivElement | null>;
}

const EDGE_MARGIN = 8;
const ANCHOR_GAP = 14;
/** Keeps the pill above the zoom controls and footer hints. */
const BOTTOM_CHROME = 52;

const NODE_KINDS: NodeKind[] = [
  'process',
  'decision',
  'start',
  'end',
  'io',
  'note',
];
const EDGE_ROLES: EdgeRole[] = ['flow', 'feedback', 'async'];
const LINE_STYLES: { value: EdgeKind; name: string; dash?: string }[] = [
  { value: 'default', name: 'Solid' },
  { value: 'dashed', name: 'Dashed', dash: '4 2.5' },
  { value: 'dotted', name: 'Dotted', dash: '1.5 2.5' },
];
const NEXT_IMPORTANCE: Record<NodeImportance, NodeImportance> = {
  normal: 'primary',
  primary: 'secondary',
  secondary: 'normal',
};

/** Dash style an edge gets from its role when it has no explicit kind. */
function roleLineStyle(role: EdgeRole | undefined): EdgeKind {
  if (role === 'feedback') return 'dashed';
  if (role === 'async') return 'dotted';
  return 'default';
}

// Mouse clicks must not leave a button focused, or a later Enter / Space
// would re-trigger it instead of reaching the canvas shortcuts.
const keepFocus = (e: React.MouseEvent) => e.preventDefault();

export const SelectionToolbar: React.FC<SelectionToolbarProps> = ({
  target,
  groups,
  anchor,
  viewport,
  insetLeft,
  insetTop,
  avoidRef,
  onUpdateNode,
  onUpdateEdge,
  onTogglePinNode,
  onDuplicateNode,
  onDeleteSelected,
  onClearEdgeWaypoints,
}) => {
  const ref = useRef<HTMLDivElement | null>(null);
  const [position, setPosition] = useState<{ left: number; top: number } | null>(
    null,
  );

  // Measure after every render: size depends on the selection, and the
  // overlay grows when the stale-diagram banner appears.
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const width = el.offsetWidth;
    const height = el.offsetHeight;

    const minLeft = insetLeft + EDGE_MARGIN;
    const maxLeft = Math.max(minLeft, viewport.width - width - EDGE_MARGIN);
    const left = Math.min(
      maxLeft,
      Math.max(minLeft, (anchor.left + anchor.right - width) / 2),
    );

    let minTop = insetTop + EDGE_MARGIN;
    const overlay = avoidRef.current;
    if (overlay) {
      // The overlay is centred with a CSS transform, so derive its left edge.
      const overlayLeft = (viewport.width - overlay.offsetWidth) / 2;
      const overlaps =
        left < overlayLeft + overlay.offsetWidth &&
        left + width > overlayLeft;
      if (overlaps) {
        minTop = overlay.offsetTop + overlay.offsetHeight + EDGE_MARGIN;
      }
    }
    const maxTop = Math.max(minTop, viewport.height - height - BOTTOM_CHROME);

    // Prefer above the element; flip below when there is no headroom.
    let top = anchor.top - ANCHOR_GAP - height;
    if (top < minTop && anchor.bottom + ANCHOR_GAP <= maxTop) {
      top = anchor.bottom + ANCHOR_GAP;
    }
    top = Math.min(maxTop, Math.max(minTop, top));

    setPosition((prev) =>
      prev && prev.left === left && prev.top === top ? prev : { left, top },
    );
  });

  const renderNodeControls = (node: GlyphNode) => {
    const importance = node.importance ?? 'normal';
    return (
      <>
        <select
          className="selection-select"
          aria-label="Node kind"
          title="Node kind"
          value={node.kind ?? 'process'}
          onChange={(e) => {
            onUpdateNode(node.id, { kind: e.target.value as NodeKind });
            e.target.blur();
          }}
        >
          {NODE_KINDS.map((k) => (
            <option key={k} value={k}>
              {k}
            </option>
          ))}
        </select>

        <button
          type="button"
          className={`selection-pill is-${importance}`}
          title={`Importance: ${importance} (click for ${NEXT_IMPORTANCE[importance]})`}
          onMouseDown={keepFocus}
          onClick={() => {
            const next = NEXT_IMPORTANCE[importance];
            onUpdateNode(node.id, {
              importance: next === 'normal' ? undefined : next,
            });
          }}
        >
          <Star
            size={12}
            fill={importance === 'primary' ? 'currentColor' : 'none'}
          />
          {importance}
        </button>

        <button
          type="button"
          className={`tool-btn ${node.pinned ? 'is-pinned' : ''}`}
          title={node.pinned ? 'Unpin (P)' : 'Pin position (P)'}
          aria-label={node.pinned ? 'Unpin node' : 'Pin node'}
          aria-pressed={Boolean(node.pinned)}
          onMouseDown={keepFocus}
          onClick={() => onTogglePinNode(node.id)}
        >
          {node.pinned ? <PinOff size={14} /> : <Pin size={14} />}
        </button>

        {groups.length > 0 && (
          <select
            className="selection-select is-group"
            aria-label="Node group"
            title="Group"
            value={node.group ?? ''}
            onChange={(e) => {
              onUpdateNode(node.id, { group: e.target.value || undefined });
              e.target.blur();
            }}
          >
            <option value="">No group</option>
            {groups.map((g) => (
              <option key={g.id} value={g.id}>
                {g.label}
              </option>
            ))}
          </select>
        )}

        <span className="tool-sep" />

        <button
          type="button"
          className="tool-btn"
          title="Duplicate (Cmd/Ctrl+D)"
          aria-label="Duplicate node"
          onMouseDown={keepFocus}
          onClick={() => onDuplicateNode(node.id)}
        >
          <Copy size={14} />
        </button>
      </>
    );
  };

  const renderEdgeControls = (edge: GlyphEdge) => {
    const lineStyle = edge.kind ?? roleLineStyle(edge.role);
    const inhibit = edge.marker === 'inhibit';
    return (
      <>
        {LINE_STYLES.map((s) => (
          <button
            key={s.value}
            type="button"
            className={`tool-btn ${lineStyle === s.value ? 'is-active' : ''}`}
            title={`${s.name} line`}
            aria-label={`${s.name} line`}
            aria-pressed={lineStyle === s.value}
            onMouseDown={keepFocus}
            onClick={() => {
              if (lineStyle === s.value) return;
              // Solid needs an explicit kind only to override a dashed role.
              const redundant =
                s.value === 'default' && roleLineStyle(edge.role) === 'default';
              onUpdateEdge(edge.id, { kind: redundant ? undefined : s.value });
            }}
          >
            <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
              <line
                x1="1.5"
                y1="8"
                x2="14.5"
                y2="8"
                stroke="currentColor"
                strokeWidth="1.7"
                strokeDasharray={s.dash}
              />
            </svg>
          </button>
        ))}

        <span className="tool-sep" />

        <select
          className="selection-select"
          aria-label="Edge role"
          title="Semantic role"
          value={edge.role ?? 'flow'}
          onChange={(e) => {
            const role = e.target.value as EdgeRole;
            onUpdateEdge(edge.id, {
              role: role === 'flow' ? undefined : role,
            });
            e.target.blur();
          }}
        >
          {EDGE_ROLES.map((r) => (
            <option key={r} value={r}>
              {r}
            </option>
          ))}
        </select>

        <button
          type="button"
          className={`selection-pill ${inhibit ? 'is-primary' : ''}`}
          title={`Marker: ${inhibit ? 'inhibit' : 'arrow'} (click to toggle)`}
          aria-label="Toggle inhibit marker"
          aria-pressed={inhibit}
          onMouseDown={keepFocus}
          onClick={() =>
            onUpdateEdge(edge.id, {
              marker: inhibit ? undefined : 'inhibit',
            })
          }
        >
          <span className="selection-marker-glyph">{inhibit ? '⊣' : '→'}</span>
          {inhibit ? 'inhibit' : 'arrow'}
        </button>

        {(edge.waypoints?.length ?? 0) > 0 && (
          <button
            type="button"
            className="selection-pill"
            title="Remove manual bend waypoints"
            onMouseDown={keepFocus}
            onClick={() => onClearEdgeWaypoints(edge.id)}
          >
            <Spline size={12} />
            Clear bends
          </button>
        )}
      </>
    );
  };

  return (
    <div
      ref={ref}
      className="selection-toolbar"
      role="toolbar"
      aria-label={target.kind === 'node' ? 'Node actions' : 'Edge actions'}
      style={{
        left: position?.left ?? 0,
        top: position?.top ?? 0,
        maxWidth: viewport.width - insetLeft - EDGE_MARGIN * 2,
        visibility: position ? 'visible' : 'hidden',
      }}
      onKeyDown={(e) => {
        // Let focused controls handle activation without canvas shortcuts.
        if (e.key === 'Enter' || e.key === ' ') e.stopPropagation();
      }}
    >
      {target.kind === 'node'
        ? renderNodeControls(target.node)
        : renderEdgeControls(target.edge)}

      <button
        type="button"
        className="tool-btn is-danger"
        title="Delete (Del)"
        aria-label="Delete selection"
        onMouseDown={keepFocus}
        onClick={onDeleteSelected}
      >
        <Trash2 size={14} />
      </button>
    </div>
  );
};
