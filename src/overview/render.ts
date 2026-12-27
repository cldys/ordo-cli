import { stripVTControlCharacters, styleText } from 'node:util'
import width from 'fast-string-width'
import { wrapAnsi } from 'fast-wrap-ansi'

export interface SkillRow {
  name: string
  description: string
  mode: '自动' | '手动' | '禁用' | undefined
  dir: string
}

export function clean(text: string) {
  return stripVTControlCharacters(text).replace(/[\s\p{Cc}\p{Bidi_Control}]+/gu, ' ').trim()
}

const colors = { 自动: 'green', 手动: 'blueBright', 禁用: 'gray' } as const

function pad(text: string, columns: number) {
  return text + ' '.repeat(Math.max(0, columns - width(text)))
}

export function renderOverview(user: SkillRow[], project: SkillRow[]) {
  const tty = process.stdout.isTTY
  const columns = tty ? Math.max(16, Math.min(process.stdout.columns || 80, 140)) : 112
  const narrow = columns < 72
  const lines: string[] = []
  let shortened = false

  function style(format: Parameters<typeof styleText>[0], text: string) {
    return tty && !process.env.NO_COLOR ? styleText(format, text) : text
  }

  function wrap(text: string, size: number) {
    return tty ? wrapAnsi(text, size, { hard: true }).split('\n') : [text]
  }

  function section(title: string, skills: SkillRow[]) {
    const rows = skills.map(skill => ({
      ...skill,
      name: clean(skill.name) || '未命名',
      description: clean(skill.description) || '暂无描述',
    })).sort((a, b) => a.name.localeCompare(b.name) || a.dir.localeCompare(b.dir))
    const count = `${rows.length} 项`
    const rule = '─'.repeat(Math.max(0, columns - width(title) - width(count) - 4))
    lines.push(style(['bold', 'cyan'], title) + '  ' + style('dim', rule ? count + '  ' + rule : count))
    if (!rows.length) {
      lines.push(style('dim', '  暂无技能'), '')
      return
    }

    const longest = rows.reduce((max, row) => Math.max(max, width(row.name)), 12)
    const modeHeader = '  调用方式  '
    const nameSpace = columns - width(modeHeader)
    const nameWidth = narrow ? nameSpace : Math.min(longest, Math.floor(columns * 0.38))
    const descriptionWidth = narrow ? columns - 4 : nameSpace - nameWidth - 2
    if (!narrow) lines.push(style('dim', modeHeader + pad('技能名称', nameWidth) + '  功能描述'))

    for (const [i, { name, mode, description, dir }] of rows.entries()) {
      const badge = mode ? style(colors[mode], (mode === '禁用' ? '○ ' : '● ') + mode) : style('dim', '  —   ')
      const names = wrap(name, nameWidth)
      const details = wrap(description, descriptionWidth)
      if (details.length > 3) {
        details.length = 3
        details[2] = wrap(details[2], descriptionWidth - 1)[0] + '…'
        shortened = true
      }
      const height = narrow ? names.length : Math.max(names.length, details.length)
      for (let j = 0; j < height; j++) {
        const prefix = j === 0 ? '  ' + badge + '    ' : ' '.repeat(width(modeHeader))
        const detail = narrow ? '' : details[j]
        const label = names[j] ?? ''
        lines.push(prefix + style('bold', detail ? pad(label, nameWidth) : label) + (detail ? '  ' + detail : ''))
      }
      if (narrow) for (const part of details) lines.push('    ' + part)
      if (rows[i - 1]?.name === name || rows[i + 1]?.name === name) {
        for (const part of wrap(clean(dir), columns - 4)) lines.push(style('dim', '    ' + part))
      }
    }
    lines.push('')
  }

  section('用户级技能', user)
  section('项目级技能', project)
  const note = '调用方式依据本地配置' + (shortened ? '，运行 ordo skills | cat 查看完整描述' : '')
  return [...lines, style('dim', wrap(note, columns).join('\n'))].join('\n')
}
