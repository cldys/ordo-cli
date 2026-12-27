import { constants, lstat, open } from 'node:fs/promises'
import { dirname } from 'node:path'
import { absent, utf8 } from '../init/paths.ts'

// Missing optional files are normal. Unreadable files must not silently enable a skill.
export async function optionalText(path: string) {
  try {
    if (!(await lstat(dirname(path))).isDirectory()) throw new Error('无效目录')
    const file = await open(path, constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK)
    try {
      const info = await file.stat()
      if (!info.isFile() || info.size > 2 * 1024 * 1024) throw new Error('无效文件')
      return utf8(await file.readFile(), path)
    } finally {
      await file.close()
    }
  } catch (error) {
    if (!absent(error)) throw error
  }
}

export function table(value: unknown): Record<string, unknown> {
  if (value === undefined) return {}
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('需要配置表')
  return value as Record<string, unknown>
}
