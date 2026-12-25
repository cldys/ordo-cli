import { parse } from 'yaml'

function metadata(text: string) {
  const front = text.match(/^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/)
  if (!front) return
  const meta = parse(front[1])
  const name: unknown = meta?.name
  if (typeof name !== 'string') return
  const complete = typeof meta.description === 'string' && !!meta.description.trim() && !!text.slice(front[0].length).trim()
  return { name, complete }
}

export function skillName(text: string, mode: 'verify' | 'discover' = 'verify') {
  const skill = metadata(text)
  if (skill && (mode === 'discover' || skill.complete)) return skill.name
}

export function skillIssue(path: string, files: ReadonlyMap<string, Buffer>): { message: string, declared?: string } | undefined {
  const name = path.split('/')[2]
  const text = files.get(path)?.toString() ?? ''
  let skill
  try { skill = metadata(text) }
  catch { return { message: '技能元数据异常 ' + path } }
  if (!skill?.complete || skill.name !== name) {
    return { message: '技能元数据异常 ' + path, declared: skill?.name }
  }
  for (const [ref] of text.matchAll(/\breferences\/[\w-]+\.md\b/g)) {
    if (!files.has('.agents/skills/' + name + '/' + ref)) return { message: path + ' 缺少引用 ' + ref }
  }
}
