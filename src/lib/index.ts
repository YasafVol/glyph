import { layoutDocument } from '../layout/elkLayout';
import type {
  Diagnostic,
  EdgeRoutingStyle,
  GlyphDocument,
  LayoutResult,
  RenderStyle,
} from '../model/types';
import {
  parseAndValidateJson,
  validateDocumentObject,
} from '../model/validator';
import { buildStandaloneSvg } from '../render/svgExport';
import { inspectLayout, type LayoutInspection } from './inspect';
import { renderDocumentToPng, renderSvgToPng } from './renderPng';

export {
  parseAndValidateJson,
  validateDocumentObject,
  layoutDocument,
  buildStandaloneSvg,
  inspectLayout,
  renderSvgToPng,
  renderDocumentToPng,
};

export type {
  InspectedNode,
  InspectionIssue,
  InspectionIssueKind,
  InspectionIssueSeverity,
  LayoutInspection,
  LayoutInspectionMetrics,
} from './inspect';

export type {
  RenderDocumentToPngOptions,
  RenderSvgToPngOptions,
} from './renderPng';

export type * from '../model/types';

export interface AnalyzeDocumentOptions {
  renderStyle?: RenderStyle;
  edgeRouting?: EdgeRoutingStyle;
  includePng?: boolean;
  scale?: number;
}

export interface AnalyzeDocumentResult {
  document: GlyphDocument;
  diagnostics: Diagnostic[];
  layout: LayoutResult;
  svg: string;
  inspection: LayoutInspection;
  png?: Uint8Array;
}

export async function analyzeDocument(
  input: string | GlyphDocument,
  options: AnalyzeDocumentOptions = {},
): Promise<AnalyzeDocumentResult> {
  const validation =
    typeof input === 'string'
      ? parseAndValidateJson(input)
      : validateDocumentObject(input);

  if (!validation.ok) {
    const details = validation.diagnostics
      .map((d) => `${d.path}: ${d.message}`)
      .join('; ');
    throw new Error(`Invalid Glyph document: ${details}`);
  }

  const document = validation.document;
  const layout = await layoutDocument(document);
  const svg = buildStandaloneSvg(document, layout, {
    renderStyle: options.renderStyle,
    edgeRouting: options.edgeRouting,
  });
  const inspection = inspectLayout(document, layout);
  const png = options.includePng
    ? renderSvgToPng(svg, { scale: options.scale })
    : undefined;

  return {
    document,
    diagnostics: validation.diagnostics,
    layout,
    svg,
    inspection,
    ...(png ? { png } : {}),
  };
}
