import { describe, it, expect, vi } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import EditableFileSlot from './EditableFileSlot'

function makeFile(name: string) {
  return new File(['conteudo'], name, { type: 'application/pdf' })
}

describe('EditableFileSlot', () => {
  it('shows a file picker and disabled send button when there is no url yet', () => {
    render(<EditableFileSlot label="Relatório do Sumário" url={null} onSend={vi.fn()} />)

    expect(screen.getByLabelText('Relatório do Sumário')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Enviar Relatório do Sumário' })).toBeDisabled()
    expect(
      screen.queryByRole('button', { name: 'Cancelar substituição de Relatório do Sumário' }),
    ).not.toBeInTheDocument()
  })

  it('enables the send button once a file is selected and calls onSend with it', async () => {
    const user = userEvent.setup()
    const onSend = vi.fn().mockResolvedValue(undefined)
    render(<EditableFileSlot label="Relatório do Sumário" url={null} onSend={onSend} />)

    await user.upload(screen.getByLabelText('Relatório do Sumário'), makeFile('sumario.pdf'))
    const sendButton = screen.getByRole('button', { name: 'Enviar Relatório do Sumário' })
    expect(sendButton).toBeEnabled()

    await user.click(sendButton)

    await waitFor(() =>
      expect(onSend).toHaveBeenCalledWith(expect.objectContaining({ name: 'sumario.pdf' })),
    )
  })

  it('shows a view link and a Substituir button when a url is already set', () => {
    render(
      <EditableFileSlot
        label="Relatório do Sumário"
        url="https://storage.test/sumario.pdf"
        onSend={vi.fn()}
      />,
    )

    expect(
      screen.getByRole('link', { name: 'Ver arquivo: Relatório do Sumário' }),
    ).toHaveAttribute('href', 'https://storage.test/sumario.pdf')
    expect(
      screen.getByRole('button', { name: 'Substituir Relatório do Sumário' }),
    ).toBeInTheDocument()
    expect(screen.queryByLabelText('Relatório do Sumário')).not.toBeInTheDocument()
  })

  it('switches to the file picker when Substituir is clicked, and back to the link when Cancelar is clicked', async () => {
    const user = userEvent.setup()
    render(
      <EditableFileSlot
        label="Relatório do Sumário"
        url="https://storage.test/sumario.pdf"
        onSend={vi.fn()}
      />,
    )

    await user.click(screen.getByRole('button', { name: 'Substituir Relatório do Sumário' }))
    expect(screen.getByLabelText('Relatório do Sumário')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Substituir Relatório do Sumário' })).toBeDisabled()

    await user.click(
      screen.getByRole('button', { name: 'Cancelar substituição de Relatório do Sumário' }),
    )
    expect(
      screen.getByRole('link', { name: 'Ver arquivo: Relatório do Sumário' }),
    ).toBeInTheDocument()
    expect(screen.queryByLabelText('Relatório do Sumário')).not.toBeInTheDocument()
  })

  it('shows an inline error and keeps the selected file when onSend rejects', async () => {
    const user = userEvent.setup()
    const onSend = vi.fn().mockRejectedValue(new Error('network error'))
    render(<EditableFileSlot label="Relatório do Sumário" url={null} onSend={onSend} />)

    await user.upload(screen.getByLabelText('Relatório do Sumário'), makeFile('sumario.pdf'))
    await user.click(screen.getByRole('button', { name: 'Enviar Relatório do Sumário' }))

    expect(
      await screen.findByText('Não foi possível enviar o arquivo. Tente novamente.'),
    ).toBeInTheDocument()
    expect(screen.getByText('sumario.pdf')).toBeInTheDocument()
  })

  it('disables Cancelar while a send is in-flight', async () => {
    const user = userEvent.setup()
    let rejectOnSend: (err: Error) => void
    const deferredPromise = new Promise<void>((_, reject) => {
      rejectOnSend = reject
    })
    const onSend = vi.fn().mockReturnValue(deferredPromise)
    render(
      <EditableFileSlot
        label="Relatório do Sumário"
        url="https://storage.test/sumario.pdf"
        onSend={onSend}
      />,
    )

    await user.click(screen.getByRole('button', { name: 'Substituir Relatório do Sumário' }))
    await user.upload(screen.getByLabelText('Relatório do Sumário'), makeFile('sumario.pdf'))
    await user.click(screen.getByRole('button', { name: 'Substituir Relatório do Sumário' }))

    const cancelButton = screen.getByRole('button', { name: 'Cancelar substituição de Relatório do Sumário' })
    expect(cancelButton).toBeDisabled()

    rejectOnSend!(new Error('network error'))
    await waitFor(() => expect(cancelButton).toBeEnabled())
  })

  it('forwards the accept prop to the file input when provided', () => {
    render(
      <EditableFileSlot label="Imagem 01" url={null} onSend={vi.fn()} accept="image/*" />,
    )

    expect(screen.getByLabelText('Imagem 01')).toHaveAttribute('accept', 'image/*')
  })

  it('does not set an accept attribute when the prop is omitted', () => {
    render(<EditableFileSlot label="Relatório do Sumário" url={null} onSend={vi.fn()} />)

    expect(screen.getByLabelText('Relatório do Sumário')).not.toHaveAttribute('accept')
  })

  it('uses "Ver arquivo" as the default link text, styled as a primary file button', () => {
    render(
      <EditableFileSlot
        label="Relatório do Sumário"
        url="https://storage.test/sumario.pdf"
        onSend={vi.fn()}
      />,
    )

    const link = screen.getByRole('link', { name: 'Ver arquivo: Relatório do Sumário' })
    expect(link).toHaveTextContent(/^Ver arquivo$/)
    expect(link).toHaveAttribute('target', '_blank')
    expect(link).toHaveAttribute('rel', 'noreferrer')
    expect(link).toHaveAttribute('data-variant', 'primary')
  })

  it('shows custom linkText as the visible text, with the given accessible name', () => {
    render(
      <EditableFileSlot
        label="Relatório do Sumário"
        linkText="Clique aqui para baixar o arquivo do relatório"
        linkAriaLabel="Clique aqui para baixar o arquivo do relatório (Relatório do Sumário)"
        url="https://storage.test/sumario.pdf"
        onSend={vi.fn()}
      />,
    )

    const link = screen.getByRole('link', {
      name: 'Clique aqui para baixar o arquivo do relatório (Relatório do Sumário)',
    })
    expect(link).toHaveTextContent(/^Clique aqui para baixar o arquivo do relatório$/)
    expect(link).toHaveAttribute('href', 'https://storage.test/sumario.pdf')
    expect(screen.getByText('Relatório do Sumário')).toBeInTheDocument()
    expect(screen.queryByText('Ver arquivo')).not.toBeInTheDocument()
  })

  it('falls back to "Ver arquivo: {label}" as the accessible name when none is given', () => {
    render(
      <EditableFileSlot
        label="Relatório do Sumário"
        linkText="Abrir relatório"
        url="https://storage.test/sumario.pdf"
        onSend={vi.fn()}
      />,
    )

    expect(
      screen.getByRole('link', { name: 'Ver arquivo: Relatório do Sumário' }),
    ).toHaveTextContent(/^Abrir relatório$/)
  })
})
