import { readdir } from 'node:fs/promises'
import { join } from 'node:path'
import { skillName } from '../integrations/skills.ts'
import { directory, folded, message, original, utf8, type Root } from './paths.ts'

async function checkExtras(base: Root, parent: string, files: ReadonlySet<string>) {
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
  const parent = '.agents/skills'
  if (!await directory(base, parent)) return new Set<string>()
  const names = new Set([...files].filter(p => p.startsWith(parent + '/') && p.endsWith('/SKILL.md'))
    .map(path => path.split('/')[2]))
  // Only unambiguous skill directories can be compared to personal copies.
  const comparable = new Set(names)
  // Codex also discovers skills grouped under vendor directories.
  async function visit(folder: string) {
    for (const entry of await readdir(join(base.root, folder), { withFileTypes: true })) {
      const path = join(folder, entry.name)
      if (entry.name.startsWith('.')) continue
      let affected: string | undefined
      try {
        if (folder === parent && names.has(entry.name)) {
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
        const name = skillName(utf8(meta.bytes, path), 'discover')
        if (name && names.has(folded(name))) {
          affected = folded(name)
          throw new Error(`${path}/SKILL.md 与 ${parent}/${name}/SKILL.md 声明同名技能`)
        }
      } catch (error) {
        conflicts.add(message(error))
        if (affected) comparable.delete(affected)
        else comparable.clear()
      }
    }
  }
  await visit(parent)
  return comparable
}
