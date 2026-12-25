import type {
  DiagramType,
  Diagnostic,
  EdgeKind,
  EdgeMarker,
  EdgeRole,
  GlyphDocument,
  GlyphEdge,
  GlyphGroup,
  GlyphNode,
  GlyphPort,
  GroupKind,
  LayoutDirection,
  NodeImportance,
  NodeKind,
  PortSide,
  ThemePreset,
  ValidationResult,
} from './types';

export const ID_PATTERN = /^[a-zA-Z][a-zA-Z0-9_-]*$/;

const DIAGRAM_TYPES = new Set<DiagramType>([
  'flowchart',
  'state-machine',
  'architecture',
  'agent-workflow',
]);
const LAYOUT_DIRECTIONS = new Set<LayoutDirection>(['TB', 'LR', 'BT', 'RL']);
const NODE_KINDS = new Set<NodeKind>([
  'process',
  'start',
  'end',
  'decision',
  'io',
  'note',
]);
const NODE_IMPORTANCES = new Set<NodeImportance>([
  'primary',
  'normal',
  'secondary',
]);
const EDGE_KINDS = new Set<EdgeKind>(['default', 'dashed', 'dotted']);
const EDGE_ROLES = new Set<EdgeRole>(['flow', 'feedback', 'async']);
const EDGE_MARKERS = new Set<EdgeMarker>(['arrow', 'inhibit']);
const GROUP_KINDS = new Set<GroupKind>(['boundary', 'zone', 'cluster']);
const PORT_SIDES = new Set<PortSide>(['north', 'south', 'east', 'west']);
const THEME_PRESETS = new Set<ThemePreset>([
  'default',
  'minimal',
  'high-contrast',
]);

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

function extractLineColumn(
  rawText: string,
  errorMessage: string,
): { line?: number; column?: number } {
  const posMatch = errorMessage.match(/position\s+(\d+)/i);
  if (posMatch) {
    const offset = Number(posMatch[1]);
    if (Number.isFinite(offset) && offset >= 0) {
      const slice = rawText.slice(0, offset);
      const lines = slice.split('\n');
      return {
        line: lines.length,
        column: lines[lines.length - 1].length + 1,
      };
    }
  }
  const lcMatch = errorMessage.match(/line\s+(\d+)\s+column\s+(\d+)/i);
  if (lcMatch) {
    return { line: Number(lcMatch[1]), column: Number(lcMatch[2]) };
  }
  return {};
}

