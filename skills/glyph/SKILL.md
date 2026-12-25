---
name: glyph
description: Create, edit, and verify Glyph diagrams (*.glyph.json) - flowcharts, state machines, architecture, agent workflows, and pathways where position carries meaning. Use when asked to draw or fix a diagram with Glyph, or when a repo contains .glyph.json files. Covers the Glyph MCP tools and the JS/TS library, with no editor UI needed.
---

# Glyph

Glyph turns semantic JSON into deterministic SVG/PNG. You own the meaning; ELK does the geometry. Read `GLYPH.md` at the Glyph repo root (or call `glyph_guide`) for the full vocabulary and syntax.

## Access

No global install or running app is needed, only a Glyph checkout with dependencies (`npm install`).

**MCP tools** (preferred). The stdio server is `npm run mcp` in the checkout. Client config:

```json
{ "mcpServers": { "glyph": { "command": "npm", "args": ["--prefix", "/abs/path/to/glyph", "run", "--silent", "mcp"] } } }
```

| Tool | Arguments | Returns |
| --- | --- | --- |
| `glyph_validate` | `json` or `path` | `ok`, `diagnostics` |
| `glyph_inspect` | `json` or `path` | canvas, node boxes (Y-up), `metrics`, `issues`, `summary` |
| `glyph_render` | `json` or `path`; `format` (`both`, `svg`, `png`), `style` (`clean`, `sketch`), `routing`, `scale`, `outPath` | SVG text and/or PNG image |
| `glyph_guide` | none | `GLYPH.md` |

Pass absolute paths. Use `format: "png"` to look at a diagram without pulling SVG text into context.

**Library** (`src/lib/index.ts`), if MCP is not connected. Save as `render.ts` outside the repo, fix the import path, run `npx tsx render.ts diagram.glyph.json`:

```ts
import { readFile, writeFile } from 'node:fs/promises';
import { analyzeDocument } from '/abs/path/to/glyph/src/lib/index';

async function main() {
  const file = process.argv[2];
  const { svg, png, inspection, diagnostics } = await analyzeDocument(
    await readFile(file, 'utf8'),
    { includePng: true },
  ); // throws on an invalid document
  const base = file.replace(/(\.glyph)?\.json$/, '');
  await writeFile(`${base}.svg`, svg);
  await writeFile(`${base}.png`, png!);
  console.log(diagnostics, inspection.summary, inspection.issues);
}
main();
```

Separate steps are also exported: `parseAndValidateJson`, `validateDocumentObject`, `layoutDocument`, `buildStandaloneSvg`, `inspectLayout`, `renderDocumentToPng`, `renderSvgToPng`.

## The loop

1. **Design before JSON.** Write down:
   - the 1–3 primary hubs (`importance: "primary"`);
   - the flow axis (`LR` pipelines and requests, `TB` hierarchies and lifecycles) and the spine, in order;
   - the boundaries (`groups`);
   - the feedback, inhibition and async edges (`role`, `marker`).
2. **Write or patch `*.glyph.json`.** No pins on the first pass. List nodes and edges in narrative order. Keep existing IDs.
3. **Validate** (`glyph_validate` / `validateDocumentObject`). Fix every error. A "position without `pinned: true`" warning means the position is being ignored.
4. **Render SVG and PNG** (`glyph_render` with `outPath` / `renderDocumentToPng`).
5. **Verify both ways** (`glyph_inspect` / `inspectLayout`, then open the PNG). Neither is enough alone.
6. **Patch one kind of problem, then repeat from 3** until there are zero overlaps and the hierarchy is obvious.

## Reading the results

| Signal | Fix, cheapest first |
| --- | --- |
| Spine bends or starts mid-diagram | `role: "feedback"` on back-edges; `rank: "first"`; reorder JSON |
| `node-overlap` | Usually a pin: move or remove it |
| `edge-node-hit` | `sourceSide` / `targetSide`; then move a pin |
| `edge-crossing` | Reorder nodes and edges; change sides. Some crossings are unavoidable |
| `label-overlap` | Raise `nodeSpacing` / `rankSpacing`; shorten the label |
| `pinned-outside-group` | Move the pin near its siblings, or fix `group` |
| `orphan-node` (info) | Add the missing edge, or use `kind: "note"` |

In the PNG, also check what telemetry does not measure: a label on its own endpoint node, edges running on top of each other, colliding group boxes, and whether a reader finds the hubs and the starting point in a few seconds.

## Pinning rules

- **`+Y` is UP.** `position` is the node's top-left corner; SVG-style coordinates will flip your layout.
- Start from the `x`, `y` that `glyph_inspect` reports (same coordinate system), then nudge.
- Pins override ELK and neighbors do not move aside, so re-inspect after every pin.
- An edge touching a pinned node is re-routed by Glyph; set its sides if the route is poor.
- Prefer semantics over sides, sides over pins, pins over waypoints.

## Done when

- Validation has no errors.
- `metrics` shows 0 node overlaps, 0 edge-node hits and 0 label overlaps; remaining crossings are deliberate.
- You have looked at the PNG and the flow, hubs and boundaries read correctly.

Report anything left unresolved instead of calling it clean.
