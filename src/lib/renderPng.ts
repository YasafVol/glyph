import { Resvg } from '@resvg/resvg-js';
import { layoutDocument } from '../layout/elkLayout';
import type {
  EdgeRoutingStyle,
  GlyphDocument,
  LayoutResult,
  RenderStyle,
} from '../model/types';
import { buildStandaloneSvg } from '../render/svgExport';

export interface RenderSvgToPngOptions {
  scale?: number;
  background?: string;
}

export interface RenderDocumentToPngOptions extends RenderSvgToPngOptions {
  renderStyle?: RenderStyle;
  edgeRouting?: EdgeRoutingStyle;
}

export function renderSvgToPng(
  svg: string,
  options: RenderSvgToPngOptions = {},
): Uint8Array {
  const scale = options.scale ?? 2;
  const background = options.background ?? '#ffffff';

  const resvg = new Resvg(svg, {
    background,
    fitTo: {
      mode: 'zoom',
      value: scale,
    },
  });

  const pngBuffer = resvg.render().asPng();
  return new Uint8Array(pngBuffer);
}

export async function renderDocumentToPng(
  doc: GlyphDocument,
  options: RenderDocumentToPngOptions = {},
): Promise<{ png: Uint8Array; svg: string; layout: LayoutResult }> {
  const layout = await layoutDocument(doc);
  const svg = buildStandaloneSvg(doc, layout, {
    renderStyle: options.renderStyle,
    edgeRouting: options.edgeRouting,
  });
  const png = renderSvgToPng(svg, {
    scale: options.scale,
    background: options.background,
  });

  return { png, svg, layout };
}
