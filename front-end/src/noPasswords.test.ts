import { expect, it } from 'vitest'

// O código-fonte do front, sem os testes: é o que vai para o navegador.
const sources = import.meta.glob<string>(['./**/*.{ts,tsx}', '!./**/*.test.{ts,tsx}', '!./test/**'], {
  query: '?raw',
  import: 'default',
  eager: true,
})

it('o código do front não tem contas nem senhas fixas', () => {
  expect(Object.keys(sources).length).toBeGreaterThan(20)
  for (const [file, text] of Object.entries(sources)) {
    expect(text, file).not.toMatch(/admin123|\b123456\b|ADMIN_PASSWORD|password:\s*['"`][^'"`]/)
  }
})
