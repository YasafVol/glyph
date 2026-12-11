import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowDownUp,
  ArrowLeftRight,
  CheckCircle2,
  Download,
  FileImage,
  FilePlus2,
  Pin,
  RotateCcw,
  Upload,
} from 'lucide-react';
import iconUrl from '../assets/icon.svg';
import { DiagramCanvas } from './components/DiagramCanvas';
import { InspectorPanel, type RightTab } from './components/InspectorPanel';
import { OutlinePanel } from './components/OutlinePanel';
import { layoutDocument } from './layout/elkLayout';
import { createStarterDocument, EXAMPLE_PRESETS } from './model/examples';
import type {
  Diagnostic,
  EditorSettings,
  GlyphDocument,
  LayoutDirection,
  LayoutResult,
  Point,
  PortSide,
  Selection,
} from './model/types';
import {
  makeUniqueId,
  parseAndValidateJson,
  serializeDocument,
  validateDocumentObject,
} from './model/validator';
import { buildStandaloneSvg } from './render/svgExport';

const STORAGE_KEY = 'glyph:canonical-document:v0.1';
const SETTINGS_KEY = 'glyph:editor-settings:v0.1';

const DEFAULT_SETTINGS: EditorSettings = {
  showRulers: true,
  showMinimap: true,
  fanSharedAnchors: true,
  edgeEndpointDrag: true,
};

function loadInitialSettings(): EditorSettings {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<EditorSettings>;
      return { ...DEFAULT_SETTINGS, ...parsed };
    }
  } catch {
    // Ignore storage errors
  }
  return DEFAULT_SETTINGS;
}

function loadInitialDocument(): GlyphDocument {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved) {
      const result = parseAndValidateJson(saved);
      if (result.ok) return result.document;
    }
  } catch {
    // Ignore storage errors
  }
  return EXAMPLE_PRESETS[0].document;
}

function downloadBlob(content: string, filename: string, mimeType: string) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

function slugify(title: string): string {
  return (
    title
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'diagram'
  );
}

