import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import EditBranchModal from './EditBranchModal'
import type { Branch } from '@/@types'

vi.mock('@/config/firebase', () => ({ auth: { currentUser: null } }))
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }))

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })
}

const BRANCH: Branch = {
  id: '5',
  documentationCenterId: '4',
  name: 'Filial Moema',
  createdAt: '2026-02-01T00:00:00.000Z',
  documentationCenterName: 'OrtoDoc Imagem',
  creditBalance: 100,
}

function renderModal(branch: Branch | null, onClose = vi.fn()) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <QueryClientProvider client={queryClient}>
      <EditBranchModal branch={branch} onClose={onClose} />
    </QueryClientProvider>,
  )
}

describe('EditBranchModal', () => {
  beforeEach(() => {
    vi.stubGlobal('fetch', vi.fn())
  })

  it('prefills the name field with the branch being edited', () => {
    renderModal(BRANCH)

    expect(screen.getByRole('dialog', { name: 'Editar Filial' })).toBeInTheDocument()
    expect(screen.getByLabelText('Nome da filial')).toHaveValue('Filial Moema')
  })

  it('shows a validation error on empty submit', async () => {
    const user = userEvent.setup()
    renderModal(BRANCH)

    await user.clear(screen.getByLabelText('Nome da filial'))
    await user.click(screen.getByRole('button', { name: 'Salvar' }))

    expect(await screen.findByText('Informe o nome da filial.')).toBeInTheDocument()
  })

  it('submits a PATCH with only the name field and calls onClose on success', async () => {
    const user = userEvent.setup()
    const onClose = vi.fn()
    vi.mocked(fetch).mockResolvedValue(
      jsonResponse({
        id: 5,
        documentation_center_id: 4,
        name: 'Filial Moema Renomeada',
        created_at: '2026-02-01T00:00:00.000Z',
        updated_at: '2026-02-02T00:00:00.000Z',
      }),
    )
    renderModal(BRANCH, onClose)

    await user.clear(screen.getByLabelText('Nome da filial'))
    await user.type(screen.getByLabelText('Nome da filial'), 'Filial Moema Renomeada')
    await user.click(screen.getByRole('button', { name: 'Salvar' }))

    await waitFor(() => expect(onClose).toHaveBeenCalled())

    const patchCall = vi.mocked(fetch).mock.calls.find(([, init]) => init?.method === 'PATCH')
    expect(patchCall?.[0]).toContain('/branches/5')
    expect(JSON.parse(patchCall![1]!.body as string)).toEqual({
      branch: { name: 'Filial Moema Renomeada' },
    })
  })
})
