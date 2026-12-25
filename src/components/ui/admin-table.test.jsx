import { renderToStaticMarkup } from 'react-dom/server'
import { expect, it, vi } from 'vitest'
import { AdminTable } from './admin-table'
import { PageHeader } from './page-header'

// The Node suite lacks Vite's @ alias; keep the real utility and primitives.
vi.mock('@/lib/utils', () => import('../../lib/utils'))
const rows = [{ id: 1, name: 'Semestre', term: '2027' }]
const columns = [
  { key: 'name', header: 'Nombre', className: 'font-medium' },
  { key: 'actions', header: <span>Año</span>, render: (row) => <strong>{row.term}</strong> },
]
const table = (props) => renderToStaticMarkup(
  <AdminTable {...{ rows, columns, rowKey: (row) => row.id, emptyLabel: 'Sin períodos', onRetry: () => {}, ...props }} />,
)
it('renders populated columns without React warnings', () => {
  const warn = vi.spyOn(console, 'warn'), error = vi.spyOn(console, 'error')
  try {
    const html = table()
    expect(html).toMatch(/<th[^>]+scope="col"[^>]*>Nombre<\/th>/)
    expect(html).toMatch(/<td[^>]+font-medium[^>]*>Semestre<\/td>/)
    expect(html).toMatch(/<span>Año<\/span>.*<strong>2027<\/strong>/)
    for (const props of [{ rows: [] }, { loading: true }, { error: 'Falló' }]) table(props)
    expect(warn).not.toHaveBeenCalled()
    expect(error).not.toHaveBeenCalled()
  } finally {
    vi.restoreAllMocks()
  }
})
it('shows three skeleton rows instead of stale data while loading', () => {
  const html = table({ loading: true, error: 'Falló' })
  expect(html).toContain('aria-busy="true"')
  expect(html.match(/data-slot="table-row"/g)).toHaveLength(4)
  expect(html.match(/data-slot="skeleton"/g)).toHaveLength(6)
  expect(html).not.toMatch(/Semestre|Falló|Sin períodos/)
})
it('shows only the error and retry, or only the empty state', () => {
  const error = table({ rows: [], error: 'Falló' })
  expect(error).toMatch(/role="alert"[^>]*>Falló/)
  expect(error).toMatch(/<button[^>]*>Reintentar<\/button>/)
  expect(error).not.toContain('Sin períodos')
  const empty = table({ rows: [] })
  expect(empty).toContain('data-slot="empty-state"')
  expect(empty).toContain('Sin períodos')
  expect(empty).not.toMatch(/role="alert"|Reintentar/)
})
it('renders the header title and optional slots', () => {
  expect(renderToStaticMarkup(<PageHeader title="Períodos" />)).toMatch(/<h1[^>]*>Períodos<\/h1>/)
  const html = renderToStaticMarkup(<PageHeader title="Períodos" description="Organización activa"
    breadcrumb={<nav>Educación</nav>} actions={<button>Nuevo período</button>} />)
  expect(html).toContain('<nav>Educación</nav>')
  expect(html).toContain('Organización activa')
  expect(html).toContain('<button>Nuevo período</button>')
})
