import { constants, lstat, readdir, readFile, realpath, stat } from 'node:fs/promises'
import { basename, join, relative, resolve } from 'node:path'
import { absent, folded, utf8 } from '../init/paths.ts'
import { within } from './commands.ts'
import { metadata, skillBase, skillRoots } from './skills.ts'

const readFlags = constants.O_RDONLY | constants.O_NOFOLLOW

export interface DiscoveredSkill {
  name: string
  description: string
  summary: string
  dir: string
  realDir: string
  base: string
}

export function userSkillRoots(home: string, codexHome: string) {
  return new Set([resolve(home, skillBase), resolve(codexHome, 'skills')])
}

export async function discoverUserSkills(home: string, codexHome: string) {
  return discoverSkills(userSkillRoots(home, codexHome), '用户', { requireName: true })
}

interface DiscoveryOptions { requireName?: boolean; root?: string; direct?: boolean }

export async function discoverSkills(roots: Iterable<string>, scope: '用户' | '项目', options: DiscoveryOptions = {}) {
  const skills: DiscoveredSkill[] = []
  const warnings: string[] = []
  const reported = new Set<string>()
  for (const base of roots) {
    const visited = new Set<string>()
    const queue = [{ dir: base, depth: 0 }]
    // Limit a linked subtree to the same depth and directory budget as Codex.
    let truncated = false
    for (const { dir, depth } of queue) {
      let folder: string
      try {
        folder = await realpath(dir)
        if (options.root && !within(options.root, folder)) {
          warnings.push('技能目录超出安装范围 ' + dir)
          continue
        }
        if (visited.has(folder)) continue
        if (!(await stat(folder)).isDirectory()) {
          if (!depth) warnings.push(scope + '技能根不是目录 ' + base)
          continue
        }
        visited.add(folder)
      } catch (err) {
        if (depth || !absent(err)) warnings.push('无法检查' + scope + '技能 ' + dir)
        continue
      }
      if (!options.direct || depth === 1) {
        const file = join(folder, 'SKILL.md')
        try {
          const info = await lstat(file)
          const fallback = options.requireName ? undefined : basename(folder)
          const skill = info.isFile() && info.size <= 2 * 1024 * 1024
            ? metadata(utf8(await readFile(file, { flag: readFlags }), file), fallback) : undefined
          if (!skill?.name) warnings.push(scope + '技能元数据异常 ' + join(dir, 'SKILL.md'))
          else if (!reported.has(folder)) {
            reported.add(folder)
            skills.push({ ...skill, dir, realDir: folder, base })
          }
        } catch (err) {
          if (!absent(err)) warnings.push('未能核实' + scope + '技能 ' + join(dir, 'SKILL.md'))
        }
      }
      if (truncated || depth >= (options.direct ? 1 : 6)) continue
      try {
        for (const item of await readdir(folder, { withFileTypes: true })) {
          if (item.name.startsWith('.') || !(item.isDirectory() || item.isSymbolicLink())) continue
          if (queue.length >= 2000) {
            truncated = true
            warnings.push(scope + '技能目录过多，未能完整检查 ' + base)
            break
          }
          queue.push({ dir: join(dir, item.name), depth: depth + 1 })
        }
      } catch {
        warnings.push('无法检查' + scope + '技能 ' + dir)
      }
    }
  }
  return { skills, warnings }
}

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
        if (!item.isFile() || !bytes || (await lstat(path)).size !== bytes.length ||
            !(await readFile(path, { flag: readFlags })).equals(bytes)) return false
        planned.delete(target)
      }
    }
    return true
  }
  return await compare(dir, prefix) && !planned.size
}

type SkillNotice = string | { base: string, names: string[], identical: boolean }

export async function userSkills(home: string, codexHome: string, files: Map<string, Buffer>) {
  const found = await discoverUserSkills(home, codexHome)
  const warnings: SkillNotice[] = [...found.warnings]
  const roots = skillRoots(files.keys())
  for (const base of new Set(found.skills.map(item => item.base))) {
    const same: string[] = [], different: string[] = []
    for (const { dir, name, base: source } of found.skills) {
      if (source !== base) continue
      const root = roots.get(name) ?? roots.get(folded(name))
      if (!root) continue
      try {
        const list = await identical(dir, root + '/', files) ? same : different
        const location = relative(base, dir)
        list.push(location === name ? name : location + '（' + name + '）')
      } catch {
        warnings.push('未能核实用户技能 ' + dir)
      }
    }
    if (same.length) warnings.push({ base, names: same, identical: true })
    if (different.length) warnings.push({ base, names: different, identical: false })
  }
  return warnings
}
