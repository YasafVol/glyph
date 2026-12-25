# Glyph: a semantic spatial guide

For humans and agents writing `.glyph.json`. The formal contract is [schema/glyph.v0.schema.json](schema/glyph.v0.schema.json).

## Position is meaning, not decoration

Readers take meaning from space before they read a label. What comes first looks like it happens first. What sits in the middle looks important. What shares a box belongs together.

Blind auto-layout optimizes geometry (crossings, edge length) and knows none of this, so on complex systems it:

- **buries the pacemaker**: the rate-limiting step looks like every other box;
- **breaks cycles arbitrarily**: a loop is cut at a random point and "start" lands mid-diagram;
- **tangles feedback with flow**: inhibition and retry edges compete with the main path and bend it.

So say what matters, in this order: **semantics first** (flow, importance, rank, groups, roles), let ELK lay it out, then **pin the few things** that must sit somewhere specific.

## Semantic layer

Decide these before writing JSON.

| Question | Field | Values (default first) |
| --- | --- | --- |
| Which way does the story flow? | `layout.direction` | `TB`, `LR`, `BT`, `RL` |
| What must the eye find first? | `node.importance` | `normal`, `primary`, `secondary` |
| What opens or closes the story? | `node.rank` | `first`, `last`, integer ≥ 0 |
| What belongs together? | `groups[].kind`, `parent` | `boundary`, `zone`, `cluster` |
| Is this the path, or a reaction to it? | `edge.role` | `flow`, `feedback`, `async` |
| Does the source drive or block? | `edge.marker` | `arrow`, `inhibit` |

**Spine and flow axis.** Name the one path a reader should follow. `TB` suits hierarchies, decisions and state lifecycles. `LR` suits pipelines, request paths and timelines. Everything off the spine is a branch.

**Importance.** Mark 1–3 hubs `primary` (larger, halo, bold). Mark cofactors, logging and other context `secondary` (muted). If everything is primary, nothing is.

**Ordering and tiers.** `rank: "first"` / `"last"` holds a node at the start or end of the flow. Integers define tiers along the flow axis (0, 1, 2…), useful for client / service / data layers; give every node in a tiered diagram a tier. The order of `nodes` and `edges` in the JSON also matters: list them in narrative order, spine first.

**Boundaries.** A group is a claim: same process, network, trust zone or compartment. Use `boundary` for a hard edge (VPC, cell compartment), `zone` for a region or phase, `cluster` for loose affinity. Nest with `parent`; a node names only its innermost `group`.

**Flow vs feedback.** `role: "feedback"` marks retries, regulation and back-edges: drawn dashed, and given low priority so the spine stays straight. `role: "async"` marks queues and events: drawn dotted. `marker: "inhibit"` ends the edge in a bar (⊣) for "blocks" or "suppresses". An explicit `kind` (`default`, `dashed`, `dotted`) overrides the role's line style.

**Intentional pinning.** `pinned: true` plus `position` fixes a node exactly. Pin an anchor (the pacemaker, a cycle's entry, an off-spine regulator) and leave the rest to ELK.

## Syntax quick reference

```json
{
  "version": "0.1",
  "title": "Order Pipeline",
  "type": "architecture",
  "layout": { "direction": "TB", "edgeRouting": "orthogonal" },
  "groups": [{ "id": "backend", "label": "Backend", "kind": "boundary" }],
  "nodes": [
    { "id": "client", "label": "Client", "kind": "start", "rank": "first" },
    { "id": "api", "label": "Order API", "importance": "primary", "group": "backend" },
    { "id": "worker", "label": "Fulfilment Worker", "group": "backend" },
    { "id": "done", "label": "Shipped", "kind": "end", "rank": "last" }
  ],
  "edges": [
    { "id": "e_submit", "source": "client", "target": "api", "label": "POST /orders" },
    { "id": "e_queue", "source": "api", "target": "worker", "label": "enqueue", "role": "async" },
    { "id": "e_ship", "source": "worker", "target": "done", "label": "ship" },
    {
      "id": "e_pressure", "source": "worker", "target": "api", "label": "backpressure",
      "role": "feedback", "marker": "inhibit"
    }
  ]
}
```

**Document.** Required: `version` (`"0.1"`), `title`, `nodes`, `edges`. Optional: `id`, `type` (`flowchart`, `state-machine`, `architecture`, `agent-workflow`), `layout` (`direction`, `nodeSpacing` ≥ 8, `rankSpacing` ≥ 16, `edgeRouting`: `orthogonal` or `curved`), `theme`, `groups`.

**Nodes.** Required: `id`, `label`. `kind`: `process` (default), `start`, `end`, `decision`, `io`, `note`. Also `description`, `group`, `size`, `ports`.

**Edges.** Required: `id`, `source`, `target`. Optional: `label`, `role`, `marker`, `kind`, `sourceSide`, `targetSide`, `sourcePort`, `targetPort`, `waypoints`.

**IDs** match `^[a-zA-Z][a-zA-Z0-9_-]*$`, are unique within nodes, edges and groups, and should stay stable across edits so diffs stay clean.

### Coordinates are Cartesian, Y-up

**`+X` is right and `+Y` is UP.** This is the opposite of SVG and most canvas APIs. A larger `y` is higher on screen.

- `position` is the node's **top-left corner**. A node at `y: 200` with height 52 spans `y` 200 down to 148.
- To move a node up, add to `y`. In a `TB` diagram, later steps have **smaller** `y`.
- Auto-layout places nodes at positive `x` and `y`.
- `position` is honored only with `pinned: true`.

```json
{ "id": "api", "label": "Order API", "pinned": true, "position": { "x": 320, "y": 240 } }
```

**Pins do not push.** ELK lays out the graph, then pinned nodes are moved to their positions. Unpinned neighbors do not make room. Take starting coordinates from layout inspection, then adjust and re-check.

### Sides and waypoints

- `sourceSide` / `targetSide`: `north` (top), `south` (bottom), `east` (right), `west` (left). Set them only when the default route is poor, and check the render: giving both ends the same side can produce a looping detour.
- `waypoints`: ordered bend points, same Y-up coordinates. A last resort, since they do not follow nodes that move.

## Anti-patterns

| Don't | Why | Do instead |
| --- | --- | --- |
| Pin every node | Brittle, and hides which positions carry meaning | Pin a few anchors |
| Leave cross-boundary edges unlabeled | The crossing is usually the interesting part | Name the protocol, payload or condition |
| Signal importance with hex colors in `style` | Carries no meaning for agents and drifts | Use `importance` |
| Let back-edges set the main axis | The spine bends and the start moves | `role: "feedback"` |
| Mix several stories in one diagram | No spine survives it | Split by question |
| Trust metrics alone | Clean numbers can still read badly | Look at the render |

## Tooling

Agents: see [skills/glyph/SKILL.md](skills/glyph/SKILL.md) for the validate → render → inspect → patch loop.
