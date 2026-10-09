import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { ref, uploadBytes, getDownloadURL, deleteObject } from 'firebase/storage'
import EditableReportSection from './EditableReportSection'
import type { RealServiceOrder } from '@/@types'

// Required stub — see the "Why test files mock @/config/firebase" note in src/test/setup.ts.
vi.mock('@/config/firebase', () => ({ auth: { currentUser: null }, storage: {} }))
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }))
vi.mock('firebase/storage', () => ({
  ref: vi.fn(),
  uploadBytes: vi.fn(),
  getDownloadURL: vi.fn(),
  deleteObject: vi.fn(),
}))

const mockedRef = vi.mocked(ref)
const mockedUploadBytes = vi.mocked(uploadBytes)
const mockedGetDownloadURL = vi.mocked(getDownloadURL)
const mockedDeleteObject = vi.mocked(deleteObject)

const SUMMARY_LINK_NAME =
  'Clique aqui para baixar o arquivo do relatório (Relatório do Sumário)'
const ALTERNATIVE_LINK_NAME =
  'Clique aqui para ver o plano alternativo (Alternativa do Plano de Tratamento)'

function makeFile(name: string) {
  return new File(['conteudo'], name, { type: 'application/pdf' })
}

function jsonResponse(body: object, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })
}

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

function renderSection(os: RealServiceOrder) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  })
  return render(
    <QueryClientProvider client={queryClient}>
      <EditableReportSection os={os} />
    </QueryClientProvider>,
  )
}

beforeEach(() => {
  mockedRef.mockReset()
  mockedUploadBytes.mockReset()
  mockedGetDownloadURL.mockReset()
  mockedDeleteObject.mockReset()
  mockedRef.mockImplementation((_storage, path) => ({ fullPath: path }) as never)
  mockedUploadBytes.mockResolvedValue({} as never)
  mockedGetDownloadURL.mockImplementation(
    async (fileRef) => `https://storage.test/${(fileRef as { fullPath: string }).fullPath}`,
  )
  mockedDeleteObject.mockResolvedValue(undefined as never)
  vi.stubGlobal('fetch', vi.fn())
  vi.mocked(fetch).mockResolvedValue(jsonResponse({ id: 'os-1' }))
})

