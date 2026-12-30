import type { SessionPromptCache } from 'claude-code'

// The desktop's values that several files change (shared/live.ts holds those of both apps).
export const desk = {
  // when the second timer last read the context
  ctxReadAt: -Infinity,
  // the auto-compact window is to be read anew
  isLimitDue: true,
  // whether a desktop draws the context figure, and the prompt cache's
  isCtxDrawn: false,
  isCacheDrawn: false,
  // a desktop has drawn the footer, so sudo goes to the status line beside it
  isFooterDrawn: false,
  // the prompt cache as the engine last told it
  cacheRead: undefined as SessionPromptCache | undefined,
  // set while the Context pane is drawn, cleared when it closes
  isCtxPaneOpen: false,
}
