import React from 'react';
import {
  ArrowRight,
  Braces,
  Download,
  GitBranch,
  Layers,
  Pencil,
  ShieldCheck,
  Sparkles,
  Star,
  Waypoints,
} from 'lucide-react';
import iconUrl from '../../assets/icon.svg';
import { EXAMPLE_PRESETS } from '../model/examples';

interface LandingPageProps {
  onOpenEditor: (presetKey?: string) => void;
}

const SAMPLE_JSON = `{
  "version": "0.1",
  "title": "Agent Loop",
  "nodes": [
    { "id": "plan", "label": "Plan Step", "kind": "process" },
    { "id": "tool", "label": "Run Tool",  "kind": "process" },
    { "id": "done", "label": "Goal Met?", "kind": "decision" }
  ],
  "edges": [
    { "id": "e1", "source": "plan", "target": "tool" },
    { "id": "e2", "source": "tool", "target": "done" },
    { "id": "e3", "source": "done", "target": "plan",
      "label": "Retry", "sourceSide": "north", "kind": "dashed" }
  ]
}`;

export const LandingPage: React.FC<LandingPageProps> = ({ onOpenEditor }) => {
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
              <Star size={14} />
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
              onClick={() => onOpenEditor('agent-workflow')}
            >
              Try AI Agent Example
            </button>
          </div>
        </section>

        {/* Split Showcase: Canonical JSON <-> Live Visual */}
        <section className="showcase" aria-label="Canonical JSON to Visual Preview">
          <div className="showcase-card">
            <div className="showcase-card-bar">
              <Braces size={13} />
              <span>canonical-graph.glyph.json</span>
            </div>
            <pre className="showcase-code">
              <code>{SAMPLE_JSON}</code>
            </pre>
          </div>

          <div className="showcase-card">
            <div className="showcase-card-bar">
              <Layers size={13} />
              <span>Deterministic SVG Canvas (Clean or Sketchy)</span>
            </div>
            <div className="showcase-visual">
              <svg
                viewBox="0 0 460 210"
                width="100%"
                height="auto"
                role="img"
                aria-label="Rendered diagram preview"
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
                </defs>
                {/* Retry dashed loop */}
                <path
                  d="M 380 74 L 380 34 Q 380 24 370 24 L 84 24 Q 74 24 74 34 L 74 86"
                  fill="none"
                  stroke="#64748b"
                  strokeWidth="1.7"
                  strokeDasharray="6 4"
                  markerEnd="url(#lp-arrow)"
                />
                <rect
                  x="202"
                  y="14"
                  width="46"
                  height="20"
                  rx="4"
                  fill="#ffffff"
                  stroke="#cbd5e1"
                />
                <text
                  x="225"
                  y="28"
                  textAnchor="middle"
                  fontSize="11"
                  fontWeight="500"
                  fill="#334155"
                >
                  Retry
                </text>

                {/* Forward edges */}
                <path
                  d="M 134 114 L 180 114"
                  fill="none"
                  stroke="#64748b"
                  strokeWidth="1.7"
                  markerEnd="url(#lp-arrow)"
                />
                <path
                  d="M 288 114 L 328 114"
                  fill="none"
                  stroke="#64748b"
                  strokeWidth="1.7"
                  markerEnd="url(#lp-arrow)"
                />

                {/* Nodes */}
                <rect
                  x="20"
                  y="88"
                  width="114"
                  height="52"
                  rx="8"
                  fill="#ffffff"
                  stroke="#64748b"
                  strokeWidth="1.7"
                />
                <text
                  x="77"
                  y="118"
                  textAnchor="middle"
                  fontSize="12.5"
                  fontWeight="600"
                  fill="#0f172a"
                >
                  Plan Step
                </text>

                <rect
                  x="182"
                  y="88"
                  width="106"
                  height="52"
                  rx="8"
                  fill="#ffffff"
                  stroke="#64748b"
                  strokeWidth="1.7"
                />
                <text
                  x="235"
                  y="118"
                  textAnchor="middle"
                  fontSize="12.5"
                  fontWeight="600"
                  fill="#0f172a"
                >
                  Run Tool
                </text>

                <polygon
                  points="380,76 432,114 380,152 328,114"
                  fill="#eff6ff"
                  stroke="#3b82f6"
                  strokeWidth="1.7"
                />
                <text
                  x="380"
                  y="118"
                  textAnchor="middle"
                  fontSize="12"
                  fontWeight="600"
                  fill="#1e3a8a"
                >
                  Goal Met?
                </text>
              </svg>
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
        <section className="examples-section">
          <h2 className="section-heading">Jump right in with an example</h2>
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
        <span>
          Glyph v0.1 · MIT License · © 2026 Yasaf Volinsky
        </span>
        <a
          href="https://github.com/YasafVol/glyph"
          target="_blank"
          rel="noreferrer"
        >
          ★ Star on GitHub (YasafVol/glyph)
        </a>
      </footer>
    </div>
  );
};
