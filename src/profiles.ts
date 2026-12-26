import { lstat, readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { projectSkills } from './integrations/skills.ts'

export const types = ['general', 'frontend', 'backend', 'fullstack'] as const
export type ProjectType = typeof types[number]

export interface TemplateModule {
  name: string
  source: string
  skills?: readonly string[]
}

const source = join(import.meta.dirname, '..', 'templates')
const shared = [
  { name: 'common', source },
  { name: 'openspec', source },
  { name: 'delivery', source, skills: projectSkills },
]
const frontend = { name: 'frontend', source }
const backend = { name: 'backend', source }

export const profiles: Record<ProjectType, readonly TemplateModule[]> = {
  general: shared,
  frontend: [...shared, frontend],
  backend: [...shared, backend],
  fullstack: [...shared, frontend, backend, { name: 'fullstack', source }],
}

const manifests = ['', 'frontend', 'backend', 'web', 'server', 'apps/web', 'apps/api']

async function dependencies(root: string, directory: string): Promise<string[]> {
  try {
    let path = root
    for (const part of directory.split('/').filter(Boolean)) {
      path = join(path, part)
      // A directory symlink must not let a neighboring project influence this one.
      if (!(await lstat(path)).isDirectory()) return []
    }
    const manifest = join(path, 'package.json')
    const stat = await lstat(manifest)
    if (!stat.isFile()) return []
    const pkg = JSON.parse(await readFile(manifest, 'utf8'))
    return [pkg?.dependencies, pkg?.devDependencies].flatMap(group =>
      group && typeof group === 'object' ? Object.keys(group) : [],
    )
  } catch {
    // Detection is a menu hint only. A broken manifest is not a failed preflight.
    return []
  }
}

export async function recommend(root: string): Promise<ProjectType> {
  const groups = await Promise.all(manifests.map(directory => dependencies(root, directory)))
  const names = new Set(groups.flat())
  const front = ['react', 'vue', 'svelte'].some(name => names.has(name))
  const back = ['express', 'fastify', '@nestjs/core'].some(name => names.has(name))
  if (front && back) return 'fullstack'
  return front ? 'frontend' : back ? 'backend' : 'general'
}
