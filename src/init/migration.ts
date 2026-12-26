import { rename } from 'node:fs/promises'
import { join } from 'node:path'
import { isDeepStrictEqual } from 'node:util'
import { ordoGroup, projectSkills, skillBase } from '../integrations/skills.ts'
import { directory, message, original, type Original, type Root } from './paths.ts'
import { checkExtras } from './skills.ts'

export interface SkillMove {
  kind: 'move'
  from: string
  path: string
  source: number
  parent: number
  group?: number
}

// Match known names only. A missing destination and an occupied empty directory
// have different meanings when a move is pending.
export async function projectLayout(base: Root, targets: ReadonlySet<string>, conflicts: Set<string>) {
  const paths = new Map([...targets].map(path => [path, path]))
  const moves: SkillMove[] = []
  const ambiguous = new Set<string>()
  for (const name of projectSkills) {
    const from = join(skillBase, name)
    const path = join(ordoGroup, name)
    if (!targets.has(path + '/SKILL.md')) continue
    try {
      if (await original(base, ordoGroup + '/SKILL.md')) throw new Error(`技能分组不能声明技能 ${ordoGroup}/SKILL.md`)
      const old = await directory(base, from)
      if (!old) continue
      if (await directory(base, path)) throw new Error(`${from} 和 ${path} 同时存在，请保留原件并核对来源`)
      const entries = [...targets].filter(key => key.startsWith(path + '/'))
      let present = false
      for (const key of entries) {
        const file = await original(base, from + key.slice(path.length))
        if (file) present = true
      }
      if (!present) throw new Error(`${from} 中没有可识别的技能文件，无法迁移至 ${path}`)
      const parent = await directory(base, skillBase)
      if (!parent) throw new Error(`${skillBase} 在检查期间发生变化`)
      moves.push({ kind: 'move', from, path, source: old.ino, parent: parent.ino,
        group: (await directory(base, ordoGroup))?.ino })
      for (const key of entries) paths.set(key, from + key.slice(path.length))
    } catch (error) {
      conflicts.add(message(error))
      ambiguous.add(name)
    }
  }
  return { paths, moves, ambiguous }
}

// Inspect the resulting text: the managed block is already updated, while
// user-owned references outside it must never be rewritten automatically.
export function checkLegacyReferences(path: string, finalText: string, problems: Set<string>) {
  const local = /(?<![\w./~-])(?:\.\/)?(\.agents\/skills\/([\w-]+)(?:\/[\p{L}\w./-]*)?)(?![\w/-]|\.[\p{L}\w/-])/gu
  for (const [, ref, name] of finalText.matchAll(local)) {
    if (!projectSkills.includes(name)) continue
    const replacement = ref.replace(skillBase, ordoGroup)
    problems.add(`${path} 中的自定义引用 ${ref} 需要改为 ${replacement}`)
  }
}

export async function checkMove(base: Root, move: SkillMove, group: number | undefined) {
  const { from, path, parent, source } = move
  if ((await directory(base, skillBase))?.ino !== parent || (await directory(base, from))?.ino !== source ||
      (await directory(base, ordoGroup))?.ino !== group || await original(base, ordoGroup + '/SKILL.md') ||
      await directory(base, path)) throw new Error(`${from} 或 ${path} 在迁移前发生变化`)
}

export async function moveSkill(base: Root, move: SkillMove, files: Map<string, Original>,
                                group: number | undefined, signal?: AbortSignal) {
  const { from, path, source } = move
  await checkExtras(base, from, new Set(files.keys()))
  for (const [key, expected] of files) {
    if (key.startsWith(from + '/') && !isDeepStrictEqual(await original(base, key), expected)) {
      throw new Error(`${key} 在迁移前发生变化`)
    }
  }
  await checkMove(base, move, group)
  signal?.throwIfAborted()
  await rename(join(base.root, from), join(base.root, path))
  if (await directory(base, from) || (await directory(base, path))?.ino !== source) {
    throw new Error(`${from} 迁移至 ${path} 后无法核实，请保留现场`)
  }
}
