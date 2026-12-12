<img src="assets/icon.svg" width="64" height="64" alt="Glyph logo">

# Glyph

A structured, JSON-first diagram editor combining Excalidraw-style visual editing with a canonical, versioned JSON graph AST—built for flowcharts, state machines, architecture diagrams, and AI-agent workflows.

**Live demo:** https://glyph-diagrams.pages.dev · [![Star on GitHub](https://img.shields.io/github/stars/YasafVol/glyph?style=social)](https://github.com/YasafVol/glyph)

## Features

- **Canonical JSON Graph AST** ([schema/glyph.v0.schema.json](schema/glyph.v0.schema.json)) — stable node/edge/group IDs, human- and AI-editable, clean Git diffs.
- **Synchronized 3-Pane Editor** — Outline + Settings on the left, interactive SVG canvas in the center, and tabbed Inspector / Raw JSON / Diagnostics on the right.
- **Excalidraw-Style Canvas Tools** — Floating toolbar to place Process, Decision, Start/End, and Note nodes; drag from cardinal anchor dots to draw new edges; double-click labels to edit inline; bottom-right node resize handle; Undo/Redo (`Cmd/Ctrl+Z`, `Cmd/Ctrl+Shift+Z`) and `Delete`/`Backspace`.
- **Clean & Sketchy (`roughjs`) Modes** — Switch between crisp vector lines and deterministic hand-drawn sketchy rendering (carried over into SVG export).
- **Deterministic Auto-Layout + Pinning & Sizing** — Powered by ELK (`elkjs`) in Quadrant I (`+X, +Y` Cartesian Y-up), with Top→Bottom / Left→Right orientation switching (prompting to preserve pinned nodes or start fresh), explicit node sizes, and shared-side anchor fanning.
- **Flexible Edge Routing** — Rounded orthogonal corners with obstacle avoidance, Curved Bezier mode, visual 4-way Exit/Entry side picker, draggable edge endpoints, and persistent manual bend waypoints.
- **XY Rulers & Interactive Minimap** — Subtle world-coordinate rulers, origin axes, live coordinate markers, and a toggleable minimap.
- **Crash-Proof Validation & Import/Export** — Live schema & semantic diagnostics while keeping the last valid canvas render visible; lossless `.glyph.json` import/download and standalone `.svg` export.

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

## License

MIT License — Copyright (c) 2026 Yasaf Volinsky ([LICENSE](LICENSE)). Attribution is required when redistributing or building upon this software.
