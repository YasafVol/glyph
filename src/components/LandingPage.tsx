import React, { useRef, useState } from 'react';
import {
  ArrowRight,
  Braces,
  Download,
  GitBranch,
  Layers,
  Pencil,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  Waypoints,
} from 'lucide-react';
import iconUrl from '../../assets/icon.svg';
import { EXAMPLE_PRESETS } from '../model/examples';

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
  // Compute Bezier control point Q so the curve passes directly through retryBend at t=0.5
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
            >
              <GitHubIcon size={14} />
              Star on GitHub
            </a>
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
            Glyph pairs an Excalidraw-style interactive canvas with a canonical,
            versioned JSON graph AST—so your flowcharts, state machines, and
            agent workflows stay structured, deterministic, and Git-reviewable.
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
              Browse 5 Famous Examples
            </button>
          </div>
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

                {/* Retry dashed curved edge */}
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

                {/* Draggable bend handle on Retry edge */}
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

                {/* Forward edges */}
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

                {/* Interactive Nodes */}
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

        {/* Benefits Grid */}
        <section className="benefits">
          <h2 className="section-heading">Why Glyph?</h2>
          <div className="benefits-grid">
            <article className="benefit-card">
              <div className="benefit-icon">
                <GitBranch size={18} />
              </div>
              <h3>Git-Reviewable Source of Truth</h3>
              <p>
                Every diagram is a clean, versioned JSON graph with stable IDs.
                Auto-layout coordinates stay ephemeral—only user-pinned nodes
                and manual bends are persisted.
              </p>
            </article>

            <article className="benefit-card">
              <div className="benefit-icon">
                <Pencil size={18} />
              </div>
              <h3>Excalidraw Feel, Structured Core</h3>
              <p>
                Place nodes, resize boxes, drag from anchor dots to connect
                edges, double-click labels to edit inline, and toggle between
                Clean and hand-drawn Sketchy mode.
              </p>
            </article>

            <article className="benefit-card">
              <div className="benefit-icon">
                <Waypoints size={18} />
              </div>
              <h3>Smart Routing &amp; Manual Control</h3>
              <p>
                Deterministic ELK layout with rounded orthogonal or curved
                Bezier paths, obstacle avoidance, 4-way Exit/Entry side pickers,
                and draggable bend waypoints.
              </p>
            </article>

            <article className="benefit-card">
              <div className="benefit-icon">
                <ShieldCheck size={18} />
              </div>
              <h3>Crash-Proof Live Validation</h3>
              <p>
                Edit raw JSON freely without breaking the app. Syntax and
                semantic errors surface with exact paths while the canvas keeps
                your last valid diagram visible.
              </p>
            </article>

            <article className="benefit-card">
              <div className="benefit-icon">
                <Layers size={18} />
              </div>
              <h3>Orientation Flip Without Chaos</h3>
              <p>
                Switch between Top→Bottom and Left→Right in one click—and choose
                whether to preserve your pinned node placements or start fresh.
              </p>
            </article>

            <article className="benefit-card">
              <div className="benefit-icon">
                <Download size={18} />
              </div>
              <h3>Zero Lock-In, 100% Client-Side</h3>
              <p>
                Runs entirely in your browser with no account required. Import
                and download lossless <code>.glyph.json</code> files or export
                crisp standalone SVGs anytime.
              </p>
            </article>
          </div>
        </section>

        {/* Starter Examples */}
        <section id="examples" className="examples-section">
          <h2 className="section-heading">Explore 5 Canonical Examples</h2>
          <div className="examples-grid">
            {EXAMPLE_PRESETS.map((preset) => (
              <button
                key={preset.key}
                type="button"
                className="example-card"
                onClick={() => onOpenEditor(preset.key)}
              >
                <div className="example-card-top">
                  <strong>{preset.name}</strong>
                  <ArrowRight size={15} />
                </div>
                <span>{preset.description}</span>
              </button>
            ))}
            <button
              type="button"
              className="example-card"
              onClick={() => onOpenEditor('__new__')}
            >
              <div className="example-card-top">
                <strong>Blank Starter</strong>
                <ArrowRight size={15} />
              </div>
              <span>Start from a clean 3-node flowchart</span>
            </button>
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
    </div>
  );
};
