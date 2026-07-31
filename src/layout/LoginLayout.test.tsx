import { describe, it, expect } from 'vitest'
import { render, screen } from '@testing-library/react'
import { MemoryRouter, Routes, Route } from 'react-router'
import LoginLayout from './LoginLayout'

describe('LoginLayout', () => {
  it('renders the wordmark and the nested route content', () => {
    render(
      <MemoryRouter initialEntries={['/login']}>
        <Routes>
          <Route element={<LoginLayout />}>
            <Route path="/login" element={<div>child content</div>} />
          </Route>
        </Routes>
      </MemoryRouter>,
    )

    expect(screen.getByText('Doctor')).toBeInTheDocument()
    expect(screen.getByText('Ortho')).toBeInTheDocument()
    expect(screen.getByText('child content')).toBeInTheDocument()
  })
})
