import flowchartBasic from '../../examples/flowchart-basic.glyph.json';
import agentWorkflow from '../../examples/agent-workflow.glyph.json';
import tcpStateMachine from '../../examples/tcp-state-machine.glyph.json';
import webArchitecture from '../../examples/web-architecture.glyph.json';
import konigsbergBridges from '../../examples/konigsberg-bridges.glyph.json';
import glycolysisPinned from '../../examples/glycolysis-pinned.glyph.json';
import glycolysisUnpinned from '../../examples/glycolysis-unpinned.glyph.json';
import tcaCyclePinned from '../../examples/tca-cycle-pinned.glyph.json';
import tcaCycleUnpinned from '../../examples/tca-cycle-unpinned.glyph.json';
import type { GlyphDocument } from './types';

export interface ExamplePreset {
  key: string;
  name: string;
  description: string;
  document: GlyphDocument;
}

export const EXAMPLE_PRESETS: ExamplePreset[] = [
  {
    key: 'flowchart-basic',
    name: 'PR Review Flow',
    description: 'Branching CI/CD flowchart with retry cycles',
    document: flowchartBasic as GlyphDocument,
  },
  {
    key: 'agent-workflow',
    name: 'AI Agent Loop',
    description: 'Plan → Tool → Verify loop with group container & pinned note',
    document: agentWorkflow as GlyphDocument,
  },
  {
    key: 'tcp-state-machine',
    name: 'TCP State Machine',
    description: 'Classic RFC 793 handshake & teardown transitions',
    document: tcpStateMachine as GlyphDocument,
  },
  {
    key: 'web-architecture',
    name: 'Web App Architecture',
    description: 'Multi-tier CDN, Load Balancer, API, Worker, Cache & DB',
    document: webArchitecture as GlyphDocument,
  },
  {
    key: 'konigsberg-bridges',
    name: 'Seven Bridges of Königsberg',
    description: 'Euler’s 1736 graph theory puzzle with parallel edges & fanning',
    document: konigsbergBridges as GlyphDocument,
  },
  {
    key: 'glycolysis-pinned',
    name: 'Glycolysis (Semantic Pinned)',
    description: 'PFK-1 pacemaker, allosteric feedback rails & Cytosol/Mitochondria boundary',
    document: glycolysisPinned as GlyphDocument,
  },
  {
    key: 'glycolysis-unpinned',
    name: 'Glycolysis (Unpinned Baseline)',
    description: 'Same metabolic graph under blind auto-layout (before semantic pinning)',
    document: glycolysisUnpinned as GlyphDocument,
  },
  {
    key: 'tca-cycle-pinned',
    name: 'TCA Cycle & ETC (Semantic Pinned)',
    description: 'Circular Krebs ring, 3 regulatory pacemakers & SDH/Complex II membrane coupling',
    document: tcaCyclePinned as GlyphDocument,
  },
  {
    key: 'tca-cycle-unpinned',
    name: 'TCA Cycle & ETC (Unpinned Baseline)',
    description: 'Same cyclic graph collapsed into a vertical DAG by blind auto-layout',
    document: tcaCycleUnpinned as GlyphDocument,
  },
];

export function createStarterDocument(): GlyphDocument {
  return {
    version: '0.1',
    id: 'untitled_flow',
    title: 'Untitled Flowchart',
    type: 'flowchart',
    layout: {
      algorithm: 'layered',
      direction: 'TB',
      nodeSpacing: 40,
      rankSpacing: 60,
    },
    nodes: [
      { id: 'start', label: 'Start', kind: 'start' },
      { id: 'step_1', label: 'Process Step', kind: 'process' },
      { id: 'end', label: 'Done', kind: 'end' },
    ],
    edges: [
      { id: 'e1', source: 'start', target: 'step_1' },
      { id: 'e2', source: 'step_1', target: 'end' },
    ],
  };
}
