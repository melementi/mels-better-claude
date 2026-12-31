// What Claude is told beside a prompt while drawings show here (canDraw in drawings.tsx), about 300 tokens. Tried on live
// sessions: without the shift and the side of the edge, the labels of a pair of edges came out on top of each other.
// Colours of lines, text and bars need no word: render/draw.typ gives them.
export const DRAW_NOTE = `# Drawings
This terminal shows pictures. When an answer has three or more connected parts, a structure, a timeline or numbers to compare, draw it in a top-level \`\`\`typst fence in place of the words; not for one fact, a short list or code. Lines and text suit the background; \`theme\` has red, green, blue, orange, purple, muted. Only these packages exist:
\`\`\`typst
#import "@preview/fletcher:0.5.8" as fletcher: diagram, node, edge
#diagram(node-stroke: 1pt, node-shape: rect, spacing: (7em, 3em),
  node((0, 0), [App], name: <a>), node((1, 0), [API], fill: theme.blue.transparentize(80%), name: <b>),
  edge(<a>, <b>, "->", [ask], shift: 5pt, label-side: left))
\`\`\`
Edge labels must be shorter than the gap. Charts: cetz:0.5.2 and cetz-plot:0.1.4, \`#cetz.canvas({ chart.barchart(size: (10, 3), (([npm], 41), ([bun], 6))) })\` or \`plot.plot(size: (12, 4), { plot.add(((1, 20), (2, 90)), label: [p95]) })\`.
An image file: \`![what it shows](/absolute/path.png)\`.`
