import { createHash } from 'node:crypto'
import type { ProjectType } from '../profiles.ts'
import { releases } from './releases.ts'
import { utf8, type Original } from './paths.ts'
import type { FileAction } from './plan.ts'

const lf = (text: string) => text.replaceAll('\r\n', '\n')

function matchingEol(text: string, original: string) {
  const eol = /\r?\n/.exec(original)?.[0] ?? '\n'
  return lf(text).replaceAll('\n', eol)
}

// Only rule files may have a project suffix. Some historical skills are strict
// prefixes of newer skills, so accepting a partial match there would duplicate text.
function publishedLength(key: string, text: string, allowSuffix = false) {
  const lines = text.split('\n')
  let length = 0
  for (const [count, hash] of releases[key] ?? []) {
    if (lines.length <= count) continue
    const part = lines.slice(0, count).join('\n') + '\n'
    if (!allowSuffix && part.length !== text.length) continue
    if (createHash('sha256').update(lf(part)).digest('hex') === hash) {
      length = Math.max(length, part.length)
    }
  }
  return length
}

export function managedBlock(text: string, desired: string, updateType?: ProjectType) {
  // Keep the surrounding bytes, including the end marker's original line ending.
  const match = /(?:^|\n)(<!-- ordo:init:v1:start -->\r?\n[\s\S]*?\n<!-- ordo:init:v1:end -->)(?=\r?\n|$)/.exec(text)
  if (!match || text.match(/ordo:init:/gi)?.length !== 2) {
    throw new Error('AGENTS.md 缺少唯一且完整的 Ordo 标记，请核对受管区')
  }
  const block = match[1] + '\n'
  if (lf(block) === desired) return text
  if (!updateType) throw new Error('AGENTS.md 的 Ordo 受管区与当前模板不一致，请先核对受管区')
  if (!publishedLength('AGENTS.md:' + updateType, block)) {
    throw new Error('AGENTS.md 受管区有未知修改，请将项目约定移到标记外并核对原版本')
  }
  return text.replace(match[1], () => matchingEol(desired.slice(0, -1), block))
}

export function updateFile(path: string, before: Original, bytes: Buffer): FileAction {
  const text = utf8(before.bytes, path)
  const rule = path.startsWith('.ordo/rules/')
  const desired = matchingEol(utf8(bytes, path), text)
  // A release can also shorten a rule. Prefer the longest verified prefix.
  const length = publishedLength(path, text, rule)
  if (text === desired || (rule && desired.length >= length && desired.endsWith('\n') && text.startsWith(desired))) {
    return { path, before, bytes: before.bytes, kind: 'skip' }
  }
  if (!length || (length < text.length && !desired.endsWith('\n'))) {
    throw new Error(`${path} 有自定义修改或版本未知，无法安全升级，请先核对并保留项目约定`)
  }
  const suffix = text.slice(length)
  return { path, before, bytes: Buffer.from(desired + suffix), kind: suffix ? 'merge' : 'update' }
}
