import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowDownUp,
  ArrowLeftRight,
  Bot,
  Check,
  CheckCircle2,
  ChevronDown,
  Code2,
  Copy,
  Download,
  FileImage,
  Image,
  PanelLeftClose,
  PanelLeftOpen,
  Pin,
  RotateCcw,
  Upload,
} from 'lucide-react';
import iconUrl from '../assets/icon.svg';
import { AgentSetupModal } from './components/AgentSetupModal';
import { DiagramCanvas } from './components/DiagramCanvas';
import { InspectorPanel, type RightTab } from './components/InspectorPanel';
import { LandingPage } from './components/LandingPage';
import { OutlinePanel } from './components/OutlinePanel';
import type { EdgePatch, NodePatch } from './components/SelectionToolbar';
import { layoutDocument } from './layout/elkLayout';
import { createStarterDocument, EXAMPLE_PRESETS } from './model/examples';
import type {
  Diagnostic,
  EditorSettings,
  GlyphDocument,
  LayoutDirection,
  LayoutResult,
  NodeKind,
  Point,
  PortSide,
  Selection,
  Size,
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
  renderStyle: 'clean',
  edgeRouting: 'orthogonal',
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

function downloadBlob(content: string | Blob, filename: string, mimeType: string) {
  const blob =
    content instanceof Blob ? content : new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

function renderSvgToPngBlob(svg: string, scale = 2): Promise<Blob> {
  return new Promise((resolve, reject) => {
    const svgBlob = new Blob([svg], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(svgBlob);
    const img = new window.Image();

    img.onload = () => {
      try {
        const wMatch = svg.match(/\bwidth="(\d+(?:\.\d+)?)"/);
        const hMatch = svg.match(/\bheight="(\d+(?:\.\d+)?)"/);
        const width = img.naturalWidth || (wMatch ? Number(wMatch[1]) : 800);
        const height = img.naturalHeight || (hMatch ? Number(hMatch[1]) : 600);

        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(width * scale));
        canvas.height = Math.max(1, Math.round(height * scale));
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Could not acquire 2D canvas context.'));
          return;
        }
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.scale(scale, scale);
        ctx.drawImage(img, 0, 0, width, height);
        canvas.toBlob((blob) => {
          if (blob) resolve(blob);
          else reject(new Error('Failed to encode PNG blob.'));
        }, 'image/png');
      } finally {
        URL.revokeObjectURL(url);
      }
    };

    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('Failed to load SVG into image for PNG export.'));
    };

    img.src = url;
  });
}

function slugify(title: string): string {
  return (
    title
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'diagram'
  );
}

function applyPatch<T extends object>(
  target: T,
  patch: Partial<Omit<T, 'id'>>,
): T {
  const next: T = { ...target, ...patch };
  for (const key of Object.keys(patch) as (keyof T)[]) {
    if (next[key] === undefined) delete next[key];
  }
  return next;
}

