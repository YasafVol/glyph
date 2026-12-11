<img src="assets/icon.svg" width="64" height="64" alt="Glyph logo">

# Glyph

A structured, JSON-first diagram editor combining visual editing with a canonical, versioned JSON graph AST—built for flowcharts, state machines, architecture diagrams, and AI-agent workflows.

## Features

- **Canonical JSON Graph AST** ([schema/glyph.v0.schema.json](schema/glyph.v0.schema.json)) — stable node/edge/group IDs, human- and AI-editable, clean Git diffs.
- **Synchronized 3-Pane Editor** — Outline on the left, interactive SVG canvas in the center, and tabbed Inspector / Raw JSON / Diagnostics on the right.
- **Crash-Proof Validation** — Live schema & semantic diagnostics (unique IDs, valid edge/port/group references, `pinned` ↔ `position` invariant) while keeping the last valid canvas render visible.
- **Deterministic Auto-Layout + Drag & Pin** — Powered by ELK (`elkjs`) with Top→Bottom / Left→Right orientation switching, explicit edge connection sides (`north`, `east`, `south`, `west`), and optional pinned node coordinates.
- **XY Coordinate Reference** — Subtle world-coordinate rulers, origin axes, and live selection/cursor coordinate markers.
- **Import / Export** — Lossless `.glyph.json` download/reload and standalone `.svg` export.

## Local Development

```bash
npm install
npm run dev
```

## Scripts

```bash
npm run typecheck   # TypeScript type checking
npm test            # Vitest unit test suite
npm run build       # Production build (outputs to dist/)
```
