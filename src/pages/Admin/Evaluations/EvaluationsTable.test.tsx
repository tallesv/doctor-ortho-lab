import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import EvaluationsTable from './EvaluationsTable'
import { useLabEvaluationsQuery } from '@/shared/api/LabEvaluations'

vi.mock('@/config/firebase', () => ({ auth: { currentUser: null } }))
vi.mock('@/shared/api/LabEvaluations')

const rows = [
  {
    id: '4',
    status: 'requested',
    takenOn: '2026-11-20',
    dentition: 'permanent',
    opinion: 'ortho_surgical',
    createdAt: '2026-11-21T13:00:00.000Z',
    answeredAt: null,
    patient: { id: '9', name: 'Maria Silva' },
    documentationCenter: { id: '2', name: 'Centro Paulista' },
    requestedBy: { id: '1', name: 'Dr. Exemplo' },
  },
  {
    id: '5',
    status: 'answered',
    takenOn: '2026-11-10',
    dentition: 'permanent',
    opinion: 'orthodontic',
    createdAt: '2026-11-11T13:00:00.000Z',
    answeredAt: '2026-11-12T13:00:00.000Z',
    patient: { id: '8', name: 'João Souza' },
    documentationCenter: { id: '2', name: 'Centro Paulista' },
    requestedBy: { id: '1', name: 'Dr. Exemplo' },
  },
]

function mockQuery(data: unknown, extra: Record<string, unknown> = {}) {
  vi.mocked(useLabEvaluationsQuery).mockReturnValue({ data, isLoading: false, isError: false, ...extra } as never)
}

function renderTable() {
  return render(
    <MemoryRouter>
      <EvaluationsTable />
    </MemoryRouter>,
  )
}

describe('EvaluationsTable', () => {
  beforeEach(() => {
    vi.mocked(useLabEvaluationsQuery).mockReset()
    mockQuery(rows)
  })

  it('asks for pending evaluations by default', () => {
    renderTable()
    expect(useLabEvaluationsQuery).toHaveBeenLastCalledWith('requested')
  })

  it('renders each evaluation with the documentation date, opinion and status', () => {
    renderTable()
    const row = screen.getByText('Maria Silva').closest('tr')!
    expect(within(row).getByText('Centro Paulista')).toBeInTheDocument()
    expect(within(row).getByText('20/11/2026')).toBeInTheDocument()
    expect(within(row).getByText('Orto-cirúrgico')).toBeInTheDocument()
    expect(within(row).getByText('Pendente')).toBeInTheDocument()
    expect(within(row).getByRole('link', { name: 'Abrir' })).toHaveAttribute('href', '/admin/avaliacoes/4')
  })

  it('renders a dash for a row whose center and requester are null', () => {
    mockQuery([{ ...rows[0], documentationCenter: null, requestedBy: null }, rows[1]])
    renderTable()
    const row = screen.getByText('Maria Silva').closest('tr')!
    // answeredAt também é nulo nesta linha: dois traços (centro e respondida em)
    expect(within(row).getAllByText('—')).toHaveLength(2)
    expect(within(row).queryByText('Centro Paulista')).not.toBeInTheDocument()
    expect(screen.getByText('João Souza')).toBeInTheDocument()
  })

  it('switches the status passed to the hook with the filter', async () => {
    const user = userEvent.setup()
    renderTable()
    await user.selectOptions(screen.getByLabelText('Status'), 'answered')
    expect(useLabEvaluationsQuery).toHaveBeenLastCalledWith('answered')
    await user.selectOptions(screen.getByLabelText('Status'), 'all')
    expect(useLabEvaluationsQuery).toHaveBeenLastCalledWith(undefined)
  })

  it('shows the empty and error states', () => {
    mockQuery([])
    const { unmount } = renderTable()
    expect(screen.getByText('Nenhuma avaliação encontrada.')).toBeInTheDocument()
    unmount()
    mockQuery(undefined, { isError: true })
    renderTable()
    expect(screen.getByText('Não foi possível carregar as avaliações.')).toBeInTheDocument()
  })
})
