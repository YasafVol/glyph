import React, { useEffect, useRef, useState } from 'react';
import { Check, Copy, ExternalLink, X } from 'lucide-react';

const MCP_CONFIG = `{
  "mcpServers": {
    "glyph": {
      "command": "npm",
      "args": ["run", "--silent", "mcp"],
      "cwd": "/path/to/glyph"
    }
  }
}`;

const LIBRARY_IMPORT = "import { analyzeDocument } from './src/lib'";

const REPO_URL = 'https://github.com/YasafVol/glyph/blob/main';

const MCP_TOOLS = [
  ['glyph_validate', 'schema and reference diagnostics'],
  ['glyph_render', 'SVG and inline PNG images'],
  ['glyph_inspect', 'node coordinates, metrics, layout issues'],
  ['glyph_guide', 'the spatial authoring guide'],
] as const;

const Snippet: React.FC<{ code: string; label: string }> = ({ code, label }) => {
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

export const AgentSetupModal: React.FC<{ onClose: () => void }> = ({
  onClose,
}) => {
  const dialogRef = useRef<HTMLDialogElement | null>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (dialog && !dialog.open) dialog.showModal();

    // Keep editor shortcuts (Delete, nudge, undo…) from acting behind the dialog.
    // Native behaviour such as Escape, Tab and button activation is unaffected.
    const blockShortcuts = (e: KeyboardEvent) => e.stopPropagation();
    window.addEventListener('keydown', blockShortcuts, true);
    return () => {
      window.removeEventListener('keydown', blockShortcuts, true);
      // Closing (rather than just unmounting) restores focus to the opener.
      dialog?.close();
    };
  }, []);

  const close = () => dialogRef.current?.close();

  return (
    <dialog
      ref={dialogRef}
      className="agent-dialog"
      aria-labelledby="agent-dialog-title"
      onClose={() => {
        // Ignore the close event queued by an effect cleanup/re-run.
        if (!dialogRef.current?.open) onClose();
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) close();
      }}
    >
      <div className="agent-dialog-body">
        <div className="agent-dialog-header">
          <h2 id="agent-dialog-title" className="modal-title">
            Connect AI agents to Glyph
          </h2>
          <button
            type="button"
            className="icon-btn"
            onClick={close}
            aria-label="Close"
            title="Close"
          >
            <X size={15} />
          </button>
        </div>

        <section className="agent-section">
          <h3>MCP Server (stdio)</h3>
          <p>
            Add to Claude Code, Cursor, T3 Code or any MCP client, replacing{' '}
            <code>/path/to/glyph</code> with your checkout. If your client
            doesn’t support <code>cwd</code>, drop it and add{' '}
            <code>"--prefix", "/path/to/glyph"</code> to the start of{' '}
            <code>args</code>.
          </p>
          <Snippet code={MCP_CONFIG} label="MCP config" />
          <ul>
            {MCP_TOOLS.map(([name, description]) => (
              <li key={name}>
                <code>{name}</code> — {description}
              </li>
            ))}
          </ul>
        </section>

        <section className="agent-section">
          <h3>Agent Skill &amp; Spatial Guide</h3>
          <ul>
            {['GLYPH.md', 'skills/glyph/SKILL.md'].map((path) => (
              <li key={path}>
                <a
                  href={`${REPO_URL}/${path}`}
                  target="_blank"
                  rel="noreferrer"
                >
                  {path}
                  <ExternalLink size={11} />
                </a>
              </li>
            ))}
          </ul>
          <p>Or use the JS/TS library from the repo:</p>
          <Snippet code={LIBRARY_IMPORT} label="library import" />
        </section>
      </div>
    </dialog>
  );
};
