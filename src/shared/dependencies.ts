export interface BrowserDependencies {
  skill: 'ready' | 'missing' | 'disabled' | 'unknown'
  cli: 'ready' | 'missing' | 'unknown'
}

export function browserReady(result: BrowserDependencies) {
  return result.skill === 'ready' && result.cli === 'ready'
}
