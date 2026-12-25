import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowRight,
  Bot,
  Braces,
  Check,
  Copy,
  ExternalLink,
  GitBranch,
  Layers,
  Pencil,
  Plus,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  Waypoints,
} from 'lucide-react';
import iconUrl from '../../assets/icon.svg';
import { layoutDocument } from '../layout/elkLayout';
import { EXAMPLE_PRESETS, type ExamplePreset } from '../model/examples';
import { buildStandaloneSvg } from '../render/svgExport';
import { AgentSetupModal } from './AgentSetupModal';

const GitHubIcon: React.FC<{ size?: number }> = ({ size = 15 }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="currentColor"
    aria-hidden="true"
  >
    <path d="M12 0.297C5.37 0.297 0 5.67 0 12.297c0 5.303 3.438 9.8 8.205 11.385.6.113.82-.258.82-.577 0-.285-.01-1.04-.015-2.04-3.338.724-4.042-1.61-4.042-1.61C4.422 18.07 3.633 17.7 3.633 17.7c-1.087-.744.084-.729.084-.729 1.205.084 1.838 1.236 1.838 1.236 1.07 1.835 2.809 1.305 3.495.998.108-.776.417-1.305.76-1.605-2.665-.3-5.466-1.332-5.466-5.93 0-1.31.465-2.38 1.235-3.22-.135-.303-.54-1.523.105-3.176 0 0 1.005-.322 3.3 1.23.96-.267 1.98-.399 3-.405 1.02.006 2.04.138 3 .405 2.28-1.552 3.285-1.23 3.285-1.23.645 1.653.24 2.873.12 3.176.765.84 1.23 1.91 1.23 3.22 0 4.61-2.805 5.625-5.475 5.92.42.36.81 1.096.81 2.22 0 1.606-.015 2.896-.015 3.286 0 .315.21.69.825.57C20.565 22.092 24 17.592 24 12.297c0-6.627-5.373-12-12-12" />
  </svg>
);

