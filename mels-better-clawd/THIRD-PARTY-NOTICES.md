# Third-party notices

mels-better-clawd is MIT licensed (see `LICENSE`). The pictures it draws use the work of others, each under its own licence.

## Typst packages (in `render/packages/preview/`)

Copies of the packages published on [Typst Universe](https://typst.app/universe), so that a drawing needs no network. Their code is unchanged; only their README and contributing files are left out. Each folder holds its licence.

| Package | Version | Licence |
|---|---|---|
| [cetz](https://typst.app/universe/package/cetz) | 0.5.2, 0.3.4 | LGPL-3.0-or-later |
| [cetz-plot](https://typst.app/universe/package/cetz-plot) | 0.1.4 | LGPL-3.0-or-later |
| [fletcher](https://typst.app/universe/package/fletcher) | 0.5.8 | MIT |
| [oxifmt](https://typst.app/universe/package/oxifmt) | 1.0.0 | MIT OR Apache-2.0 |
| [oxifmt](https://typst.app/universe/package/oxifmt) | 0.2.1 | MIT-0 |

cetz 0.3.4 and oxifmt are there because the other packages import them. The LGPL-3.0 refers to the GPL-3.0, which is in [`render/packages/GPL-3.0.txt`](render/packages/GPL-3.0.txt). You may replace any of these folders with a version of your own: Typst reads them as source.

## Intelligent UI

The way a drawing reaches Typst (a root of its own, no network, the `theme` it is given) and `needed-width` in `render/draw.typ` come from [Intelligent UI](https://github.com/razorback16/cc-intelligent-ui) by razorback16. MIT:

> Copyright (c) 2026 razorback16
>
> Permission is hereby granted, free of charge, to any person obtaining a copy
> of this software and associated documentation files (the "Software"), to deal
> in the Software without restriction, including without limitation the rights
> to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
> copies of the Software, and to permit persons to whom the Software is
> furnished to do so, subject to the following conditions:
>
> The above copyright notice and this permission notice shall be included in all
> copies or substantial portions of the Software.
>
> THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
> IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
> FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
> AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
> LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
> OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
> SOFTWARE.
