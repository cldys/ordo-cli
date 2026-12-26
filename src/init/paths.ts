import { lstat, readFile, readdir, mkdir, realpath, access, constants } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import type { Stats } from 'node:fs'

export interface Root { root: string; dev: number; ino: number }
export interface Original { bytes: Buffer; mode: number; dev: number; ino: number; nlink: number }

export const folded = (name: string) => name.normalize('NFKC').toLowerCase()
export const absent = (error: unknown) => (error as NodeJS.ErrnoException).code === 'ENOENT'
export const message = (error: unknown) => error instanceof Error ? error.message : String(error)

export async function checkRoot(base: Root) {
  const s = await lstat(base.root)
  if (s.dev !== base.dev || s.ino !== base.ino || !s.isDirectory() || await realpath(base.root) !== base.root) {
    throw new Error(`目标根发生变化 ${base.root}`)
  }
}

async function locate(base: Root, path: string, directory: boolean, create = false): Promise<Stats | undefined> {
  await checkRoot(base)
  const parts = path.split('/')
  if (parts.some(p => !p || p === '.' || p === '..')) throw new Error(`路径不合法 ${path}`)
  let parent = base.root
  for (const [i, name] of parts.entries()) {
    const dir = i < parts.length - 1 || directory
    const names = await readdir(parent)
    const alias = names.find(n => n !== name && folded(n) === folded(name))
    if (alias) throw new Error(`${path} 与 ${alias} 大小写或 Unicode 冲突`)
    const current = join(parent, name)
    let stat: Stats
    try {
      stat = await lstat(current)
      if (!names.includes(name)) throw new Error(`${path} 路径别名或目录发生变化`)
    } catch (error) {
      if (!absent(error)) throw error
      if (!create) return
      await mkdir(current)
      stat = await lstat(current)
    }
    if (stat.dev !== base.dev || (dir ? !stat.isDirectory() : !stat.isFile())) {
      throw new Error(`${path} 存在链接、设备边界或文件类型冲突 ${current}`)
    }
    if (!(stat.mode & 0o444)) throw new Error(`${current} 不可读`)
    if (i === parts.length - 1) return stat
    parent = current
  }
}

export const directory = (base: Root, path: string, create = false) => locate(base, path, true, create)

export async function writableParent(base: Root, path: string) {
  let parent = dirname(path)
  while (parent !== '.' && !await directory(base, parent)) parent = dirname(parent)
  await access(join(base.root, parent), constants.W_OK | constants.X_OK)
}

// SIGKILL between link() and unlink() leaves one extra name for a published file.
// Verify that exact inode inside a private stage. Such files may only be skipped.
async function interruptedLink(base: Root, file: Stats) {
  if (file.nlink !== 2 || !await directory(base, '.ordo')) return false
  for (const name of await readdir(join(base.root, '.ordo'))) {
    if (!/^\.init-[a-zA-Z0-9]{6}$/.test(name)) continue
    const stage = join(base.root, '.ordo', name)
    const info = await lstat(stage)
    if (!info.isDirectory() || info.dev !== file.dev || (info.mode & 0o077)) continue
    const contents = await readdir(stage)
    if (contents.length !== 1 || !/^\d+$/.test(contents[0])) continue
    const link = await lstat(join(stage, contents[0]))
    if (link.ino === file.ino && link.dev === file.dev) return true
  }
  return false
}

export async function original(base: Root, path: string, allowStagedLink = true): Promise<Original | undefined> {
  const s = await locate(base, path, false)
  if (!s) return
  if (s.nlink > 1 && (!allowStagedLink || !await interruptedLink(base, s))) throw new Error(`${path} 存在其他硬链接`)
  const bytes = await readFile(join(base.root, path), { flag: constants.O_RDONLY | constants.O_NOFOLLOW })
  return { bytes, mode: s.mode & 0o7777, dev: s.dev, ino: s.ino, nlink: s.nlink }
}

export function utf8(bytes: Buffer, path: string) {
  const text = bytes.toString('utf8')
  if (text.includes('\0') || !Buffer.from(text).equals(bytes)) throw new Error(`${path} 不是有效 UTF-8 文本`)
  return text
}