const ExampleThumbnail: React.FC<{ presetKey: string }> = ({ presetKey }) => {
  switch (presetKey) {
    case 'flowchart-basic':
      return (
        <svg viewBox="0 0 240 112" className="ex-thumb-svg" aria-hidden="true">
          <path d="M 120 26 L 120 38 M 120 56 L 120 68 M 142 78 L 176 78 L 176 92 M 98 78 L 64 78 L 64 92" fill="none" stroke="#94a3b8" strokeWidth="1.5" />
          <path d="M 48 92 L 48 47 L 94 47" fill="none" stroke="#94a3b8" strokeWidth="1.3" strokeDasharray="4 3" />
          <rect x="92" y="8" width="56" height="18" rx="9" fill="#ecfdf5" stroke="#10b981" strokeWidth="1.5" />
          <rect x="94" y="38" width="52" height="18" rx="4" fill="#ffffff" stroke="#64748b" strokeWidth="1.4" />
          <polygon points="120,66 144,78 120,90 96,78" fill="#eff6ff" stroke="#3b82f6" strokeWidth="1.4" />
          <rect x="38" y="92" width="52" height="14" rx="4" fill="#ffffff" stroke="#64748b" strokeWidth="1.3" />
          <rect x="150" y="92" width="54" height="14" rx="7" fill="#fef2f2" stroke="#ef4444" strokeWidth="1.4" />
        </svg>
      );
    case 'agent-workflow':
      return (
        <svg viewBox="0 0 240 112" className="ex-thumb-svg" aria-hidden="true">
          <rect x="56" y="32" width="128" height="62" rx="6" fill="#f8fafc" stroke="#cbd5e1" strokeWidth="1.3" strokeDasharray="4 3" />
          <path d="M 44 64 L 66 64 M 102 64 L 114 64 M 148 64 L 158 64 M 176 64 L 194 64" fill="none" stroke="#94a3b8" strokeWidth="1.5" />
          <path d="M 167 52 L 167 42 L 84 42 L 84 54" fill="none" stroke="#94a3b8" strokeWidth="1.3" strokeDasharray="4 3" />
          <polygon points="14,55 44,55 39,73 9,73" fill="#f5f3ff" stroke="#8b5cf6" strokeWidth="1.4" />
          <rect x="66" y="54" width="36" height="20" rx="4" fill="#ffffff" stroke="#64748b" strokeWidth="1.4" />
          <rect x="114" y="54" width="34" height="20" rx="4" fill="#ffffff" stroke="#64748b" strokeWidth="1.4" />
          <polygon points="167,52 178,64 167,76 156,64" fill="#eff6ff" stroke="#3b82f6" strokeWidth="1.4" />
          <rect x="194" y="55" width="36" height="18" rx="9" fill="#fef2f2" stroke="#ef4444" strokeWidth="1.4" />
          <rect x="96" y="10" width="48" height="15" rx="3" fill="#fffbeb" stroke="#f59e0b" strokeWidth="1.3" strokeDasharray="3 2" />
        </svg>
      );
    case 'tcp-state-machine':
      return (
        <svg viewBox="0 0 240 112" className="ex-thumb-svg" aria-hidden="true">
          <path d="M 102 22 L 78 36 M 138 22 L 162 36 M 78 52 L 108 66 M 162 52 L 132 66 M 120 82 L 120 92" fill="none" stroke="#94a3b8" strokeWidth="1.4" />
          <path d="M 98 98 L 36 98 L 36 16 L 96 16" fill="none" stroke="#94a3b8" strokeWidth="1.3" strokeDasharray="4 3" />
          <rect x="96" y="8" width="48" height="16" rx="8" fill="#ecfdf5" stroke="#10b981" strokeWidth="1.5" />
          <rect x="54" y="36" width="48" height="16" rx="4" fill="#ffffff" stroke="#64748b" strokeWidth="1.3" />
          <rect x="138" y="36" width="48" height="16" rx="4" fill="#ffffff" stroke="#64748b" strokeWidth="1.3" />
          <polygon points="120,60 144,72 120,84 96,72" fill="#eff6ff" stroke="#3b82f6" strokeWidth="1.4" />
          <rect x="96" y="92" width="48" height="14" rx="7" fill="#fef2f2" stroke="#ef4444" strokeWidth="1.4" />
        </svg>
      );
    case 'web-architecture':
      return (
        <svg viewBox="0 0 240 112" className="ex-thumb-svg" aria-hidden="true">
          <path d="M 42 34 L 60 34 M 100 34 L 116 34 M 164 34 L 188 34 M 164 42 L 176 42 L 176 82 L 188 82 M 164 90 L 188 90" fill="none" stroke="#94a3b8" strokeWidth="1.6" strokeLinejoin="round" />
          <path d="M 140 46 L 140 74" fill="none" stroke="#94a3b8" strokeWidth="1.5" strokeDasharray="4 3" />
          <polygon points="16,22 46,22 38,46 8,46" fill="#f5f3ff" stroke="#8b5cf6" strokeWidth="1.6" />
          <polygon points="80,16 100,34 80,52 60,34" fill="#eff6ff" stroke="#3b82f6" strokeWidth="1.6" />
          <rect x="116" y="22" width="48" height="24" rx="5" fill="#ffffff" stroke="#64748b" strokeWidth="1.6" />
          <rect x="116" y="74" width="48" height="24" rx="5" fill="#ffffff" stroke="#64748b" strokeWidth="1.6" />
          <rect x="188" y="22" width="44" height="24" rx="5" fill="#fffbeb" stroke="#f59e0b" strokeWidth="1.6" />
          <rect x="188" y="74" width="44" height="24" rx="5" fill="#ecfdf5" stroke="#10b981" strokeWidth="1.6" />
        </svg>
      );
    case 'konigsberg-bridges':
    default:
      return (
        <svg viewBox="0 0 240 112" className="ex-thumb-svg" aria-hidden="true">
          <path d="M 44 38 L 44 11 L 96 11 M 59 47 L 59 25 L 96 25 M 44 74 L 44 101 L 96 101 M 59 65 L 59 87 L 96 87 M 74 56 L 168 56 M 148 18 L 196 18 L 196 44 M 148 94 L 196 94 L 196 68" fill="none" stroke="#94a3b8" strokeWidth="1.6" strokeLinejoin="round" />
          <rect x="96" y="5" width="52" height="26" rx="5" fill="#ecfdf5" stroke="#10b981" strokeWidth="1.6" />
          <rect x="96" y="81" width="52" height="26" rx="5" fill="#ecfdf5" stroke="#10b981" strokeWidth="1.6" />
          <rect x="168" y="44" width="56" height="24" rx="5" fill="#ffffff" stroke="#64748b" strokeWidth="1.6" />
          <polygon points="44,36 74,56 44,76 14,56" fill="#eff6ff" stroke="#3b82f6" strokeWidth="1.6" />
          <g fontSize="12" fontWeight="700" textAnchor="middle">
            <text x="122" y="22" fill="#065f46">A</text>
            <text x="44" y="60" fill="#1e3a8a">B</text>
            <text x="196" y="60" fill="#0f172a">C</text>
            <text x="122" y="98" fill="#065f46">D</text>
          </g>
        </svg>
      );
  }
};

const GALLERY_KEYS = [
  'flowchart-basic',
  'agent-workflow',
  'tcp-state-machine',
  'web-architecture',
  'konigsberg-bridges',
];

