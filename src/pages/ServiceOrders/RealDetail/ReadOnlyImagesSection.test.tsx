import { describe, it, expect } from 'vitest'
import { render, screen } from '@testing-library/react'
import ReadOnlyImagesSection from './ReadOnlyImagesSection'

describe('ReadOnlyImagesSection', () => {
  it('shows the heading and a pending message for all three images', () => {
    render(<ReadOnlyImagesSection />)

    expect(screen.getByRole('heading', { name: 'Imagens' })).toBeInTheDocument()
    expect(screen.getByText('Imagem 01')).toBeInTheDocument()
    expect(screen.getByText('Imagem 02')).toBeInTheDocument()
    expect(screen.getByText('Imagem 03')).toBeInTheDocument()
    expect(screen.getAllByText('Aguardando envio')).toHaveLength(3)
  })
})
