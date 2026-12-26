import { readdir } from 'node:fs/promises'
import { join } from 'node:path'
import { skillBase, skillName, skillRoots } from '../integrations/skills.ts'
import { directory, folded, message, original, utf8, type Root } from './paths.ts'

export async function checkExtras(base: Root, parent: string, files: ReadonlySet<string>) {
  if (!await directory(base, parent)) return
  for (const item of await readdir(join(base.root, parent))) {
    const path = join(parent, item)
    if (files.has(path)) continue
    if (![...files].some(key => key.startsWith(path + '/'))) {
      throw new Error(`${path} 不在当前模板或 OpenSpec 技能清单中，请核对额外附件`)
    }
    await checkExtras(base, path, files)
  }
}

export async function checkSkills(base: Root, files: ReadonlySet<string>, conflicts: Set<string>) {
  if (!await directory(base, skillBase)) return new Set<string>()
  const roots = skillRoots(files)
  const comparable = new Set(roots.keys())
  // Codex also discovers skills grouped under vendor directories.
  async function visit(folder: string) {
    for (const entry of await readdir(join(base.root, folder), { withFileTypes: true })) {
      const path = join(folder, entry.name)
      if (entry.name.startsWith('.')) continue
      let affected: string | undefined
      try {
        if (roots.get(entry.name) === path) {
          affected = entry.name
          await checkExtras(base, path, files)
          continue
        }
        if (entry.isSymbolicLink()) throw new Error(`技能链接 ${path} 来源无法核实`)
        if (!entry.isDirectory()) continue
        const meta = await original(base, join(path, 'SKILL.md'))
        if (!meta) {
          await visit(path)
          continue
        }
        if ([...roots.values()].some(root => root.startsWith(path + '/'))) {
          throw new Error(`技能分组不能声明技能 ${path}/SKILL.md`)
        }
        const name = skillName(utf8(meta.bytes, path), 'discover')
        if (name && roots.has(folded(name))) {
          affected = folded(name)
          throw new Error(`${path}/SKILL.md 与 ${roots.get(affected)}/SKILL.md 声明同名技能`)
        }
        await visit(path)
      } catch (error) {
        conflicts.add(message(error))
        if (affected) comparable.delete(affected)
        else comparable.clear()
      }
    }
  }
  await visit(skillBase)
  return comparable
}
