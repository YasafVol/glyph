import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  Code2,
  Copy,
  Wand2,
} from 'lucide-react';
import type { Diagnostic } from '../model/types';

export type RightTab = 'json' | 'diagnostics';

interface InspectorPanelProps {
  activeTab: RightTab;
  onTabChange: (tab: RightTab) => void;
  rawJson: string;
  diagnostics: Diagnostic[];
  onRawJsonChange: (text: string) => void;
  onFormatJson: () => void;
  onRevertJson: () => void;
}

export const InspectorPanel: React.FC<InspectorPanelProps> = ({
  activeTab,
  onTabChange,
  rawJson,
  diagnostics,
  onRawJsonChange,
  onFormatJson,
  onRevertJson,
}) => {
  const [copied, setCopied] = useState(false);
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

  const handleCopyJson = async () => {
    try {
      await navigator.clipboard.writeText(rawJson);
      setCopied(true);
      setTimeout(() => setCopied(false), 1400);
    } catch {
      // Clipboard unavailable in some environments
    }
  };

  return (
    <aside className="pane pane-right" aria-label="Code and diagnostics">
      <div className="tabs-bar">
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
