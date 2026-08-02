import { describe, it, expect, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import Input from './Input'

describe('Input', () => {
  it('renders a label linked to the input', () => {
    render(<Input label="Nome" name="name" />)
    expect(screen.getByLabelText('Nome')).toBeInTheDocument()
  })

  it('calls onChange as the user types', async () => {
    const user = userEvent.setup()
    const handleChange = vi.fn()
    render(<Input label="Nome" name="name" onChange={handleChange} />)

    await user.type(screen.getByLabelText('Nome'), 'ab')

    expect(handleChange).toHaveBeenCalledTimes(2)
  })

  it('shows an error message and marks the input invalid', () => {
    render(<Input label="Nome" name="name" error="Informe o nome." />)

    expect(screen.getByText('Informe o nome.')).toBeInTheDocument()
    expect(screen.getByLabelText('Nome')).toHaveAttribute('aria-invalid', 'true')
  })

  it('renders no error message when none is given', () => {
    render(<Input label="Nome" name="name" />)

    expect(screen.queryByText(/informe/i)).not.toBeInTheDocument()
    expect(screen.getByLabelText('Nome')).toHaveAttribute('aria-invalid', 'false')
    expect(screen.getByLabelText('Nome')).not.toHaveAttribute('aria-describedby')
  })

  it('links the input to its error message via aria-describedby', () => {
    render(<Input label="Nome" name="name" error="Informe o nome." />)

    const input = screen.getByLabelText('Nome')
    expect(input).toHaveAccessibleDescription('Informe o nome.')
    expect(input).toHaveAttribute('aria-describedby', 'name-error')
  })

  it('falls back to a generated id so two id-less inputs do not collide', () => {
    render(
      <>
        <Input label="Primeiro" />
        <Input label="Segundo" />
      </>,
    )

    const first = screen.getByLabelText('Primeiro')
    const second = screen.getByLabelText('Segundo')

    expect(first.id).not.toBe('')
    expect(second.id).not.toBe('')
    expect(first.id).not.toBe(second.id)
  })
})
