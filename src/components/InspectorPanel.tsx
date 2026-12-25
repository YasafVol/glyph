import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  Code2,
  Copy,
  PinOff,
  SlidersHorizontal,
  Trash2,
  Wand2,
} from 'lucide-react';
import type {
  DiagramType,
  Diagnostic,
  EdgeKind,
  GlyphDocument,
  GlyphEdge,
  GlyphGroup,
  GlyphNode,
  LayoutDirection,
  NodeKind,
  PortSide,
  Selection,
} from '../model/types';
import { measureNode } from '../layout/elkLayout';
import { ID_PATTERN } from '../model/validator';

export type RightTab = 'inspector' | 'json' | 'diagnostics';

interface InspectorPanelProps {
  activeTab: RightTab;
  onTabChange: (tab: RightTab) => void;
  doc: GlyphDocument;
  rawJson: string;
  diagnostics: Diagnostic[];
  selection: Selection;
  onRawJsonChange: (text: string) => void;
  onFormatJson: () => void;
  onRevertJson: () => void;
  onUpdateDocument: (updater: (doc: GlyphDocument) => GlyphDocument) => void;
  onRequestDirectionChange: (dir: LayoutDirection) => void;
  onSelect: (selection: Selection) => void;
}

const DIAGRAM_TYPES: DiagramType[] = [
  'flowchart',
  'state-machine',
  'architecture',
  'agent-workflow',
];
const DIRECTIONS: LayoutDirection[] = ['TB', 'LR', 'BT', 'RL'];
const NODE_KINDS: NodeKind[] = [
  'process',
  'start',
  'end',
  'decision',
  'io',
  'note',
];
const EDGE_KINDS: EdgeKind[] = ['default', 'dashed', 'dotted'];

interface SidePickerProps {
  title: string;
  value?: PortSide;
  onChange: (side: PortSide | undefined) => void;
}

const SidePicker: React.FC<SidePickerProps> = ({ title, value, onChange }) => {
  const btn = (side: PortSide | undefined, label: string, aria: string) => (
    <button
      type="button"
      className={`side-btn ${value === side ? 'is-active' : ''}`}
      onClick={() => onChange(side)}
      title={aria}
      aria-label={`${title}: ${aria}`}
      aria-pressed={value === side}
    >
      {label}
    </button>
  );

  return (
    <div className="side-picker">
      <span className="side-picker-title">{title}</span>
      <div className="side-grid">
        <span />
        {btn('north', '↑', 'Top (north)')}
        <span />
        {btn('west', '←', 'Left (west)')}
        {btn(undefined, 'Auto', 'Auto')}
        {btn('east', '→', 'Right (east)')}
        <span />
        {btn('south', '↓', 'Bottom (south)')}
        <span />
      </div>
    </div>
  );
};

