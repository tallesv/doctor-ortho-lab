import fs from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'

// Areas whose UI text has not been moved to src/locales yet. Each i18n task
// removes its own entries; the list must end empty.
export const PENDING_AREAS: string[] = [
  'src/@types/',
  'src/components/',
  'src/hooks/',
  'src/layout/',
  'src/pages/',
  'src/shared/',
  'src/utils/',
]

// Files whose Portuguese is data, not UI, so it must stay as written. Every
// entry needs a reason. For single lines, end the line with `// i18n-ignore`.
export const ALLOWED_FILES: Record<string, string> = {}

const SRC = path.resolve(import.meta.dirname, '..')
const PORTUGUESE_CHARS = /[ãâáàçéêíóôõúÃÂÁÇÉÊÍÓÔÕÚ]/
// Developer-facing logs are not UI.
const CONSOLE_LINE = /^\s*console\.\w+\(/
const COMMENT_LINE = /^\s*(\/\/|\/\*|\*|\{\s*\/\*)/

function sourceFiles(dir: string): string[] {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name)
    if (entry.isDirectory()) {
      return ['locales', '@types'].includes(entry.name) && dir === SRC ? [] : sourceFiles(full)
    }
    return /\.(ts|tsx)$/.test(entry.name) && !/\.test\.tsx?$/.test(entry.name) ? [full] : []
  })
}

function offendingLines(file: string): string[] {
  return fs
    .readFileSync(file, 'utf8')
    .split('\n')
    .map((line, index) => ({ line, number: index + 1 }))
    .filter(
      ({ line }) =>
        PORTUGUESE_CHARS.test(line) &&
        !COMMENT_LINE.test(line) &&
        !CONSOLE_LINE.test(line) &&
        !line.includes('i18n-ignore'),
    )
    .map(({ line, number }) => `${number}: ${line.trim()}`)
}

describe('hardcoded Portuguese', () => {
  it('only pending areas still have Portuguese text in the code', () => {
    const root = path.resolve(SRC, '..')
    const offenders = sourceFiles(SRC)
      .map((file) => path.relative(root, file).split(path.sep).join('/'))
      .filter((file) => !PENDING_AREAS.some((area) => file.startsWith(area)))
      .filter((file) => !(file in ALLOWED_FILES))
      .flatMap((file) => offendingLines(path.resolve(root, file)).map((line) => `${file}:${line}`))
    expect(offenders).toEqual([])
  })
})
