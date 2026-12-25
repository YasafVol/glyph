# Position Is Meaning: Why Diagrams Need Semantic Pinning and an Agent-First Loop

Ask an auto-layout engine to draw glycolysis and it may put glucose, the molecule the pathway starts from, in the middle of the page. ELK did exactly that to us. The graph was correct and no boxes overlapped, but nobody would use the result to teach the pathway.

Glyph is our attempt to fix this. It's a diagram editor and library built on one JSON file, in which position is something you can state on purpose. This post covers why we think that matters, what happened when we tested it on two biochemical pathways, and what changes when an AI agent can look at what it drew.

## The false dichotomy

Diagram tools tend to come in two families.

**Freehand canvases** such as Excalidraw and Miro are great for human spatial intuition. You drag the important thing to the middle and the side concerns to the edge. But the file records shapes and coordinates, so moving a box for emphasis and nudging it by accident look the same in a git diff. An agent editing that file has to do geometry when it should be thinking about your system.

**Auto-layout DSLs** such as Mermaid and Graphviz have the opposite strengths. The source is short, diffs are readable, and language models write it fluently. The engine then picks positions by minimizing things like edge crossings and edge length. It doesn't know which step is rate-limiting, or that your graph is a cycle people have drawn as a ring for decades. There are layout hints, but you end up coaxing the engine toward a picture rather than telling it what you mean.

So you can have a layout that carries meaning or a source file that does. We wanted both in the same file.

## Spatial placement is semantic, not syntactic

Readers take meaning from space before they read a label. What comes first seems to happen first, what sits in the middle seems important, and things that share a box seem to belong together.

That makes these moves claims about the system:

- Putting a node on the central spine says it is part of the main story.
- Marking an enzyme `primary` says to look here first.
- Moving allosteric feedback to an outer rail says it regulates the path without being a step in it.
- Drawing a hard boundary says that crossing this line matters.

If they are claims, they belong in the source, where a reader, a reviewer and an agent can all see them. Glyph has fields for them: `importance`, `rank`, edge `role` and `marker`, group `kind`, and, when a node must sit somewhere specific, `pinned: true` with a `position`.

The order matters. Declare semantics first, let ELK lay out the graph, then pin what still needs to be somewhere in particular.

## Proof from biochemistry: same graph, different comprehension

Metabolic pathways make a good stress test. They have a strong conventional shape, dense regulation and real compartments. We built two pairs of diagrams, and within each pair the nodes, edges and labels are identical. Only the semantic, layout and routing fields differ.

### Glycolysis and pyruvate fate

Here is what plain left-to-right auto-layout did with [15 nodes and 18 edges](../examples/glycolysis-unpinned.glyph.json):

- `High ATP` and `AMP / F2,6BP`, both regulators, took the far-left column where the story should begin.
- `Glucose-6-P` landed to the left of both `Glucose` and `Hexokinase`, so the first reaction reads backwards.
- PFK-1, the pathway's key control point, looked like every other box.
- The `ATP -> ADP` and `inhibits` labels between hexokinase and G6P overlapped.

The engine did nothing wrong. G6P inhibits hexokinase, so the two form a loop. Every edge looked the same, so ELK had no way to know which one to treat as the way back.

[The revised version](../examples/glycolysis-pinned.glyph.json) tells it. These are real excerpts:

```json
{
  "id": "pfk1",
  "label": "PFK-1 (Rate-Limiting)",
  "kind": "process",
  "importance": "primary",
  "group": "cytosol",
  "pinned": true,
  "position": { "x": 1018, "y": 220 }
}
```

```json
{
  "id": "e15",
  "source": "atp",
  "target": "pfk1",
  "label": "inhibits",
  "kind": "dashed",
  "role": "feedback",
  "marker": "inhibit",
  "sourceSide": "west",
  "targetSide": "north"
}
```

```json
"groups": [
  { "id": "cytosol", "label": "Cytosol", "kind": "boundary" },
  { "id": "mitochondria", "label": "Mitochondria", "kind": "boundary" }
]
```

Now the catalytic spine runs left to right from glucose to pyruvate, then across a visible Cytosol/Mitochondria boundary. ATP sits above the spine and AMP below it. Inhibition ends in a bar (⊣) instead of an arrowhead. Glyph's inspector reports zero node overlaps, zero label overlaps and one edge crossing.

Six of the 15 nodes are pinned: PFK-1, pyruvate, lactate, ATP, AMP and citrate. To see what the pins contributed, we removed them along with the manual edge routing and laid the graph out again. **The spine survived.** Marking feedback as feedback, plus `rank: "first"` on glucose, was enough to put the reactions back in order. What we lost was the finer placement: ATP and AMP drifted back in front of G6P, lactate moved past LDH, and one label overlap returned.

So semantics fixed the order of the story, and pins fixed the composition. If you're reaching for a pin to correct the reading order, you probably have an edge with the wrong role.

### The TCA cycle and ETC coupling

The Krebs cycle is harder, because its shape *is* the lesson: oxaloacetate comes back around to meet the next acetyl-CoA.

