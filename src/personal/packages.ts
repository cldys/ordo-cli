import { createHash } from 'node:crypto'
import { dirname, join } from 'node:path'
import { directory, original, type Original, type Root } from '../init/paths.ts'
import { checkExtras } from '../init/skills.ts'
import { readSkill } from '../templates.ts'

// Ordered from oldest to newest. Never derive managed file names from a user's receipt.
interface Release {
  version: number
  hashes: Record<string, string>
}

const releases: Record<string, Release[]> = {
  'ordo-restate': [{
    version: 1,
    hashes: {
      'SKILL.md': '2b292e69ca6baa2d84bcc655ba6e43b7127f7a9972401b5786edca929919e8bd',
      'agents/openai.yaml': 'a1499d95abd8447558c535fe5554adcc3c9b988a0a39264a6283d430effe1e94',
    },
  }],
}

const receipt = '.ordo-install.json'
function record(name: string, version: number) {
  return Buffer.from(JSON.stringify({ schemaVersion: 1, name, scope: 'personal', version }) + '\n')
}

function verify(path: string, release: Release, files: Map<string, Buffer>) {
  for (const [key, hash] of Object.entries(release.hashes)) {
    const bytes = files.get(key)
    if (!bytes || createHash('sha256').update(bytes).digest('hex') !== hash) {
      throw new Error(`${path}/${key} 缺失或与已发布内容不同`)
    }
  }
  if (files.size !== Object.keys(release.hashes).length) throw new Error(`${path} 含有未知附件`)
}

export async function publication(name: string) {
  const path = join(import.meta.dirname, '../../templates/skills', name)
  const files = await readSkill(path, name)
  const release = releases[name]?.at(-1)
  if (!release) throw new Error(`${name} 没有发布记录`)
  verify(path, release, files)
  files.set(receipt, record(name, release.version))
  return files
}

export interface Snapshot {
  version: number
  directories: Map<string, number>
  files: Map<string, Original>
}

export async function snapshot(base: Root, path: string, name: string): Promise<Snapshot | undefined> {
  const root = await directory(base, path)
  if (!root) return
  const installed = await original(base, join(path, receipt), false)
  const release = releases[name].find(r => installed?.bytes.equals(record(name, r.version)))
  if (!installed || !release) throw new Error(`${path}/${receipt} 缺失或版本未知，保留原件`)

  const files = new Map<string, Original>()
  const directories = new Map([['.', root.ino]])
  for (const key of Object.keys(release.hashes)) {
    const file = await original(base, join(path, key), false)
    if (!file) throw new Error(`缺少 ${path}/${key}`)
    files.set(key, file)
    let parent = dirname(key)
    while (!directories.has(parent)) {
      const info = await directory(base, join(path, parent))
      if (!info) throw new Error(`${path}/${parent} 在检查时发生变化`)
      directories.set(parent, info.ino)
      parent = dirname(parent)
    }
  }
  verify(path, release, new Map([...files].map(([key, file]) => [key, file.bytes])))
  files.set(receipt, installed)
  await checkExtras(base, path, new Set([...files.keys()].map(key => join(path, key))))
  return { version: release.version, directories, files }
}

export function latest(name: string, installed: Snapshot) {
  return releases[name].at(-1)?.version === installed.version
}
