#!/usr/bin/env node
const [major, minor] = process.versions.node.split('.').map(Number)
if (major !== 24 || minor < 12) {
  console.error('ordo init 需要 Node.js 24.12 以上的 24.x，当前为 ' + process.version)
  process.exitCode = 3
} else {
  try {
    const { main } = await import('../src/cli.ts')
    process.exitCode = await main(process.argv.slice(2))
  } catch (error) {
    console.error('无法启动 ordo init，请检查工具源码目录的依赖。', error.message)
    process.exitCode = 1
  }
}
