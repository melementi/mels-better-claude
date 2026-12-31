// An image file as a PNG that fits a box (hooks/terminal/typst.ts), its first frame where it moves. What stands before this
// text sets `file`, `max-w` and `max-h` (pixels as pt, at 72 to the inch) and `grow`, how much larger than its own size it
// may be drawn.
#set page(width: auto, height: auto, margin: 0pt, fill: none)
#context {
  let own = measure(image(file))
  image(file, width: own.width * calc.min(grow, max-w / own.width, max-h / own.height))
}
