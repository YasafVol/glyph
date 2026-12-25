import React, { useRef, useState } from 'react';
import {
  ArrowRight,
  Box,
  FileCode2,
  Folder,
  Pencil,
  Pin,
  Plus,
  Settings,
  X,
} from 'lucide-react';
import type { EditorSettings, GlyphDocument, Selection } from '../model/types';

interface OutlinePanelProps {
  doc: GlyphDocument;
  selection: Selection;
  settings: EditorSettings;
  onUpdateSettings: (patch: Partial<EditorSettings>) => void;
  onSelect: (selection: Selection) => void;
  onRenameDocument: (title: string) => void;
  onRenameGroup: (groupId: string, label: string) => void;
  onAddNode: () => void;
  onAddEdge: () => void;
  onAddGroup: () => void;
}

export const OutlinePanel: React.FC<OutlinePanelProps> = ({
  doc,
  selection,
  settings,
  onUpdateSettings,
  onSelect,
  onRenameDocument,
  onRenameGroup,
  onAddNode,
  onAddEdge,
  onAddGroup,
}) => {
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [editingGroupId, setEditingGroupId] = useState<string | null>(null);
  const [editingGroupLabel, setEditingGroupLabel] = useState('');
  const cancelEditRef = useRef(false);
  const groups = doc.groups ?? [];
  const currentDir = doc.layout?.direction ?? 'TB';

  const startEditingGroup = (groupId: string, currentLabel: string) => {
    cancelEditRef.current = false;
    setEditingGroupId(groupId);
    setEditingGroupLabel(currentLabel);
  };

  const commitEditingGroup = (groupId: string, originalLabel: string) => {
    if (cancelEditRef.current) {
      cancelEditRef.current = false;
      setEditingGroupId(null);
      return;
    }
    const trimmed = editingGroupLabel.trim();
    setEditingGroupId(null);
    if (trimmed && trimmed !== originalLabel) {
      onRenameGroup(groupId, trimmed);
    }
  };

  return (
    <aside className="pane pane-left">
      <div className="pane-section">
        <div
          className={`outline-doc-btn ${
            selection.kind === 'document' || selection.kind === 'none'
              ? 'is-selected'
              : ''
          }`}
          onClick={() => onSelect({ kind: 'document' })}
        >
          <FileCode2 size={15} />
          <div className="outline-doc-meta">
            {/* Uncontrolled so the title commits once, as a single undo step. */}
            <input
              key={doc.title}
              type="text"
              className="outline-doc-title"
              aria-label="Diagram title"
              title="Rename diagram"
              defaultValue={doc.title}
              onFocus={() => onSelect({ kind: 'document' })}
              onBlur={(e) => {
                const title = e.target.value.trim();
                if (title && title !== doc.title) onRenameDocument(title);
                else e.target.value = doc.title;
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter') e.currentTarget.blur();
                // The global Escape handler blurs; restore before it does.
                if (e.key === 'Escape') e.currentTarget.value = doc.title;
              }}
            />
            <span className="outline-doc-sub">
              {doc.type ?? 'flowchart'} · {currentDir}
            </span>
          </div>
        </div>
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
              const isEditing = editingGroupId === group.id;
              return (
                <li key={group.id}>
                  <div
                    className={`outline-item ${selected ? 'is-selected' : ''}`}
                    onClick={() => onSelect({ kind: 'group', id: group.id })}
                    onDoubleClick={() => startEditingGroup(group.id, group.label)}
                  >
                    <Folder size={13} className="item-icon" />
                    {isEditing ? (
                      <input
                        type="text"
                        className="outline-group-input"
                        aria-label="Group label"
                        autoFocus
                        value={editingGroupLabel}
                        onFocus={(e) => e.currentTarget.select()}
                        onChange={(e) => setEditingGroupLabel(e.target.value)}
                        onBlur={() =>
                          commitEditingGroup(group.id, group.label)
                        }
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            e.currentTarget.blur();
                          } else if (e.key === 'Escape') {
                            e.preventDefault();
                            cancelEditRef.current = true;
                            setEditingGroupId(null);
                          }
                        }}
                      />
                    ) : (
                      <>
                        <span
                          className="item-label"
                          title="Double-click to rename"
                        >
                          {group.label}
                        </span>
                        <button
                          type="button"
                          className="item-edit-btn"
                          title="Rename group"
                          aria-label={`Rename group ${group.label}`}
                          onClick={(e) => {
                            e.stopPropagation();
                            onSelect({ kind: 'group', id: group.id });
                            startEditingGroup(group.id, group.label);
                          }}
                        >
                          <Pencil size={11} />
                        </button>
                      </>
                    )}
                    <span className="item-id">{group.id}</span>
                  </div>
                </li>
              );
            })}
            {groups.length === 0 && (
              <li className="outline-empty">No groups</li>
            )}
          </ul>
        </div>
      </div>

      {/* Bottom Settings cogwheel bar */}
      <div className="pane-footer">
        {settingsOpen && (
          <div className="settings-popover" role="region" aria-label="Editor Settings">
            <div className="settings-header">
              <span>Canvas Settings</span>
              <button
                type="button"
                className="icon-btn"
                onClick={() => setSettingsOpen(false)}
                aria-label="Close settings"
              >
                <X size={13} />
              </button>
            </div>

            <div className="settings-list">
              <div className="settings-row">
                <span>Visual style</span>
                <button
                  type="button"
                  className="mini-btn settings-orient-btn"
                  onClick={() =>
                    onUpdateSettings({
                      renderStyle:
                        settings.renderStyle === 'sketch' ? 'clean' : 'sketch',
                    })
                  }
                >
                  {settings.renderStyle === 'sketch' ? 'Sketch' : 'Clean'}
                </button>
              </div>

              <div className="settings-row">
                <span>Edge path</span>
                <button
                  type="button"
                  className="mini-btn settings-orient-btn"
                  onClick={() =>
                    onUpdateSettings({
                      edgeRouting:
                        settings.edgeRouting === 'curved'
                          ? 'orthogonal'
                          : 'curved',
                    })
                  }
                >
                  {settings.edgeRouting === 'curved' ? 'Curved' : 'Rounded'}
                </button>
              </div>

              <label className="settings-toggle">
                <span>XY Rulers &amp; Coordinates</span>
                <input
                  type="checkbox"
                  checked={settings.showRulers}
                  onChange={(e) =>
                    onUpdateSettings({ showRulers: e.target.checked })
                  }
                />
              </label>

              <label className="settings-toggle">
                <span>Minimap</span>
                <input
                  type="checkbox"
                  checked={settings.showMinimap}
                  onChange={(e) =>
                    onUpdateSettings({ showMinimap: e.target.checked })
                  }
                />
              </label>

              <label className="settings-toggle">
                <span>Fan Shared Edge Anchors</span>
                <input
                  type="checkbox"
                  checked={settings.fanSharedAnchors}
                  onChange={(e) =>
                    onUpdateSettings({ fanSharedAnchors: e.target.checked })
                  }
                />
              </label>

              <label className="settings-toggle">
                <span>Drag Edge Endpoints</span>
                <input
                  type="checkbox"
                  checked={settings.edgeEndpointDrag}
                  onChange={(e) =>
                    onUpdateSettings({ edgeEndpointDrag: e.target.checked })
                  }
                />
              </label>
            </div>
          </div>
        )}

        <button
          type="button"
          className={`settings-trigger ${settingsOpen ? 'is-active' : ''}`}
          onClick={() => setSettingsOpen((o) => !o)}
          aria-expanded={settingsOpen}
        >
          <Settings size={14} />
          <span>Settings</span>
        </button>
      </div>
    </aside>
  );
};