export const InspectorPanel: React.FC<InspectorPanelProps> = ({
  activeTab,
  onTabChange,
  doc,
  rawJson,
  diagnostics,
  selection,
  onRawJsonChange,
  onFormatJson,
  onRevertJson,
  onUpdateDocument,
  onRequestDirectionChange,
  onSelect,
}) => {
  const [copied, setCopied] = useState(false);
  const [idDraft, setIdDraft] = useState<string | null>(null);
  const [idError, setIdError] = useState<string | null>(null);
  const [pendingJumpLine, setPendingJumpLine] = useState<{
    line: number;
    column?: number;
  } | null>(null);
  const jsonTextareaRef = useRef<HTMLTextAreaElement | null>(null);
  const jsonGutterRef = useRef<HTMLDivElement | null>(null);

  const lineCount = useMemo(() => rawJson.split('\n').length, [rawJson]);

  useEffect(() => {
    if (activeTab !== 'json' || !pendingJumpLine) return;
    const textarea = jsonTextareaRef.current;
    if (!textarea) return;

    const { line, column } = pendingJumpLine;
    const lines = rawJson.split('\n');
    const clampedLine = Math.max(1, Math.min(line, lines.length));
    let offset = 0;
    for (let i = 0; i < clampedLine - 1; i++) {
      offset += lines[i].length + 1;
    }
    if (column !== undefined) {
      const colOffset = Math.max(
        0,
        Math.min(column - 1, lines[clampedLine - 1].length),
      );
      offset += colOffset;
    }

    textarea.focus();
    textarea.setSelectionRange(offset, offset);

    const computedLineHeight =
      parseFloat(window.getComputedStyle(textarea).lineHeight) || 18;
    const targetScrollTop = Math.max(0, (clampedLine - 3) * computedLineHeight);
    textarea.scrollTop = targetScrollTop;
    if (jsonGutterRef.current) {
      jsonGutterRef.current.scrollTop = textarea.scrollTop;
    }
    setPendingJumpLine(null);
  }, [activeTab, pendingJumpLine, rawJson]);

  const jumpToJsonLine = (line?: number, column?: number) => {
    if (line !== undefined) {
      setPendingJumpLine({ line, column });
    }
    onTabChange('json');
  };

  const errorCount = diagnostics.filter((d) => d.severity === 'error').length;
  const warnCount = diagnostics.filter((d) => d.severity === 'warning').length;

  const selectedNode: GlyphNode | undefined =
    selection.kind === 'node'
      ? doc.nodes.find((n) => n.id === selection.id)
      : undefined;
  const selectedEdge: GlyphEdge | undefined =
    selection.kind === 'edge'
      ? doc.edges.find((e) => e.id === selection.id)
      : undefined;
  const selectedGroup: GlyphGroup | undefined =
    selection.kind === 'group'
      ? (doc.groups ?? []).find((g) => g.id === selection.id)
      : undefined;

  const handleCopyJson = async () => {
    try {
      await navigator.clipboard.writeText(rawJson);
      setCopied(true);
      setTimeout(() => setCopied(false), 1400);
    } catch {
      // Clipboard unavailable in some environments
    }
  };

  const commitNodeRename = (oldId: string, nextId: string) => {
    const trimmed = nextId.trim();
    if (trimmed === oldId) {
      setIdDraft(null);
      setIdError(null);
      return;
    }
    if (!ID_PATTERN.test(trimmed)) {
      setIdError('ID must start with a letter and use letters, digits, _ or -');
      return;
    }
    if (doc.nodes.some((n) => n.id === trimmed)) {
      setIdError(`Node ID "${trimmed}" already exists.`);
      return;
    }
    setIdDraft(null);
    setIdError(null);
    onUpdateDocument((prev) => ({
      ...prev,
      nodes: prev.nodes.map((n) =>
        n.id === oldId ? { ...n, id: trimmed } : n,
      ),
      edges: prev.edges.map((e) => ({
        ...e,
        source: e.source === oldId ? trimmed : e.source,
        target: e.target === oldId ? trimmed : e.target,
      })),
    }));
    onSelect({ kind: 'node', id: trimmed });
  };

  const renderInspector = () => {
    if (selectedNode) {
      return (
        <div className="form-stack">
          <div className="form-header">
            <span className="form-badge">Node</span>
            <button
              type="button"
              className="danger-btn"
              onClick={() => {
                onUpdateDocument((prev) => ({
                  ...prev,
                  nodes: prev.nodes.filter((n) => n.id !== selectedNode.id),
                  edges: prev.edges.filter(
                    (e) =>
                      e.source !== selectedNode.id &&
                      e.target !== selectedNode.id,
                  ),
                }));
                onSelect({ kind: 'document' });
              }}
            >
              <Trash2 size={13} />
              Delete
            </button>
          </div>

          <label className="field">
            <span>Node ID</span>
            <input
              type="text"
              className="mono-input"
              value={idDraft ?? selectedNode.id}
              onFocus={() => {
                setIdDraft(selectedNode.id);
                setIdError(null);
              }}
              onChange={(e) => setIdDraft(e.target.value)}
              onBlur={() => {
                if (idDraft !== null) {
                  commitNodeRename(selectedNode.id, idDraft);
                }
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && idDraft !== null) {
                  commitNodeRename(selectedNode.id, idDraft);
                }
              }}
            />
            {idError && <small className="field-error">{idError}</small>}
          </label>

          <label className="field">
            <span>Label</span>
            <input
              type="text"
              value={selectedNode.label}
              onChange={(e) => {
                const label = e.target.value;
                onUpdateDocument((prev) => ({
                  ...prev,
                  nodes: prev.nodes.map((n) =>
                    n.id === selectedNode.id ? { ...n, label } : n,
                  ),
                }));
              }}
            />
          </label>

          <div className="field-row">
            <label className="field">
              <span>Kind</span>
              <select
                value={selectedNode.kind ?? 'process'}
                onChange={(e) => {
                  const kind = e.target.value as NodeKind;
                  onUpdateDocument((prev) => ({
                    ...prev,
                    nodes: prev.nodes.map((n) =>
                      n.id === selectedNode.id ? { ...n, kind } : n,
                    ),
                  }));
                }}
              >
                {NODE_KINDS.map((k) => (
                  <option key={k} value={k}>
                    {k}
                  </option>
                ))}
              </select>
            </label>

            <label className="field">
              <span>Group</span>
              <select
                value={selectedNode.group ?? ''}
                onChange={(e) => {
                  const group = e.target.value || undefined;
                  onUpdateDocument((prev) => ({
                    ...prev,
                    nodes: prev.nodes.map((n) => {
                      if (n.id !== selectedNode.id) return n;
                      const next = { ...n };
                      if (group) next.group = group;
                      else delete next.group;
                      return next;
                    }),
                  }));
                }}
              >
                <option value="">None</option>
                {(doc.groups ?? []).map((g) => (
                  <option key={g.id} value={g.id}>
                    {g.label} ({g.id})
                  </option>
                ))}
              </select>
            </label>
          </div>

          <label className="field">
            <span>Description</span>
            <textarea
              rows={2}
              placeholder="Optional notes for humans or AI..."
              value={selectedNode.description ?? ''}
              onChange={(e) => {
                const description = e.target.value;
                onUpdateDocument((prev) => ({
                  ...prev,
                  nodes: prev.nodes.map((n) => {
                    if (n.id !== selectedNode.id) return n;
                    const next = { ...n };
                    if (description) next.description = description;
                    else delete next.description;
                    return next;
                  }),
                }));
              }}
            />
          </label>

          <div className="pin-box">
            <div className="pin-box-header">
              <span>Size</span>
              {selectedNode.size ? (
                <button
                  type="button"
                  className="mini-btn"
                  onClick={() => {
                    onUpdateDocument((prev) => ({
                      ...prev,
                      nodes: prev.nodes.map((n) => {
                        if (n.id !== selectedNode.id) return n;
                        const next = { ...n };
                        delete next.size;
                        return next;
                      }),
                    }));
                  }}
                >
                  Auto
                </button>
              ) : (
                <span className="pin-auto-tag">Auto-sized</span>
              )}
            </div>
            <div className="field-row">
              <label className="field">
                <span>Width</span>
                <input
                  type="number"
                  min={60}
                  max={600}
                  value={selectedNode.size?.width ?? measureNode(selectedNode).width}
                  onChange={(e) => {
                    const width = Math.max(60, Number(e.target.value) || 60);
                    const fallback = measureNode(selectedNode);
                    onUpdateDocument((prev) => ({
                      ...prev,
                      nodes: prev.nodes.map((n) =>
                        n.id === selectedNode.id
                          ? {
                              ...n,
                              size: {
                                width,
                                height: n.size?.height ?? fallback.height,
                              },
                            }
                          : n,
                      ),
                    }));
                  }}
                />
              </label>
              <label className="field">
                <span>Height</span>
                <input
                  type="number"
                  min={32}
                  max={400}
                  value={selectedNode.size?.height ?? measureNode(selectedNode).height}
                  onChange={(e) => {
                    const height = Math.max(32, Number(e.target.value) || 32);
                    const fallback = measureNode(selectedNode);
                    onUpdateDocument((prev) => ({
                      ...prev,
                      nodes: prev.nodes.map((n) =>
                        n.id === selectedNode.id
                          ? {
                              ...n,
                              size: {
                                width: n.size?.width ?? fallback.width,
                                height,
                              },
                            }
                          : n,
                      ),
                    }));
                  }}
                />
              </label>
            </div>
          </div>

          <div className="pin-box">
            <div className="pin-box-header">
              <span>Position (V0.1 Pinning)</span>
              {selectedNode.pinned ? (
                <button
                  type="button"
                  className="mini-btn"
                  onClick={() => {
                    onUpdateDocument((prev) => ({
                      ...prev,
                      nodes: prev.nodes.map((n) => {
                        if (n.id !== selectedNode.id) return n;
                        const next = { ...n };
                        delete next.pinned;
                        delete next.position;
                        return next;
                      }),
                    }));
                  }}
                >
                  <PinOff size={12} />
                  Unpin
                </button>
              ) : (
                <span className="pin-auto-tag">Auto-layout</span>
              )}
            </div>
            {selectedNode.pinned && selectedNode.position ? (
              <div className="field-row">
                <label className="field">
                  <span>X</span>
                  <input
                    type="number"
                    value={selectedNode.position.x}
                    onChange={(e) => {
                      const x = Number(e.target.value);
                      if (!Number.isFinite(x)) return;
                      onUpdateDocument((prev) => ({
                        ...prev,
                        nodes: prev.nodes.map((n) =>
                          n.id === selectedNode.id
                            ? {
                                ...n,
                                pinned: true,
                                position: {
                                  x,
                                  y: n.position?.y ?? 0,
                                },
                              }
                            : n,
                        ),
                      }));
                    }}
                  />
                </label>
                <label className="field">
                  <span>Y</span>
                  <input
                    type="number"
                    value={selectedNode.position.y}
                    onChange={(e) => {
                      const y = Number(e.target.value);
                      if (!Number.isFinite(y)) return;
                      onUpdateDocument((prev) => ({
                        ...prev,
                        nodes: prev.nodes.map((n) =>
                          n.id === selectedNode.id
                            ? {
                                ...n,
                                pinned: true,
                                position: {
                                  x: n.position?.x ?? 0,
                                  y,
                                },
                              }
                            : n,
                        ),
                      }));
                    }}
                  />
                </label>
              </div>
            ) : (
              <p className="pin-hint">
                Drag this node on the canvas to lock its exact coordinates in
                the canonical JSON.
              </p>
            )}
          </div>
        </div>
      );
    }

    if (selectedEdge) {
      return (
        <div className="form-stack">
          <div className="form-header">
            <span className="form-badge">Edge</span>
            <button
              type="button"
              className="danger-btn"
              onClick={() => {
                onUpdateDocument((prev) => ({
                  ...prev,
                  edges: prev.edges.filter((e) => e.id !== selectedEdge.id),
                }));
                onSelect({ kind: 'document' });
              }}
            >
              <Trash2 size={13} />
              Delete
            </button>
          </div>

          <label className="field">
            <span>Edge ID</span>
            <input
              type="text"
              className="mono-input"
              value={selectedEdge.id}
              readOnly
            />
          </label>

          <div className="field-row">
            <label className="field">
              <span>Source</span>
              <select
                value={selectedEdge.source}
                onChange={(e) => {
                  const source = e.target.value;
                  onUpdateDocument((prev) => ({
                    ...prev,
                    edges: prev.edges.map((edge) =>
                      edge.id === selectedEdge.id ? { ...edge, source } : edge,
                    ),
                  }));
                }}
              >
                {doc.nodes.map((n) => (
                  <option key={n.id} value={n.id}>
                    {n.label} ({n.id})
                  </option>
                ))}
              </select>
            </label>

            <label className="field">
              <span>Target</span>
              <select
                value={selectedEdge.target}
                onChange={(e) => {
                  const target = e.target.value;
                  onUpdateDocument((prev) => ({
                    ...prev,
                    edges: prev.edges.map((edge) =>
                      edge.id === selectedEdge.id ? { ...edge, target } : edge,
                    ),
                  }));
                }}
              >
                {doc.nodes.map((n) => (
                  <option key={n.id} value={n.id}>
                    {n.label} ({n.id})
                  </option>
                ))}
              </select>
            </label>
          </div>

          <div className="field-row">
            <SidePicker
              title="Exit Side"
              value={selectedEdge.sourceSide}
              onChange={(side) => {
                onUpdateDocument((prev) => ({
                  ...prev,
                  edges: prev.edges.map((edge) => {
                    if (edge.id !== selectedEdge.id) return edge;
                    const next = { ...edge };
                    if (side) next.sourceSide = side;
                    else delete next.sourceSide;
                    return next;
                  }),
                }));
              }}
            />

            <SidePicker
              title="Entry Side"
              value={selectedEdge.targetSide}
              onChange={(side) => {
                onUpdateDocument((prev) => ({
                  ...prev,
                  edges: prev.edges.map((edge) => {
                    if (edge.id !== selectedEdge.id) return edge;
                    const next = { ...edge };
                    if (side) next.targetSide = side;
                    else delete next.targetSide;
                    return next;
                  }),
                }));
              }}
            />
          </div>

          <label className="field">
            <span>Label</span>
            <input
              type="text"
              placeholder="Optional edge label (e.g. Yes / No)"
              value={selectedEdge.label ?? ''}
              onChange={(e) => {
                const label = e.target.value;
                onUpdateDocument((prev) => ({
                  ...prev,
                  edges: prev.edges.map((edge) => {
                    if (edge.id !== selectedEdge.id) return edge;
                    const next = { ...edge };
                    if (label) next.label = label;
                    else delete next.label;
                    return next;
                  }),
                }));
              }}
            />
          </label>

          <label className="field">
            <span>Line Style</span>
            <select
              value={selectedEdge.kind ?? 'default'}
              onChange={(e) => {
                const kind = e.target.value as EdgeKind;
                onUpdateDocument((prev) => ({
                  ...prev,
                  edges: prev.edges.map((edge) =>
                    edge.id === selectedEdge.id ? { ...edge, kind } : edge,
                  ),
                }));
              }}
            >
              {EDGE_KINDS.map((k) => (
                <option key={k} value={k}>
                  {k}
                </option>
              ))}
            </select>
          </label>

          {selectedEdge.waypoints && selectedEdge.waypoints.length > 0 && (
            <div className="pin-box">
              <div className="pin-box-header">
                <span>Manual Bends ({selectedEdge.waypoints.length})</span>
                <button
                  type="button"
                  className="mini-btn"
                  onClick={() => {
                    onUpdateDocument((prev) => ({
                      ...prev,
                      edges: prev.edges.map((edge) => {
                        if (edge.id !== selectedEdge.id) return edge;
                        const next = { ...edge };
                        delete next.waypoints;
                        return next;
                      }),
                    }));
                  }}
                >
                  Clear bends
                </button>
              </div>
              <p className="pin-hint">
                Drag amber dots on canvas to adjust bends, or double-click a dot
                to remove it.
              </p>
            </div>
          )}
        </div>
      );
    }

    if (selectedGroup) {
      return (
        <div className="form-stack">
          <div className="form-header">
            <span className="form-badge">Group</span>
            <button
              type="button"
              className="danger-btn"
              onClick={() => {
                onUpdateDocument((prev) => ({
                  ...prev,
                  groups: (prev.groups ?? []).filter(
                    (g) => g.id !== selectedGroup.id,
                  ),
                  nodes: prev.nodes.map((n) => {
                    if (n.group !== selectedGroup.id) return n;
                    const next = { ...n };
                    delete next.group;
                    return next;
                  }),
                }));
                onSelect({ kind: 'document' });
              }}
            >
              <Trash2 size={13} />
              Delete
            </button>
          </div>

          <label className="field">
            <span>Group ID</span>
            <input
              type="text"
              className="mono-input"
              value={selectedGroup.id}
              readOnly
            />
          </label>

          <label className="field">
            <span>Label</span>
            <input
              type="text"
              value={selectedGroup.label}
              onChange={(e) => {
                const label = e.target.value;
                onUpdateDocument((prev) => ({
                  ...prev,
                  groups: (prev.groups ?? []).map((g) =>
                    g.id === selectedGroup.id ? { ...g, label } : g,
                  ),
                }));
              }}
            />
          </label>
        </div>
      );
    }

    // Document inspector
    return (
      <div className="form-stack">
        <div className="form-header">
          <span className="form-badge">Document</span>
          <span className="version-tag">v{doc.version}</span>
        </div>

        <label className="field">
          <span>Title</span>
          <input
            type="text"
            value={doc.title}
            onChange={(e) => {
              const title = e.target.value;
              onUpdateDocument((prev) => ({ ...prev, title }));
            }}
          />
        </label>

        <div className="field-row">
          <label className="field">
            <span>Diagram Type</span>
            <select
              value={doc.type ?? 'flowchart'}
              onChange={(e) => {
                const type = e.target.value as DiagramType;
                onUpdateDocument((prev) => ({ ...prev, type }));
              }}
            >
              {DIAGRAM_TYPES.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </select>
          </label>

          <label className="field">
            <span>Layout Direction</span>
            <select
              value={doc.layout?.direction ?? 'TB'}
              onChange={(e) => {
                onRequestDirectionChange(e.target.value as LayoutDirection);
              }}
            >
              {DIRECTIONS.map((d) => (
                <option key={d} value={d}>
                  {d}
                </option>
              ))}
            </select>
          </label>
        </div>

        <div className="field-row">
          <label className="field">
            <span>Node Spacing</span>
            <input
              type="number"
              min={8}
              max={200}
              value={doc.layout?.nodeSpacing ?? 40}
              onChange={(e) => {
                const nodeSpacing = Math.max(8, Number(e.target.value) || 40);
                onUpdateDocument((prev) => ({
                  ...prev,
                  layout: {
                    algorithm: 'layered',
                    ...prev.layout,
                    nodeSpacing,
                  },
                }));
              }}
            />
          </label>

          <label className="field">
            <span>Rank Spacing</span>
            <input
              type="number"
              min={16}
              max={240}
              value={doc.layout?.rankSpacing ?? 60}
              onChange={(e) => {
                const rankSpacing = Math.max(16, Number(e.target.value) || 60);
                onUpdateDocument((prev) => ({
                  ...prev,
                  layout: {
                    algorithm: 'layered',
                    ...prev.layout,
                    rankSpacing,
                  },
                }));
              }}
            />
          </label>
        </div>
      </div>
    );
  };

  return (
    <aside className="pane pane-right">
      <div className="tabs-bar">
        <button
          type="button"
          className={`tab-btn ${activeTab === 'inspector' ? 'is-active' : ''}`}
          onClick={() => onTabChange('inspector')}
        >
          <SlidersHorizontal size={13} />
          Inspector
        </button>
        <button
          type="button"
          className={`tab-btn ${activeTab === 'json' ? 'is-active' : ''}`}
          onClick={() => onTabChange('json')}
        >
          <Code2 size={13} />
          JSON
        </button>
        <button
          type="button"
          className={`tab-btn ${
            activeTab === 'diagnostics' ? 'is-active' : ''
          }`}
          onClick={() => onTabChange('diagnostics')}
        >
          {errorCount > 0 ? (
            <AlertCircle size={13} className="diag-err-icon" />
          ) : (
            <CheckCircle2 size={13} className="diag-ok-icon" />
          )}
          Diagnostics
          {(errorCount > 0 || warnCount > 0) && (
            <span
              className={`tab-count ${errorCount > 0 ? 'is-err' : 'is-warn'}`}
            >
              {errorCount + warnCount}
            </span>
          )}
        </button>
      </div>

      {activeTab === 'inspector' && (
        <div className="pane-scroll">{renderInspector()}</div>
      )}

      {activeTab === 'json' && (
        <div className="json-pane">
          <div className="json-toolbar">
            <span
              className={`json-status ${
                errorCount > 0 ? 'is-err' : 'is-ok'
              }`}
            >
              {errorCount > 0
                ? `${errorCount} error${errorCount === 1 ? '' : 's'}`
                : 'Valid JSON AST'}
            </span>
            <div className="json-actions">
              <button
                type="button"
                className="mini-btn"
                onClick={onFormatJson}
                disabled={errorCount > 0}
                title="Format canonical JSON"
              >
                <Wand2 size={12} />
                Format
              </button>
              <button
                type="button"
                className="mini-btn"
                onClick={handleCopyJson}
                title="Copy JSON"
              >
                <Copy size={12} />
                {copied ? 'Copied' : 'Copy'}
              </button>
            </div>
          </div>
          <div className="json-editor-wrap">
            <div
              ref={jsonGutterRef}
              className="json-gutter"
              aria-hidden="true"
            >
              {Array.from({ length: lineCount }, (_, i) => (
                <div key={i + 1} className="json-gutter-line">
                  {i + 1}
                </div>
              ))}
            </div>
            <textarea
              ref={jsonTextareaRef}
              className="json-editor"
              spellCheck={false}
              wrap="off"
              value={rawJson}
              onChange={(e) => onRawJsonChange(e.target.value)}
              onScroll={(e) => {
                if (jsonGutterRef.current) {
                  jsonGutterRef.current.scrollTop = e.currentTarget.scrollTop;
                }
              }}
            />
          </div>
        </div>
      )}

      {activeTab === 'diagnostics' && (
        <div className="pane-scroll">
          {diagnostics.length === 0 ? (
            <div className="diag-empty">
              <CheckCircle2 size={22} className="diag-ok-icon" />
              <p>Document is valid.</p>
              <small>
                Schema, unique IDs, and node/edge/group references all pass.
              </small>
            </div>
          ) : (
            <div className="diag-stack">
              {errorCount > 0 && (
                <div className="diag-actions-bar">
                  <button
                    type="button"
                    className="mini-btn"
                    onClick={() => {
                      const firstWithLine = diagnostics.find(
                        (d) => d.severity === 'error' && d.line !== undefined,
                      );
                      jumpToJsonLine(firstWithLine?.line, firstWithLine?.column);
                    }}
                  >
                    <Code2 size={12} />
                    Fix in JSON
                  </button>
                  <button
                    type="button"
                    className="mini-btn"
                    onClick={onRevertJson}
                  >
                    Revert to last valid
                  </button>
                </div>
              )}
              <ul className="diag-list">
                {diagnostics.map((d, idx) => (
                  <li
                    key={`${d.path}-${idx}`}
                    className={`diag-item is-${d.severity}`}
                  >
                    {d.severity === 'error' ? (
                      <AlertCircle size={15} className="diag-err-icon" />
                    ) : (
                      <AlertTriangle size={15} className="diag-warn-icon" />
                    )}
                    <div className="diag-body">
                      <div className="diag-meta">
                        <code>{d.path}</code>
                        {d.line !== undefined && (
                          <span>
                            line {d.line}
                            {d.column !== undefined ? `:${d.column}` : ''}
                          </span>
                        )}
                      </div>
                      <p>{d.message}</p>
                      {d.line !== undefined && (
                        <button
                          type="button"
                          className="mini-btn diag-jump-btn"
                          onClick={() => jumpToJsonLine(d.line, d.column)}
                        >
                          <Code2 size={11} />
                          Fix in JSON
                        </button>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}
    </aside>
  );
};
