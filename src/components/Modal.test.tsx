import { useState } from 'react'
import { describe, it, expect, vi } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import Modal from './Modal'

describe('Modal', () => {
  it('renders nothing when closed', () => {
    render(
      <Modal open={false} onClose={vi.fn()} title="Título">
        <p>conteúdo</p>
      </Modal>,
    )
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('renders the title and children when open', () => {
    render(
      <Modal open onClose={vi.fn()} title="Nova Filial">
        <p>conteúdo</p>
      </Modal>,
    )
    expect(screen.getByRole('dialog', { name: 'Nova Filial' })).toBeInTheDocument()
    expect(screen.getByText('conteúdo')).toBeInTheDocument()
  })

  it('calls onClose when Escape is pressed', () => {
    const onClose = vi.fn()
    render(
      <Modal open onClose={onClose} title="Nova Filial">
        <p>conteúdo</p>
      </Modal>,
    )
    fireEvent.keyDown(document, { key: 'Escape' })
    expect(onClose).toHaveBeenCalledTimes(1)
  })

  it('calls onClose when the backdrop is clicked', () => {
    const onClose = vi.fn()
    render(
      <Modal open onClose={onClose} title="Nova Filial">
        <p>conteúdo</p>
      </Modal>,
    )
    const backdrop = screen.getByRole('dialog').parentElement!
    // A real backdrop click is a mousedown followed by a click, both on the
    // backdrop. fireEvent.click alone does not dispatch the mousedown.
    fireEvent.mouseDown(backdrop)
    fireEvent.click(backdrop)
    expect(onClose).toHaveBeenCalledTimes(1)
  })

  it('does not call onClose when a drag starts in the panel and ends on the backdrop', () => {
    const onClose = vi.fn()
    render(
      <Modal open onClose={onClose} title="Nova Filial">
        <input aria-label="Nome" />
      </Modal>,
    )
    const backdrop = screen.getByRole('dialog').parentElement!

    // Mousedown inside the panel (e.g. starting a text selection), mouseup and
    // the resulting click resolving on the backdrop.
    fireEvent.mouseDown(screen.getByLabelText('Nome'))
    fireEvent.mouseUp(backdrop)
    fireEvent.click(backdrop)

    expect(onClose).not.toHaveBeenCalled()
  })

  it('does not call onClose when the panel content is clicked', () => {
    const onClose = vi.fn()
    render(
      <Modal open onClose={onClose} title="Nova Filial">
        <p>conteúdo</p>
      </Modal>,
    )
    fireEvent.click(screen.getByText('conteúdo'))
    expect(onClose).not.toHaveBeenCalled()
  })

  it('defaults to a medium width panel', () => {
    render(
      <Modal open onClose={vi.fn()} title="Nova Filial">
        <p>conteúdo</p>
      </Modal>,
    )
    expect(screen.getByRole('dialog')).toHaveClass('max-w-md')
  })

  it('renders a wider panel when size="lg" is passed', () => {
    render(
      <Modal open onClose={vi.fn()} title="Detalhes" size="lg">
        <p>conteúdo</p>
      </Modal>,
    )
    expect(screen.getByRole('dialog')).toHaveClass('max-w-2xl')
    expect(screen.getByRole('dialog')).not.toHaveClass('max-w-md')
  })

  it('calls onClose when the close button is clicked', () => {
    const onClose = vi.fn()
    render(
      <Modal open onClose={onClose} title="Nova Filial">
        <p>conteúdo</p>
      </Modal>,
    )
    fireEvent.click(screen.getByRole('button', { name: 'Fechar' }))
    expect(onClose).toHaveBeenCalledTimes(1)
  })

  describe('focus management', () => {
    function Harness() {
      const [open, setOpen] = useState(false)
      return (
        <>
          <button type="button" onClick={() => setOpen(true)}>
            Abrir
          </button>
          <Modal open={open} onClose={() => setOpen(false)} title="Nova Filial">
            <p>conteúdo</p>
          </Modal>
        </>
      )
    }

    it('moves focus into the modal when it opens', async () => {
      const user = userEvent.setup()
      render(<Harness />)

      await user.click(screen.getByRole('button', { name: 'Abrir' }))

      const dialog = screen.getByRole('dialog', { name: 'Nova Filial' })
      expect(dialog).toContainElement(document.activeElement as HTMLElement)
    })

    it('restores focus to the triggering element when it closes', async () => {
      const user = userEvent.setup()
      render(<Harness />)

      const trigger = screen.getByRole('button', { name: 'Abrir' })
      await user.click(trigger)
      await user.click(screen.getByRole('button', { name: 'Fechar' }))

      expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
      expect(trigger).toHaveFocus()
    })
  })
})
