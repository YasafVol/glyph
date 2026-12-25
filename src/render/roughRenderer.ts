import { RoughGenerator } from 'roughjs/bin/generator';
import type { Drawable, Options } from 'roughjs/bin/core';
import type { NodeKind, PositionedNode } from '../model/types';

const generator = new RoughGenerator();

export interface RoughPathSpec {
  d: string;
  stroke: string;
  strokeWidth: number;
  fill: string;
  strokeDasharray?: string;
}

export function hashSeed(id: string): number {
  let h = 2166136261;
  for (let i = 0; i < id.length; i += 1) {
    h ^= id.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h % 2147483647) || 1;
}

function drawableToSpecs(
  drawable: Drawable,
  strokeDasharray?: string,
): RoughPathSpec[] {
  const infos = generator.toPaths(drawable);
  return infos.map((info) => ({
    d: info.d,
    stroke: info.stroke ?? 'none',
    strokeWidth: info.strokeWidth ?? 1.5,
    fill: info.fill ?? 'none',
    strokeDasharray,
  }));
}

export function buildRoughNodePaths(
  pn: PositionedNode,
  fill: string,
  stroke: string,
  strokeWidth: number,
  local = true,
): RoughPathSpec[] {
  const x = local ? 0 : pn.x;
  const y = local ? 0 : pn.y;
  const { width, height } = pn;
  const kind: NodeKind = pn.node.kind ?? 'process';
  const seed = hashSeed(pn.id);

  const baseOpts: Options = {
    seed,
    roughness: 1.35,
    bowing: 1.1,
    stroke,
    strokeWidth,
    fill,
    fillStyle: 'hachure',
    fillWeight: 0.7,
    hachureGap: 7,
    hachureAngle: -41,
  };

  if (kind === 'decision') {
    const cx = x + width / 2;
    const cy = y + height / 2;
    const d = generator.polygon(
      [
        [cx, y],
        [x + width, cy],
        [cx, y + height],
        [x, cy],
      ],
      baseOpts,
    );
    return drawableToSpecs(d);
  }

  if (kind === 'io') {
    const skew = 14;
    const d = generator.polygon(
      [
        [x + skew, y],
        [x + width, y],
        [x + width - skew, y + height],
        [x, y + height],
      ],
      baseOpts,
    );
    return drawableToSpecs(d);
  }

  if (kind === 'start' || kind === 'end') {
    const r = height / 2;
    const pillPath = [
      `M ${x + r} ${y}`,
      `L ${x + width - r} ${y}`,
      `A ${r} ${r} 0 0 1 ${x + width - r} ${y + height}`,
      `L ${x + r} ${y + height}`,
      `A ${r} ${r} 0 0 1 ${x + r} ${y}`,
      'Z',
    ].join(' ');
    const d = generator.path(pillPath, baseOpts);
    return drawableToSpecs(d);
  }

  if (kind === 'note') {
    const d = generator.rectangle(x, y, width, height, {
      ...baseOpts,
      roughness: 1.5,
    });
    return drawableToSpecs(d, '5 3');
  }

  const d = generator.rectangle(x, y, width, height, baseOpts);
  return drawableToSpecs(d);
}

export function buildRoughGroupPaths(
  id: string,
  x: number,
  y: number,
  width: number,
  height: number,
  stroke: string,
  strokeWidth: number,
  fill = '#f8fafc',
  strokeDasharray = '5 4',
): RoughPathSpec[] {
  const d = generator.rectangle(x, y, width, height, {
    seed: hashSeed(`group:${id}`),
    roughness: 1.2,
    bowing: 0.8,
    stroke,
    strokeWidth,
    fill,
    fillStyle: 'solid',
  });
  return drawableToSpecs(d, strokeDasharray);
}

export function buildRoughEdgePaths(
  id: string,
  pathD: string,
  stroke: string,
  strokeWidth: number,
  dash?: string,
): RoughPathSpec[] {
  const d = generator.path(pathD, {
    seed: hashSeed(`edge:${id}`),
    roughness: 1.15,
    bowing: 0.8,
    stroke,
    strokeWidth,
  });
  return drawableToSpecs(d, dash);
}
