// The cases of shared code run twice, in a session of the desktop app and in one of the terminal.
import { test as once } from 'claude-code/testing'

type Home = 'desktop' | 'terminal'

// where the case now running has its session
export let SURFACE: Home = 'desktop'

// takes what `test` takes: a name, options or none, and the case
const on = (homes: readonly Home[]) =>
  ((name: string, ...rest: unknown[]) => {
    const run = rest.pop() as (...given: unknown[]) => unknown
    for (const home of homes)
      (once as (...given: unknown[]) => void)(`${name} (${home})`, ...rest, (...given: unknown[]) => {
        SURFACE = home
        return run(...given)
      })
  }) as unknown as typeof once
export const test = on(['desktop', 'terminal'])
export const terminalTest = on(['terminal'])
export const desktopTest = on(['desktop'])
