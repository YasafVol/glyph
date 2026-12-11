import flowchartBasic from '../../examples/flowchart-basic.glyph.json';
import agentWorkflow from '../../examples/agent-workflow.glyph.json';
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
    description: 'Branching flowchart with CI retry cycle',
    document: flowchartBasic as GlyphDocument,
  },
  {
    key: 'agent-workflow',
    name: 'AI Agent Loop',
    description: 'LR workflow with group container & pinned note',
    document: agentWorkflow as GlyphDocument,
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