export const App: React.FC = () => {
  const [viewMode, setViewMode] = useState<'landing' | 'editor'>(() =>
    window.location.hash.startsWith('#/editor') ? 'editor' : 'landing',
  );
  const [leftPaneOpen, setLeftPaneOpen] = useState(true);
  const [rightPaneOpen, setRightPaneOpen] = useState(false);
  const [doc, setDoc] = useState<GlyphDocument>(() => loadInitialDocument());
  const [rawJson, setRawJson] = useState<string>(() =>
    serializeDocument(loadInitialDocument()),
  );
  const [diagnostics, setDiagnostics] = useState<Diagnostic[]>([]);
  const [layout, setLayout] = useState<LayoutResult | null>(null);
  const [selection, setSelection] = useState<Selection>({ kind: 'document' });
  const [rightTab, setRightTab] = useState<RightTab>('json');
  const [fitSignal, setFitSignal] = useState(0);
  const [settings, setSettings] = useState<EditorSettings>(() =>
    loadInitialSettings(),
  );
  const [undoStack, setUndoStack] = useState<GlyphDocument[]>([]);
  const [redoStack, setRedoStack] = useState<GlyphDocument[]>([]);
  const [pendingDirection, setPendingDirection] =
    useState<LayoutDirection | null>(null);
  const [copyFeedback, setCopyFeedback] = useState<'svg' | 'png' | null>(null);
  const [exportMenuOpen, setExportMenuOpen] = useState(false);
  const [agentSetupOpen, setAgentSetupOpen] = useState(false);
  const exportMenuRef = useRef<HTMLDivElement | null>(null);
  const exportTriggerRef = useRef<HTMLButtonElement | null>(null);
  const copyTimerRef = useRef<number | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const layoutVersionRef = useRef(0);
  const docRef = useRef(doc);
  docRef.current = doc;

  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
    };
  }, []);

  // Close the Export menu on outside click or Escape
  useEffect(() => {
    if (!exportMenuOpen) return;
    const onPointerDown = (e: PointerEvent) => {
      if (!exportMenuRef.current?.contains(e.target as Node)) {
        setExportMenuOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      // Don't also clear the canvas selection
      e.stopPropagation();
      setExportMenuOpen(false);
      exportTriggerRef.current?.focus();
    };
    document.addEventListener('pointerdown', onPointerDown, true);
    window.addEventListener('keydown', onKeyDown, true);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown, true);
      window.removeEventListener('keydown', onKeyDown, true);
    };
  }, [exportMenuOpen]);

  // Keep viewMode synced with browser Back/Forward hash navigation
  useEffect(() => {
    const onHashChange = () => {
      setViewMode(
        window.location.hash.startsWith('#/editor') ? 'editor' : 'landing',
      );
    };
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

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
          setUndoStack((stack) => [...stack.slice(-49), prev]);
          setRedoStack([]);
          setRawJson(serializeDocument(check.document));
          return check.document;
        }
        return prev;
      });
    },
    [],
  );

  const handleUndo = useCallback(() => {
    setUndoStack((stack) => {
      if (stack.length === 0) return stack;
      const previous = stack[stack.length - 1];
      setRedoStack((r) => [...r.slice(-49), doc]);
      setDoc(previous);
      setRawJson(serializeDocument(previous));
      setDiagnostics([]);
      return stack.slice(0, -1);
    });
  }, [doc]);

  const handleRedo = useCallback(() => {
    setRedoStack((stack) => {
      if (stack.length === 0) return stack;
      const next = stack[stack.length - 1];
      setUndoStack((u) => [...u.slice(-49), doc]);
      setDoc(next);
      setRawJson(serializeDocument(next));
      setDiagnostics([]);
      return stack.slice(0, -1);
    });
  }, [doc]);

  const handleDeleteSelection = useCallback(() => {
    if (selection.kind === 'node') {
      const id = selection.id;
      handleUpdateDocument((prev) => ({
        ...prev,
        nodes: prev.nodes.filter((n) => n.id !== id),
        edges: prev.edges.filter((e) => e.source !== id && e.target !== id),
      }));
      setSelection({ kind: 'document' });
    } else if (selection.kind === 'edge') {
      const id = selection.id;
      handleUpdateDocument((prev) => ({
        ...prev,
        edges: prev.edges.filter((e) => e.id !== id),
      }));
      setSelection({ kind: 'document' });
    } else if (selection.kind === 'group') {
      const id = selection.id;
      handleUpdateDocument((prev) => ({
        ...prev,
        groups: (prev.groups ?? []).filter((g) => g.id !== id),
        nodes: prev.nodes.map((n) => {
          if (n.group !== id) return n;
          const next = { ...n };
          delete next.group;
          return next;
        }),
      }));
      setSelection({ kind: 'document' });
    }
  }, [handleUpdateDocument, selection]);

  const handleTogglePinNode = useCallback(
    (nodeId: string) => {
      const pn = layout?.nodes.find((n) => n.id === nodeId);
      handleUpdateDocument((prev) => ({
        ...prev,
        nodes: prev.nodes.map((n) => {
          if (n.id !== nodeId) return n;
          if (n.pinned) {
            const next = { ...n };
            delete next.pinned;
            delete next.position;
            return next;
          }
          if (!pn) return n;
          return {
            ...n,
            pinned: true,
            position: {
              x: Math.round(pn.x),
              y: pn.y === 0 ? 0 : Math.round(-pn.y),
            },
          };
        }),
      }));
    },
    [handleUpdateDocument, layout],
  );

  const handleNudgeNode = useCallback(
    (nodeId: string, dx: number, dy: number) => {
      const pn = layout?.nodes.find((n) => n.id === nodeId);
      handleUpdateDocument((prev) => ({
        ...prev,
        nodes: prev.nodes.map((n) => {
          if (n.id !== nodeId) return n;
          const baseX = n.pinned && n.position ? n.position.x : (pn?.x ?? 0);
          const baseY =
            n.pinned && n.position
              ? n.position.y
              : pn
                ? pn.y === 0
                  ? 0
                  : -pn.y
                : 0;
          return {
            ...n,
            pinned: true,
            position: {
              x: Math.round(baseX + dx),
              y: Math.round(baseY + dy),
            },
          };
        }),
      }));
    },
    [handleUpdateDocument, layout],
  );

  const handleDuplicateNode = useCallback(
    (nodeId: string) => {
      const orig = doc.nodes.find((n) => n.id === nodeId);
      if (!orig) return;
      const pn = layout?.nodes.find((n) => n.id === nodeId);
      const id = makeUniqueId(
        orig.id,
        doc.nodes.map((n) => n.id),
      );
      const baseX =
        orig.pinned && orig.position ? orig.position.x : (pn?.x ?? 0);
      const baseY =
        orig.pinned && orig.position
          ? orig.position.y
          : pn
            ? pn.y === 0
              ? 0
              : -pn.y
            : 0;
      handleUpdateDocument((prev) => ({
        ...prev,
        nodes: [
          ...prev.nodes,
          {
            ...orig,
            id,
            pinned: true,
            position: {
              x: Math.round(baseX + 28),
              y: Math.round(baseY - 28),
            },
          },
        ],
      }));
      setSelection({ kind: 'node', id });
    },
    [doc.nodes, handleUpdateDocument, layout],
  );

  // Global keyboard shortcuts: Undo, Redo, Delete, Duplicate, Pin, Nudge
  useEffect(() => {
    if (viewMode !== 'editor') return;
    const isEditable = (target: EventTarget | null) => {
      if (!(target instanceof HTMLElement)) return false;
      const tag = target.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return true;
      return target.isContentEditable;
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (isEditable(e.target)) {
        if (e.key === 'Escape') {
          (e.target as HTMLElement).blur();
        }
        return;
      }

      const mod = e.metaKey || e.ctrlKey;
      const lower = e.key.toLowerCase();

      if (mod && lower === 'z') {
        e.preventDefault();
        if (e.shiftKey) handleRedo();
        else handleUndo();
        return;
      }
      if (mod && lower === 'y') {
        e.preventDefault();
        handleRedo();
        return;
      }
      if (mod && lower === 'd' && !e.shiftKey && !e.altKey) {
        if (selection.kind === 'node') {
          e.preventDefault();
          handleDuplicateNode(selection.id);
        }
        return;
      }
      if (e.key === 'Delete' || e.key === 'Backspace') {
        if (
          selection.kind === 'node' ||
          selection.kind === 'edge' ||
          selection.kind === 'group'
        ) {
          e.preventDefault();
          handleDeleteSelection();
        }
        return;
      }
      if (!mod && !e.altKey && lower === 'p' && selection.kind === 'node') {
        e.preventDefault();
        handleTogglePinNode(selection.id);
        return;
      }
      if (!mod && !e.altKey && selection.kind === 'node') {
        const step = e.shiftKey ? 10 : 2;
        if (e.key === 'ArrowUp') {
          e.preventDefault();
          handleNudgeNode(selection.id, 0, step);
        } else if (e.key === 'ArrowDown') {
          e.preventDefault();
          handleNudgeNode(selection.id, 0, -step);
        } else if (e.key === 'ArrowLeft') {
          e.preventDefault();
          handleNudgeNode(selection.id, -step, 0);
        } else if (e.key === 'ArrowRight') {
          e.preventDefault();
          handleNudgeNode(selection.id, step, 0);
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    handleDeleteSelection,
    handleDuplicateNode,
    handleNudgeNode,
    handleRedo,
    handleTogglePinNode,
    handleUndo,
    selection,
    viewMode,
  ]);

  const handleRawJsonChange = useCallback((nextText: string) => {
    setRawJson(nextText);
    const result = parseAndValidateJson(nextText);
    setDiagnostics(result.diagnostics);
    if (result.ok) {
      const current = docRef.current;
      if (serializeDocument(current) !== serializeDocument(result.document)) {
        setUndoStack((stack) => [...stack.slice(-49), current]);
        setRedoStack([]);
        docRef.current = result.document;
        setDoc(result.document);
      }
    }
  }, []);

  const handleFormatJson = useCallback(() => {
    setRawJson(serializeDocument(doc));
  }, [doc]);

  const handleRevertJson = useCallback(() => {
    setRawJson(serializeDocument(doc));
    setDiagnostics([]);
  }, [doc]);

  const handleOpenEditorFromLanding = useCallback(
    (presetKey?: string) => {
      if (presetKey === '__new__') {
        applyValidDocument(createStarterDocument(), true);
        setSelection({ kind: 'document' });
      } else if (presetKey) {
        const preset = EXAMPLE_PRESETS.find((p) => p.key === presetKey);
        if (preset) {
          applyValidDocument(preset.document, true);
          setSelection({ kind: 'document' });
        }
      } else {
        setTimeout(() => setFitSignal((s) => s + 1), 60);
      }
      window.location.hash = '#/editor';
      setViewMode('editor');
    },
    [applyValidDocument],
  );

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

  const handleUnpinNode = useCallback(
    (nodeId: string) => {
      handleUpdateDocument((prev) => ({
        ...prev,
        nodes: prev.nodes.map((n) => {
          if (n.id !== nodeId || !n.pinned) return n;
          const next = { ...n };
          delete next.pinned;
          delete next.position;
          return next;
        }),
      }));
    },
    [handleUpdateDocument],
  );

  const handleResizeNode = useCallback(
    (nodeId: string, size: Size) => {
      handleUpdateDocument((prev) => ({
        ...prev,
        nodes: prev.nodes.map((n) =>
          n.id === nodeId
            ? {
                ...n,
                size: {
                  width: Math.max(60, Math.round(size.width)),
                  height: Math.max(32, Math.round(size.height)),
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

  const handlePlaceNode = useCallback(
    (kind: NodeKind, position: Point) => {
      const id = makeUniqueId(
        kind === 'note' ? 'note' : 'node',
        doc.nodes.map((n) => n.id),
      );
      const labelMap: Record<NodeKind, string> = {
        process: `Step ${doc.nodes.length + 1}`,
        decision: 'Condition?',
        start: 'Start',
        end: 'End',
        io: 'Input / Output',
        note: 'Note',
      };
      handleUpdateDocument((prev) => ({
        ...prev,
        nodes: [
          ...prev.nodes,
          {
            id,
            label: labelMap[kind],
            kind,
            pinned: true,
            position: { x: Math.round(position.x), y: Math.round(position.y) },
          },
        ],
      }));
      setSelection({ kind: 'node', id });
    },
    [doc.nodes, handleUpdateDocument],
  );

  const handleCreateEdge = useCallback(
    (
      sourceId: string,
      targetId: string,
      sourceSide: PortSide,
      targetSide: PortSide,
    ) => {
      const id = makeUniqueId(
        'e',
        doc.edges.map((e) => e.id),
      );
      handleUpdateDocument((prev) => ({
        ...prev,
        edges: [
          ...prev.edges,
          {
            id,
            source: sourceId,
            target: targetId,
            sourceSide,
            targetSide,
          },
        ],
      }));
      setSelection({ kind: 'edge', id });
    },
    [doc.edges, handleUpdateDocument],
  );

  const handleRenameLabel = useCallback(
    (kind: 'node' | 'edge', id: string, rawLabel: string) => {
      const trimmed = rawLabel.trim();
      if (kind === 'node') {
        if (!trimmed) return;
        handleUpdateDocument((prev) => ({
          ...prev,
          nodes: prev.nodes.map((n) =>
            n.id === id ? { ...n, label: trimmed } : n,
          ),
        }));
      } else {
        handleUpdateDocument((prev) => ({
          ...prev,
          edges: prev.edges.map((e) => {
            if (e.id !== id) return e;
            const next = { ...e };
            if (trimmed) next.label = trimmed;
            else delete next.label;
            return next;
          }),
        }));
      }
    },
    [handleUpdateDocument],
  );

  const handleUpdateEdgeWaypoints = useCallback(
    (edgeId: string, waypoints: Point[]) => {
      handleUpdateDocument((prev) => ({
        ...prev,
        edges: prev.edges.map((e) => {
          if (e.id !== edgeId) return e;
          const next = { ...e };
          if (waypoints.length > 0) {
            next.waypoints = waypoints.map((p) => ({
              x: Math.round(p.x),
              y: Math.round(p.y),
            }));
          } else {
            delete next.waypoints;
          }
          return next;
        }),
      }));
    },
    [handleUpdateDocument],
  );

  // A patch key set to undefined removes that field from the canonical JSON.
  const handleUpdateNode = useCallback(
    (nodeId: string, patch: NodePatch) => {
      handleUpdateDocument((prev) => ({
        ...prev,
        nodes: prev.nodes.map((n) =>
          n.id === nodeId ? applyPatch(n, patch) : n,
        ),
      }));
    },
    [handleUpdateDocument],
  );

  const handleUpdateEdge = useCallback(
    (edgeId: string, patch: EdgePatch) => {
      handleUpdateDocument((prev) => ({
        ...prev,
        edges: prev.edges.map((e) =>
          e.id === edgeId ? applyPatch(e, patch) : e,
        ),
      }));
    },
    [handleUpdateDocument],
  );

  const handleClearEdgeWaypoints = useCallback(
    (edgeId: string) => handleUpdateEdgeWaypoints(edgeId, []),
    [handleUpdateEdgeWaypoints],
  );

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

  const handleRequestDirectionChange = useCallback(
    (nextDir: LayoutDirection) => {
      const currentDir = doc.layout?.direction ?? 'TB';
      if (nextDir === currentDir) return;
      const hasPinned = doc.nodes.some((n) => n.pinned);
      if (hasPinned) {
        setPendingDirection(nextDir);
      } else {
        applyDirectionChange(nextDir, false);
      }
    },
    [applyDirectionChange, doc.layout?.direction, doc.nodes],
  );

  const handleToggleOrientation = useCallback(() => {
    const currentDir = doc.layout?.direction ?? 'TB';
    const nextDir: LayoutDirection =
      currentDir === 'TB' || currentDir === 'BT' ? 'LR' : 'TB';
    handleRequestDirectionChange(nextDir);
  }, [doc.layout?.direction, handleRequestDirectionChange]);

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
        const current = docRef.current;
        if (serializeDocument(current) !== serializeDocument(result.document)) {
          setUndoStack((stack) => [...stack.slice(-49), current]);
          setRedoStack([]);
          docRef.current = result.document;
        }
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

  const showCopyFeedback = (kind: 'svg' | 'png') => {
    setCopyFeedback(kind);
    if (copyTimerRef.current !== null) {
      window.clearTimeout(copyTimerRef.current);
    }
    copyTimerRef.current = window.setTimeout(() => {
      setCopyFeedback(null);
      copyTimerRef.current = null;
    }, 1500);
  };

  const handleExportSvg = () => {
    if (!layout) return;
    const svg = buildStandaloneSvg(doc, layout, {
      renderStyle: settings.renderStyle,
      edgeRouting: settings.edgeRouting,
    });
    downloadBlob(svg, `${slugify(doc.title)}.svg`, 'image/svg+xml');
  };

  const handleCopySvg = async () => {
    if (!layout) return;
    const svg = buildStandaloneSvg(doc, layout, {
      renderStyle: settings.renderStyle,
      edgeRouting: settings.edgeRouting,
    });
    try {
      await navigator.clipboard.writeText(svg);
      showCopyFeedback('svg');
    } catch {
      downloadBlob(svg, `${slugify(doc.title)}.svg`, 'image/svg+xml');
    }
  };

  const handleCopyPng = async () => {
    if (!layout) return;
    const svg = buildStandaloneSvg(doc, layout, {
      renderStyle: settings.renderStyle,
      edgeRouting: settings.edgeRouting,
    });
    const pngBlob = await renderSvgToPngBlob(svg, 2);
    if (
      typeof ClipboardItem !== 'undefined' &&
      navigator.clipboard &&
      typeof navigator.clipboard.write === 'function'
    ) {
      try {
        await navigator.clipboard.write([
          new ClipboardItem({ 'image/png': pngBlob }),
        ]);
        showCopyFeedback('png');
        return;
      } catch {
        // Fallback to download when clipboard write fails or is denied
      }
    }
    downloadBlob(pngBlob, `${slugify(doc.title)}.png`, 'image/png');
  };

  const handleRenameDocument = useCallback(
    (title: string) => handleUpdateDocument((prev) => ({ ...prev, title })),
    [handleUpdateDocument],
  );

  const handleRenameGroup = useCallback(
    (groupId: string, label: string) => {
      const trimmed = label.trim();
      if (!trimmed) return;
      handleUpdateDocument((prev) => ({
        ...prev,
        groups: (prev.groups ?? []).map((g) =>
          g.id === groupId ? { ...g, label: trimmed } : g,
        ),
      }));
    },
    [handleUpdateDocument],
  );

  const errorCount = diagnostics.filter((d) => d.severity === 'error').length;
  const warnCount = diagnostics.filter((d) => d.severity === 'warning').length;
  const currentDirection: LayoutDirection = doc.layout?.direction ?? 'TB';
  const isHorizontal = currentDirection === 'LR' || currentDirection === 'RL';
  const pinnedCount = doc.nodes.filter((n) => n.pinned).length;

  if (viewMode === 'landing') {
    return <LandingPage onOpenEditor={handleOpenEditorFromLanding} />;
  }

  const workspaceColumns = `${leftPaneOpen ? '256px' : '0px'} 1fr ${
    rightPaneOpen ? '340px' : '0px'
  }`;

  return (
    <div className="app-shell">
      <header className="topbar">
        <div className="topbar-left">
          <button
            type="button"
            className="icon-btn pane-toggle-btn"
            onClick={() => setLeftPaneOpen((o) => !o)}
            title={leftPaneOpen ? 'Collapse outline pane' : 'Expand outline pane'}
            aria-label={leftPaneOpen ? 'Collapse outline pane' : 'Expand outline pane'}
          >
            {leftPaneOpen ? (
              <PanelLeftClose size={16} />
            ) : (
              <PanelLeftOpen size={16} />
            )}
          </button>

          <button
            type="button"
            className="brand brand-btn"
            onClick={() => {
              window.location.hash = '';
              setViewMode('landing');
            }}
            title="Back to Glyph home"
          >
            <img src={iconUrl} alt="" className="brand-icon" />
            <span className="brand-name">Glyph</span>
            <span className="brand-badge">v0.1</span>
          </button>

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
          {errorCount > 0 ? (
            <button
              type="button"
              className="status-err-btn"
              onClick={() => {
                setRightPaneOpen(true);
                setRightTab('diagnostics');
              }}
              title={`${errorCount} validation error${errorCount === 1 ? '' : 's'} — click to view Diagnostics`}
            >
              <AlertCircle size={14} />
              <span>
                {errorCount} error{errorCount === 1 ? '' : 's'}
              </span>
            </button>
          ) : (
            <button
              type="button"
              className="status-ok-icon"
              onClick={() => {
                setRightPaneOpen(true);
                setRightTab('diagnostics');
              }}
              title="Valid Glyph JSON — click to open Diagnostics"
              aria-label="Valid Glyph JSON"
            >
              <CheckCircle2 size={15} />
            </button>
          )}

          <input
            ref={fileInputRef}
            type="file"
            accept=".json,.glyph.json,application/json"
            style={{ display: 'none' }}
            onChange={handleImportFile}
          />
          <div
            className="export-menu"
            ref={exportMenuRef}
            onBlur={(e) => {
              // Tabbing out of the menu closes it
              if (
                e.relatedTarget &&
                !e.currentTarget.contains(e.relatedTarget)
              ) {
                setExportMenuOpen(false);
              }
            }}
          >
            <button
              ref={exportTriggerRef}
              type="button"
              className="top-btn"
              onClick={() => setExportMenuOpen((o) => !o)}
              aria-expanded={exportMenuOpen}
              title="Export or import diagram"
            >
              <Download size={14} />
              Export
              <ChevronDown size={13} />
            </button>
            {exportMenuOpen && (
              <div className="export-menu-popover">
                <button
                  type="button"
                  className="export-menu-item"
                  onClick={handleCopySvg}
                  disabled={!layout}
                >
                  {copyFeedback === 'svg' ? (
                    <Check size={14} />
                  ) : (
                    <Copy size={14} />
                  )}
                  <span aria-live="polite">
                    {copyFeedback === 'svg' ? 'Copied!' : 'Copy SVG'}
                  </span>
                </button>
                <button
                  type="button"
                  className="export-menu-item"
                  onClick={handleCopyPng}
                  disabled={!layout}
                >
                  {copyFeedback === 'png' ? (
                    <Check size={14} />
                  ) : (
                    <Image size={14} />
                  )}
                  <span aria-live="polite">
                    {copyFeedback === 'png' ? 'Copied!' : 'Copy PNG (2×)'}
                  </span>
                </button>
                <button
                  type="button"
                  className="export-menu-item"
                  onClick={() => {
                    handleExportSvg();
                    setExportMenuOpen(false);
                  }}
                  disabled={!layout}
                >
                  <FileImage size={14} />
                  Download SVG
                </button>
                <button
                  type="button"
                  className="export-menu-item"
                  onClick={() => {
                    handleDownloadJson();
                    setExportMenuOpen(false);
                  }}
                >
                  <Download size={14} />
                  Download JSON
                </button>
                <div className="export-menu-divider" role="separator" />
                <button
                  type="button"
                  className="export-menu-item"
                  onClick={() => {
                    fileInputRef.current?.click();
                    setExportMenuOpen(false);
                  }}
                >
                  <Upload size={14} />
                  Import JSON…
                </button>
              </div>
            )}
          </div>

          <button
            type="button"
            className="top-btn"
            onClick={() => setAgentSetupOpen(true)}
            title="Connect AI agents via MCP"
            aria-haspopup="dialog"
          >
            <Bot size={14} />
            AI / MCP
          </button>

          <button
            type="button"
            className={`top-btn code-toggle-btn ${
              rightPaneOpen ? 'is-active' : ''
            }`}
            onClick={() => setRightPaneOpen((o) => !o)}
            title={`${rightPaneOpen ? 'Hide' : 'Show'} Code / JSON and Diagnostics drawer`}
            aria-expanded={rightPaneOpen}
          >
            <Code2 size={14} />
            Code / JSON
            {(errorCount > 0 || warnCount > 0) && (
              <span
                className={`code-toggle-dot ${
                  errorCount > 0 ? 'is-err' : 'is-warn'
                }`}
                role="img"
                aria-label={errorCount > 0 ? 'Has errors' : 'Has warnings'}
              />
            )}
          </button>
        </div>
      </header>

      <main
        className="workspace"
        style={{ gridTemplateColumns: workspaceColumns }}
      >
        {leftPaneOpen ? (
          <OutlinePanel
            doc={doc}
            selection={selection}
            settings={settings}
            onUpdateSettings={handleUpdateSettings}
            onSelect={setSelection}
            onRenameDocument={handleRenameDocument}
            onRenameGroup={handleRenameGroup}
            onAddNode={handleAddNode}
            onAddEdge={handleAddEdge}
            onAddGroup={handleAddGroup}
          />
        ) : (
          <div className="pane-collapsed" />
        )}

        <section className="canvas-pane">
          <DiagramCanvas
            layout={layout}
            selection={selection}
            settings={settings}
            hasValidationErrors={errorCount > 0}
            fitSignal={fitSignal}
            canUndo={undoStack.length > 0}
            canRedo={redoStack.length > 0}
            onUndo={handleUndo}
            onRedo={handleRedo}
            onToggleSketch={() =>
              handleUpdateSettings({
                renderStyle:
                  settings.renderStyle === 'sketch' ? 'clean' : 'sketch',
              })
            }
            onSelect={(sel) => {
              setSelection(sel);
            }}
            onPlaceNode={handlePlaceNode}
            onCreateEdge={handleCreateEdge}
            onRenameLabel={handleRenameLabel}
            onPinNode={handlePinNode}
            onUnpinNode={handleUnpinNode}
            onResizeNode={handleResizeNode}
            onSetEdgeSide={handleSetEdgeSide}
            onUpdateEdgeWaypoints={handleUpdateEdgeWaypoints}
            onResetLayout={handleResetLayout}
            groups={doc.groups ?? []}
            onUpdateNode={handleUpdateNode}
            onUpdateEdge={handleUpdateEdge}
            onTogglePinNode={handleTogglePinNode}
            onDuplicateNode={handleDuplicateNode}
            onDeleteSelected={handleDeleteSelection}
            onClearEdgeWaypoints={handleClearEdgeWaypoints}
          />
        </section>

        {rightPaneOpen ? (
          <InspectorPanel
            activeTab={rightTab}
            onTabChange={setRightTab}
            rawJson={rawJson}
            diagnostics={diagnostics}
            onRawJsonChange={handleRawJsonChange}
            onFormatJson={handleFormatJson}
            onRevertJson={handleRevertJson}
          />
        ) : (
          <div className="pane-collapsed" />
        )}
      </main>

      {agentSetupOpen && (
        <AgentSetupModal onClose={() => setAgentSetupOpen(false)} />
      )}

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
              Change orientation to{' '}
              {(
                {
                  TB: 'Top → Bottom (TB)',
                  LR: 'Left → Right (LR)',
                  BT: 'Bottom → Top (BT)',
                  RL: 'Right → Left (RL)',
                } satisfies Record<LayoutDirection, string>
              )[pendingDirection]}
              ?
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
