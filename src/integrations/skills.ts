import { basename, dirname, join } from 'node:path'
import { parse } from 'yaml'

export const skillBase = '.agents/skills'

export const ordoGroup = skillBase + '/ordo'

export const bundledSkills = {
  'ordo-acceptance-report': 'project',
  'ordo-rebuild': 'project',
  'ordo-restate': 'personal',
} as const

function namesFor(scope: 'project' | 'personal') {
  return Object.entries(bundledSkills).filter(([, value]) => value === scope).map(([name]) => name)
}

export const projectSkills = namesFor('project')
export const personalNames = namesFor('personal')

// Only a manifest defines a package. Neither vendor directories nor markers are skills.
export function skillRoots(paths: Iterable<string>) {
  const roots = new Map<string, string>()
  for (const path of paths) {
    if (!path.startsWith(skillBase + '/') || !path.endsWith('/SKILL.md')) continue
    const root = dirname(path)
    const name = basename(root)
    if (roots.has(name)) throw new Error(`同名技能路径冲突 ${roots.get(name)} 与 ${root}`)
    roots.set(name, root)
  }
  return roots
}

export function metadata(text: string, defaultName?: string) {
  const front = text.match(/^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/)
  if (!front) return
  const meta = parse(front[1], { logLevel: 'error' })
  const description = typeof meta?.description === 'string' ? meta.description.trim() : ''
  let name: unknown = meta?.name
  if (defaultName && description && (name == null || (typeof name === 'string' && !name.trim()))) name = defaultName
  if (typeof name !== 'string') return
  const brief = meta.metadata?.['short-description']
  const complete = !!description && !!text.slice(front[0].length).trim()
  return { name, complete, description, summary: typeof brief === 'string' ? brief.trim() : '' }
}

export function skillName(text: string, mode: 'verify' | 'discover' = 'verify') {
  const skill = metadata(text)
  if (skill && (mode === 'discover' || skill.complete)) return skill.name
}

export function skillIssue(path: string, files: ReadonlyMap<string, Buffer>): { message: string, declared?: string } | undefined {
  const root = dirname(path)
  const name = basename(root)
  const text = files.get(path)?.toString() ?? ''
  let skill
  try { skill = metadata(text) }
  catch { return { message: '技能元数据异常 ' + path } }
  if (!skill?.complete || skill.name !== name) {
    return { message: '技能元数据异常 ' + path, declared: skill?.name }
  }
  for (const [ref] of text.matchAll(/\breferences\/[\w-]+\.md\b/g)) {
    if (!files.has(join(root, ref))) return { message: path + ' 缺少引用 ' + ref }
  }
}
