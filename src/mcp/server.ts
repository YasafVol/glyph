import { Server } from '@modelcontextprotocol/sdk/server/index.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import {
  CallToolRequestSchema,
  ListResourcesRequestSchema,
  ListToolsRequestSchema,
  ReadResourceRequestSchema,
} from '@modelcontextprotocol/sdk/types.js';
import {
  buildStandaloneSvg,
  inspectLayout,
  layoutDocument,
  parseAndValidateJson,
  renderSvgToPng,
} from '../lib/index';
import type {
  EdgeRoutingStyle,
  RenderStyle,
} from '../model/types';

export const GLYPH_GUIDE_URI = 'glyph://guide';

const FALLBACK_GLYPH_GUIDE = `# Glyph Quick Guide

Glyph compiles semantic JSON diagrams (\`version: "0.1"\`) into deterministic SVG/PNG layouts using ELK layered layout.

## Minimal Document
\`\`\`json
{
  "version": "0.1",
  "title": "Example Flow",
  "type": "flowchart",
  "layout": { "algorithm": "layered", "direction": "LR", "edgeRouting": "orthogonal" },
  "nodes": [
    { "id": "start", "label": "Start", "kind": "start" },
    { "id": "work", "label": "Process", "kind": "process" },
    { "id": "done", "label": "Done", "kind": "end" }
  ],
  "edges": [
    { "id": "e1", "source": "start", "target": "work" },
    { "id": "e2", "source": "work", "target": "done" }
  ]
}
\`\`\`

## Key Fields
- **Node kinds**: \`process\`, \`start\`, \`end\`, \`decision\`, \`io\`, \`note\`
- **Node importance**: \`primary\`, \`normal\`, \`secondary\`
- **Node placement**: \`group\`, \`rank\` (\`first\` | \`last\` | number), \`pinned\` + \`position: { x, y }\`
- **Edge fields**: \`id\`, \`source\`, \`target\`, \`label\`, \`kind\` (\`default\` | \`dashed\` | \`dotted\`), \`role\` (\`flow\` | \`feedback\` | \`async\`), \`marker\` (\`arrow\` | \`inhibit\`)
- **Groups**: \`{ id, label, kind?: "boundary" | "zone" | "cluster", parent? }\`

## Workflow
1. \`glyph_validate\` — check schema and semantic references.
2. \`glyph_inspect\` — inspect canonical Y-up node coordinates, metrics, and layout issues.
3. \`glyph_render\` — produce SVG markup and/or PNG image output to visually review the diagram.
`;

// Minimal structural interfaces for Node built-ins so `tsc --noEmit` stays clean
// without requiring @types/node in this browser-targeted tsconfig.
interface NodeFsPromises {
  readFile(path: string, encoding: 'utf8'): Promise<string>;
  writeFile(path: string, data: string | Uint8Array): Promise<void>;
  mkdir(path: string, options?: { recursive?: boolean }): Promise<string | undefined>;
}

interface NodePath {
  dirname(p: string): string;
  resolve(...segments: string[]): string;
}

interface NodeUrl {
  fileURLToPath(url: string): string;
}

interface NodeProcess {
  argv?: string[];
  exitCode?: number;
  stderr?: { write(chunk: string): boolean };
}

function loadNodeModule<T>(specifier: string): Promise<T> {
  return import(/* @vite-ignore */ specifier) as Promise<T>;
}

function getNodeProcess(): NodeProcess | undefined {
  return (globalThis as { process?: NodeProcess }).process;
}

function bytesToBase64(bytes: Uint8Array): string {
  const alphabet =
    'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
  let result = '';
  const len = bytes.length;
  for (let i = 0; i < len; i += 3) {
    const a = bytes[i];
    const b = i + 1 < len ? bytes[i + 1] : 0;
    const c = i + 2 < len ? bytes[i + 2] : 0;
    const triplet = (a << 16) | (b << 8) | c;
    result += alphabet[(triplet >> 18) & 0x3f];
    result += alphabet[(triplet >> 12) & 0x3f];
    result += i + 1 < len ? alphabet[(triplet >> 6) & 0x3f] : '=';
    result += i + 2 < len ? alphabet[triplet & 0x3f] : '=';
  }
  return result;
}

