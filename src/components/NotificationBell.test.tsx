import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import NotificationBell from './NotificationBell'
import { useAuth } from '@/hooks/auth'
import {
  useNotificationsQuery,
  useMarkNotificationReadMutation,
  useMarkNotificationsReadMutation,
} from '@/shared/api/Notifications'
import type { NotificationItem, NotificationsResponse } from '@/@types'

// Required stub — see the "Why test files mock @/config/firebase" note in src/test/setup.ts.
vi.mock('@/config/firebase', () => ({ auth: {} }))
vi.mock('@/hooks/auth')
vi.mock('@/shared/api/Notifications')

const navigate = vi.fn()
vi.mock('react-router', async () => {
  const actual = await vi.importActual<typeof import('react-router')>('react-router')
  return { ...actual, useNavigate: () => navigate }
})

const mockedUseAuth = vi.mocked(useAuth)
const mockedUseNotificationsQuery = vi.mocked(useNotificationsQuery)
const mockedUseMarkRead = vi.mocked(useMarkNotificationReadMutation)
const mockedUseMarkAllRead = vi.mocked(useMarkNotificationsReadMutation)

const markRead = vi.fn()
const markAllRead = vi.fn()

function makeNotification(overrides: Partial<NotificationItem> = {}): NotificationItem {
  return {
    id: '1',
    event: 'answered',
    createdAt: '2026-10-15T12:00:00.000Z',
    read: false,
    branch: { id: '7', name: 'Filial Teste 01' },
    serviceOrder: {
      id: '42',
      orderNumber: 'OS-2026-011',
      patientName: 'Maria Silva',
      status: 'answered',
    },
    labEvaluation: null,
    ...overrides,
  }
}

function renderBell(data: Partial<NotificationsResponse> = {}, role: 'admin' | 'documentation_center' = 'documentation_center') {
  mockedUseAuth.mockReturnValue({
    user: { uid: 'fb_centro' } as never,
    role,
    loading: false,
    signIn: vi.fn(),
    signOut: vi.fn(),
  })
  mockedUseNotificationsQuery.mockReturnValue({
    data: { unreadCount: 0, unreadByBranch: {}, notifications: [], ...data },
  } as never)
  mockedUseMarkRead.mockReturnValue({ mutate: markRead } as never)
  mockedUseMarkAllRead.mockReturnValue({ mutate: markAllRead } as never)

  return render(
    <MemoryRouter>
      <NotificationBell />
    </MemoryRouter>,
  )
}