export function validateDocumentObject(input: unknown): ValidationResult {
  const diagnostics: Diagnostic[] = [];

  const error = (path: string, message: string) => {
    diagnostics.push({ severity: 'error', path, message });
  };
  const warn = (path: string, message: string) => {
    diagnostics.push({ severity: 'warning', path, message });
  };

  if (!isRecord(input)) {
    error('$', 'Document root must be a JSON object.');
    return { ok: false, diagnostics };
  }

  if (input.version !== '0.1') {
    error(
      '$.version',
      `Expected version "0.1", got ${JSON.stringify(input.version)}.`,
    );
  }

  if (input.id !== undefined) {
    if (typeof input.id !== 'string' || !ID_PATTERN.test(input.id)) {
      error(
        '$.id',
        'Document id must start with a letter and contain only letters, digits, "_" or "-".',
      );
    }
  }

  if (typeof input.title !== 'string' || input.title.trim().length === 0) {
    error('$.title', 'Document title must be a non-empty string.');
  }

  if (input.type !== undefined) {
    if (
      typeof input.type !== 'string' ||
      !DIAGRAM_TYPES.has(input.type as DiagramType)
    ) {
      error(
        '$.type',
        `Invalid diagram type ${JSON.stringify(input.type)}. Expected one of: flowchart, state-machine, architecture, agent-workflow.`,
      );
    }
  }

  if (input.layout !== undefined) {
    if (!isRecord(input.layout)) {
      error('$.layout', 'Layout configuration must be an object.');
    } else {
      if (
        input.layout.algorithm !== undefined &&
        input.layout.algorithm !== 'layered'
      ) {
        error(
          '$.layout.algorithm',
          `Unsupported layout algorithm ${JSON.stringify(input.layout.algorithm)}. Expected "layered".`,
        );
      }
      if (
        input.layout.direction !== undefined &&
        (typeof input.layout.direction !== 'string' ||
          !LAYOUT_DIRECTIONS.has(input.layout.direction as LayoutDirection))
      ) {
        error(
          '$.layout.direction',
          'Layout direction must be one of: TB, LR, BT, RL.',
        );
      }
      if (
        input.layout.nodeSpacing !== undefined &&
        (!isFiniteNumber(input.layout.nodeSpacing) ||
          input.layout.nodeSpacing < 8)
      ) {
        error('$.layout.nodeSpacing', 'nodeSpacing must be a number >= 8.');
      }
      if (
        input.layout.rankSpacing !== undefined &&
        (!isFiniteNumber(input.layout.rankSpacing) ||
          input.layout.rankSpacing < 16)
      ) {
        error('$.layout.rankSpacing', 'rankSpacing must be a number >= 16.');
      }
      if (
        input.layout.edgeRouting !== undefined &&
        input.layout.edgeRouting !== 'orthogonal' &&
        input.layout.edgeRouting !== 'curved'
      ) {
        error(
          '$.layout.edgeRouting',
          'edgeRouting must be "orthogonal" or "curved".',
        );
      }
    }
  }

  if (input.theme !== undefined) {
    if (!isRecord(input.theme)) {
      error('$.theme', 'Theme must be an object.');
    } else {
      if (
        input.theme.preset !== undefined &&
        (typeof input.theme.preset !== 'string' ||
          !THEME_PRESETS.has(input.theme.preset as ThemePreset))
      ) {
        error(
          '$.theme.preset',
          'Theme preset must be one of: default, minimal, high-contrast.',
        );
      }
      if (
        input.theme.accent !== undefined &&
        typeof input.theme.accent !== 'string'
      ) {
        error('$.theme.accent', 'Theme accent must be a CSS color string.');
      }
    }
  }

  // Validate groups
  const groupIds = new Set<string>();
  const groupIndexById = new Map<string, number>();
  const groupParents: Array<{ index: number; id?: string; parent: string }> = [];
  if (input.groups !== undefined) {
    if (!Array.isArray(input.groups)) {
      error('$.groups', 'groups must be an array.');
    } else {
      input.groups.forEach((rawGroup, i) => {
        const path = `$.groups[${i}]`;
        if (!isRecord(rawGroup)) {
          error(path, 'Group must be an object.');
          return;
        }
        let validGroupId: string | undefined;
        if (typeof rawGroup.id !== 'string' || !ID_PATTERN.test(rawGroup.id)) {
          error(
            `${path}.id`,
            'Group id must start with a letter and contain only letters, digits, "_" or "-".',
          );
        } else if (groupIds.has(rawGroup.id)) {
          error(`${path}.id`, `Duplicate group id "${rawGroup.id}".`);
        } else {
          groupIds.add(rawGroup.id);
          groupIndexById.set(rawGroup.id, i);
          validGroupId = rawGroup.id;
        }
        if (
          typeof rawGroup.label !== 'string' ||
          rawGroup.label.trim().length === 0
        ) {
          error(`${path}.label`, 'Group label must be a non-empty string.');
        }
        if (
          rawGroup.kind !== undefined &&
          (typeof rawGroup.kind !== 'string' ||
            !GROUP_KINDS.has(rawGroup.kind as GroupKind))
        ) {
          error(
            `${path}.kind`,
            `Invalid group kind ${JSON.stringify(rawGroup.kind)}. Expected: boundary, zone, or cluster.`,
          );
        }
        if (rawGroup.parent !== undefined) {
          if (typeof rawGroup.parent !== 'string') {
            error(
              `${path}.parent`,
              'Group parent must be a parent group id string.',
            );
          } else {
            groupParents.push({
              index: i,
              id: validGroupId,
              parent: rawGroup.parent,
            });
          }
        }
      });

      const parentById = new Map<string, string>();
      for (const entry of groupParents) {
        const pPath = `$.groups[${entry.index}].parent`;
        if (entry.id !== undefined && entry.parent === entry.id) {
          error(
            pPath,
            `Group "${entry.id}" cannot reference itself as parent.`,
          );
        } else if (!groupIds.has(entry.parent)) {
          error(
            pPath,
            `Group references unknown parent group "${entry.parent}".`,
          );
        } else if (entry.id !== undefined) {
          parentById.set(entry.id, entry.parent);
        }
      }

      const reportedCycle = new Set<string>();
      for (const startId of parentById.keys()) {
        const visited = new Set<string>();
        let curr: string | undefined = startId;
        while (curr !== undefined) {
          if (visited.has(curr)) {
            if (!reportedCycle.has(startId)) {
              reportedCycle.add(startId);
              const idx = groupIndexById.get(startId);
              error(
                `$.groups[${idx ?? 0}].parent`,
                `Group "${startId}" has a cyclic parent chain.`,
              );
            }
            break;
          }
          visited.add(curr);
          curr = parentById.get(curr);
        }
      }
    }
  }

  // Validate nodes
  const nodeIds = new Set<string>();
  const nodePorts = new Map<string, Set<string>>();

  if (!Array.isArray(input.nodes)) {
    error('$.nodes', 'nodes must be an array.');
  } else {
    input.nodes.forEach((rawNode, i) => {
      const path = `$.nodes[${i}]`;
      if (!isRecord(rawNode)) {
        error(path, 'Node must be an object.');
        return;
      }

      let validId: string | null = null;
      if (typeof rawNode.id !== 'string' || !ID_PATTERN.test(rawNode.id)) {
        error(
          `${path}.id`,
          'Node id must start with a letter and contain only letters, digits, "_" or "-".',
        );
      } else if (nodeIds.has(rawNode.id)) {
        error(`${path}.id`, `Duplicate node id "${rawNode.id}".`);
      } else {
        nodeIds.add(rawNode.id);
        validId = rawNode.id;
      }

      if (
        typeof rawNode.label !== 'string' ||
        rawNode.label.trim().length === 0
      ) {
        error(`${path}.label`, 'Node label must be a non-empty string.');
      }

      if (
        rawNode.kind !== undefined &&
        (typeof rawNode.kind !== 'string' ||
          !NODE_KINDS.has(rawNode.kind as NodeKind))
      ) {
        error(
          `${path}.kind`,
          `Invalid node kind ${JSON.stringify(rawNode.kind)}. Expected: process, start, end, decision, io, or note.`,
        );
      }

      if (
        rawNode.importance !== undefined &&
        (typeof rawNode.importance !== 'string' ||
          !NODE_IMPORTANCES.has(rawNode.importance as NodeImportance))
      ) {
        error(
          `${path}.importance`,
          `Invalid node importance ${JSON.stringify(rawNode.importance)}. Expected: primary, normal, or secondary.`,
        );
      }

      if (rawNode.rank !== undefined) {
        const isNamedRank = rawNode.rank === 'first' || rawNode.rank === 'last';
        const isNonNegativeInt =
          typeof rawNode.rank === 'number' &&
          Number.isInteger(rawNode.rank) &&
          rawNode.rank >= 0;
        if (!isNamedRank && !isNonNegativeInt) {
          error(
            `${path}.rank`,
            `Invalid node rank ${JSON.stringify(rawNode.rank)}. Expected "first", "last", or a non-negative integer.`,
          );
        }
      }

      if (
        rawNode.description !== undefined &&
        typeof rawNode.description !== 'string'
      ) {
        error(`${path}.description`, 'Node description must be a string.');
      }

      if (rawNode.group !== undefined) {
        if (typeof rawNode.group !== 'string') {
          error(`${path}.group`, 'Node group must be a group id string.');
        } else if (!groupIds.has(rawNode.group)) {
          error(
            `${path}.group`,
            `Node references unknown group "${rawNode.group}".`,
          );
        }
      }

      if (rawNode.ports !== undefined) {
        if (!Array.isArray(rawNode.ports)) {
          error(`${path}.ports`, 'Node ports must be an array.');
        } else {
          const portsSet = new Set<string>();
          rawNode.ports.forEach((rawPort, pIdx) => {
            const pPath = `${path}.ports[${pIdx}]`;
            if (!isRecord(rawPort)) {
              error(pPath, 'Port must be an object.');
              return;
            }
            if (
              typeof rawPort.id !== 'string' ||
              !ID_PATTERN.test(rawPort.id)
            ) {
              error(`${pPath}.id`, 'Port id must be a valid identifier.');
            } else if (portsSet.has(rawPort.id)) {
              error(`${pPath}.id`, `Duplicate port id "${rawPort.id}".`);
            } else {
              portsSet.add(rawPort.id);
            }
            if (
              rawPort.side !== undefined &&
              (typeof rawPort.side !== 'string' ||
                !PORT_SIDES.has(rawPort.side as PortSide))
            ) {
              error(
                `${pPath}.side`,
                'Port side must be one of: north, south, east, west.',
              );
            }
          });
          if (validId) {
            nodePorts.set(validId, portsSet);
          }
        }
      }

      if (rawNode.pinned !== undefined && typeof rawNode.pinned !== 'boolean') {
        error(`${path}.pinned`, 'Node pinned must be a boolean.');
      }

      if (rawNode.position !== undefined) {
        if (
          !isRecord(rawNode.position) ||
          !isFiniteNumber(rawNode.position.x) ||
          !isFiniteNumber(rawNode.position.y)
        ) {
          error(
            `${path}.position`,
            'Node position must be an object with finite numeric x and y.',
          );
        } else if (!rawNode.pinned) {
          warn(
            `${path}.position`,
            'Node has position without pinned: true; auto-layout will ignore it.',
          );
        }
      }

      if (rawNode.pinned === true && rawNode.position === undefined) {
        error(
          `${path}.position`,
          'Pinned node must define a position { x, y }.',
        );
      }

      if (rawNode.size !== undefined) {
        if (
          !isRecord(rawNode.size) ||
          !isFiniteNumber(rawNode.size.width) ||
          !isFiniteNumber(rawNode.size.height) ||
          rawNode.size.width < 60 ||
          rawNode.size.height < 32
        ) {
          error(
            `${path}.size`,
            'Node size must be an object with width >= 60 and height >= 32.',
          );
        }
      }

      if (rawNode.style !== undefined) {
        if (!isRecord(rawNode.style)) {
          error(`${path}.style`, 'Node style must be an object.');
        } else {
          for (const key of ['fill', 'stroke', 'textColor'] as const) {
            if (
              rawNode.style[key] !== undefined &&
              typeof rawNode.style[key] !== 'string'
            ) {
              error(`${path}.style.${key}`, `style.${key} must be a string.`);
            }
          }
        }
      }
    });
  }

  // Validate edges
  const edgeIds = new Set<string>();
  if (!Array.isArray(input.edges)) {
    error('$.edges', 'edges must be an array.');
  } else {
    input.edges.forEach((rawEdge, i) => {
      const path = `$.edges[${i}]`;
      if (!isRecord(rawEdge)) {
        error(path, 'Edge must be an object.');
        return;
      }

      if (typeof rawEdge.id !== 'string' || !ID_PATTERN.test(rawEdge.id)) {
        error(
          `${path}.id`,
          'Edge id must start with a letter and contain only letters, digits, "_" or "-".',
        );
      } else if (edgeIds.has(rawEdge.id)) {
        error(`${path}.id`, `Duplicate edge id "${rawEdge.id}".`);
      } else {
        edgeIds.add(rawEdge.id);
      }

      if (typeof rawEdge.source !== 'string' || !nodeIds.has(rawEdge.source)) {
        error(
          `${path}.source`,
          `Edge source ${JSON.stringify(rawEdge.source)} does not match any node id.`,
        );
      } else if (rawEdge.sourcePort !== undefined) {
        const ports = nodePorts.get(rawEdge.source);
        if (
          typeof rawEdge.sourcePort !== 'string' ||
          !ports ||
          !ports.has(rawEdge.sourcePort)
        ) {
          error(
            `${path}.sourcePort`,
            `sourcePort ${JSON.stringify(rawEdge.sourcePort)} not found on node "${rawEdge.source}".`,
          );
        }
      }

      if (typeof rawEdge.target !== 'string' || !nodeIds.has(rawEdge.target)) {
        error(
          `${path}.target`,
          `Edge target ${JSON.stringify(rawEdge.target)} does not match any node id.`,
        );
      } else if (rawEdge.targetPort !== undefined) {
        const ports = nodePorts.get(rawEdge.target);
        if (
          typeof rawEdge.targetPort !== 'string' ||
          !ports ||
          !ports.has(rawEdge.targetPort)
        ) {
          error(
            `${path}.targetPort`,
            `targetPort ${JSON.stringify(rawEdge.targetPort)} not found on node "${rawEdge.target}".`,
          );
        }
      }

      if (rawEdge.label !== undefined && typeof rawEdge.label !== 'string') {
        error(`${path}.label`, 'Edge label must be a string.');
      }

      if (
        rawEdge.sourceSide !== undefined &&
        (typeof rawEdge.sourceSide !== 'string' ||
          !PORT_SIDES.has(rawEdge.sourceSide as PortSide))
      ) {
        error(
          `${path}.sourceSide`,
          'sourceSide must be one of: north, south, east, west.',
        );
      }

      if (
        rawEdge.targetSide !== undefined &&
        (typeof rawEdge.targetSide !== 'string' ||
          !PORT_SIDES.has(rawEdge.targetSide as PortSide))
      ) {
        error(
          `${path}.targetSide`,
          'targetSide must be one of: north, south, east, west.',
        );
      }

      if (rawEdge.waypoints !== undefined) {
        if (!Array.isArray(rawEdge.waypoints)) {
          error(`${path}.waypoints`, 'waypoints must be an array of { x, y } points.');
        } else {
          rawEdge.waypoints.forEach((wp, wIdx) => {
            if (
              !isRecord(wp) ||
              !isFiniteNumber(wp.x) ||
              !isFiniteNumber(wp.y)
            ) {
              error(
                `${path}.waypoints[${wIdx}]`,
                'Each waypoint must be an object with finite numeric x and y.',
              );
            }
          });
        }
      }

      if (
        rawEdge.kind !== undefined &&
        (typeof rawEdge.kind !== 'string' ||
          !EDGE_KINDS.has(rawEdge.kind as EdgeKind))
      ) {
        error(
          `${path}.kind`,
          `Invalid edge kind ${JSON.stringify(rawEdge.kind)}. Expected: default, dashed, or dotted.`,
        );
      }

      if (
        rawEdge.role !== undefined &&
        (typeof rawEdge.role !== 'string' ||
          !EDGE_ROLES.has(rawEdge.role as EdgeRole))
      ) {
        error(
          `${path}.role`,
          `Invalid edge role ${JSON.stringify(rawEdge.role)}. Expected: flow, feedback, or async.`,
        );
      }

      if (
        rawEdge.marker !== undefined &&
        (typeof rawEdge.marker !== 'string' ||
          !EDGE_MARKERS.has(rawEdge.marker as EdgeMarker))
      ) {
        error(
          `${path}.marker`,
          `Invalid edge marker ${JSON.stringify(rawEdge.marker)}. Expected: arrow or inhibit.`,
        );
      }
    });
  }

  const hasErrors = diagnostics.some((d) => d.severity === 'error');
  if (hasErrors) {
    return { ok: false, diagnostics };
  }

  // Normalize validated document cleanly
  const normalized: GlyphDocument = {
    version: '0.1',
    ...(input.id !== undefined ? { id: input.id as string } : {}),
    title: input.title as string,
    ...(input.type !== undefined ? { type: input.type as DiagramType } : {}),
    ...(input.layout !== undefined
      ? { layout: input.layout as GlyphDocument['layout'] }
      : {}),
    ...(input.theme !== undefined
      ? { theme: input.theme as GlyphDocument['theme'] }
      : {}),
    ...(input.groups !== undefined
      ? { groups: input.groups as GlyphGroup[] }
      : {}),
    nodes: (input.nodes as GlyphNode[]).map((n) => ({
      ...n,
      ...(n.ports ? { ports: n.ports as GlyphPort[] } : {}),
    })),
    edges: (input.edges as GlyphEdge[]).map((e) => ({ ...e })),
  };

  return { ok: true, document: normalized, diagnostics };
}

export function parseAndValidateJson(rawText: string): ValidationResult {
  try {
    const parsed: unknown = JSON.parse(rawText);
    return validateDocumentObject(parsed);
  } catch (err) {
    const message =
      err instanceof Error ? err.message : 'Invalid JSON syntax.';
    const { line, column } = extractLineColumn(rawText, message);
    return {
      ok: false,
      diagnostics: [
        {
          severity: 'error',
          path: '$',
          message: `JSON syntax error: ${message}`,
          line,
          column,
        },
      ],
    };
  }
}

export function serializeDocument(doc: GlyphDocument): string {
  return `${JSON.stringify(doc, null, 2)}\n`;
}

export function makeUniqueId(prefix: string, existing: Iterable<string>): string {
  const used = new Set(existing);
  let idx = 1;
  while (used.has(`${prefix}_${idx}`)) {
    idx += 1;
  }
  return `${prefix}_${idx}`;
}