A layered engine has no way to say that. It arranges nodes in ranks, so it has to cut every cycle somewhere. ELK cut [ours](../examples/tca-cycle-unpinned.glyph.json) between isocitrate dehydrogenase and α-ketoglutarate, then stacked everything into a ladder that renders at `891 × 2346`. The eight-step cycle became a column. Two consecutive steps ended up at opposite ends of it, joined by one very long edge, and acetyl-CoA entered more than halfway down.

[The pinned version](../examples/tca-cycle-pinned.glyph.json) renders at `1576 × 762`, and it's a ring. Acetyl-CoA enters from the left at citrate synthase, carbon flows clockwise, and the regulators sit inside the loop with the enzymes they act on around them.

The best placement is on the right-hand side:

```json
{ "id": "sdh", "label": "SDH / Complex II", "importance": "primary",
  "group": "mito_matrix", "pinned": true, "position": { "x": 380, "y": -90 } },
{ "id": "etc", "label": "ETC / OXPHOS", "importance": "primary",
  "group": "inner_membrane", "pinned": true, "position": { "x": 700, "y": -40 } }
```

<sub>Excerpt: `kind` and `description` omitted.</sub>

Succinate dehydrogenase belongs to both systems: it catalyzes a step of the cycle and it is Complex II of the electron transport chain. Placing it directly across from `ETC / OXPHOS`, at the edge of the inner-membrane box, shows that coupling at a glance. In the ladder, the two are about 1,200 units apart.

This time semantics alone didn't get us there. Without the pins, the same annotated file flattens into a strip about 4,200 units wide. We pinned all 16 nodes, which breaks our own advice to pin only a few anchors. A layered engine can't draw a ring, so we had to. We'd rather write `"shape": "cycle"` and pin one node, but Glyph can't do that yet.

## Making AI agents first-class citizens

Models are good at describing systems and unreliable at diagramming them. We think the workflow deserves much of the blame. An agent typically writes diagram source, declares success and never sees the result. It gets no signal that a label is buried or that the first step landed in the middle. We wouldn't expect a person to draw well blindfolded either.

Glyph gives the agent three things.

**A vocabulary.** `GLYPH.md` explains what the spatial fields mean and when to use them. `SKILL.md` turns that into a procedure: name the hubs, the spine, the boundaries and the feedback edges *before* writing any JSON.

**A DOM-free JS/TS library.** One call validates, lays out, renders and inspects a document, with no browser involved:

```ts
const { svg, png, inspection } = await analyzeDocument(source, {
  includePng: true,
});
```

**A stdio MCP server** over the same functions:

| Tool | What the agent gets back |
| --- | --- |
| `glyph_validate` | Structured diagnostics |
| `glyph_render` | SVG and an inline PNG it can look at |
| `glyph_inspect` | Node coordinates, overlaps, crossings and other layout issues |
| `glyph_guide` | The spatial semantics guide |

By "zero-install" we mean there's no CLI to put on your path and no editor to keep running. It isn't magic: today you need a Glyph checkout with its npm dependencies, and your MCP client starts the server from there.

Coordinates from `glyph_inspect` are canonical and Y-up, the same system `position` uses. An agent can read a node's location, change it and write it back without converting anything. The loop is **validate → render → inspect → patch**.

### Why the agent needs numbers and pictures

Overlap counts are cheap and precise, and they aren't enough. Our own examples prove it. In the pinned TCA diagram the inspector reports zero label overlaps, yet a few labels are partly hidden behind the nodes their edges connect to, a case it deliberately doesn't count. In the pinned glycolysis diagram, the long citrate-to-PFK-1 feedback rail currently runs outside the exported image and gets cropped. No metric flagged it. We found it by looking at the PNG.

That's why `glyph_render` returns an image and not just a success message. The numbers tell an agent where to look, and the picture tells it whether the diagram works.

### One file, two kinds of editor

The human and the agent both work on the same `.glyph.json`. You drag PFK-1 to where it belongs, and the file records a pin. The agent adds a regulator, marks its edge as feedback, and leaves your pin alone because the pin is visibly intentional. IDs are stable, so the diff shows a new node and a new edge rather than a reshuffled drawing.

There's no export step where meaning gets lost, and no second copy to drift. You review the agent's change as you would any other pull request.

## What's next

The goal is Excalidraw-grade tactile speed on top of a canonical semantic AST. Dragging should feel immediate, and what it leaves behind should be a statement someone else can read.

The two pathways gave us a clear list of what's missing:

- **Cycles as a concept**, so a ring takes one declaration instead of 16 pins.
- **Pins that push.** Today, unpinned neighbors don't make room for a pinned node.
- **Sharper inspection** that catches hidden labels and cropped edges before a human does.
- **Gestures that capture intent**, so pulling a node off the spine can suggest a role as well as a coordinate.

Auto-layout is still the right default, and most nodes don't need you to have an opinion about where they go. But some do, and when you have that opinion, it's part of what the diagram says. It should be in the file.

*Glyph is MIT-licensed. Try the [live demo](https://glyph-diagrams.pages.dev) or browse the [source and examples](https://github.com/YasafVol/glyph).*
