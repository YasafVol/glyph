import React from 'react';
import {
  ArrowRight,
  Box,
  FileCode2,
  Folder,
  Pin,
  Plus,
} from 'lucide-react';
import type { GlyphDocument, Selection } from '../model/types';

interface OutlinePanelProps {
  doc: GlyphDocument;
  selection: Selection;
  onSelect: (selection: Selection) => void;
  onAddNode: () => void;
  onAddEdge: () => void;
  onAddGroup: () => void;
}

export const OutlinePanel: React.FC<OutlinePanelProps> = ({
  doc,
  selection,
  onSelect,
  onAddNode,
  onAddEdge,
  onAddGroup,
}) => {
  const groups = doc.groups ?? [];

  return (
    <aside className="pane pane-left">
      <div className="pane-section">
        <button
          type="button"
          className={`outline-doc-btn ${
            selection.kind === 'document' || selection.kind === 'none'
              ? 'is-selected'
              : ''
          }`}
          onClick={() => onSelect({ kind: 'document' })}
        >
          <FileCode2 size={15} />
          <div className="outline-doc-meta">
            <span className="outline-doc-title">{doc.title}</span>
            <span className="outline-doc-sub">
              {doc.type ?? 'flowchart'} · {doc.layout?.direction ?? 'TB'}
            </span>
          </div>
        </button>
      </div>

      <div className="pane-scroll">
        {/* Nodes */}
        <div className="outline-group">
          <div className="outline-group-header">
            <span>Nodes ({doc.nodes.length})</span>
            <button
              type="button"
              className="mini-btn"
              onClick={onAddNode}
              title="Add node"
            >
              <Plus size={13} />
              Add
            </button>
          </div>
          <ul className="outline-list">
            {doc.nodes.map((node) => {
              const selected =
                selection.kind === 'node' && selection.id === node.id;
              return (
                <li key={node.id}>
                  <button
                    type="button"
                    className={`outline-item ${selected ? 'is-selected' : ''}`}
                    onClick={() => onSelect({ kind: 'node', id: node.id })}
                  >
                    <Box size={13} className="item-icon" />
                    <span className="item-label">{node.label}</span>
                    {node.pinned && (
                      <Pin
                        size={11}
                        className="item-pin"
                        aria-label="Pinned"
                      />
                    )}
                    <span className="item-id">{node.id}</span>
                  </button>
                </li>
              );
            })}
            {doc.nodes.length === 0 && (
              <li className="outline-empty">No nodes yet</li>
            )}
          </ul>
        </div>

        {/* Edges */}
        <div className="outline-group">
          <div className="outline-group-header">
            <span>Edges ({doc.edges.length})</span>
            <button
              type="button"
              className="mini-btn"
              onClick={onAddEdge}
              disabled={doc.nodes.length === 0}
              title="Add edge"
            >
              <Plus size={13} />
              Add
            </button>
          </div>
          <ul className="outline-list">
            {doc.edges.map((edge) => {
              const selected =
                selection.kind === 'edge' && selection.id === edge.id;
              return (
                <li key={edge.id}>
                  <button
                    type="button"
                    className={`outline-item ${selected ? 'is-selected' : ''}`}
                    onClick={() => onSelect({ kind: 'edge', id: edge.id })}
                  >
                    <ArrowRight size={13} className="item-icon" />
                    <span className="item-label">
                      {edge.source} → {edge.target}
                      {edge.label ? ` (${edge.label})` : ''}
                    </span>
                    <span className="item-id">{edge.id}</span>
                  </button>
                </li>
              );
            })}
            {doc.edges.length === 0 && (
              <li className="outline-empty">No edges yet</li>
            )}
          </ul>
        </div>

        {/* Groups */}
        <div className="outline-group">
          <div className="outline-group-header">
            <span>Groups ({groups.length})</span>
            <button
              type="button"
              className="mini-btn"
              onClick={onAddGroup}
              title="Add group"
            >
              <Plus size={13} />
              Add
            </button>
          </div>
          <ul className="outline-list">
            {groups.map((group) => {
              const selected =
                selection.kind === 'group' && selection.id === group.id;
              return (
                <li key={group.id}>
                  <button
                    type="button"
                    className={`outline-item ${selected ? 'is-selected' : ''}`}
                    onClick={() => onSelect({ kind: 'group', id: group.id })}
                  >
                    <Folder size={13} className="item-icon" />
                    <span className="item-label">{group.label}</span>
                    <span className="item-id">{group.id}</span>
                  </button>
                </li>
              );
            })}
            {groups.length === 0 && (
              <li className="outline-empty">No groups</li>
            )}
          </ul>
        </div>
      </div>
    </aside>
  );
};
