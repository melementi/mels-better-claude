// The page of one drawing (hooks/terminal/typst.ts). What stands before this text sets the measures and colours of the
// session: `room-w`, `room-h` (the most a drawing takes) and `cell-h` in pt, `is-dark`, `bg`, `fg`; what follows is
// `#show-drawing("<source>")`. One cell of the terminal is 6.6pt wide, so 11pt text is as large as the terminal's own.
#let cell-w = 6.6pt
#let theme = (
  dark: is-dark,
  fg: fg,
  bg: bg,
  muted: if is-dark { rgb("#a0a0a0") } else { rgb("#666666") },
  link: if is-dark { rgb("#6cb2f5") } else { rgb("#0451a5") },
  border: if is-dark { rgb("#5a5a5a") } else { rgb("#b4b4b4") },
  accent: rgb("#d77757"),
  code-bg: if is-dark { rgb("#2d2d2d") } else { rgb("#ececec") },
  red: if is-dark { rgb("#f07171") } else { rgb("#c93434") },
  green: if is-dark { rgb("#6cc08b") } else { rgb("#23864a") },
  blue: if is-dark { rgb("#6fa8dc") } else { rgb("#2f6fb0") },
  yellow: if is-dark { rgb("#dcb862") } else { rgb("#a87400") },
  orange: if is-dark { rgb("#e8935f") } else { rgb("#c4602b") },
  purple: if is-dark { rgb("#a99be8") } else { rgb("#6d5cc0") },
  text-size: 11pt,
  sans: ("Inter", "Segoe UI", "Helvetica Neue", "Noto Sans", "Liberation Sans", "DejaVu Sans", "DejaVu Sans Mono"),
  mono: "DejaVu Sans Mono",
  width: room-w - 2 * cell-w,
  height: room-h - cell-h,
)
#let theme = theme + (palette: (theme.blue, theme.orange, theme.green, theme.red, theme.purple, theme.yellow), page-width: theme.width)

#set page(width: auto, height: auto, margin: 0pt, fill: none)
#set text(font: theme.sans, size: theme.text-size, fill: fg, hyphenate: false, lang: "en")
#set line(stroke: fg)
#set table(stroke: 0.7pt + theme.border)
#set grid.hline(stroke: fg)
#set grid.vline(stroke: fg)

// The packages draw in black on white unless told otherwise. On this page black is the text colour and white the
// background, so a drawing that names no colour shows on both themes; the dotted lines behind bars are fainter
#let is-ink(paint) = type(paint) == color and rgb(paint.opacify(100%)) == rgb(black)
#let is-paper(paint) = type(paint) == color and rgb(paint.opacify(100%)) == rgb(white)
// the shades of red that cetz-plot gives bars and slices, light to dark: here the colours of the theme in turn
#let reds = ("FFCCCC", "FF9999", "FF6666", "FF3333", "CC0000").map(rgb)
#let ink(paint) = {
  if paint == auto { return fg }
  if type(paint) != color { return paint }
  if not (is-ink(paint) or is-paper(paint)) { return paint }
  let to = if is-ink(paint) { fg } else { bg }
  to.transparentize(100% - paint.components().last())
}
#let recolour(it, bare: none) = {
  let s = it.at("stroke", default: none)
  let f = it.at("fill", default: none)
  // a shape of Typst's own that names neither has a black line
  if s == auto { s = if f == none { bare } else { none } }
  let to = (:)
  if type(s) == stroke {
    let paint = if type(s.dash) == dictionary and "dot" in s.dash.array and (s.paint in (auto, gray) or is-ink(s.paint)) { theme.border } else { ink(s.paint) }
    if paint != s.paint {
      to.stroke = stroke((paint: paint, thickness: s.thickness, cap: s.cap, join: s.join, dash: s.dash, miter-limit: s.miter-limit))
    }
  }
  if f in reds {
    to.fill = theme.palette.at(reds.position(c => c == f))
    to.stroke = none
  }
  // a black fill is an arrow's head; a black shape with a line of another colour is meant
  if is-paper(f) or (is-ink(f) and (type(s) != stroke or s.paint == auto or is-ink(s.paint))) { to.fill = ink(f) }
  to
}
#let redrawn(make, body, bare: none) = it => {
  let to = recolour(it, bare: bare)
  if to.len() == 0 { return it }
  let args = it.fields()
  let inner = args.remove(body, default: none)
  if type(inner) == array { make(..args, ..to, ..inner) } else { make(..args, ..to, inner) }
}
#show curve: redrawn(curve, "components")
#show polygon: redrawn(polygon, "vertices", bare: 1pt + black)
#show rect: redrawn(rect, "body", bare: 1pt + black)
#show circle: redrawn(circle, "body", bare: 1pt + black)
#show ellipse: redrawn(ellipse, "body", bare: 1pt + black)
#show box: redrawn(box, "body")
// cetz-plot sets the numbers of an axis as math, in a serif letter
#show math.equation.where(block: false): it => {
  if it.body.func() == text and it.body.text.contains(regex("^[-−0-9.,]+$")) { text(font: theme.sans, weight: "regular", it.body.text) } else { it }
}

// The width that `c` needs when laid out in `w`: more only where a part of a fixed size is wider (needed-width of
// Intelligent UI, MIT, see THIRD-PARTY-NOTICES.md)
#let needed-width(c, w, depth: 0) = {
  if type(c) != content { return 0pt }
  let free = measure(c).width
  if free <= w { return free }
  if calc.abs((measure(c, width: w).height - measure(c, width: free).height).pt()) < 0.01 { return free }
  if depth >= 1 { return w }
  let f = c.fields()
  let kids = if "children" in f { f.children } else if "child" in f { (f.child,) } else if "body" in f { (f.body,) } else { () }
  kids.fold(w, (acc, k) => calc.max(acc, needed-width(k, w, depth: depth + 1)))
}

// The drawing on a card of whole cells: no wider and no taller than the room, made smaller where it must be, never larger
#let show-drawing(source) = context {
  let drawing = {
    show pagebreak: none
    show colbreak: none
    eval(source, mode: "markup", scope: (theme: theme))
  }
  let (w, h) = (theme.width, theme.height)
  // never nothing, for a drawing with nothing in it
  let wide = calc.max(1pt, needed-width(drawing, w))
  let laid = block(width: wide, drawing)
  let high = calc.max(1pt, measure(laid).height)
  let k = calc.min(1, w / wide, h / high)
  let cells(v, cell) = calc.ceil(v / cell - 0.01) * cell
  block(
    width: cells(wide * k + 2 * cell-w, cell-w),
    height: cells(high * k + cell-h, cell-h),
    fill: bg, radius: 4pt, clip: true,
    align(center + horizon, scale(k * 100%, reflow: true, laid)),
  )
}
