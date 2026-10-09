import { describe, it, expect } from 'vitest'
import { render, screen } from '@testing-library/react'
import ReportSection from './ReportSection'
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

describe('ReportSection', () => {
  it('shows a pending message for each report that has not been sent', () => {
    render(<ReportSection os={makeServiceOrder()} />)

    expect(screen.getByRole('heading', { name: 'Relatório de Programação' })).toBeInTheDocument()
    expect(screen.getAllByText('Aguardando envio')).toHaveLength(2)
  })

  it('shows a link for each report that has been sent', () => {
    render(
      <ReportSection
        os={makeServiceOrder({
          reportSummaryUrl: 'https://storage.test/sumario.pdf',
          reportUrl: 'https://storage.test/alternativa.pdf',
        })}
      />,
    )

    expect(
      screen.getByRole('link', { name: 'Clique aqui para baixar o arquivo do relatório (Relatório do Sumário)' }),
    ).toHaveAttribute('href', 'https://storage.test/sumario.pdf')
    expect(
      screen.getByRole('link', { name: 'Clique aqui para ver o plano alternativo (Alternativa do Plano de Tratamento)' }),
    ).toHaveAttribute('href', 'https://storage.test/alternativa.pdf')
    expect(screen.queryByText('Aguardando envio')).not.toBeInTheDocument()
  })

  it('shows a link for only the report that has been sent, and a pending message for the other', () => {
    render(
      <ReportSection
        os={makeServiceOrder({ reportSummaryUrl: 'https://storage.test/sumario.pdf' })}
      />,
    )

    expect(
      screen.getByRole('link', { name: 'Clique aqui para baixar o arquivo do relatório (Relatório do Sumário)' }),
    ).toHaveAttribute('href', 'https://storage.test/sumario.pdf')
    expect(screen.getByText('Aguardando envio')).toBeInTheDocument()
  })

  it('uses descriptive visible link text, keeps the uppercase labels, and styles links as buttons', () => {
    render(
      <ReportSection
        os={makeServiceOrder({
          reportSummaryUrl: 'https://storage.test/sumario.pdf',
          reportUrl: 'https://storage.test/alternativa.pdf',
        })}
      />,
    )

    const summaryLink = screen.getByRole('link', { name: 'Clique aqui para baixar o arquivo do relatório (Relatório do Sumário)' })
    const alternativeLink = screen.getByRole('link', { name: 'Clique aqui para ver o plano alternativo (Alternativa do Plano de Tratamento)' })
    expect(summaryLink).toHaveTextContent(/^Clique aqui para baixar o arquivo do relatório$/)
    expect(alternativeLink).toHaveTextContent(/^Clique aqui para ver o plano alternativo$/)
    for (const link of [summaryLink, alternativeLink]) {
      expect(link).toHaveAttribute('target', '_blank')
      expect(link).toHaveAttribute('rel', 'noreferrer')
      expect(link).toHaveAttribute('data-variant', 'primary')
      expect(link.querySelector('svg.lucide-download')).toBeInTheDocument()
    }

    const summaryLabel = screen.getByText('Relatório do Sumário')
    expect(summaryLabel.tagName).toBe('DT')
    expect(summaryLabel).toHaveClass('uppercase')
    expect(screen.getByText('Alternativa do Plano de Tratamento')).toHaveClass('uppercase')
    expect(screen.queryByText('Ver arquivo')).not.toBeInTheDocument()
  })

  it('shows "Aguardando envio" as plain text, not a link, for unsent reports', () => {
    render(<ReportSection os={makeServiceOrder()} />)

    expect(screen.getAllByText('Aguardando envio')[0].tagName).toBe('SPAN')
    expect(screen.queryByRole('link')).not.toBeInTheDocument()
  })
})