async function resolveJsonInput(args: Record<string, unknown>): Promise<string> {
  const rawJson = args.json;
  const rawPath = args.path;

  if (typeof rawJson === 'string') {
    return rawJson;
  }
  if (typeof rawPath === 'string' && rawPath.trim().length > 0) {
    const [fs, path] = await Promise.all([
      loadNodeModule<NodeFsPromises>('node:fs/promises'),
      loadNodeModule<NodePath>('node:path'),
    ]);
    return fs.readFile(path.resolve(rawPath), 'utf8');
  }

  throw new Error('Provide either a "json" string or a "path" to a .glyph.json file.');
}

async function loadGlyphGuide(): Promise<string> {
  try {
    const [fs, path, url] = await Promise.all([
      loadNodeModule<NodeFsPromises>('node:fs/promises'),
      loadNodeModule<NodePath>('node:path'),
      loadNodeModule<NodeUrl>('node:url'),
    ]);
    const currentFile = url.fileURLToPath(import.meta.url);
    const guidePath = path.resolve(path.dirname(currentFile), '..', '..', 'GLYPH.md');
    return await fs.readFile(guidePath, 'utf8');
  } catch {
    return FALLBACK_GLYPH_GUIDE;
  }
}

type ToolContent =
  | { type: 'text'; text: string }
  | { type: 'image'; data: string; mimeType: string };

interface ToolResponse {
  content: ToolContent[];
  isError?: boolean;
}

function textResult(data: unknown, isError = false): ToolResponse {
  return {
    content: [
      {
        type: 'text',
        text: typeof data === 'string' ? data : JSON.stringify(data, null, 2),
      },
    ],
    ...(isError ? { isError: true } : {}),
  };
}

function resolveOutPaths(
  outPath: string,
  format: 'svg' | 'png' | 'both',
): { svgPath?: string; pngPath?: string } {
  if (format === 'svg') {
    return { svgPath: outPath };
  }
  if (format === 'png') {
    return { pngPath: outPath };
  }
  if (outPath.endsWith('.svg')) {
    return { svgPath: outPath, pngPath: `${outPath.slice(0, -4)}.png` };
  }
  if (outPath.endsWith('.png')) {
    return { svgPath: `${outPath.slice(0, -4)}.svg`, pngPath: outPath };
  }
  return { svgPath: `${outPath}.svg`, pngPath: `${outPath}.png` };
}

function parseFormat(value: unknown): 'svg' | 'png' | 'both' {
  if (value === undefined) return 'both';
  if (value === 'svg' || value === 'png' || value === 'both') return value;
  throw new Error(`Invalid format "${String(value)}". Expected "svg", "png", or "both".`);
}

function parseRenderStyle(value: unknown): RenderStyle | undefined {
  if (value === undefined) return undefined;
  if (value === 'clean' || value === 'sketch') return value;
  throw new Error(`Invalid style "${String(value)}". Expected "clean" or "sketch".`);
}

function parseEdgeRouting(value: unknown): EdgeRoutingStyle | undefined {
  if (value === undefined) return undefined;
  if (value === 'orthogonal' || value === 'curved') return value;
  throw new Error(
    `Invalid routing "${String(value)}". Expected "orthogonal" or "curved".`,
  );
}

function parseScale(value: unknown): number | undefined {
  if (value === undefined) return undefined;
  if (typeof value === 'number' && Number.isFinite(value) && value > 0) {
    return value;
  }
  throw new Error(`Invalid scale "${String(value)}". Expected a positive number.`);
}

