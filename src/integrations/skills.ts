import { parse } from 'yaml'

export function skillName(text: string, mode: 'verify' | 'discover' = 'verify') {
  const front = text.match(/^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/)
  if (!front) return
  const meta = parse(front[1])
  if (typeof meta?.name !== 'string') return
  if (mode === 'discover') return meta.name
  if (typeof meta.description === 'string' && meta.description.trim() && text.slice(front[0].length).trim()) return meta.name
}
