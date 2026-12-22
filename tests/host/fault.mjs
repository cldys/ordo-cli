// Loaded only by a child process in disposable fault-injection tests.
import fs from 'node:fs/promises'
import { syncBuiltinESMExports } from 'node:module'
import { join } from 'node:path'

const target = join(process.cwd(), process.env.FAULT_FILE)
const kind = process.env.FAULT_KIND
for (const name of ['link', 'rename', 'writeFile']) {
  const actual = fs[name]
  fs[name] = async (...args) => {
    const [tmp, path] = args
    if (name === 'writeFile') {
      if (kind === 'short' && typeof tmp.fd === 'number') {
        await actual(tmp, 'partial', args[2])
        throw new Error('simulated write failure')
      }
      if (kind === 'edit' && typeof tmp.fd === 'number' && args[1].includes('ordo:init:')) {
        await actual(target, '外部修改')
      }
    } else if (path === target) {
      if (kind === 'stop') process.kill(process.pid, 'SIGKILL')
      if (kind === 'interrupt') {
        process.kill(process.pid, 'SIGINT')
        await new Promise(resolve => setTimeout(resolve, 50))
      }
      if (kind === 'failure') throw new Error('simulated publish failure')
      if (kind === 'linked') {
        await actual(...args)
        process.kill(process.pid, 'SIGKILL')
      }
    }
    return actual(...args)
  }
}
syncBuiltinESMExports()
