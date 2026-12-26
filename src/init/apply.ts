import { open, link, lstat, mkdtemp, rename, rmdir, unlink, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { isDeepStrictEqual } from 'node:util'
import { ordoGroup } from '../integrations/skills.ts'
import { checkMove, moveSkill } from './migration.ts'
import { checkRoot, directory, original, type Original } from './paths.ts'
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
    const snapshots = new Map<string, Original>()
    const moves = actions.filter(a => a.kind === 'move')
    for (const a of actions) {
      if (a.kind === 'skip' && a.before) snapshots.set(a.path, a.before)
    }
    try {
      let group = moves[0]?.group
      for (const move of moves) await checkMove(base, move, move.group)
      if (moves.length && group === undefined) group = (await directory(base, ordoGroup, true))?.ino
      for (const [i, a] of pending.entries()) {
        signal?.throwIfAborted()
        await checkStage()
        if (a.kind === 'move') {
          await moveSkill(base, a, snapshots, group, signal)
          done.push(a.path)
          continue
        }
        const move = moves.find(item => a.path.startsWith(item.from + '/'))
        if (move) await checkMove(base, move, group)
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
          if (move) await checkMove(base, move, group)
          if (!isDeepStrictEqual(await original(base, a.path), a.before)) {
            throw new Error(`${a.path} 在写入前发生变化，请重新核对`)
          }
          signal?.throwIfAborted()
          if (a.before) {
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
        snapshots.set(a.path, { dev: staged.dev, ino: staged.ino, bytes: a.bytes,
          mode: a.before?.mode ?? (staged.mode & 0o7777), nlink: 1 })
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
