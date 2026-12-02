import { describe, it, expect, vi, beforeEach } from 'vitest'
import { fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import RequestEvaluation from './RequestEvaluation'
import { useRequestLabEvaluationMutation } from '@/shared/api/LabEvaluations'
import { useUserCreditQuery } from '@/shared/api/Users/useUserCreditQuery'

vi.mock('@/config/firebase', () => ({ auth: { currentUser: null } }))
vi.mock('@/hooks/auth', () => ({ useAuth: () => ({ user: { uid: 'fb' } }) }))
vi.mock('@/shared/api/LabEvaluations')
vi.mock('@/shared/api/Users/useUserCreditQuery')

const mutate = vi.fn()
const onClose = vi.fn()

function renderModal(creditAmount: number | null) {
  vi.mocked(useUserCreditQuery).mockReturnValue({ data: { creditAmount, discount: null } } as never)
  render(
    <MemoryRouter>
      <RequestEvaluation patientId="5" takenOn="2026-11-20" open onClose={onClose} />
    </MemoryRouter>,
  )
}

beforeEach(() => {
  vi.resetAllMocks()
  vi.mocked(useRequestLabEvaluationMutation).mockReturnValue({ mutate, isPending: false } as never)
})

describe('RequestEvaluation', () => {
  it('shows permanent as the only enabled dentition and the current balance', () => {
    renderModal(3)
    expect(screen.getByRole('radio', { name: 'Permanente' })).toBeChecked()
    expect(screen.getByRole('radio', { name: /Mista/ })).toBeDisabled()
    expect(screen.getByRole('radio', { name: /Decídua/ })).toBeDisabled()
    expect(screen.getAllByText(/Em breve/)).toHaveLength(2)
    expect(screen.getByText('Saldo atual: 3 créditos')).toBeInTheDocument()
    expect(screen.getByRole('radio', { name: 'Ortodôntico' })).toBeChecked()
  })

  it('confirms with the chosen opinion', () => {
    renderModal(3)
    fireEvent.click(screen.getByRole('radio', { name: 'Ortopédico' }))
    fireEvent.click(screen.getByRole('button', { name: 'Solicitar avaliação' }))
    expect(mutate).toHaveBeenCalledWith(
      { takenOn: '2026-11-20', dentition: 'permanent', opinion: 'orthopedic' },
      expect.any(Object),
    )
  })

  it('with no balance disables confirm and offers to buy credits', () => {
    renderModal(0)
    expect(screen.getByRole('button', { name: 'Solicitar avaliação' })).toBeDisabled()
    expect(screen.getByRole('link', { name: 'Comprar créditos' })).toHaveAttribute('href', '/centro/creditos')
  })
})