export async function handleGlyphToolCall(
  name: string,
  rawArgs: Record<string, unknown> = {},
): Promise<ToolResponse> {
  try {
    switch (name) {
      case 'glyph_validate': {
        const json = await resolveJsonInput(rawArgs);
        const validation = parseAndValidateJson(json);
        return textResult({
          ok: validation.ok,
          diagnostics: validation.diagnostics,
        });
      }

      case 'glyph_render': {
        const json = await resolveJsonInput(rawArgs);
        const validation = parseAndValidateJson(json);
        if (!validation.ok) {
          return textResult(
            {
              ok: false,
              diagnostics: validation.diagnostics,
            },
            true,
          );
        }

        const format = parseFormat(rawArgs.format);
        const style = parseRenderStyle(rawArgs.style);
        const routing = parseEdgeRouting(rawArgs.routing);
        const scale = parseScale(rawArgs.scale);
        const outPath =
          typeof rawArgs.outPath === 'string' && rawArgs.outPath.trim().length > 0
            ? rawArgs.outPath
            : undefined;

        const layout = await layoutDocument(validation.document);
        const svg = buildStandaloneSvg(validation.document, layout, {
          renderStyle: style,
          edgeRouting: routing,
        });

        const includeSvg = format === 'svg' || format === 'both';
        const includePng = format === 'png' || format === 'both';
        const png = includePng ? renderSvgToPng(svg, { scale }) : undefined;

        const writtenFiles: string[] = [];
        if (outPath) {
          const [fs, path] = await Promise.all([
            loadNodeModule<NodeFsPromises>('node:fs/promises'),
            loadNodeModule<NodePath>('node:path'),
          ]);
          const targets = resolveOutPaths(outPath, format);
          if (targets.svgPath) {
            const absSvg = path.resolve(targets.svgPath);
            await fs.mkdir(path.dirname(absSvg), { recursive: true });
            await fs.writeFile(absSvg, svg);
            writtenFiles.push(absSvg);
          }
          if (targets.pngPath && png) {
            const absPng = path.resolve(targets.pngPath);
            await fs.mkdir(path.dirname(absPng), { recursive: true });
            await fs.writeFile(absPng, png);
            writtenFiles.push(absPng);
          }
        }

        const content: ToolContent[] = [
          {
            type: 'text',
            text: JSON.stringify(
              {
                ok: true,
                title: validation.document.title,
                format,
                width: layout.width,
                height: layout.height,
                nodeCount: layout.nodes.length,
                edgeCount: layout.edges.length,
                ...(writtenFiles.length > 0 ? { writtenFiles } : {}),
              },
              null,
              2,
            ),
          },
        ];

        if (includeSvg) {
          content.push({
            type: 'text',
            text: svg,
          });
        }

        if (png) {
          content.push({
            type: 'image',
            data: bytesToBase64(png),
            mimeType: 'image/png',
          });
        }

        return { content };
      }

      case 'glyph_inspect': {
        const json = await resolveJsonInput(rawArgs);
        const validation = parseAndValidateJson(json);
        if (!validation.ok) {
          return textResult(
            {
              ok: false,
              diagnostics: validation.diagnostics,
            },
            true,
          );
        }

        const layout = await layoutDocument(validation.document);
        const inspection = inspectLayout(validation.document, layout);
        return textResult(inspection);
      }

      case 'glyph_guide': {
        const guide = await loadGlyphGuide();
        return textResult(guide);
      }

      default:
        return textResult({ error: `Unknown tool: ${name}` }, true);
    }
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return textResult({ error: message }, true);
  }
}

