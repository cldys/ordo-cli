import { lstat, readdir, readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { skillName } from './skills.ts'

async function identical(dir: string, prefix: string, files: Map<string, Buffer>) {
  const planned = new Map([...files].filter(([path]) => path.startsWith(prefix)))
  async function compare(folder: string, key: string): Promise<boolean> {
    for (const item of await readdir(folder, { withFileTypes: true })) {
      const path = join(folder, item.name)
      const target = join(key, item.name)
      if (item.isDirectory()) {
        if (![...planned.keys()].some(p => p.startsWith(target + '/')) || !await compare(path, target)) return false
      } else {
        const bytes = planned.get(target)
        if (!item.isFile() || !bytes || !(await readFile(path)).equals(bytes)) return false
        planned.delete(target)
      }
    }
    return true
  }
  return await compare(dir, prefix) && !planned.size
}

type SkillNotice = string | { base: string, names: string[], identical: boolean }

export async function userSkills(home: string, codexHome: string, files: Map<string, Buffer>) {
  const warnings: SkillNotice[] = []
  for (const base of new Set([join(home, '.agents/skills'), join(codexHome, 'skills')])) {
    const items = await readdir(base, { withFileTypes: true }).catch(err => {
      if (err.code !== 'ENOENT') warnings.push('无法检查用户技能 ' + base)
      return []
    })
    const same: string[] = [], different: string[] = []
    for (const item of items) {
      if (!item.isDirectory() && !item.isSymbolicLink()) continue
      const dir = join(base, item.name)
      const file = join(dir, 'SKILL.md')
      try {
        const info = await lstat(file)
        if (!info.isFile() || info.size > 2 * 1024 * 1024) continue
        const name = skillName(await readFile(file, 'utf8'), 'discover')
        const prefix = '.agents/skills/' + name + '/'
        if (!name || !files.has(prefix + 'SKILL.md')) continue
        const list = await identical(dir, prefix, files) ? same : different
        list.push(item.name === name ? name : item.name + '（' + name + '）')
      } catch (err) {
        if ((err as NodeJS.ErrnoException).code !== 'ENOENT') warnings.push('未能核实用户技能 ' + file)
      }
    }
    if (same.length) warnings.push({ base, names: same, identical: true })
    if (different.length) warnings.push({ base, names: different, identical: false })
  }
  return warnings
}
