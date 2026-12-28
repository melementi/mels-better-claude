import { atom, read, update } from 'claude-code'
import type { EngineInterface, RenderInput, Next } from 'claude-code'

import { NAME } from '../name'
import { backdropNamed, backdropSvg, liveScene } from './backdrops'
import { overShader } from './moving'
import { readTuning } from '../shared/tuned'
import { keep } from '../shared/view-hooks'
import { tintShade } from '../shared/colour'
import { readStored, holdStored } from '../shared/view'
import { live } from '../shared/live'
import type { BackdropName, ViewPrefs } from '../../types'

// The backdrop behind the desktop app's window, and the shade of a pane's page.

const view = atom({ plugin: 'mels-better-clawd', key: 'view' } as const, null as ViewPrefs | null)

export async function backdropOf($: EngineInterface): Promise<BackdropName> {
  return ((await read($, view)) ?? (await readStored($))).backdrop
}

// The theme lasts as long as the mod stays loaded, so each session start sets it. Off sets nothing there: a clear would
// take another mod's theme with it
export async function showBackdrop($: EngineInterface) {
  const name = await backdropOf($)
  // the picture is dark or light whatever the person's mode, so the app's text follows it
  const picture = backdropNamed(name)
  if (picture) await $.theme.set({ backdrop: { scene: name, glass: picture.glass }, overrideColorScheme: picture.window })
}

export async function setBackdrop($: EngineInterface, name: BackdropName) {
  const kept = await readStored($)
  let next = kept
  await update($, view, held => (next = { ...(held ?? kept), backdrop: name }))
  // a /clear or a /resume wipes the session's own copy: what is read then is the choice made now, not the one at load
  holdStored(next)
  await keep($, next, held => ({ ...held, backdrop: name }))
  // the person asked for none, so the session's theme goes
  if (name === 'off') await $.theme.clear()
  else await showBackdrop($)
}

// the shade of a pane's page, for the words in a model's colour: a picture behind the app says which, else the tint
export async function appShade($: EngineInterface): Promise<'light' | 'dark'> {
  return backdropNamed(await backdropOf($))?.window ?? tintShade()
}

export async function drawBackdrop($: EngineInterface, e: RenderInput<'Backdrop'>, next: Next<'ui.render', RenderInput<'Backdrop'>>) {
  const picture = backdropNamed(e.props.scene)
  if ((e.surface !== 'desktop' && e.surface !== 'mobile') || e.props.plugin !== NAME || !picture) return next(e)
  const { Shader, Svg } = $.ui.resolve(e)
  const { flags } = await readTuning($)
  if (!flags.motion || flags.plain) return <Svg source={backdropSvg(e.props.scene)} alt={picture.about} />
  return overShader(Shader, liveScene(e.props.scene), <Svg isInteractive source={backdropSvg(e.props.scene, true)} alt={picture.about} />)
}

// the theme as it was last set: a pane's page is light with a light one, where no picture says
export const holdTheme = (value: unknown) => void (live.isLight = /light/i.test(String(value ?? 'dark')))
