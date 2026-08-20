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

    fireEvent.drop(screen.getByRole('button', { name: 'Relatório do Sumário' }), {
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

    fireEvent.keyDown(screen.getByRole('button', { name: 'Relatório do Sumário' }), {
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

    const dropzone = screen.getByRole('button', { name: 'Relatório do Sumário' })
    const errorMessage = screen.getByText('Envie o relatório do sumário.')
    expect(dropzone).toHaveAttribute('aria-describedby', errorMessage.id)
  })
})
