import { describe, it, expect, vi } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import FileUpload from './FileUpload'

function makeFile(name: string) {
  return new File(['conteudo'], name, { type: 'application/octet-stream' })
}

describe('FileUpload', () => {
  it('shows placeholder text when no file is selected', () => {
    render(<FileUpload label="Relatório do Sumário" value={null} onChange={vi.fn()} />)

    expect(
      screen.getByText('Arraste um arquivo aqui ou clique para selecionar'),
    ).toBeInTheDocument()
  })

  it('shows the selected file name instead of the placeholder', () => {
    const file = makeFile('sumario.pdf')
    render(<FileUpload label="Relatório do Sumário" value={file} onChange={vi.fn()} />)

    expect(screen.getByText('sumario.pdf')).toBeInTheDocument()
    expect(
      screen.queryByText('Arraste um arquivo aqui ou clique para selecionar'),
    ).not.toBeInTheDocument()
  })

  it('calls onChange with the picked file when a file is selected via the file input', async () => {
    const user = userEvent.setup()
    const handleChange = vi.fn()
    render(<FileUpload label="Relatório do Sumário" value={null} onChange={handleChange} />)
    const file = makeFile('sumario.pdf')

    await user.upload(screen.getByLabelText('Relatório do Sumário'), file)

    expect(handleChange).toHaveBeenCalledWith(file)
  })

  it('calls onChange with the dropped file when a file is dropped on the zone', () => {
    const handleChange = vi.fn()
    render(<FileUpload label="Relatório do Sumário" value={null} onChange={handleChange} />)
    const file = makeFile('sumario.pdf')

    fireEvent.drop(screen.getByRole('button'), {
      dataTransfer: { files: [file] },
    })

    expect(handleChange).toHaveBeenCalledWith(file)
  })

  it('calls onChange with null when the remove button is clicked, without reopening the picker', async () => {
    const user = userEvent.setup()
    const handleChange = vi.fn()
    const clickSpy = vi.spyOn(HTMLInputElement.prototype, 'click')
    const file = makeFile('sumario.pdf')
    render(<FileUpload label="Relatório do Sumário" value={file} onChange={handleChange} />)

    await user.click(screen.getByRole('button', { name: 'Remover sumario.pdf' }))

    expect(handleChange).toHaveBeenCalledWith(null)
    expect(clickSpy).not.toHaveBeenCalled()
    clickSpy.mockRestore()
  })

  it('opens the file picker when Enter is pressed on the drop zone', () => {
    const clickSpy = vi.spyOn(HTMLInputElement.prototype, 'click')
    render(<FileUpload label="Relatório do Sumário" value={null} onChange={vi.fn()} />)

    fireEvent.keyDown(screen.getByRole('button'), {
      key: 'Enter',
    })

    expect(clickSpy).toHaveBeenCalled()
    clickSpy.mockRestore()
  })

  it('shows an error message associated with the drop zone via aria-describedby', () => {
    render(
      <FileUpload
        label="Relatório do Sumário"
        value={null}
        onChange={vi.fn()}
        error="Envie o relatório do sumário."
      />,
    )

    const dropzone = screen.getByRole('button')
    const errorMessage = screen.getByText('Envie o relatório do sumário.')
    expect(dropzone).toHaveAttribute('aria-describedby', errorMessage.id)
  })

  it('provides distinct per-field accessible names for multiple FileUpload instances', () => {
    render(
      <>
        <FileUpload label="Relatório do Sumário" value={null} onChange={vi.fn()} />
        <FileUpload label="Anexo Importante" value={null} onChange={vi.fn()} />
      </>,
    )

    const dropzone1 = screen.getByRole('button', { name: 'Selecionar arquivo: Relatório do Sumário' })
    const dropzone2 = screen.getByRole('button', { name: 'Selecionar arquivo: Anexo Importante' })

    expect(dropzone1).toBeInTheDocument()
    expect(dropzone2).toBeInTheDocument()
    expect(dropzone1).not.toBe(dropzone2)
  })

  it('allows reselecting the same file after removal', async () => {
    const user = userEvent.setup()
    const handleChange = vi.fn()
    const file = makeFile('sumario.pdf')
    const { rerender } = render(
      <FileUpload label="Relatório do Sumário" value={file} onChange={handleChange} />,
    )

    const removeButton = screen.getByRole('button', { name: 'Remover sumario.pdf' })
    await user.click(removeButton)

    expect(handleChange).toHaveBeenCalledWith(null)
    expect(screen.getByLabelText('Relatório do Sumário')).toHaveValue('')

    handleChange.mockClear()
    rerender(<FileUpload label="Relatório do Sumário" value={null} onChange={handleChange} />)

    await user.upload(screen.getByLabelText('Relatório do Sumário'), file)

    expect(handleChange).toHaveBeenCalledWith(file)
  })
})
