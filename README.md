<img src="assets/icon.svg" width="64" height="64" alt="Glyph logo">

# Glyph

A structured, JSON-first diagram editor combining Excalidraw-style visual editing with a canonical, versioned JSON graph AST—built for flowcharts, state machines, architecture diagrams, and AI-agent workflows.

**Live demo:** https://glyph-diagrams.pages.dev · [![Star on GitHub](https://img.shields.io/github/stars/YasafVol/glyph?style=social)](https://github.com/YasafVol/glyph)

## Features

- **Canonical JSON Graph AST** ([schema/glyph.v0.schema.json](schema/glyph.v0.schema.json)) — stable node/edge/group IDs, semantic layout fields (`importance`, `rank`, `role`, `marker: "inhibit"`, `group.kind`), human- and AI-editable, clean Git diffs.
- **Canvas-First Editor** — Outline + Settings on the left, interactive SVG canvas front and center, a **contextual floating selection toolbar** for quick edits, and a **closed-by-default Code / Diagnostics drawer** on the right with line numbers and click-to-jump error lines.
- **Excalidraw-Style Canvas Tools** — Floating toolbar to place Process, Decision, Start/End, and Note nodes; drag from cardinal anchor dots to draw new edges; double-click labels to edit inline; bottom-right node resize handle; Undo/Redo (`Cmd/Ctrl+Z`, `Cmd/Ctrl+Shift+Z`) and `Delete`/`Backspace`.
- **Clean & Sketchy (`roughjs`) Modes** — Switch between crisp vector lines and deterministic hand-drawn sketchy rendering (carried over into SVG export).
- **Deterministic Auto-Layout + Pinning & Sizing** — Powered by ELK (`elkjs`) in Quadrant I (`+X, +Y` Cartesian Y-up), with Top→Bottom / Left→Right orientation switching (prompting to preserve pinned nodes or start fresh), explicit node sizes, and shared-side anchor fanning.
- **Flexible Edge Routing** — Rounded orthogonal corners with obstacle avoidance, Curved Bezier mode, visual 4-way Exit/Entry side picker, draggable edge endpoints, and persistent manual bend waypoints.
- **XY Rulers & Interactive Minimap** — Subtle world-coordinate rulers, origin axes, live coordinate markers, and a toggleable minimap.
- **Built-In Examples** — Includes flowcharts, architectures, agent workflows, and life-science enzymatic pathways (`Glycolysis`, `TCA Cycle & ETC`).
- **Crash-Proof Validation & Import/Export** — Live schema & semantic diagnostics while keeping the last valid canvas render visible; lossless `.glyph.json` import/download and standalone `.svg` export.

## AI Agents as First-Class Citizens

- **Semantic Spatial Guide & Skill** — [GLYPH.md](GLYPH.md) teaches humans and agents how to encode flow, importance, ranks, boundaries, and feedback; [skills/glyph/SKILL.md](skills/glyph/SKILL.md) defines the validate → render → inspect → patch loop.
- **Zero-Install JS/TS Library (`src/lib/`)** — Programmatically validate, lay out, inspect, and render `.glyph.json` to SVG/PNG directly from TypeScript or Node.
- **Stdio MCP Server (`npm run mcp`)** — Runs [src/mcp/server.ts](src/mcp/server.ts) over stdio, exposing `glyph_validate`, `glyph_render` (with inline PNG image output), `glyph_inspect`, and `glyph_guide` (plus the `glyph://guide` resource).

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
npm run mcp         # Start the stdio MCP server
```

## License

MIT License — Copyright (c) 2026 Yasaf Volinsky ([LICENSE](LICENSE)). Attribution is required when redistributing or building upon this software.
