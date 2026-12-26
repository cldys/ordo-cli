import { lstat, mkdtemp, rename, rmdir, unlink, writeFile } from 'node:fs/promises'
import { dirname, join, relative } from 'node:path'
import { isDeepStrictEqual } from 'node:util'
import { directory, message, original, type Root } from '../init/paths.ts'
import { ordoGroup } from '../integrations/skills.ts'
import { latest, snapshot, type Snapshot } from './packages.ts'
import { externalSources, parents, plan, stagePrefix, type Item, type Plan } from './plan.ts'

function unchanged(actual: unknown, expected: unknown, path: string) {
  if (!isDeepStrictEqual(actual, expected)) throw new Error(`${path} 在检查后发生变化`)
}

async function discard(base: Root, path: string, before: Snapshot) {
  // Only names in a verified release are eligible. Never recursively remove a user directory.
  for (const [key, file] of before.files) {
    const target = join(path, key)
    unchanged(await original(base, target, false), file, target)
    await unlink(join(base.root, target))
  }
  const deepestFirst = [...before.directories].sort(([a], [b]) => b.length - a.length)
  for (const [key, ino] of deepestFirst) {
    const target = join(path, key)
    unchanged((await directory(base, target))?.ino, ino, target)
    await rmdir(join(base.root, target))
  }
}

async function publish(base: Root, ids: Map<string, number>, item: Item, signal: AbortSignal) {
  const { path, name, before, files } = item
  const target = join(base.root, path)
  unchanged(await parents(base), ids, ordoGroup)
  signal.throwIfAborted()
  const staging = await mkdtemp(join(base.root, ordoGroup, stagePrefix(name)))
  const stage = relative(base.root, staging)
  const inode = (await lstat(staging)).ino
  const incoming = join(stage, 'new')
  const backup = join(stage, 'old')
  async function guard() {
    unchanged(await parents(base), ids, ordoGroup)
    unchanged((await directory(base, stage))?.ino, inode, stage)
  }

  let parked = false
  try {
    let prepared: Snapshot | undefined
    if (files) {
      for (const [key, bytes] of files) {
        signal.throwIfAborted()
        await guard()
        const file = join(incoming, key)
        await directory(base, dirname(file), true)
        await writeFile(join(base.root, file), bytes, { flag: 'wx' })
      }
      prepared = await snapshot(base, incoming, name)
      if (!prepared || !latest(name, prepared)) throw new Error(`暂存内容无法核实 ${incoming}`)
      const notices = await externalSources(base, name, path)
      if (notices.length) throw new Error(notices.join('，'))
    }

    await guard()
    unchanged(await snapshot(base, path, name), before, path)
    signal.throwIfAborted()
    if (before) {
      unchanged(await directory(base, backup), undefined, backup)
      await rename(target, join(base.root, backup))
      parked = true
      unchanged(await snapshot(base, backup, name), before, backup)
    }
    if (prepared) {
      await guard()
      unchanged(await snapshot(base, incoming, name), prepared, incoming)
      unchanged(await directory(base, path), undefined, path)
      signal.throwIfAborted()
      await rename(join(base.root, incoming), target)
    }

    await guard()
    unchanged(await snapshot(base, path, name), prepared, path)
    if (before) {
      unchanged(await snapshot(base, backup, name), before, backup)
      signal.throwIfAborted()
      // Complete cleanup without interrupting a partially removed backup.
      parked = false
      await discard(base, backup, before)
    }
    await guard()
    await rmdir(staging)
  } catch (error) {
    let recovery = '请保留现场并核对原件'
    if (parked) {
      try {
        await guard()
        unchanged(await snapshot(base, backup, name), before, backup)
        unchanged(await directory(base, path), undefined, path)
        await rename(join(base.root, backup), target)
        unchanged(await snapshot(base, path, name), before, path)
        recovery = '已恢复原件，请核对暂存内容'
      } catch (restoreError) {
        recovery += '，未能确认恢复结果 ' + message(restoreError)
      }
    }
    throw new Error(`${message(error)}\n${recovery}  ${target}  ${staging}`)
  }
}

export async function apply(p: Plan, signal: AbortSignal, done: string[]) {
  if (p.problems.length || !p.items.some(item => item.action !== 'skip')) return
  unchanged(await plan(p.command, p.name), p, ordoGroup)
  signal.throwIfAborted()
  await directory(p.base, ordoGroup, true)
  const ids = await parents(p.base)
  for (const [path, ino] of p.ids) unchanged(ids.get(path), ino, path)
  for (const item of p.items) {
    if (item.action === 'skip') continue
    await publish(p.base, ids, item, signal)
    done.push(item.path)
  }
}
