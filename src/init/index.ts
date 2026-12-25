import { readdir } from 'node:fs/promises'
import { join } from 'node:path'
import type { ProjectType } from '../profiles.ts'
import { inspectTools } from '../integrations/index.ts'
import { render } from '../templates.ts'
import { apply } from './apply.ts'
import { plan, type Operation } from './plan.ts'
import { directory } from './paths.ts'
import type { Inspection } from './inspect.ts'

async function checkWorkspace(base: Inspection, found: boolean) {
  if (!found && (base.existing ||
      (await directory(base, 'openspec') && (await readdir(join(base.root, 'openspec'))).length))) {
    throw new Error('OpenSpec 未识别现有 openspec/，请先核对配置与本地规格根')
  }
}

export async function prepare(base: Inspection, type: ProjectType, operation: Operation = 'init') {
  const files = await render(type)
  const tools = await inspectTools(base.root, !!base.existing, files)
  await checkWorkspace(base, tools.rootFound)
  for (const [path, bytes] of tools.files) {
    if (files.has(path)) throw new Error(`${path} 同时来自 Ordo 模板和 OpenSpec`)
    files.set(path, bytes)
  }
  const result = await plan(base, type, files, tools.rootFound, operation)
  return {
    ...result,
    environment: tools.environment,
    messages: tools.messages,
    warnings: tools.warnings,
    async execute(signal: AbortSignal, done: string[]) {
      await apply(result, signal, done, {
        async beforeWrite() {
          const found = await tools.checkRoot()
          if (found !== tools.rootFound) throw new Error('确认期间 OpenSpec 根发生变化，请重新检查写入计划')
          await checkWorkspace(base, found)
        },
        verifyRoot: tools.verifyRoot,
      })
    },
  }
}
