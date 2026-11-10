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

const PORTUGUESE_CHARS = /[ãâáàçéêíóôõúÃÂÁÇÉÊÍÓÔÕÚ]/
const COMMENT_LINE = /^\s*(\/\/|\/\*|\*)/
const ROOT = path.resolve(import.meta.dirname, '../..')

function sourceFiles(dir: string): string[] {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name)
    if (entry.isDirectory()) return sourceFiles(full)
    return /\.(ts|tsx)$/.test(entry.name) && !/\.test\.tsx?$/.test(entry.name) ? [full] : []
  })
}

describe('hardcoded Portuguese', () => {
  it('only pending areas still have Portuguese text in the code', () => {
    const offenders = sourceFiles(path.join(ROOT, 'src'))
      .map((file) => path.relative(ROOT, file).split(path.sep).join('/'))
      .filter(
        (file) =>
          !file.startsWith('src/locales/') &&
          !PENDING_AREAS.some((area) => file.startsWith(area)) &&
          !(file in ALLOWED_FILES),
      )
      .filter((file) =>
        fs
          .readFileSync(path.join(ROOT, file), 'utf8')
          .split('\n')
          .some(
            (line) =>
              PORTUGUESE_CHARS.test(line) &&
              !COMMENT_LINE.test(line) &&
              !line.includes('i18n-ignore'),
          ),
      )
    expect(offenders).toEqual([])
  })
})