export const App: React.FC = () => {
  const [doc, setDoc] = useState<GlyphDocument>(() => loadInitialDocument());
  const [rawJson, setRawJson] = useState<string>(() =>
    serializeDocument(loadInitialDocument()),
  );
  const [diagnostics, setDiagnostics] = useState<Diagnostic[]>([]);
  const [layout, setLayout] = useState<LayoutResult | null>(null);
  const [selection, setSelection] = useState<Selection>({ kind: 'document' });
  const [rightTab, setRightTab] = useState<RightTab>('inspector');
  const [fitSignal, setFitSignal] = useState(0);
  const [settings, setSettings] = useState<EditorSettings>(() =>
    loadInitialSettings(),
  );
  const [pendingDirection, setPendingDirection] =
    useState<LayoutDirection | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const layoutVersionRef = useRef(0);

  // Sync rawJson on initial mount with exact doc
  useEffect(() => {
    setRawJson(serializeDocument(doc));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Persist last valid document
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, serializeDocument(doc));
    } catch {
      // Ignore storage quota errors
    }
  }, [doc]);

  // Persist editor settings
  useEffect(() => {
    try {
      localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
    } catch {
      // Ignore storage quota errors
    }
  }, [settings]);

  // Run deterministic ELK layout whenever the valid canonical document or anchor settings change
  useEffect(() => {
    const version = ++layoutVersionRef.current;
    let cancelled = false;

    layoutDocument(doc, { fanSharedAnchors: settings.fanSharedAnchors })
      .then((res) => {
        if (!cancelled && version === layoutVersionRef.current) {
          setLayout(res);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setDiagnostics((prev) => [
            ...prev,
            {
              severity: 'error',
              path: '$.layout',
              message:
                err instanceof Error ? err.message : 'Auto-layout failed.',
            },
          ]);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [doc, settings.fanSharedAnchors]);

  // Fit canvas once first layout arrives
  const initialFitDoneRef = useRef(false);
  useEffect(() => {
    if (layout && !initialFitDoneRef.current) {
      initialFitDoneRef.current = true;
      setFitSignal((s) => s + 1);
    }
  }, [layout]);

  const applyValidDocument = useCallback(
    (nextDoc: GlyphDocument, shouldFit = false) => {
      const check = validateDocumentObject(nextDoc);
      setDiagnostics(check.diagnostics);
      if (check.ok) {
        setDoc(check.document);
        setRawJson(serializeDocument(check.document));
        if (shouldFit) {
          setTimeout(() => setFitSignal((s) => s + 1), 60);
        }
      }
    },
    [],
  );

  const handleUpdateDocument = useCallback(
    (updater: (prev: GlyphDocument) => GlyphDocument) => {
      setDoc((prev) => {
        const candidate = updater(prev);
        const check = validateDocumentObject(candidate);
        setDiagnostics(check.diagnostics);
        if (check.ok) {
          setRawJson(serializeDocument(check.document));
          return check.document;
        }
        return prev;
      });
    },
    [],
  );

  const handleRawJsonChange = useCallback((nextText: string) => {
    setRawJson(nextText);
    const result = parseAndValidateJson(nextText);
    setDiagnostics(result.diagnostics);
    if (result.ok) {
      setDoc(result.document);
    }
  }, []);

  const handleFormatJson = useCallback(() => {
    setRawJson(serializeDocument(doc));
  }, [doc]);

  const handleAddNode = useCallback(() => {
    const id = makeUniqueId(
      'node',
      doc.nodes.map((n) => n.id),
    );
    handleUpdateDocument((prev) => ({
      ...prev,
      nodes: [
        ...prev.nodes,
        {
          id,
          label: `Step ${prev.nodes.length + 1}`,
          kind: 'process',
        },
      ],
    }));
    setSelection({ kind: 'node', id });
    setRightTab('inspector');
  }, [doc.nodes, handleUpdateDocument]);

  const handleAddEdge = useCallback(() => {
    if (doc.nodes.length === 0) return;
    const id = makeUniqueId(
      'e',
      doc.edges.map((e) => e.id),
    );
    const source =
      selection.kind === 'node' ? selection.id : doc.nodes[0].id;
    const targetNode =
      doc.nodes.find((n) => n.id !== source) ?? doc.nodes[0];
    handleUpdateDocument((prev) => ({
      ...prev,
      edges: [
        ...prev.edges,
        {
          id,
          source,
          target: targetNode.id,
        },
      ],
    }));
    setSelection({ kind: 'edge', id });
    setRightTab('inspector');
  }, [doc.edges, doc.nodes, handleUpdateDocument, selection]);

  const handleAddGroup = useCallback(() => {
    const existing = (doc.groups ?? []).map((g) => g.id);
    const id = makeUniqueId('group', existing);
    handleUpdateDocument((prev) => ({
      ...prev,
      groups: [
        ...(prev.groups ?? []),
        { id, label: `Group ${(prev.groups?.length ?? 0) + 1}` },
      ],
    }));
    setSelection({ kind: 'group', id });
    setRightTab('inspector');
  }, [doc.groups, handleUpdateDocument]);

  const handlePinNode = useCallback(
    (nodeId: string, position: Point) => {
      handleUpdateDocument((prev) => ({
        ...prev,
        nodes: prev.nodes.map((n) =>
          n.id === nodeId
            ? {
                ...n,
                pinned: true,
                position: {
                  x: Math.round(position.x),
                  y: Math.round(position.y),
                },
              }
            : n,
        ),
      }));
    },
    [handleUpdateDocument],
  );

  const handleSetEdgeSide = useCallback(
    (edgeId: string, end: 'source' | 'target', side: PortSide) => {
      handleUpdateDocument((prev) => ({
        ...prev,
        edges: prev.edges.map((e) => {
          if (e.id !== edgeId) return e;
          return end === 'source'
            ? { ...e, sourceSide: side }
            : { ...e, targetSide: side };
        }),
      }));
    },
    [handleUpdateDocument],
  );

  const handleUpdateSettings = useCallback((patch: Partial<EditorSettings>) => {
    setSettings((prev) => ({ ...prev, ...patch }));
  }, []);

  const handleResetLayout = useCallback(() => {
    handleUpdateDocument((prev) => ({
      ...prev,
      nodes: prev.nodes.map((n) => {
        if (!n.pinned && !n.position) return n;
        const next = { ...n };
        delete next.pinned;
        delete next.position;
        return next;
      }),
    }));
    setTimeout(() => setFitSignal((s) => s + 1), 60);
  }, [handleUpdateDocument]);

  const applyDirectionChange = useCallback(
    (nextDir: LayoutDirection, unpinAll: boolean) => {
      handleUpdateDocument((prev) => ({
        ...prev,
        layout: {
          algorithm: 'layered',
          ...prev.layout,
          direction: nextDir,
        },
        nodes: unpinAll
          ? prev.nodes.map((n) => {
              if (!n.pinned && !n.position) return n;
              const next = { ...n };
              delete next.pinned;
              delete next.position;
              return next;
            })
          : prev.nodes,
      }));
      setPendingDirection(null);
      setTimeout(() => setFitSignal((s) => s + 1), 80);
    },
    [handleUpdateDocument],
  );

  const handleToggleOrientation = useCallback(() => {
    const currentDir = doc.layout?.direction ?? 'TB';
    const nextDir: LayoutDirection =
      currentDir === 'TB' || currentDir === 'BT' ? 'LR' : 'TB';
    const hasPinned = doc.nodes.some((n) => n.pinned);
    if (hasPinned) {
      setPendingDirection(nextDir);
    } else {
      applyDirectionChange(nextDir, false);
    }
  }, [applyDirectionChange, doc.layout?.direction, doc.nodes]);

  const handleImportFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const text = typeof reader.result === 'string' ? reader.result : '';
      setRawJson(text);
      const result = parseAndValidateJson(text);
      setDiagnostics(result.diagnostics);
      if (result.ok) {
        setDoc(result.document);
        setSelection({ kind: 'document' });
        setTimeout(() => setFitSignal((s) => s + 1), 60);
      } else {
        setRightTab('diagnostics');
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const handleDownloadJson = () => {
    downloadBlob(
      serializeDocument(doc),
      `${slugify(doc.title)}.glyph.json`,
      'application/json',
    );
  };

  const handleExportSvg = () => {
    if (!layout) return;
    const svg = buildStandaloneSvg(doc, layout);
    downloadBlob(svg, `${slugify(doc.title)}.svg`, 'image/svg+xml');
  };

  const errorCount = diagnostics.filter((d) => d.severity === 'error').length;
  const currentDirection: LayoutDirection = doc.layout?.direction ?? 'TB';
  const isHorizontal = currentDirection === 'LR' || currentDirection === 'RL';
  const pinnedCount = doc.nodes.filter((n) => n.pinned).length;

  return (
    <div className="app-shell">
      <header className="topbar">
        <div className="topbar-left">
          <div className="brand">
            <img src={iconUrl} alt="" className="brand-icon" />
            <span className="brand-name">Glyph</span>
            <span className="brand-badge">v0.1</span>
          </div>

          <div className="divider" />

          <select
            className="preset-select"
            aria-label="Load example preset"
            value=""
            onChange={(e) => {
              const key = e.target.value;
              if (key === '__new__') {
                applyValidDocument(createStarterDocument(), true);
                setSelection({ kind: 'document' });
                return;
              }
              const preset = EXAMPLE_PRESETS.find((p) => p.key === key);
              if (preset) {
                applyValidDocument(preset.document, true);
                setSelection({ kind: 'document' });
              }
            }}
          >
            <option value="" disabled>
              Load example…
            </option>
            {EXAMPLE_PRESETS.map((p) => (
              <option key={p.key} value={p.key}>
                {p.name}
              </option>
            ))}
            <option value="__new__">+ New Starter Flowchart</option>
          </select>

          <button
            type="button"
            className="top-btn"
            onClick={() => {
              applyValidDocument(createStarterDocument(), true);
              setSelection({ kind: 'document' });
            }}
            title="New starter diagram"
          >
            <FilePlus2 size={14} />
            New
          </button>

          <button
            type="button"
            className="top-btn orientation-btn"
            onClick={handleToggleOrientation}
            title="Flip layout orientation between Top → Bottom and Left → Right"
          >
            {isHorizontal ? (
              <>
                <ArrowLeftRight size={14} />
                Left → Right
              </>
            ) : (
              <>
                <ArrowDownUp size={14} />
                Top → Bottom
              </>
            )}
          </button>
        </div>

        <div className="topbar-right">
          <button
            type="button"
            className={`status-pill ${errorCount > 0 ? 'is-err' : 'is-ok'}`}
            onClick={() => setRightTab('diagnostics')}
            title="View diagnostics"
          >
            {errorCount > 0 ? (
              <>
                <AlertCircle size={13} />
                {errorCount} error{errorCount === 1 ? '' : 's'}
              </>
            ) : (
              <>
                <CheckCircle2 size={13} />
                Valid · {doc.nodes.length}N / {doc.edges.length}E
              </>
            )}
          </button>

          <input
            ref={fileInputRef}
            type="file"
            accept=".json,.glyph.json,application/json"
            style={{ display: 'none' }}
            onChange={handleImportFile}
          />
          <button
            type="button"
            className="top-btn"
            onClick={() => fileInputRef.current?.click()}
            title="Import Glyph JSON"
          >
            <Upload size={14} />
            Import
          </button>
          <button
            type="button"
            className="top-btn"
            onClick={handleDownloadJson}
            title="Download canonical JSON"
          >
            <Download size={14} />
            JSON
          </button>
          <button
            type="button"
            className="top-btn is-primary"
            onClick={handleExportSvg}
            disabled={!layout}
            title="Export standalone SVG"
          >
            <FileImage size={14} />
            Export SVG
          </button>
        </div>
      </header>

      <main className="workspace">
        <OutlinePanel
          doc={doc}
          selection={selection}
          settings={settings}
          onUpdateSettings={handleUpdateSettings}
          onToggleOrientation={handleToggleOrientation}
          onSelect={(sel) => {
            setSelection(sel);
            if (rightTab === 'diagnostics') setRightTab('inspector');
          }}
          onAddNode={handleAddNode}
          onAddEdge={handleAddEdge}
          onAddGroup={handleAddGroup}
        />

        <section className="canvas-pane">
          <DiagramCanvas
            layout={layout}
            selection={selection}
            settings={settings}
            hasValidationErrors={errorCount > 0}
            fitSignal={fitSignal}
            onSelect={(sel) => {
              setSelection(sel);
            }}
            onPinNode={handlePinNode}
            onSetEdgeSide={handleSetEdgeSide}
            onResetLayout={handleResetLayout}
          />
        </section>

        <InspectorPanel
          activeTab={rightTab}
          onTabChange={setRightTab}
          doc={doc}
          rawJson={rawJson}
          diagnostics={diagnostics}
          selection={selection}
          onRawJsonChange={handleRawJsonChange}
          onFormatJson={handleFormatJson}
          onUpdateDocument={handleUpdateDocument}
          onSelect={setSelection}
        />
      </main>

      {pendingDirection && (
        <div
          className="modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-labelledby="orientation-dialog-title"
          onClick={() => setPendingDirection(null)}
        >
          <div className="modal-card" onClick={(e) => e.stopPropagation()}>
            <h2 id="orientation-dialog-title" className="modal-title">
              Flip orientation to{' '}
              {pendingDirection === 'LR' ? 'Left → Right (LR)' : 'Top → Bottom (TB)'}?
            </h2>
            <p className="modal-desc">
              This diagram has <strong>{pinnedCount}</strong> pinned{' '}
              {pinnedCount === 1 ? 'node' : 'nodes'}. Choose whether to keep{' '}
              {pinnedCount === 1 ? 'its' : 'their'} pinned coordinates while
              recalculating the rest, or start fresh with full auto-layout.
            </p>
            <div className="modal-actions">
              <button
                type="button"
                className="top-btn"
                onClick={() => setPendingDirection(null)}
              >
                Cancel
              </button>
              <button
                type="button"
                className="top-btn"
                onClick={() => applyDirectionChange(pendingDirection, true)}
              >
                <RotateCcw size={14} />
                Start fresh (unpin all)
              </button>
              <button
                type="button"
                className="top-btn is-primary"
                onClick={() => applyDirectionChange(pendingDirection, false)}
              >
                <Pin size={14} />
                Preserve pinned nodes
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
