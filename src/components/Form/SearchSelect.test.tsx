import { useState } from 'react'
import { describe, it, expect, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import SearchSelect from './SearchSelect'

interface Option {
  id: string
  name: string
  email: string
}

const OPTIONS: Option[] = [
  { id: '1', name: 'Dra. Ana Souza', email: 'ana.souza@clinica.com.br' },
  { id: '2', name: 'Dr. Bruno Lima', email: 'bruno.lima@clinica.com.br' },
]

function renderSelect(overrides: Partial<React.ComponentProps<typeof SearchSelect<Option>>> = {}) {
  const handleChange = vi.fn()
  render(
    <SearchSelect<Option>
      label="Ortodontista"
      options={OPTIONS}
      getOptionKey={(o) => o.id}
      getOptionLabel={(o) => `${o.name} (${o.email})`}
      getOptionSearchText={(o) => `${o.name} ${o.email}`}
      value={null}
      onChange={handleChange}
      {...overrides}
    />,
  )
  return { handleChange }
}

function ControlledSearchSelect() {
  const [value, setValue] = useState<Option | null>(null)
  return (
    <SearchSelect<Option>
      label="Ortodontista"
      options={OPTIONS}
      getOptionKey={(o) => o.id}
      getOptionLabel={(o) => `${o.name} (${o.email})`}
      getOptionSearchText={(o) => `${o.name} ${o.email}`}
      value={value}
      onChange={setValue}
    />
  )
}

describe('SearchSelect', () => {
  it('renders a label linked to the input', () => {
    renderSelect()
    expect(screen.getByLabelText('Ortodontista')).toBeInTheDocument()
  })

  it('shows all options when focused with an empty query', async () => {
    const user = userEvent.setup()
    renderSelect()

    await user.click(screen.getByLabelText('Ortodontista'))

    expect(screen.getByText('Dra. Ana Souza (ana.souza@clinica.com.br)')).toBeInTheDocument()
    expect(screen.getByText('Dr. Bruno Lima (bruno.lima@clinica.com.br)')).toBeInTheDocument()
  })

  it('filters options by name as the user types', async () => {
    const user = userEvent.setup()
    renderSelect()

    await user.click(screen.getByLabelText('Ortodontista'))
    await user.type(screen.getByLabelText('Ortodontista'), 'Bruno')

    expect(
      screen.queryByText('Dra. Ana Souza (ana.souza@clinica.com.br)'),
    ).not.toBeInTheDocument()
    expect(screen.getByText('Dr. Bruno Lima (bruno.lima@clinica.com.br)')).toBeInTheDocument()
  })

  it('filters options by email as the user types', async () => {
    const user = userEvent.setup()
    renderSelect()

    await user.click(screen.getByLabelText('Ortodontista'))
    await user.type(screen.getByLabelText('Ortodontista'), 'ana.souza')

    expect(screen.getByText('Dra. Ana Souza (ana.souza@clinica.com.br)')).toBeInTheDocument()
    expect(
      screen.queryByText('Dr. Bruno Lima (bruno.lima@clinica.com.br)'),
    ).not.toBeInTheDocument()
  })

  it('calls onChange and closes the dropdown when an option is clicked', async () => {
    const user = userEvent.setup()
    const { handleChange } = renderSelect()

    await user.click(screen.getByLabelText('Ortodontista'))
    await user.click(screen.getByText('Dra. Ana Souza (ana.souza@clinica.com.br)'))

    expect(handleChange).toHaveBeenCalledWith(OPTIONS[0])
    expect(
      screen.queryByText('Dr. Bruno Lima (bruno.lima@clinica.com.br)'),
    ).not.toBeInTheDocument()
  })

  it("shows the selected value's label when not focused", () => {
    renderSelect({ value: OPTIONS[0] })

    expect(screen.getByLabelText('Ortodontista')).toHaveValue(
      'Dra. Ana Souza (ana.souza@clinica.com.br)',
    )
  })

  it('shows a loading placeholder and disables the input while isLoading', () => {
    renderSelect({ isLoading: true })

    expect(screen.getByLabelText('Ortodontista')).toBeDisabled()
    expect(screen.getByLabelText('Ortodontista')).toHaveAttribute('placeholder', 'Carregando...')
  })

  it('disables the input when disabled is true, independent of isLoading', () => {
    renderSelect({ disabled: true })

    expect(screen.getByLabelText('Ortodontista')).toBeDisabled()
  })

  it('does not open the dropdown on click or focus when disabled', async () => {
    const user = userEvent.setup()
    renderSelect({ disabled: true })

    await user.click(screen.getByLabelText('Ortodontista'))

    expect(screen.queryByText('Dra. Ana Souza (ana.souza@clinica.com.br)')).not.toBeInTheDocument()
  })

  it('shows a "no results" message when the query matches nothing', async () => {
    const user = userEvent.setup()
    renderSelect()

    await user.click(screen.getByLabelText('Ortodontista'))
    await user.type(screen.getByLabelText('Ortodontista'), 'inexistente')

    expect(screen.getByText('Nenhum resultado encontrado.')).toBeInTheDocument()
  })

  it('shows an error message and marks the input invalid', () => {
    renderSelect({ error: 'Selecione um ortodontista.' })

    expect(screen.getByText('Selecione um ortodontista.')).toBeInTheDocument()
    expect(screen.getByLabelText('Ortodontista')).toHaveAttribute('aria-invalid', 'true')
  })

  it('allows changing the selection after one has already been made', async () => {
    const user = userEvent.setup()
    render(<ControlledSearchSelect />)

    await user.click(screen.getByLabelText('Ortodontista'))
    await user.click(screen.getByText('Dra. Ana Souza (ana.souza@clinica.com.br)'))
    expect(screen.getByLabelText('Ortodontista')).toHaveValue(
      'Dra. Ana Souza (ana.souza@clinica.com.br)',
    )

    await user.click(screen.getByLabelText('Ortodontista'))
    await user.click(screen.getByText('Dr. Bruno Lima (bruno.lima@clinica.com.br)'))

    expect(screen.getByLabelText('Ortodontista')).toHaveValue(
      'Dr. Bruno Lima (bruno.lima@clinica.com.br)',
    )
  })
})
