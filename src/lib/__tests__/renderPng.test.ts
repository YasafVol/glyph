import { describe, expect, it } from 'vitest';
import type { GlyphDocument } from '../../model/types';
import {
  analyzeDocument,
  renderDocumentToPng,
  renderSvgToPng,
} from '../index';

const PNG_MAGIC = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];

function hasPngMagic(bytes: Uint8Array): boolean {
  if (bytes.length < PNG_MAGIC.length) return false;
  return PNG_MAGIC.every((byte, idx) => bytes[idx] === byte);
}

const sampleDoc: GlyphDocument = {
  version: '0.1',
  title: 'Sample Pipeline',
  nodes: [
    { id: 'start', label: 'Start', kind: 'start' },
    { id: 'process', label: 'Process Data', kind: 'process' },
    { id: 'end', label: 'Done', kind: 'end' },
  ],
  edges: [
    { id: 'e1', source: 'start', target: 'process' },
    { id: 'e2', source: 'process', target: 'end', label: 'ok' },
  ],
};

describe('renderPng and library index API', () => {
  it('renderSvgToPng produces valid PNG bytes with PNG magic header', () => {
    const svg =
      '<svg xmlns="http://www.w3.org/2000/svg" width="120" height="80" viewBox="0 0 120 80"><rect x="10" y="10" width="100" height="60" rx="8" fill="#eff6ff" stroke="#3b82f6"/></svg>';

    const png = renderSvgToPng(svg);
    expect(png).toBeInstanceOf(Uint8Array);
    expect(png.byteLength).toBeGreaterThan(PNG_MAGIC.length);
    expect(hasPngMagic(png)).toBe(true);
  });

  it('renderDocumentToPng produces png, svg, and layout', async () => {
    const result = await renderDocumentToPng(sampleDoc, { scale: 1 });
    expect(result.png).toBeInstanceOf(Uint8Array);
    expect(hasPngMagic(result.png)).toBe(true);
    expect(result.svg).toContain('<svg');
    expect(result.layout.nodes).toHaveLength(3);
    expect(result.layout.edges).toHaveLength(2);
  });

  it('analyzeDocument validates, lays out, inspects, and optionally rasterizes PNG', async () => {
    const withPng = await analyzeDocument(sampleDoc, { includePng: true });
    expect(withPng.png).toBeInstanceOf(Uint8Array);
    expect(hasPngMagic(withPng.png!)).toBe(true);
    expect(withPng.svg).toContain('Sample Pipeline');
    expect(withPng.inspection.metrics.nodeCount).toBe(3);
    expect(withPng.inspection.metrics.edgeCount).toBe(2);
    expect(withPng.inspection.summary).toContain('3 nodes');

    const fromJson = await analyzeDocument(JSON.stringify(sampleDoc));
    expect(fromJson.png).toBeUndefined();
    expect(fromJson.inspection.metrics.nodeCount).toBe(3);
    expect(fromJson.inspection.metrics.edgeCount).toBe(2);
  });

  it('analyzeDocument throws on invalid input', async () => {
    await expect(analyzeDocument('{bad json')).rejects.toThrow(
      /Invalid Glyph document/,
    );
  });
});
