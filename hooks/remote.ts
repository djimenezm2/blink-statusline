import type { EngineInterface } from 'claude-code'

/** Tell whether the person is in another computer, connected to this one over SSH */
export async function isRemote($: EngineInterface): Promise<boolean> {
  if (await $.env.get('TMUX')) {
    // A session of tmux can be older or newer than the connection, and tmux knows the one in use
    const { stdout } = await $.process.run(['tmux', 'show-environment', 'SSH_CONNECTION'], { timeoutMs: 5000 }).catch(() => ({ stdout: '' }))
    if (stdout.trim() !== '') return stdout.startsWith('SSH_CONNECTION=')
  }
  return Boolean(await $.env.get('SSH_CONNECTION'))
}
