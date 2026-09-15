import { useState } from 'react'
import { describe, it, expect, vi } from 'vitest'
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

  describe('sorting (controlled via sort/onSortChange)', () => {
    const sortableColumns = [
      { header: 'Item', cell: (row: Row) => row.label },
      {
        header: 'Valor',
        cell: (row: Row) => String(row.value),
        sortKey: 'value',
        sortValue: (row: Row) => row.value,
      },
    ]

    function reversedRows(count: number): Row[] {
      return makeRows(count).reverse()
    }

    // Mirrors how a real consumer (e.g. a page backing sort with useSearchParams)
    // wires the controlled sort/onSortChange pair, so the click-cycle tests below
    // exercise the same round-trip Table relies on its caller to provide.
    function ControlledTable({ data, pageSize }: { data: Row[]; pageSize?: number }) {
      const [sort, setSort] = useState<{ key: string; direction: 'asc' | 'desc' } | null>(null)
      return (
        <Table
          columns={sortableColumns}
          data={data}
          getRowKey={(row: Row) => row.id}
          errorText="Erro"
          emptyText="Vazio"
          pageSize={pageSize}
          sort={sort}
          onSortChange={setSort}
        />
      )
    }

    it('renders a plain header (not a button) for columns without sortKey', () => {
      render(<ControlledTable data={makeRows(3)} />)

      expect(screen.queryByRole('button', { name: 'Item' })).not.toBeInTheDocument()
      expect(screen.getByRole('columnheader', { name: 'Item' })).toBeInTheDocument()
    })

    it('renders a clickable header for columns with sortKey', () => {
      render(<ControlledTable data={makeRows(3)} />)

      expect(screen.getByRole('button', { name: /Valor/ })).toBeInTheDocument()
    })

    it('calls onSortChange with the column key and ascending direction on first click', async () => {
      const user = userEvent.setup()
      const onSortChange = vi.fn()
      render(
        <Table
          columns={sortableColumns}
          data={makeRows(3)}
          getRowKey={(row: Row) => row.id}
          errorText="Erro"
          emptyText="Vazio"
          sort={null}
          onSortChange={onSortChange}
        />,
      )

      await user.click(screen.getByRole('button', { name: /Valor/ }))

      expect(onSortChange).toHaveBeenCalledWith({ key: 'value', direction: 'asc' })
    })

    it('calls onSortChange with descending when the column is already sorted ascending', async () => {
      const user = userEvent.setup()
      const onSortChange = vi.fn()
      render(
        <Table
          columns={sortableColumns}
          data={makeRows(3)}
          getRowKey={(row: Row) => row.id}
          errorText="Erro"
          emptyText="Vazio"
          sort={{ key: 'value', direction: 'asc' }}
          onSortChange={onSortChange}
        />,
      )

      await user.click(screen.getByRole('button', { name: /Valor/ }))

      expect(onSortChange).toHaveBeenCalledWith({ key: 'value', direction: 'desc' })
    })

    it('calls onSortChange with ascending when the column is already sorted descending', async () => {
      const user = userEvent.setup()
      const onSortChange = vi.fn()
      render(
        <Table
          columns={sortableColumns}
          data={makeRows(3)}
          getRowKey={(row: Row) => row.id}
          errorText="Erro"
          emptyText="Vazio"
          sort={{ key: 'value', direction: 'desc' }}
          onSortChange={onSortChange}
        />,
      )

      await user.click(screen.getByRole('button', { name: /Valor/ }))

      expect(onSortChange).toHaveBeenCalledWith({ key: 'value', direction: 'asc' })
    })

    it('sorts rows according to the controlled sort prop without requiring a click', () => {
      render(
        <Table
          columns={sortableColumns}
          data={reversedRows(3)}
          getRowKey={(row: Row) => row.id}
          errorText="Erro"
          emptyText="Vazio"
          sort={{ key: 'value', direction: 'asc' }}
          onSortChange={vi.fn()}
        />,
      )

      const rows = screen.getAllByRole('row').slice(1)
      expect(rows[0]).toHaveTextContent('Item 1')
      expect(rows[1]).toHaveTextContent('Item 2')
      expect(rows[2]).toHaveTextContent('Item 3')
    })

    it('cycles asc -> desc -> asc across repeated clicks on the same header', async () => {
      const user = userEvent.setup()
      render(<ControlledTable data={reversedRows(3)} />)

      const sortButton = screen.getByRole('button', { name: /Valor/ })

      await user.click(sortButton)
      let rows = screen.getAllByRole('row').slice(1)
      expect(rows[0]).toHaveTextContent('Item 1')

      await user.click(sortButton)
      rows = screen.getAllByRole('row').slice(1)
      expect(rows[0]).toHaveTextContent('Item 3')

      await user.click(sortButton)
      rows = screen.getAllByRole('row').slice(1)
      expect(rows[0]).toHaveTextContent('Item 1')
    })

    it('resets to page 1 when the sort prop changes while on a later page', async () => {
      const user = userEvent.setup()
      render(<ControlledTable data={reversedRows(25)} pageSize={10} />)

      await user.click(screen.getByRole('button', { name: 'Próxima' }))
      expect(screen.getByText('Página 2 de 3')).toBeInTheDocument()

      await user.click(screen.getByRole('button', { name: /Valor/ }))

      expect(screen.getByText('Página 1 de 3')).toBeInTheDocument()
      const rows = screen.getAllByRole('row').slice(1)
      expect(rows[0]).toHaveTextContent('Item 1')
    })
  })

  describe('pagination (controlled via page/onPageChange)', () => {
    function ControlledPageTable({ data, pageSize }: { data: Row[]; pageSize?: number }) {
      const [page, setPage] = useState(1)
      return (
        <Table
          columns={columns}
          data={data}
          getRowKey={(row: Row) => row.id}
          errorText="Erro"
          emptyText="Vazio"
          pageSize={pageSize}
          page={page}
          onPageChange={setPage}
        />
      )
    }

    it('renders the page given by the page prop', () => {
      render(<ControlledPageTable data={makeRows(25)} pageSize={10} />)

      expect(screen.getByText('Página 1 de 3')).toBeInTheDocument()
    })

    it('calls onPageChange with the next page when Próxima is clicked', async () => {
      const user = userEvent.setup()
      const onPageChange = vi.fn()
      render(
        <Table
          columns={columns}
          data={makeRows(25)}
          getRowKey={(row: Row) => row.id}
          errorText="Erro"
          emptyText="Vazio"
          pageSize={10}
          page={1}
          onPageChange={onPageChange}
        />,
      )

      await user.click(screen.getByRole('button', { name: 'Próxima' }))

      expect(onPageChange).toHaveBeenCalledWith(2)
    })

    it('calls onPageChange with the previous page when Anterior is clicked', async () => {
      const user = userEvent.setup()
      const onPageChange = vi.fn()
      render(
        <Table
          columns={columns}
          data={makeRows(25)}
          getRowKey={(row: Row) => row.id}
          errorText="Erro"
          emptyText="Vazio"
          pageSize={10}
          page={3}
          onPageChange={onPageChange}
        />,
      )

      await user.click(screen.getByRole('button', { name: 'Anterior' }))

      expect(onPageChange).toHaveBeenCalledWith(2)
    })

    it('does not advance on its own when controlled — the parent must feed the new page back', async () => {
      const user = userEvent.setup()
      render(
        <Table
          columns={columns}
          data={makeRows(25)}
          getRowKey={(row: Row) => row.id}
          errorText="Erro"
          emptyText="Vazio"
          pageSize={10}
          page={1}
          onPageChange={vi.fn()}
        />,
      )

      await user.click(screen.getByRole('button', { name: 'Próxima' }))

      expect(screen.getByText('Página 1 de 3')).toBeInTheDocument()
    })

    it('round-trips page changes through a controlling parent', async () => {
      const user = userEvent.setup()
      render(<ControlledPageTable data={makeRows(25)} pageSize={10} />)

      await user.click(screen.getByRole('button', { name: 'Próxima' }))

      expect(screen.getByText('Página 2 de 3')).toBeInTheDocument()
    })
  })
})
