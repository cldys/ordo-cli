import { open, link, lstat, mkdtemp, rename, rmdir, unlink, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { isDeepStrictEqual } from 'node:util'
import { checkRoot, directory, original } from './paths.ts'
import { recheck, type Plan } from './plan.ts'

interface RootChecks {
  beforeWrite(): Promise<void>
  verifyRoot(): Promise<void>
}

export async function apply(p: Plan, signal?: AbortSignal, done: string[] = [], checks?: RootChecks) {
  const { base, actions } = p
  const pending = actions.filter(a => a.kind !== 'skip')
  await checkRoot(base)
  await recheck(p)
  signal?.throwIfAborted()
  if (pending.length) {
    await checks?.beforeWrite()
    signal?.throwIfAborted()
    await directory(base, '.ordo', true)
    const stage = await mkdtemp(join(base.root, '.ordo/.init-'))
    const identity = await lstat(stage)
    const checkStage = async () => {
      const stat = await directory(base, stage.slice(base.root.length + 1))
      if (stat?.ino !== identity.ino) throw new Error(`暂存区已改变 ${stage}`)
    }
    try {
      for (const [i, a] of pending.entries()) {
        signal?.throwIfAborted()
        await checkStage()
        const tmp = join(stage, String(i))
        const target = join(base.root, a.path)
        const parent = dirname(a.path)
        if (parent !== '.') await directory(base, parent, true)
        const handle = await open(tmp, 'wx')
        const staged = await handle.stat()
        let exists = true
        try {
          try {
            await writeFile(handle, a.bytes)
            if (a.before) await handle.chmod(a.before.mode)
          } finally {
            await handle.close()
          }
          await checkStage()
          if ((await lstat(tmp)).ino !== staged.ino) throw new Error(`暂存文件已改变 ${tmp}`)
          if (!isDeepStrictEqual(await original(base, a.path), a.before)) {
            throw new Error(`${a.path} 在写入前发生变化，请重新核对`)
          }
          signal?.throwIfAborted()
          if (a.kind === 'merge') {
            await rename(tmp, target)
            exists = false
          } else {
            await link(tmp, target)
          }
          done.push(a.path)
        } finally {
          if (exists) {
            await checkStage()
            if ((await lstat(tmp)).ino !== staged.ino) throw new Error(`暂存文件已改变 ${tmp}`)
            await unlink(tmp)
          }
        }
      }
    } finally {
      await checkStage()
      await rmdir(stage)
    }
  }
  signal?.throwIfAborted()
  await checkRoot(base)
  await checks?.verifyRoot()
  await recheck(p, true)
  signal?.throwIfAborted()
}