const GALLERY_PRESETS = EXAMPLE_PRESETS.filter((p) =>
  GALLERY_KEYS.includes(p.key),
);

const COMPARISONS = [
  {
    id: 'tca',
    label: 'TCA Cycle & ETC',
    unpinned: 'tca-cycle-unpinned',
    pinned: 'tca-cycle-pinned',
    caption:
      'blind auto-layout collapses the Krebs ring into a tall ladder; semantic pinning restores the clockwise cycle, highlights the 3 pacemakers, and aligns SDH / Complex II against the inner mitochondrial membrane.',
  },
  {
    id: 'glycolysis',
    label: 'Glycolysis',
    unpinned: 'glycolysis-unpinned',
    pinned: 'glycolysis-pinned',
    caption:
      'blind auto-layout treats every reaction and regulator alike; semantic pinning emphasizes the pacemaker enzymes, separates allosteric feedback from the main pathway, and marks the Cytosol / Mitochondria boundary.',
  },
];

const findPreset = (key: string): ExamplePreset => {
  const preset = EXAMPLE_PRESETS.find((p) => p.key === key);
  if (!preset) throw new Error(`Unknown example preset: ${key}`);
  return preset;
};

const renderPresetImage = async (key: string): Promise<[string, string]> => {
  const { document: doc } = findPreset(key);
  const svg = buildStandaloneSvg(doc, await layoutDocument(doc));
  // An <img> keeps each export's marker ids isolated from the rest of the page.
  return [key, `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`];
};

const PinningComparison: React.FC<{
  onOpenEditor: (presetKey?: string) => void;
}> = ({ onOpenEditor }) => {
  const [activeId, setActiveId] = useState(COMPARISONS[0].id);
  const [images, setImages] = useState<Record<string, string>>({});
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let cancelled = false;
    const keys = COMPARISONS.flatMap((c) => [c.unpinned, c.pinned]);
    Promise.all(keys.map(renderPresetImage))
      .then((entries) => {
        if (!cancelled) setImages(Object.fromEntries(entries));
      })
      .catch((error) => {
        console.error('Failed to render comparison previews', error);
        if (!cancelled) setFailed(true);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const active = COMPARISONS.find((c) => c.id === activeId) ?? COMPARISONS[0];
  const { nodes, edges } = findPreset(active.pinned).document;

  const panels = [
    {
      key: active.unpinned,
      title: 'Unpinned Baseline',
      note: 'Blind Auto-Layout',
      isPinned: false,
    },
    {
      key: active.pinned,
      title: 'Semantic Pinned',
      note: 'Importance + Spatial Anchors',
      isPinned: true,
    },
  ];

  return (
    <div className="compare-card">
      <div className="compare-bar">
        <span className="compare-title">Before / After semantic pinning</span>
        <div
          className="compare-switch"
          role="group"
          aria-label="Comparison diagram"
        >
          {COMPARISONS.map((c) => (
            <button
              key={c.id}
              type="button"
              className={c.id === active.id ? 'is-active' : ''}
              aria-pressed={c.id === active.id}
              onClick={() => setActiveId(c.id)}
            >
              {c.label}
            </button>
          ))}
        </div>
      </div>

      <div className="compare-panels">
        {panels.map((panel) => (
          <figure
            key={panel.key}
            className={`compare-panel ${panel.isPinned ? 'is-pinned' : ''}`}
          >
            <figcaption>
              <strong>{panel.title}</strong>
              <span>{panel.note}</span>
            </figcaption>
            {images[panel.key] ? (
              <img
                className="compare-img"
                src={images[panel.key]}
                alt={`${findPreset(panel.key).name} diagram`}
              />
            ) : failed ? (
              <div className="compare-img compare-error">
                Preview unavailable
              </div>
            ) : (
              <div
                className="compare-img compare-skeleton"
                role="status"
                aria-label="Rendering preview"
              />
            )}
            <button
              type="button"
              className={`top-btn ${panel.isPinned ? 'is-primary' : ''}`}
              onClick={() => onOpenEditor(panel.key)}
              aria-label={`Open ${findPreset(panel.key).name} in editor`}
            >
              Open in Editor
              <ArrowRight size={13} />
            </button>
          </figure>
        ))}
      </div>

      <p className="compare-caption">
        <strong>
          Same {nodes.length} nodes &amp; {edges.length} edges
        </strong>{' '}
        — {active.caption}
      </p>
    </div>
  );
};

const REPO_FILES_URL = 'https://github.com/YasafVol/glyph/blob/main';

const CLONE_COMMAND =
  'git clone https://github.com/YasafVol/glyph.git && cd glyph && npm install';

const MCP_SNIPPET = `{
  "mcpServers": {
    "glyph": {
      "command": "npm",
      "args": ["run", "--silent", "mcp"],
      "cwd": "/path/to/glyph"
    }
  }
}`;

const MCP_TOOL_PILLS = [
  { name: 'glyph_validate' },
  { name: 'glyph_render', note: 'inline PNG' },
  { name: 'glyph_inspect' },
  { name: 'glyph_guide' },
];

const CopySnippet: React.FC<{ code: string; label: string }> = ({
  code,
  label,
}) => {
  const [status, setStatus] = useState<'idle' | 'copied' | 'failed'>('idle');

  useEffect(() => {
    if (status === 'idle') return;
    const timer = window.setTimeout(() => setStatus('idle'), 1500);
    return () => window.clearTimeout(timer);
  }, [status]);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(code);
      setStatus('copied');
    } catch {
      setStatus('failed');
    }
  };

  return (
    <div className="agent-snippet">
      <pre>
        <code>{code}</code>
      </pre>
      <button
        type="button"
        className="top-btn agent-copy-btn"
        onClick={handleCopy}
        aria-label={`Copy ${label}`}
      >
        {status === 'copied' ? <Check size={13} /> : <Copy size={13} />}
        <span aria-live="polite">
          {status === 'copied'
            ? 'Copied!'
            : status === 'failed'
              ? 'Copy failed'
              : 'Copy'}
        </span>
      </button>
    </div>
  );
};

