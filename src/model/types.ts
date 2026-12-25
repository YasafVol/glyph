export type DiagramType =
  | 'flowchart'
  | 'state-machine'
  | 'architecture'
  | 'agent-workflow';

export type LayoutAlgorithm = 'layered';
export type LayoutDirection = 'TB' | 'LR' | 'BT' | 'RL';
export type EdgeRoutingStyle = 'orthogonal' | 'curved';
export type RenderStyle = 'clean' | 'sketch';

export type NodeKind = 'process' | 'start' | 'end' | 'decision' | 'io' | 'note';
export type NodeImportance = 'primary' | 'normal' | 'secondary';
export type NodeRank = 'first' | 'last' | number;
export type EdgeKind = 'default' | 'dashed' | 'dotted';
export type EdgeRole = 'flow' | 'feedback' | 'async';
export type EdgeMarker = 'arrow' | 'inhibit';
export type GroupKind = 'boundary' | 'zone' | 'cluster';
export type PortSide = 'north' | 'south' | 'east' | 'west';
export type ThemePreset = 'default' | 'minimal' | 'high-contrast';

export interface Point {
  x: number;
  y: number;
}

export interface GlyphPort {
  id: string;
  label?: string;
  side?: PortSide;
}

export interface GlyphGroup {
  id: string;
  label: string;
  kind?: GroupKind;
  parent?: string;
}

export interface NodeStyle {
  fill?: string;
  stroke?: string;
  textColor?: string;
}

export interface Size {
  width: number;
  height: number;
}

export interface GlyphNode {
  id: string;
  label: string;
  kind?: NodeKind;
  importance?: NodeImportance;
  rank?: NodeRank;
  description?: string;
  group?: string;
  ports?: GlyphPort[];
  pinned?: boolean;
  position?: Point;
  size?: Size;
  style?: NodeStyle;
}

export interface GlyphEdge {
  id: string;
  source: string;
  target: string;
  sourcePort?: string;
  targetPort?: string;
  sourceSide?: PortSide;
  targetSide?: PortSide;
  waypoints?: Point[];
  label?: string;
  kind?: EdgeKind;
  role?: EdgeRole;
  marker?: EdgeMarker;
}

export interface GlyphLayoutConfig {
  algorithm?: LayoutAlgorithm;
  direction?: LayoutDirection;
  nodeSpacing?: number;
  rankSpacing?: number;
  edgeRouting?: EdgeRoutingStyle;
}

export interface GlyphTheme {
  preset?: ThemePreset;
  accent?: string;
}

export interface GlyphDocument {
  version: '0.1';
  id?: string;
  title: string;
  type?: DiagramType;
  layout?: GlyphLayoutConfig;
  theme?: GlyphTheme;
  groups?: GlyphGroup[];
  nodes: GlyphNode[];
  edges: GlyphEdge[];
}

export type DiagnosticSeverity = 'error' | 'warning';

export interface Diagnostic {
  severity: DiagnosticSeverity;
  path: string;
  message: string;
  line?: number;
  column?: number;
}

export type ValidationResult =
  | {
      ok: true;
      document: GlyphDocument;
      diagnostics: Diagnostic[];
    }
  | {
      ok: false;
      diagnostics: Diagnostic[];
    };

export interface PositionedNode {
  id: string;
  node: GlyphNode;
  x: number;
  y: number;
  width: number;
  height: number;
  pinned: boolean;
}

export interface PositionedGroup {
  id: string;
  group: GlyphGroup;
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface RoutedEdge {
  id: string;
  edge: GlyphEdge;
  points: Point[];
  sourceSide: PortSide;
  targetSide: PortSide;
  labelPosition?: Point;
}

export interface LayoutResult {
  width: number;
  height: number;
  nodes: PositionedNode[];
  edges: RoutedEdge[];
  groups: PositionedGroup[];
}

export type Selection =
  | { kind: 'none' }
  | { kind: 'document' }
  | { kind: 'node'; id: string }
  | { kind: 'edge'; id: string }
  | { kind: 'group'; id: string };

export interface EditorSettings {
  showRulers: boolean;
  showMinimap: boolean;
  fanSharedAnchors: boolean;
  edgeEndpointDrag: boolean;
  renderStyle: RenderStyle;
  edgeRouting: EdgeRoutingStyle;
}