describe('EditableReportSection', () => {
  it('renders the section heading and both file slots', () => {
    renderSection(makeServiceOrder())

    expect(
      screen.getByRole('heading', { name: 'Relatório de Programação' }),
    ).toBeInTheDocument()
    expect(screen.getByLabelText('Relatório do Sumário')).toBeInTheDocument()
    expect(screen.getByLabelText('Alternativa do Plano de Tratamento')).toBeInTheDocument()
  })

  it('uploads and persists a single report without a status change when the other report is still missing', async () => {
    const user = userEvent.setup()
    renderSection(makeServiceOrder())

    await user.upload(screen.getByLabelText('Relatório do Sumário'), makeFile('sumario.pdf'))
    await user.click(screen.getByRole('button', { name: 'Enviar Relatório do Sumário' }))

    await waitFor(() => expect(fetch).toHaveBeenCalled())
    expect(fetch).toHaveBeenCalledTimes(1)

    expect(mockedRef).toHaveBeenCalledWith(
      expect.anything(),
      expect.stringMatching(
        /^service-orders\/branch-1\/os-1\/reports\/[0-9a-f-]{36}-sumario\.pdf$/,
      ),
    )

    const patchCall = vi.mocked(fetch).mock.calls.find(([, init]) => init?.method === 'PATCH')
    const body = JSON.parse(patchCall![1]!.body as string)
    expect(patchCall?.[0]).toContain('/service_orders/os-1')
    expect(body.service_order.report_summary_url).toMatch(
      /^https:\/\/storage\.test\/service-orders\/branch-1\/os-1\/reports\/[0-9a-f-]{36}-sumario\.pdf$/,
    )
    expect(body.service_order.status).toBeUndefined()
    expect(mockedDeleteObject).not.toHaveBeenCalled()
  })

  it('marks the order answered when the second report is persisted', async () => {
    const user = userEvent.setup()
    vi.mocked(fetch).mockImplementation(async (_url, init) => {
      const body = JSON.parse((init as RequestInit).body as string)
      if (body.service_order.report_url) {
        return jsonResponse({
          id: 'os-1',
          status: 'sent',
          report_summary_url: 'https://storage.test/existing-sumario.pdf',
          report_url: body.service_order.report_url,
        })
      }
      return jsonResponse({ id: 'os-1', status: 'answered' })
    })

    renderSection(
      makeServiceOrder({ reportSummaryUrl: 'https://storage.test/existing-sumario.pdf' }),
    )

    await user.upload(
      screen.getByLabelText('Alternativa do Plano de Tratamento'),
      makeFile('alternativa.pdf'),
    )
    await user.click(
      screen.getByRole('button', { name: 'Enviar Alternativa do Plano de Tratamento' }),
    )

    await waitFor(() => expect(fetch).toHaveBeenCalledTimes(2))

    const patchCalls = vi.mocked(fetch).mock.calls.filter(([, init]) => init?.method === 'PATCH')
    const firstBody = JSON.parse(patchCalls[0][1]!.body as string)
    const secondBody = JSON.parse(patchCalls[1][1]!.body as string)

    expect(firstBody.service_order.status).toBeUndefined()
    expect(firstBody.service_order.report_url).toMatch(
      /^https:\/\/storage\.test\/service-orders\/branch-1\/os-1\/reports\/[0-9a-f-]{36}-alternativa\.pdf$/,
    )
    expect(secondBody.service_order.status).toBe('answered')
  })

  it('deletes the previous file after replacing an already-sent report', async () => {
    const user = userEvent.setup()
    const oldUrl = 'https://storage.test/service-orders/branch-1/os-1/reports/OLD-sumario.pdf'
    renderSection(makeServiceOrder({ reportSummaryUrl: oldUrl }))

    await user.click(screen.getByRole('button', { name: 'Substituir Relatório do Sumário' }))
    await user.upload(
      screen.getByLabelText('Relatório do Sumário'),
      makeFile('novo-sumario.pdf'),
    )
    await user.click(screen.getByRole('button', { name: 'Substituir Relatório do Sumário' }))

    await waitFor(() => expect(fetch).toHaveBeenCalled())
    await waitFor(() => expect(mockedDeleteObject).toHaveBeenCalled())

    expect(mockedRef).toHaveBeenCalledWith(expect.anything(), oldUrl)
  })

  it('does not surface an error when deleting the old file after a successful replace fails', async () => {
    const user = userEvent.setup()
    const oldUrl = 'https://storage.test/service-orders/branch-1/os-1/reports/OLD-sumario.pdf'
    mockedDeleteObject.mockRejectedValue(new Error('not-found'))
    renderSection(makeServiceOrder({ reportSummaryUrl: oldUrl }))

    await user.click(screen.getByRole('button', { name: 'Substituir Relatório do Sumário' }))
    await user.upload(screen.getByLabelText('Relatório do Sumário'), makeFile('novo-sumario.pdf'))
    await user.click(screen.getByRole('button', { name: 'Substituir Relatório do Sumário' }))

    await waitFor(() => expect(fetch).toHaveBeenCalled())
    await waitFor(() => expect(mockedDeleteObject).toHaveBeenCalled())

    expect(
      screen.queryByText('Não foi possível enviar o arquivo. Tente novamente.'),
    ).not.toBeInTheDocument()
    expect(
      screen.getByRole('link', { name: SUMMARY_LINK_NAME }),
    ).toBeInTheDocument()
  })

  it('keeps the selected file and does not delete anything when persisting fails', async () => {
    const user = userEvent.setup()
    vi.mocked(fetch).mockResolvedValue(jsonResponse({ error: 'server error' }, 500))
    renderSection(makeServiceOrder())

    await user.upload(screen.getByLabelText('Relatório do Sumário'), makeFile('sumario.pdf'))
    await user.click(screen.getByRole('button', { name: 'Enviar Relatório do Sumário' }))

    expect(
      await screen.findByText('Não foi possível enviar o arquivo. Tente novamente.'),
    ).toBeInTheDocument()
    expect(screen.getByText('sumario.pdf')).toBeInTheDocument()
    expect(mockedDeleteObject).not.toHaveBeenCalled()
  })

  it('renders sent reports with descriptive link text, labels, and Substituir', () => {
    renderSection(
      makeServiceOrder({
        reportSummaryUrl: 'https://storage.test/sumario.pdf',
        reportUrl: 'https://storage.test/alternativa.pdf',
      }),
    )

    const summaryLink = screen.getByRole('link', { name: SUMMARY_LINK_NAME })
    expect(summaryLink).toHaveTextContent(/^Clique aqui para baixar o arquivo do relatório$/)
    expect(summaryLink).toHaveAttribute('href', 'https://storage.test/sumario.pdf')
    const alternativeLink = screen.getByRole('link', { name: ALTERNATIVE_LINK_NAME })
    expect(alternativeLink).toHaveTextContent(/^Clique aqui para ver o plano alternativo$/)
    expect(alternativeLink).toHaveAttribute('href', 'https://storage.test/alternativa.pdf')

    expect(screen.getByText('Relatório do Sumário')).toBeInTheDocument()
    expect(screen.getByText('Alternativa do Plano de Tratamento')).toBeInTheDocument()
    expect(
      screen.getByRole('button', { name: 'Substituir Relatório do Sumário' }),
    ).toBeInTheDocument()
    expect(
      screen.getByRole('button', { name: 'Substituir Alternativa do Plano de Tratamento' }),
    ).toBeInTheDocument()
    expect(screen.queryByText('Ver arquivo')).not.toBeInTheDocument()
  })

  it('shows the upload control and no link for a report that has not been sent', () => {
    renderSection(makeServiceOrder())

    expect(screen.getByLabelText('Relatório do Sumário')).toBeInTheDocument()
    expect(screen.getByLabelText('Alternativa do Plano de Tratamento')).toBeInTheDocument()
    expect(screen.queryByRole('link')).not.toBeInTheDocument()
  })
})