const RepoFileLink: React.FC<{ path: string }> = ({ path }) => (
  <a href={`${REPO_FILES_URL}/${path}`} target="_blank" rel="noreferrer">
    <code>{path}</code>
    <ExternalLink size={11} />
  </a>
);

interface LandingPageProps {
  onOpenEditor: (presetKey?: string) => void;
}

interface MiniNode {
  id: string;
  label: string;
  kind: 'process' | 'decision';
  x: number;
  y: number; // SVG coordinates (0..210)
  width: number;
  height: number;
  pinned: boolean;
}

const INITIAL_NODES: MiniNode[] = [
  { id: 'plan', label: 'Plan Step', kind: 'process', x: 24, y: 92, width: 112, height: 50, pinned: false },
  { id: 'tool', label: 'Run Tool', kind: 'process', x: 178, y: 92, width: 106, height: 50, pinned: false },
  { id: 'done', label: 'Goal Met?', kind: 'decision', x: 326, y: 80, width: 108, height: 74, pinned: false },
];

const INITIAL_RETRY_BEND = { x: 228, y: 44 };

// Convert showcase SVG y (0..210) to friendly Quadrant I Cartesian Y-up
const toCartesianY = (svgY: number) => Math.round(210 - svgY);

export const LandingPage: React.FC<LandingPageProps> = ({ onOpenEditor }) => {
  const svgRef = useRef<SVGSVGElement | null>(null);
  const [agentSetupOpen, setAgentSetupOpen] = useState(false);
  const [nodes, setNodes] = useState<MiniNode[]>(INITIAL_NODES);
  const [retryBend, setRetryBend] = useState<{ x: number; y: number; custom: boolean }>({
    ...INITIAL_RETRY_BEND,
    custom: false,
  });
  const [activeId, setActiveId] = useState<string | null>(null);
  const [dragState, setDragState] = useState<
    | { kind: 'node'; id: string; offsetX: number; offsetY: number }
    | { kind: 'bend' }
    | null
  >(null);

  const clientToSvg = (clientX: number, clientY: number) => {
    const svg = svgRef.current;
    if (!svg) return { x: 0, y: 0 };
    const rect = svg.getBoundingClientRect();
    return {
      x: ((clientX - rect.left) / rect.width) * 460,
      y: ((clientY - rect.top) / rect.height) * 210,
    };
  };

  const handlePointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    if (!dragState) return;
    const pt = clientToSvg(e.clientX, e.clientY);

    if (dragState.kind === 'node') {
      setNodes((prev) =>
        prev.map((n) => {
          if (n.id !== dragState.id) return n;
          const nx = Math.max(8, Math.min(452 - n.width, Math.round(pt.x - dragState.offsetX)));
          const ny = Math.max(12, Math.min(198 - n.height, Math.round(pt.y - dragState.offsetY)));
          return { ...n, x: nx, y: ny, pinned: true };
        }),
      );
      return;
    }

    if (dragState.kind === 'bend') {
      setRetryBend({
        x: Math.max(24, Math.min(436, Math.round(pt.x))),
        y: Math.max(14, Math.min(196, Math.round(pt.y))),
        custom: true,
      });
    }
  };

  const handlePointerUp = () => {
    setDragState(null);
  };

  const handleResetDemo = () => {
    setNodes(INITIAL_NODES);
    setRetryBend({ ...INITIAL_RETRY_BEND, custom: false });
    setActiveId(null);
  };

  const plan = nodes[0];
  const tool = nodes[1];
  const done = nodes[2];

  const e1Path = `M ${plan.x + plan.width} ${Math.round(plan.y + plan.height / 2)} L ${tool.x} ${Math.round(tool.y + tool.height / 2)}`;
  const e2Path = `M ${tool.x + tool.width} ${Math.round(tool.y + tool.height / 2)} L ${done.x} ${Math.round(done.y + done.height / 2)}`;

  const retryStart = { x: Math.round(done.x + done.width / 2), y: done.y };
  const retryEnd = { x: Math.round(plan.x + plan.width / 2), y: plan.y };
  const retryCtrl = {
    x: Math.round(2 * retryBend.x - 0.5 * (retryStart.x + retryEnd.x)),
    y: Math.round(2 * retryBend.y - 0.5 * (retryStart.y + retryEnd.y)),
  };
  const e3Path = `M ${retryStart.x} ${retryStart.y} Q ${retryCtrl.x} ${retryCtrl.y} ${retryEnd.x} ${retryEnd.y}`;
  const retryLabelPos = {
    x: retryBend.x,
    y: Math.max(18, retryBend.y - 16),
  };

  const hasEdits = nodes.some((n) => n.pinned) || retryBend.custom;

  const liveDoc = {
    version: '0.1',
    title: 'Agent Loop',
    nodes: nodes.map((n) => ({
      id: n.id,
      label: n.label,
      kind: n.kind,
      ...(n.pinned
        ? { pinned: true, position: { x: n.x, y: toCartesianY(n.y) } }
        : {}),
    })),
    edges: [
      { id: 'e1', source: 'plan', target: 'tool' },
      { id: 'e2', source: 'tool', target: 'done' },
      {
        id: 'e3',
        source: 'done',
        target: 'plan',
        label: 'Retry',
        sourceSide: 'north',
        kind: 'dashed',
        ...(retryBend.custom
          ? { waypoints: [{ x: retryBend.x, y: toCartesianY(retryBend.y) }] }
          : {}),
      },
    ],
  };

  const jsonLines = JSON.stringify(liveDoc, null, 2).split('\n');

  return (
    <div className="landing-shell">
      <header className="landing-nav">
        <div className="landing-nav-inner">
          <div className="brand">
            <img src={iconUrl} alt="" className="brand-icon" />
            <span className="brand-name">Glyph</span>
            <span className="brand-badge">v0.1</span>
          </div>

          <div className="landing-nav-actions">
            <a
              href="https://github.com/YasafVol/glyph"
              target="_blank"
              rel="noreferrer"
              className="top-btn"
              style={{ textDecoration: 'none' }}
              aria-label="Star on GitHub"
            >
              <GitHubIcon size={14} />
              <span className="landing-nav-github-label">Star on GitHub</span>
            </a>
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
              className="top-btn is-primary"
              onClick={() => onOpenEditor()}
            >
              Open Editor
              <ArrowRight size={14} />
            </button>
          </div>
        </div>
      </header>

      <main className="landing-main">
        {/* Hero */}
        <section className="hero">
          <div className="hero-badge">
            <Sparkles size={13} />
            Structured JSON-First Diagram Editor
          </div>
          <h1 className="hero-title">
            Draw visually. Diff cleanly.
            <br />
            <span>Edit by human or AI.</span>
          </h1>
          <p className="hero-sub">
            <strong>
              The spatial freedom of Excalidraw. The structured power of Mermaid.
            </strong>{' '}
            Don’t let blind layout forces decide what matters—express
            importance, hierarchy, and boundaries in human terms, and keep that
            structure intact across every human edit, AI iteration, and Git
            diff.
          </p>
          <div className="hero-actions">
            <button
              type="button"
              className="hero-btn-primary"
              onClick={() => onOpenEditor()}
            >
              Launch Editor
              <ArrowRight size={16} />
            </button>
            <button
              type="button"
              className="hero-btn-secondary"
              onClick={() => {
                document
                  .getElementById('examples')
                  ?.scrollIntoView({ behavior: 'smooth' });
              }}
            >
              Browse Examples
            </button>
          </div>
        </section>

        {/* Core Value Strip */}
        <section className="value-strip" aria-label="Why Glyph">
          <article className="value-card">
            <div className="value-card-head">
              <Pencil size={15} />
              <strong>Excalidraw’s Freedom</strong>
            </div>
            <p>
              Drag, pin, bend, and sketch directly on an infinite canvas—without
              fighting a rigid text DSL.
            </p>
          </article>
          <article className="value-card">
            <div className="value-card-head">
              <Braces size={15} />
              <strong>Mermaid’s Power</strong>
            </div>
            <p>
              Versioned, diffable, schema-validated graph source that AI agents
              and Git can read and patch cleanly.
            </p>
          </article>
          <article className="value-card">
            <div className="value-card-head">
              <Layers size={15} />
              <strong>Human Hierarchy, Maintained</strong>
            </div>
            <p>
              Go beyond crossing-minimization forces: declare what’s central,
              what comes first, and where boundaries sit—and preserve that
              meaning as the diagram evolves.
            </p>
          </article>
        </section>

        {/* Interactive Split Showcase: Live Visual <-> Canonical JSON */}
        <section
          className="showcase"
          aria-label="Interactive Canonical JSON to Visual Preview"
        >
          <div className="showcase-card">
            <div className="showcase-card-bar">
              <div className="showcase-bar-left">
                <Braces size={13} />
                <span>canonical-graph.glyph.json</span>
              </div>
              <span className="showcase-live-pill">Live sync</span>
            </div>
            <pre className="showcase-code">
              <code>
                {jsonLines.map((line, i) => {
                  const isHighlighted =
                    line.includes('"pinned": true') ||
                    line.includes('"position"') ||
                    line.includes('"waypoints"') ||
                    (activeId !== null && line.includes(`"${activeId}"`));
                  return (
                    <span
                      key={i}
                      className={`code-line ${
                        isHighlighted ? 'is-highlighted' : ''
                      }`}
                    >
                      {line}
                      {'\n'}
                    </span>
                  );
                })}
              </code>
            </pre>
          </div>

          <div className="showcase-card">
            <div className="showcase-card-bar">
              <div className="showcase-bar-left">
                <Layers size={13} />
                <span>Interactive SVG Canvas — drag nodes or bend dot</span>
              </div>
              {hasEdits && (
                <button
                  type="button"
                  className="mini-btn"
                  onClick={handleResetDemo}
                  title="Reset demo layout"
                >
                  <RotateCcw size={11} />
                  Reset
                </button>
              )}
            </div>
            <div className="showcase-visual">
              <svg
                ref={svgRef}
                viewBox="0 0 460 210"
                width="100%"
                height="auto"
                className="showcase-svg"
                role="img"
                aria-label="Interactive diagram preview"
                onPointerMove={handlePointerMove}
                onPointerUp={handlePointerUp}
                onPointerCancel={handlePointerUp}
                onPointerLeave={handlePointerUp}
              >
                <defs>
                  <marker
                    id="lp-arrow"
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
                    id="lp-arrow-active"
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

                <path
                  d={e3Path}
                  fill="none"
                  stroke={activeId === 'e3' ? '#2563eb' : '#64748b'}
                  strokeWidth={activeId === 'e3' ? 2.2 : 1.7}
                  strokeDasharray="6 4"
                  markerEnd={
                    activeId === 'e3'
                      ? 'url(#lp-arrow-active)'
                      : 'url(#lp-arrow)'
                  }
                />
                <rect
                  x={retryLabelPos.x - 23}
                  y={retryLabelPos.y - 10}
                  width="46"
                  height="20"
                  rx="4"
                  fill="#ffffff"
                  stroke={activeId === 'e3' ? '#2563eb' : '#cbd5e1'}
                />
                <text
                  x={retryLabelPos.x}
                  y={retryLabelPos.y + 4}
                  textAnchor="middle"
                  fontSize="11"
                  fontWeight="500"
                  fill="#334155"
                  style={{ pointerEvents: 'none', userSelect: 'none' }}
                >
                  Retry
                </text>

                <circle
                  cx={retryBend.x}
                  cy={retryBend.y}
                  r={6}
                  fill={retryBend.custom ? '#f59e0b' : '#ffffff'}
                  stroke={retryBend.custom ? '#ffffff' : '#2563eb'}
                  strokeWidth={2}
                  style={{ cursor: 'move' }}
                  onPointerDown={(e) => {
                    e.stopPropagation();
                    (e.currentTarget as Element).setPointerCapture(e.pointerId);
                    setActiveId('e3');
                    setDragState({ kind: 'bend' });
                  }}
                >
                  <title>Drag to bend Retry edge</title>
                </circle>

                <path
                  d={e1Path}
                  fill="none"
                  stroke="#64748b"
                  strokeWidth="1.7"
                  markerEnd="url(#lp-arrow)"
                />
                <path
                  d={e2Path}
                  fill="none"
                  stroke="#64748b"
                  strokeWidth="1.7"
                  markerEnd="url(#lp-arrow)"
                />

                {nodes.map((n) => {
                  const isActive = activeId === n.id;
                  return (
                    <g
                      key={n.id}
                      transform={`translate(${n.x}, ${n.y})`}
                      style={{
                        cursor:
                          dragState?.kind === 'node' && dragState.id === n.id
                            ? 'grabbing'
                            : 'grab',
                      }}
                      onPointerDown={(e) => {
                        e.stopPropagation();
                        (e.currentTarget as Element).setPointerCapture(
                          e.pointerId,
                        );
                        const pt = clientToSvg(e.clientX, e.clientY);
                        setActiveId(n.id);
                        setDragState({
                          kind: 'node',
                          id: n.id,
                          offsetX: pt.x - n.x,
                          offsetY: pt.y - n.y,
                        });
                      }}
                    >
                      {n.kind === 'decision' ? (
                        <polygon
                          points={`${n.width / 2},0 ${n.width},${n.height / 2} ${n.width / 2},${n.height} 0,${n.height / 2}`}
                          fill="#eff6ff"
                          stroke={isActive ? '#2563eb' : '#3b82f6'}
                          strokeWidth={isActive ? 2.4 : 1.7}
                        />
                      ) : (
                        <rect
                          x={0}
                          y={0}
                          width={n.width}
                          height={n.height}
                          rx={8}
                          fill="#ffffff"
                          stroke={isActive ? '#2563eb' : '#64748b'}
                          strokeWidth={isActive ? 2.4 : 1.7}
                        />
                      )}
                      <text
                        x={n.width / 2}
                        y={n.height / 2 + 4}
                        textAnchor="middle"
                        fontSize="12"
                        fontWeight="600"
                        fill={n.kind === 'decision' ? '#1e3a8a' : '#0f172a'}
                        style={{ pointerEvents: 'none', userSelect: 'none' }}
                      >
                        {n.label}
                      </text>
                      {n.pinned && (
                        <circle
                          cx={n.width - 4}
                          cy={4}
                          r={5}
                          fill="#f59e0b"
                          stroke="#ffffff"
                          strokeWidth={1.5}
                        />
                      )}
                    </g>
                  );
                })}
              </svg>
              <div className="showcase-hint">
                Drag any node to pin its <code>position</code> or drag the bend
                dot on <code>Retry</code> to add a <code>waypoint</code>.
              </div>
            </div>
          </div>
        </section>

        {/* Visual Examples Gallery (promoted right under the demo!) */}
        <section id="examples" className="examples-section">
          <div className="section-head">
            <span className="section-eyebrow">Examples</span>
            <h2 className="section-heading">Start from a real diagram</h2>
            <p className="section-sub">
              Click any graph to open it live in the editor—inspect its JSON,
              flip orientation, drag nodes, or switch to sketchy mode.
            </p>
          </div>

          <PinningComparison onOpenEditor={onOpenEditor} />

          <div className="examples-grid">
            {GALLERY_PRESETS.map((preset) => (
              <button
                key={preset.key}
                type="button"
                className="example-card"
                onClick={() => onOpenEditor(preset.key)}
              >
                <div className="example-thumb">
                  <ExampleThumbnail presetKey={preset.key} />
                </div>
                <div className="example-body">
                  <div className="example-meta">
                    <span className="example-type-pill">
                      {preset.document.type ?? 'flowchart'}
                    </span>
                    <span className="example-counts">
                      {preset.document.nodes.length} nodes ·{' '}
                      {preset.document.edges.length} edges
                    </span>
                  </div>
                  <div className="example-card-top">
                    <strong>{preset.name}</strong>
                    <ArrowRight size={14} className="example-arrow" />
                  </div>
                  <p>{preset.description}</p>
                </div>
              </button>
            ))}

            <button
              type="button"
              className="example-card is-blank"
              onClick={() => onOpenEditor('__new__')}
            >
              <div className="example-blank-icon">
                <Plus size={22} />
              </div>
              <div className="example-body" style={{ textAlign: 'center' }}>
                <strong>Blank Canvas</strong>
                <p>Start fresh from a minimal 3-node flowchart</p>
              </div>
            </button>
          </div>
        </section>

        {/* Get started with the agent skill / MCP server */}
        <section id="agents" className="agents-section">
          <div className="section-head">
            <span className="section-eyebrow">AI Agents</span>
            <h2 className="section-heading">Give your agent the Glyph skill</h2>
            <p className="section-sub">
              No global CLI to install. Load the spatial semantics skill or
              connect the stdio MCP server so agents can validate, render PNGs,
              inspect overlaps, and iterate directly on <code>.glyph.json</code>.
            </p>
          </div>

          <div className="agents-grid">
            <article className="agents-card">
              <div className="agents-card-top">
                <div className="benefit-icon">
                  <Bot size={17} />
                </div>
                <h3>Agent Skill</h3>
                <span className="pillar-tag">SKILL.md + GLYPH.md</span>
              </div>
              <ol className="agents-steps">
                <li>
                  Clone &amp; install dependencies
                  <CopySnippet code={CLONE_COMMAND} label="clone command" />
                </li>
                <li>
                  Load <code>skills/glyph/SKILL.md</code> into your agent (Claude
                  Code, Cursor, T3 Code, Codex, or Antigravity)
                </li>
                <li>
                  Agent follows <code>GLYPH.md</code> (
                  <code>validate → render → inspect → patch</code>)
                </li>
              </ol>
              <div className="agents-card-footer">
                <RepoFileLink path="skills/glyph/SKILL.md" />
                <RepoFileLink path="GLYPH.md" />
              </div>
            </article>

            <article className="agents-card">
              <div className="agents-card-top">
                <div className="benefit-icon">
                  <Braces size={17} />
                </div>
                <h3>MCP Server</h3>
                <span className="pillar-tag">stdio</span>
              </div>
              <CopySnippet code={MCP_SNIPPET} label="MCP config" />
              <p>
                Replace <code>/path/to/glyph</code> with your checkout.
              </p>
              <ul className="agents-tools" aria-label="MCP tools">
                {MCP_TOOL_PILLS.map(({ name, note }) => (
                  <li key={name}>
                    <code>{name}</code>
                    {note && <span>{note}</span>}
                  </li>
                ))}
              </ul>
              <div className="agents-card-footer">
                <button
                  type="button"
                  className="top-btn"
                  onClick={() => setAgentSetupOpen(true)}
                  aria-haspopup="dialog"
                >
                  Full MCP &amp; JS Library Setup
                  <ArrowRight size={13} />
                </button>
              </div>
            </article>
          </div>
        </section>

        {/* Core Pillars (crisp 2x2) */}
        <section className="benefits">
          <div className="section-head">
            <span className="section-eyebrow">Architecture</span>
            <h2 className="section-heading">Built for humans, AI, and Git</h2>
          </div>

          <div className="pillars-grid">
            <article className="pillar-card">
              <div className="pillar-top">
                <div className="benefit-icon">
                  <GitBranch size={17} />
                </div>
                <span className="pillar-tag">Canonical JSON AST</span>
              </div>
              <h3>Clean diffs, stable IDs</h3>
              <p>
                Auto-layout coordinates stay ephemeral—only user-pinned
                positions, explicit sizes, and manual waypoints are persisted in
                your <code>.glyph.json</code> file.
              </p>
            </article>

            <article className="pillar-card">
              <div className="pillar-top">
                <div className="benefit-icon">
                  <Pencil size={17} />
                </div>
                <span className="pillar-tag">Canvas + RoughJS</span>
              </div>
              <h3>Direct drawing without chaos</h3>
              <p>
                Place and resize nodes, drag from cardinal dots to wire edges,
                double-click labels inline, and toggle Clean vs. hand-drawn
                Sketchy mode (including in SVG export).
              </p>
            </article>

            <article className="pillar-card">
              <div className="pillar-top">
                <div className="benefit-icon">
                  <Waypoints size={17} />
                </div>
                <span className="pillar-tag">Deterministic ELK</span>
              </div>
              <h3>Smart paths &amp; manual bends</h3>
              <p>
                Rounded orthogonal or curved Bezier routing, obstacle avoidance,
                shared-side anchor fanning, 4-way side pickers, and one-click
                orientation flips that respect pinned nodes.
              </p>
            </article>

            <article className="pillar-card">
              <div className="pillar-top">
                <div className="benefit-icon">
                  <ShieldCheck size={17} />
                </div>
                <span className="pillar-tag">100% Client-Side</span>
              </div>
              <h3>Crash-proof &amp; zero lock-in</h3>
              <p>
                Live schema and semantic diagnostics surface exact JSON paths
                while preserving your last valid canvas. No accounts, no
                servers—just lossless JSON and standalone SVG.
              </p>
            </article>
          </div>
        </section>
      </main>

      <footer className="landing-footer">
        <span>Glyph v0.1 · MIT License · © 2026 Yasaf Volinsky</span>
        <a
          href="https://github.com/YasafVol/glyph"
          target="_blank"
          rel="noreferrer"
          style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}
        >
          <GitHubIcon size={14} />
          Star on GitHub (YasafVol/glyph)
        </a>
      </footer>

      {agentSetupOpen && (
        <AgentSetupModal onClose={() => setAgentSetupOpen(false)} />
      )}
    </div>
  );
};
