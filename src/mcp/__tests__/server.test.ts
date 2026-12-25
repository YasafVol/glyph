import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { afterEach, describe, expect, it } from 'vitest';
import { createGlyphMcpServer, GLYPH_GUIDE_URI } from '../server';

const VALID_DOC_JSON = JSON.stringify({
  version: '0.1',
  title: 'MCP Test Flow',
  type: 'flowchart',
  layout: {
    algorithm: 'layered',
    direction: 'LR',
    edgeRouting: 'orthogonal',
  },
  nodes: [
    { id: 'start', label: 'Start', kind: 'start' },
    { id: 'process', label: 'Process Data', kind: 'process' },
    { id: 'end', label: 'Done', kind: 'end' },
  ],
  edges: [
    { id: 'e1', source: 'start', target: 'process', label: 'begin' },
    { id: 'e2', source: 'process', target: 'end' },
  ],
});

const INVALID_DOC_JSON = JSON.stringify({
  version: '0.1',
  title: 'Broken Flow',
  nodes: [{ id: 'a', label: 'A' }],
  edges: [{ id: 'e1', source: 'a', target: 'missing' }],
});

// PNG magic bytes: 89 50 4E 47 0D 0A 1A 0A
const PNG_MAGIC = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];

function decodeBase64Prefix(b64: string, count: number): number[] {
  const binary = atob(b64.slice(0, Math.ceil(count / 3) * 4));
  const out: number[] = [];
  for (let i = 0; i < count; i += 1) {
    out.push(binary.charCodeAt(i));
  }
  return out;
}

describe('Glyph MCP server', () => {
  const cleanups: Array<() => Promise<void>> = [];

  afterEach(async () => {
    while (cleanups.length > 0) {
      const fn = cleanups.pop()!;
      await fn();
    }
  });

  async function connectTestClient(): Promise<Client> {
    const server = createGlyphMcpServer();
    const client = new Client({ name: 'test-client', version: '1.0.0' });
    const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
    await Promise.all([
      server.connect(serverTransport),
      client.connect(clientTransport),
    ]);
    cleanups.push(async () => {
      await client.close();
      await server.close();
    });
    return client;
  }

  it('lists the four Glyph tools and the guide resource', async () => {
    const client = await connectTestClient();

    const tools = await client.listTools();
    const names = tools.tools.map((t) => t.name).sort();
    expect(names).toEqual([
      'glyph_guide',
      'glyph_inspect',
      'glyph_render',
      'glyph_validate',
    ]);

    const resources = await client.listResources();
    expect(resources.resources.some((r) => r.uri === GLYPH_GUIDE_URI)).toBe(true);
  });

  it('validates valid and invalid Glyph documents via glyph_validate', async () => {
    const client = await connectTestClient();

    const okRes = await client.callTool({
      name: 'glyph_validate',
      arguments: { json: VALID_DOC_JSON },
    });
    expect(okRes.isError).toBeFalsy();
    const okContent = okRes.content as Array<{ type: string; text?: string }>;
    const okPayload = JSON.parse(okContent[0].text ?? '{}');
    expect(okPayload.ok).toBe(true);
    expect(Array.isArray(okPayload.diagnostics)).toBe(true);

    const badRes = await client.callTool({
      name: 'glyph_validate',
      arguments: { json: INVALID_DOC_JSON },
    });
    expect(badRes.isError).toBeFalsy();
    const badContent = badRes.content as Array<{ type: string; text?: string }>;
    const badPayload = JSON.parse(badContent[0].text ?? '{}');
    expect(badPayload.ok).toBe(false);
    expect(badPayload.diagnostics.length).toBeGreaterThan(0);
  });

  it('inspects layout coordinates and metrics via glyph_inspect', async () => {
    const client = await connectTestClient();

    const res = await client.callTool({
      name: 'glyph_inspect',
      arguments: { json: VALID_DOC_JSON },
    });
    expect(res.isError).toBeFalsy();
    const content = res.content as Array<{ type: string; text?: string }>;
    const inspection = JSON.parse(content[0].text ?? '{}');

    expect(inspection.canvas.width).toBeGreaterThan(0);
    expect(inspection.canvas.height).toBeGreaterThan(0);
    expect(inspection.metrics.nodeCount).toBe(3);
    expect(inspection.metrics.edgeCount).toBe(2);
    expect(inspection.nodes).toHaveLength(3);
    // Canonical Y-up coordinates negate svgBounds.y
    for (const node of inspection.nodes) {
      expect(node.y).toBe(node.svgBounds.y === 0 ? 0 : -node.svgBounds.y);
      expect(typeof node.svgBounds.y).toBe('number');
    }
    expect(Array.isArray(inspection.issues)).toBe(true);
  });

  it('renders SVG and PNG (base64 image block) via glyph_render', async () => {
    const client = await connectTestClient();

    const res = await client.callTool({
      name: 'glyph_render',
      arguments: { json: VALID_DOC_JSON, format: 'both', scale: 1 },
    });
    expect(res.isError).toBeFalsy();
    const content = res.content as Array<{
      type: string;
      text?: string;
      data?: string;
      mimeType?: string;
    }>;

    const metaBlock = content.find((c) => c.type === 'text' && c.text?.startsWith('{'));
    expect(metaBlock).toBeDefined();
    const meta = JSON.parse(metaBlock!.text ?? '{}');
    expect(meta.ok).toBe(true);
    expect(meta.nodeCount).toBe(3);

    const svgBlock = content.find((c) => c.type === 'text' && c.text?.includes('<svg'));
    expect(svgBlock).toBeDefined();
    expect(svgBlock!.text).toContain('Process Data');

    const imgBlock = content.find((c) => c.type === 'image');
    expect(imgBlock).toBeDefined();
    expect(imgBlock!.mimeType).toBe('image/png');
    expect(typeof imgBlock!.data).toBe('string');
    expect(decodeBase64Prefix(imgBlock!.data!, 8)).toEqual(PNG_MAGIC);
  });

  it('returns an error when rendering an invalid document', async () => {
    const client = await connectTestClient();

    const res = await client.callTool({
      name: 'glyph_render',
      arguments: { json: INVALID_DOC_JSON, format: 'png' },
    });
    expect(res.isError).toBe(true);
  });

  it('returns the Glyph guide via glyph_guide tool and glyph://guide resource', async () => {
    const client = await connectTestClient();

    const toolRes = await client.callTool({
      name: 'glyph_guide',
      arguments: {},
    });
    expect(toolRes.isError).toBeFalsy();
    const content = toolRes.content as Array<{ type: string; text?: string }>;
    expect(content[0].text?.toLowerCase()).toContain('glyph');

    const resourceRes = await client.readResource({ uri: GLYPH_GUIDE_URI });
    expect(resourceRes.contents).toHaveLength(1);
    expect(resourceRes.contents[0].uri).toBe(GLYPH_GUIDE_URI);
    expect(resourceRes.contents[0].mimeType).toBe('text/markdown');
    expect('text' in resourceRes.contents[0]).toBe(true);
  });
});
