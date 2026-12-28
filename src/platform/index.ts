import { createUtoolsAdapter } from './utoolsAdapter'
import { createDesktopAdapter } from './desktopAdapter'
import type { PlatformAdapter } from '../types/riji'

function detectPlatform(): PlatformAdapter {
  if (typeof window !== 'undefined' && window.utools) {
    return createUtoolsAdapter()
  }
  return createDesktopAdapter()
}

export const platform: PlatformAdapter = detectPlatform()
