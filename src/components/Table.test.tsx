import { describe, it, expect } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import Table from './Table'

interface Row {
  id: string
  label: string
  value: number
}

function makeRows(count: number): Row[] {
  return Array.from({ length: count }, (_, i) => ({
    id: `row-${i + 1}`,
    label: `Item ${i + 1}`,
    value: i + 1,
  }))
}

const columns = [{ header: 'Item', cell: (row: Row) => row.label }]

describe('Table', () => {
  it('renders column headers', () => {
    render(
      <Table
        columns={columns}
        data={[]}
        getRowKey={(row: Row) => row.id}
        errorText="Erro"
        emptyText="Vazio"
      />,
    )

    expect(screen.getByRole('columnheader', { name: 'Item' })).toBeInTheDocument()
  })

  it('shows the loading state spanning every column', () => {
    render(
      <Table
        columns={columns}
        data={undefined}
        getRowKey={(row: Row) => row.id}
        isLoading
        errorText="Erro"
        emptyText="Vazio"
      />,
    )

    const cell = screen.getByText('Carregando...')
    expect(cell.closest('td')).toHaveAttribute('colspan', '1')
  })

  it('shows a custom loading message when provided', () => {
    render(
      <Table
        columns={columns}
        data={undefined}
        getRowKey={(row: Row) => row.id}
        isLoading
        loadingText="Buscando..."
        errorText="Erro"
        emptyText="Vazio"
      />,
    )

    expect(screen.getByText('Buscando...')).toBeInTheDocument()
  })

  it('shows the error state', () => {
    render(
      <Table
        columns={columns}
        data={makeRows(2)}
        getRowKey={(row: Row) => row.id}
        isError
        errorText="Não foi possível carregar."
        emptyText="Vazio"
      />,
    )

    expect(screen.getByText('Não foi possível carregar.')).toBeInTheDocument()
  })

  it('shows the empty state when data has no rows', () => {
    render(
      <Table
        columns={columns}
        data={[]}
        getRowKey={(row: Row) => row.id}
        errorText="Erro"
        emptyText="Nada aqui."
      />,
    )

    expect(screen.getByText('Nada aqui.')).toBeInTheDocument()
  })

  it('does not show the empty state while data is undefined and not loading (e.g. a disabled query)', () => {
    render(
      <Table
        columns={columns}
        data={undefined}
        getRowKey={(row: Row) => row.id}
        isLoading={false}
        isError={false}
        errorText="Erro"
        emptyText="Vazio"
      />,
    )

    expect(screen.queryByText('Vazio')).not.toBeInTheDocument()
  })

  it("renders row cells via each column's cell function", () => {
    render(
      <Table
        columns={columns}
        data={makeRows(2)}
        getRowKey={(row: Row) => row.id}
        errorText="Erro"
        emptyText="Vazio"
      />,
    )

    expect(screen.getByText('Item 1')).toBeInTheDocument()
    expect(screen.getByText('Item 2')).toBeInTheDocument()
  })

  it('hides the pagination footer when every row fits on one page', () => {
    render(
      <Table
        columns={columns}
        data={makeRows(5)}
        getRowKey={(row: Row) => row.id}
        errorText="Erro"
        emptyText="Vazio"
        pageSize={10}
      />,
    )

    expect(screen.queryByText(/Mostrando/)).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Próxima' })).not.toBeInTheDocument()
  })

  it('shows the pagination footer, first page only, when rows exceed the page size', () => {
    render(
      <Table
        columns={columns}
        data={makeRows(25)}
        getRowKey={(row: Row) => row.id}
        errorText="Erro"
        emptyText="Vazio"
        pageSize={10}
      />,
    )

    expect(screen.getByText('Mostrando 1–10 de 25')).toBeInTheDocument()
    expect(screen.getByText('Página 1 de 3')).toBeInTheDocument()
    expect(screen.getByText('Item 1')).toBeInTheDocument()
    expect(screen.getByText('Item 10')).toBeInTheDocument()
    expect(screen.queryByText('Item 11')).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Anterior' })).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Próxima' })).toBeEnabled()
  })

  it('advances to the next page and back with Anterior/Próxima', async () => {
    const user = userEvent.setup()
    render(
      <Table
        columns={columns}
        data={makeRows(25)}
        getRowKey={(row: Row) => row.id}
        errorText="Erro"
        emptyText="Vazio"
        pageSize={10}
      />,
    )

    await user.click(screen.getByRole('button', { name: 'Próxima' }))

    expect(screen.getByText('Mostrando 11–20 de 25')).toBeInTheDocument()
    expect(screen.getByText('Página 2 de 3')).toBeInTheDocument()
    expect(screen.getByText('Item 11')).toBeInTheDocument()
    expect(screen.queryByText('Item 1')).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Anterior' })).toBeEnabled()

    await user.click(screen.getByRole('button', { name: 'Próxima' }))

    expect(screen.getByText('Mostrando 21–25 de 25')).toBeInTheDocument()
    expect(screen.getByText('Página 3 de 3')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Próxima' })).toBeDisabled()

    await user.click(screen.getByRole('button', { name: 'Anterior' }))

    expect(screen.getByText('Mostrando 11–20 de 25')).toBeInTheDocument()
  })

  it('computes colSpan from the number of columns for the loading/error/empty rows', () => {
    const multiColumns = [
      { header: 'A', cell: () => 'a' },
      { header: 'B', cell: () => 'b' },
      { header: 'C', cell: () => 'c' },
    ]
    render(
      <Table
        columns={multiColumns}
        data={[]}
        getRowKey={(row: Row) => row.id}
        errorText="Erro"
        emptyText="Vazio"
      />,
    )

    expect(screen.getByText('Vazio').closest('td')).toHaveAttribute('colspan', '3')
  })

  it('does not require an extra click after data shrinks while the user is on a later page', async () => {
    const user = userEvent.setup()
    const { rerender } = render(
      <Table
        columns={columns}
        data={makeRows(25)}
        getRowKey={(row: Row) => row.id}
        errorText="Erro"
        emptyText="Vazio"
        pageSize={10}
      />,
    )

    // Navigate to page 3 by clicking Próxima twice
    await user.click(screen.getByRole('button', { name: 'Próxima' }))
    await user.click(screen.getByRole('button', { name: 'Próxima' }))

    expect(screen.getByText('Página 3 de 3')).toBeInTheDocument()
    expect(screen.getByText('Item 21')).toBeInTheDocument()

    // Shrink data to 15 rows (2 pages) while on page 3
    rerender(
      <Table
        columns={columns}
        data={makeRows(15)}
        getRowKey={(row: Row) => row.id}
        errorText="Erro"
        emptyText="Vazio"
        pageSize={10}
      />,
    )

    // UI should now show page 2 of 2 (clamped), with Anterior enabled
    expect(screen.getByText('Página 2 de 2')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Anterior' })).toBeEnabled()

    // Clicking Anterior once should take us to page 1 (not require a second click)
    await user.click(screen.getByRole('button', { name: 'Anterior' }))

    expect(screen.getByText('Mostrando 1–10 de 15')).toBeInTheDocument()
    expect(screen.getByText('Página 1 de 2')).toBeInTheDocument()
    expect(screen.getByText('Item 1')).toBeInTheDocument()
  })

  describe('sorting', () => {
    const sortableColumns = [
      { header: 'Item', cell: (row: Row) => row.label },
      { header: 'Valor', cell: (row: Row) => String(row.value), sortValue: (row: Row) => row.value },
    ]

    function reversedRows(count: number): Row[] {
      return makeRows(count).reverse()
    }

    it('renders a plain header (not a button) for columns without sortValue', () => {
      render(
        <Table
          columns={sortableColumns}
          data={makeRows(3)}
          getRowKey={(row: Row) => row.id}
          errorText="Erro"
          emptyText="Vazio"
        />,
      )

      expect(screen.queryByRole('button', { name: 'Item' })).not.toBeInTheDocument()
      expect(screen.getByRole('columnheader', { name: 'Item' })).toBeInTheDocument()
    })

    it('renders a clickable header for columns with sortValue', () => {
      render(
        <Table
          columns={sortableColumns}
          data={makeRows(3)}
          getRowKey={(row: Row) => row.id}
          errorText="Erro"
          emptyText="Vazio"
        />,
      )

      expect(screen.getByRole('button', { name: /Valor/ })).toBeInTheDocument()
    })

    it('sorts ascending on the first click of a sortable header', async () => {
      const user = userEvent.setup()
      render(
        <Table
          columns={sortableColumns}
          data={reversedRows(3)}
          getRowKey={(row: Row) => row.id}
          errorText="Erro"
          emptyText="Vazio"
        />,
      )

      await user.click(screen.getByRole('button', { name: /Valor/ }))

      const rows = screen.getAllByRole('row').slice(1)
      expect(rows[0]).toHaveTextContent('Item 1')
      expect(rows[1]).toHaveTextContent('Item 2')
      expect(rows[2]).toHaveTextContent('Item 3')
    })

    it('sorts descending on the second click of the same header', async () => {
      const user = userEvent.setup()
      render(
        <Table
          columns={sortableColumns}
          data={makeRows(3)}
          getRowKey={(row: Row) => row.id}
          errorText="Erro"
          emptyText="Vazio"
        />,
      )

      const sortButton = screen.getByRole('button', { name: /Valor/ })
      await user.click(sortButton)
      await user.click(sortButton)

      const rows = screen.getAllByRole('row').slice(1)
      expect(rows[0]).toHaveTextContent('Item 3')
      expect(rows[1]).toHaveTextContent('Item 2')
      expect(rows[2]).toHaveTextContent('Item 1')
    })

    it('sorts ascending again on the third click of the same header', async () => {
      const user = userEvent.setup()
      render(
        <Table
          columns={sortableColumns}
          data={reversedRows(3)}
          getRowKey={(row: Row) => row.id}
          errorText="Erro"
          emptyText="Vazio"
        />,
      )

      const sortButton = screen.getByRole('button', { name: /Valor/ })
      await user.click(sortButton)
      await user.click(sortButton)
      await user.click(sortButton)

      const rows = screen.getAllByRole('row').slice(1)
      expect(rows[0]).toHaveTextContent('Item 1')
      expect(rows[1]).toHaveTextContent('Item 2')
      expect(rows[2]).toHaveTextContent('Item 3')
    })

    it('resets to page 1 when sorting while on a later page', async () => {
      const user = userEvent.setup()
      render(
        <Table
          columns={sortableColumns}
          data={reversedRows(25)}
          getRowKey={(row: Row) => row.id}
          errorText="Erro"
          emptyText="Vazio"
          pageSize={10}
        />,
      )

      await user.click(screen.getByRole('button', { name: 'Próxima' }))
      expect(screen.getByText('Página 2 de 3')).toBeInTheDocument()

      await user.click(screen.getByRole('button', { name: /Valor/ }))

      expect(screen.getByText('Página 1 de 3')).toBeInTheDocument()
      const rows = screen.getAllByRole('row').slice(1)
      expect(rows[0]).toHaveTextContent('Item 1')
    })
  })
})
