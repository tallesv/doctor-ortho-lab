import { describe, it, expect, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import Button from './Button'

describe('Button', () => {
  it('renders its children', () => {
    render(<Button>Salvar</Button>)
    expect(screen.getByRole('button', { name: 'Salvar' })).toBeInTheDocument()
  })

  it('forwards a ref to the underlying button element', () => {
    const ref = vi.fn()
    render(<Button ref={ref}>Salvar</Button>)
    expect(ref).toHaveBeenCalledWith(expect.any(HTMLButtonElement))
  })

  it('applies the pointer cursor when enabled', () => {
    render(<Button>Salvar</Button>)
    expect(screen.getByRole('button', { name: 'Salvar' })).toHaveClass('cursor-pointer')
  })

  it('applies a not-allowed cursor and disables the button when disabled', () => {
    render(<Button disabled>Salvar</Button>)
    const button = screen.getByRole('button', { name: 'Salvar' })
    expect(button).toBeDisabled()
    expect(button).toHaveClass('disabled:cursor-not-allowed')
  })

  it('disables the button and shows a spinner when isLoading is true', () => {
    render(<Button isLoading>Salvando...</Button>)
    const button = screen.getByRole('button', { name: 'Salvando...' })
    expect(button).toBeDisabled()
    expect(button.querySelector('svg')).toBeInTheDocument()
  })

  it('does not show a spinner when isLoading is false or omitted', () => {
    render(<Button>Salvar</Button>)
    const button = screen.getByRole('button', { name: 'Salvar' })
    expect(button.querySelector('svg')).not.toBeInTheDocument()
  })

  it('applies the primary variant styles by default', () => {
    render(<Button>Salvar</Button>)
    expect(screen.getByRole('button', { name: 'Salvar' })).toHaveClass('bg-sky-500')
  })

  it('applies the secondary variant styles when variant="secondary"', () => {
    render(<Button variant="secondary">Limpar</Button>)
    const button = screen.getByRole('button', { name: 'Limpar' })
    expect(button).toHaveClass('border')
    expect(button).not.toHaveClass('bg-sky-500')
  })
})