export function createGlyphMcpServer(): Server {
  const server = new Server(
    {
      name: 'glyph',
      version: '0.1.0',
    },
    {
      capabilities: {
        tools: {},
        resources: {},
      },
    },
  );

  server.setRequestHandler(ListToolsRequestSchema, async () => ({
    tools: [
      {
        name: 'glyph_validate',
        description:
          'Validate a Glyph JSON diagram (from an inline JSON string or a file path) and return structured diagnostics.',
        inputSchema: {
          type: 'object',
          properties: {
            json: {
              type: 'string',
              description: 'Raw Glyph JSON document string.',
            },
            path: {
              type: 'string',
              description: 'Path to a .glyph.json file on disk.',
            },
          },
        },
      },
      {
        name: 'glyph_render',
        description:
          'Validate, lay out, and render a Glyph diagram to SVG and/or PNG. Returns PNG as an MCP image content block so vision-capable agents can inspect it directly.',
        inputSchema: {
          type: 'object',
          properties: {
            json: {
              type: 'string',
              description: 'Raw Glyph JSON document string.',
            },
            path: {
              type: 'string',
              description: 'Path to a .glyph.json file on disk.',
            },
            format: {
              type: 'string',
              enum: ['svg', 'png', 'both'],
              description: 'Output format (defaults to "both").',
            },
            style: {
              type: 'string',
              enum: ['clean', 'sketch'],
              description: 'Render style ("clean" or "sketch").',
            },
            routing: {
              type: 'string',
              enum: ['orthogonal', 'curved'],
              description: 'Edge routing style ("orthogonal" or "curved").',
            },
            scale: {
              type: 'number',
              description: 'PNG pixel scale factor (positive number, default 2).',
            },
            outPath: {
              type: 'string',
              description: 'Optional file path to write the rendered output(s) to disk.',
            },
          },
        },
      },
      {
        name: 'glyph_inspect',
        description:
          'Validate and lay out a Glyph diagram, then return canonical Y-up node coordinates, canvas dimensions, metrics, and detected layout issues.',
        inputSchema: {
          type: 'object',
          properties: {
            json: {
              type: 'string',
              description: 'Raw Glyph JSON document string.',
            },
            path: {
              type: 'string',
              description: 'Path to a .glyph.json file on disk.',
            },
          },
        },
      },
      {
        name: 'glyph_guide',
        description:
          'Return Glyph spatial semantics and JSON authoring guide (GLYPH.md, or a concise built-in summary if unavailable).',
        inputSchema: {
          type: 'object',
          properties: {},
        },
      },
    ],
  }));

  server.setRequestHandler(CallToolRequestSchema, async (request) => {
    const args = (request.params.arguments ?? {}) as Record<string, unknown>;
    const result = await handleGlyphToolCall(request.params.name, args);
    return {
      content: result.content,
      ...(result.isError ? { isError: true } : {}),
    };
  });

  server.setRequestHandler(ListResourcesRequestSchema, async () => ({
    resources: [
      {
        uri: GLYPH_GUIDE_URI,
        name: 'GLYPH.md',
        description: "Glyph's spatial semantics and JSON authoring guide",
        mimeType: 'text/markdown',
      },
    ],
  }));

  server.setRequestHandler(ReadResourceRequestSchema, async (request) => {
    if (request.params.uri !== GLYPH_GUIDE_URI) {
      throw new Error(`Unknown resource URI: ${request.params.uri}`);
    }
    const text = await loadGlyphGuide();
    return {
      contents: [
        {
          uri: GLYPH_GUIDE_URI,
          mimeType: 'text/markdown',
          text,
        },
      ],
    };
  });

  return server;
}

async function main(): Promise<void> {
  const server = createGlyphMcpServer();
  const transport = new StdioServerTransport();
  await server.connect(transport);
}

async function isExecutedDirectly(): Promise<boolean> {
  const proc = getNodeProcess();
  const entry = proc?.argv?.[1];
  if (!entry) return false;
  const [path, url] = await Promise.all([
    loadNodeModule<NodePath>('node:path'),
    loadNodeModule<NodeUrl>('node:url'),
  ]);
  return path.resolve(entry) === path.resolve(url.fileURLToPath(import.meta.url));
}

void isExecutedDirectly().then((direct) => {
  if (!direct) return;
  main().catch((err) => {
    const proc = getNodeProcess();
    const message = err instanceof Error ? err.stack ?? err.message : String(err);
    proc?.stderr?.write(`Glyph MCP server failed: ${message}\n`);
    if (proc) proc.exitCode = 1;
  });
});
