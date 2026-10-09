import { describe, it, expect } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import FileLink from './FileLink'

describe('FileLink', () => {
  it('renders a new-tab link to the given href', () => {
    render(<FileLink href="https://storage.test/a.pdf">Ver arquivo</FileLink>)

    const link = screen.getByRole('link', { name: 'Ver arquivo' })
    expect(link).toHaveAttribute('href', 'https://storage.test/a.pdf')
    expect(link).toHaveAttribute('target', '_blank')
    expect(link).toHaveAttribute('rel', 'noreferrer')
  })

  it('defaults to the primary, button-like variant with a download icon', () => {
    render(<FileLink href="https://storage.test/a.pdf">Ver arquivo</FileLink>)

    const link = screen.getByRole('link', { name: 'Ver arquivo' })
    expect(link).toHaveAttribute('data-variant', 'primary')
    expect(link).toHaveClass('border', 'rounded-lg', 'px-3', 'py-1.5', 'border-sky-500', 'bg-sky-50')
    expect(link).toHaveClass('hover:bg-sky-100', 'dark:bg-sky-950', 'dark:border-sky-400')
    expect(link).not.toHaveClass('hover:underline')
    expect(link.querySelector('svg.lucide-download')).toBeInTheDocument()
  })

  it('renders the subtle variant as a plain muted text link with a small paperclip icon', () => {
    render(
      <FileLink href="https://storage.test/arco.stl" variant="subtle">
        Arco superior
      </FileLink>,
    )

    const link = screen.getByRole('link', { name: 'Arco superior' })
    expect(link).toHaveAttribute('data-variant', 'subtle')
    expect(link).toHaveClass('text-gray-600', 'hover:underline', 'dark:text-gray-400')
    expect(link).not.toHaveClass('border')
    expect(link).not.toHaveClass('bg-sky-50')
    expect(link).not.toHaveClass('px-3')
    const icon = link.querySelector('svg.lucide-paperclip')
    expect(icon).toBeInTheDocument()
    expect(icon).toHaveAttribute('width', '14')
    expect(icon).toHaveClass('text-gray-400')
  })

  it('hides the icon from assistive tech so the accessible name is just the text', () => {
    render(<FileLink href="https://storage.test/a.pdf">Ver arquivo</FileLink>)

    expect(
      screen.getByRole('link', { name: 'Ver arquivo' }).querySelector('svg'),
    ).toHaveAttribute('aria-hidden', 'true')
  })

  it('forwards an aria-label', () => {
    render(
      <FileLink href="https://storage.test/a.pdf" aria-label="Ver arquivo: Imagem Panorâmica">
        Ver arquivo
      </FileLink>,
    )

    expect(
      screen.getByRole('link', { name: 'Ver arquivo: Imagem Panorâmica' }),
    ).toBeInTheDocument()
  })

  it.each(['primary', 'subtle'] as const)(
    'is keyboard-focusable with a visible focus ring (%s)',
    async (variant) => {
      const user = userEvent.setup()
      render(
        <FileLink href="https://storage.test/a.pdf" variant={variant}>
          Arquivo
        </FileLink>,
      )

      await user.tab()
      const link = screen.getByRole('link', { name: 'Arquivo' })
      expect(link).toHaveFocus()
      expect(link).toHaveClass('focus-visible:ring-2', 'focus-visible:ring-sky-500')
    },
  )
})
