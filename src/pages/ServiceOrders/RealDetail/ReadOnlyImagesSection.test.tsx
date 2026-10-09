import { describe, it, expect } from 'vitest'
import { render, screen } from '@testing-library/react'
import ReadOnlyImagesSection from './ReadOnlyImagesSection'
import type { RealServiceOrder } from '@/@types'

function makeServiceOrder(overrides: Partial<RealServiceOrder> = {}): RealServiceOrder {
  return {
    id: 'os-1',
    branchId: 'branch-1',
    orthodontistId: 'orth-1',
    orderNumber: 'OS-2026-001',
    status: 'sent',
    requestDate: '2026-08-08',
    responseDate: null,
    patientId: 'patient-1',
    patientName: 'Maria Silva',
    age: 14,
    dentition: 'mixed',
    opinion: 'ortho_surgical',
    upperArch: null,
    lowerArch: null,
    profileTeleradiography: null,
    reportUrl: null,
    reportSummaryUrl: null,
    image1: null,
    image2: null,
    image3: null,
    createdAt: '2026-08-08T10:00:00.000Z',
    updatedAt: '2026-08-08T10:00:00.000Z',
    branch: { id: 'branch-1', documentationCenterId: 'dc-1', name: 'Filial Paulista' },
    orthodontist: {
      id: 'orth-1',
      name: 'Dr. Exemplo',
      email: 'exemplo@clinicabr.com',
      phoneNumber: '(11) 99999-9999',
      specialty: 'Ortodontia',
      firebaseId: 'firebase_123456',
    },
    ...overrides,
  }
}

describe('ReadOnlyImagesSection', () => {
  it('shows a pending message for each image that has not been sent', () => {
    render(<ReadOnlyImagesSection os={makeServiceOrder()} />)

    expect(screen.getByRole('heading', { name: 'Imagens' })).toBeInTheDocument()
    expect(screen.getAllByText('Aguardando envio')).toHaveLength(3)
  })

  it('shows a link for each image that has been sent', () => {
    render(
      <ReadOnlyImagesSection
        os={makeServiceOrder({
          image1: 'https://storage.test/imagem1.jpg',
          image2: 'https://storage.test/imagem2.jpg',
          image3: 'https://storage.test/imagem3.jpg',
        })}
      />,
    )

    expect(screen.getByRole('link', { name: 'Ver arquivo: Imagem Panorâmica' })).toHaveAttribute(
      'href',
      'https://storage.test/imagem1.jpg',
    )
    expect(screen.getByRole('link', { name: 'Ver arquivo: Fotografias Faciais' })).toHaveAttribute(
      'href',
      'https://storage.test/imagem2.jpg',
    )
    expect(screen.getByRole('link', { name: 'Ver arquivo: Fotografias Intraorais' })).toHaveAttribute(
      'href',
      'https://storage.test/imagem3.jpg',
    )
    expect(screen.queryByText('Aguardando envio')).not.toBeInTheDocument()
  })

  it('shows a link for only the images that have been sent, and a pending message for the others', () => {
    render(
      <ReadOnlyImagesSection
        os={makeServiceOrder({ image2: 'https://storage.test/imagem2.jpg' })}
      />,
    )

    expect(screen.getByRole('link', { name: 'Ver arquivo: Fotografias Faciais' })).toHaveAttribute(
      'href',
      'https://storage.test/imagem2.jpg',
    )
    expect(screen.getAllByText('Aguardando envio')).toHaveLength(2)
  })

  it('renders sent images as button-style "Ver arquivo" links that open in a new tab', () => {
    render(
      <ReadOnlyImagesSection
        os={makeServiceOrder({
          image1: 'https://storage.test/imagem1.jpg',
          image2: 'https://storage.test/imagem2.jpg',
          image3: 'https://storage.test/imagem3.jpg',
        })}
      />,
    )

    const links = screen.getAllByRole('link')
    expect(links).toHaveLength(3)
    for (const link of links) {
      expect(link).toHaveTextContent(/^Ver arquivo$/)
      expect(link).toHaveAttribute('target', '_blank')
      expect(link).toHaveAttribute('rel', 'noreferrer')
      expect(link).toHaveAttribute('data-variant', 'primary')
      expect(link).toHaveClass('border', 'bg-sky-50')
      expect(link.querySelector('svg.lucide-download')).toBeInTheDocument()
    }
  })
})