describe('NotificationBell', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('keeps the panel closed until the bell is clicked', () => {
    renderBell()
    expect(screen.queryByRole('menu')).not.toBeInTheDocument()
  })

  it('shows no badge when everything is read', () => {
    renderBell()
    expect(screen.getByRole('button', { name: 'Notificações' })).toBeInTheDocument()
  })

  it('announces the unread count on the bell', () => {
    renderBell({ unreadCount: 3 })
    expect(screen.getByRole('button', { name: 'Notificações: 3 não lidas' })).toBeInTheDocument()
    expect(screen.getByText('3')).toBeInTheDocument()
  })

  it('caps the badge at 9+', () => {
    renderBell({ unreadCount: 25 })
    expect(screen.getByText('9+')).toBeInTheDocument()
  })

  it('lists the event, the service order and the branch that changed', async () => {
    const user = userEvent.setup()
    renderBell({ unreadCount: 1, notifications: [makeNotification()] })

    await user.click(screen.getByRole('button', { name: /Notificações/ }))

    expect(screen.getByText('Ordem de serviço respondida')).toBeInTheDocument()
    expect(screen.getByText(/OS-2026-011/)).toBeInTheDocument()
    expect(screen.getByText(/Filial Teste 01/)).toBeInTheDocument()
  })

  it('labels a creation event differently from an answer', async () => {
    const user = userEvent.setup()
    renderBell({ unreadCount: 1, notifications: [makeNotification({ event: 'created' })] })

    await user.click(screen.getByRole('button', { name: /Notificações/ }))

    expect(screen.getByText('Nova ordem de serviço')).toBeInTheDocument()
  })

  it('shows an empty state when there is nothing to report', async () => {
    const user = userEvent.setup()
    renderBell()

    await user.click(screen.getByRole('button', { name: 'Notificações' }))

    expect(screen.getByText('Nenhuma notificação por enquanto.')).toBeInTheDocument()
  })

  it('marks a notification read and opens the service order', async () => {
    const user = userEvent.setup()
    renderBell({ unreadCount: 1, notifications: [makeNotification()] })

    await user.click(screen.getByRole('button', { name: /Notificações/ }))
    await user.click(screen.getByRole('menuitem'))

    expect(markRead).toHaveBeenCalledWith('1')
    expect(navigate).toHaveBeenCalledWith('/centro/ordens-de-servico/42')
  })

  it('sends an admin to the admin route for the same service order', async () => {
    const user = userEvent.setup()
    renderBell({ unreadCount: 1, notifications: [makeNotification()] }, 'admin')

    await user.click(screen.getByRole('button', { name: /Notificações/ }))
    await user.click(screen.getByRole('menuitem'))

    expect(navigate).toHaveBeenCalledWith('/admin/relatorios/42')
  })

  it('does not re-mark an already read notification', async () => {
    const user = userEvent.setup()
    renderBell({ notifications: [makeNotification({ read: true })] })

    await user.click(screen.getByRole('button', { name: 'Notificações' }))
    await user.click(screen.getByRole('menuitem'))

    expect(markRead).not.toHaveBeenCalled()
  })

  it('marks everything read from the panel header', async () => {
    const user = userEvent.setup()
    renderBell({ unreadCount: 2, notifications: [makeNotification()] })

    await user.click(screen.getByRole('button', { name: /Notificações/ }))
    await user.click(screen.getByRole('button', { name: 'Marcar todas como lidas' }))

    expect(markAllRead).toHaveBeenCalledWith(undefined)
  })

  it('hides the mark-all action when nothing is unread', async () => {
    const user = userEvent.setup()
    renderBell({ notifications: [makeNotification({ read: true })] })

    await user.click(screen.getByRole('button', { name: 'Notificações' }))

    expect(screen.queryByRole('button', { name: 'Marcar todas como lidas' })).not.toBeInTheDocument()
  })

  it('closes the panel on Escape', async () => {
    const user = userEvent.setup()
    renderBell({ notifications: [makeNotification()] })

    await user.click(screen.getByRole('button', { name: 'Notificações' }))
    expect(screen.getByRole('menu')).toBeInTheDocument()

    await user.keyboard('{Escape}')
    expect(screen.queryByRole('menu')).not.toBeInTheDocument()
  })

  describe('LAB evaluation notifications', () => {
    const evaluation = makeNotification({
      id: '9',
      event: 'evaluation_answered',
      branch: null,
      serviceOrder: null,
      labEvaluation: { id: '3', patientId: '77', patientName: 'João Souza', takenOn: '2026-11-20' },
    })

    it('renders and opens the record on that date for the center', async () => {
      const user = userEvent.setup()
      renderBell({ unreadCount: 1, notifications: [evaluation] })
      await user.click(screen.getByRole('button', { name: /Notificações/ }))
      expect(screen.getByText('Avaliação respondida')).toBeInTheDocument()
      expect(screen.getByText('João Souza · 20/11/2026')).toBeInTheDocument()
      await user.click(screen.getByRole('menuitem'))
      expect(markRead).toHaveBeenCalledWith('9')
      expect(navigate).toHaveBeenCalledWith('/centro/pacientes/77?data=2026-11-20')
    })

    it('opens the evaluation detail for an admin', async () => {
      const user = userEvent.setup()
      renderBell({ unreadCount: 1, notifications: [evaluation] }, 'admin')
      await user.click(screen.getByRole('button', { name: /Notificações/ }))
      await user.click(screen.getByRole('menuitem'))
      expect(markRead).toHaveBeenCalledWith('9')
      expect(navigate).toHaveBeenCalledWith('/admin/avaliacoes/3')
    })
  })
})
