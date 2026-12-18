import type { Key, ReactNode } from "react"
import { Button } from "./button"
import { EmptyState } from "./empty-state"
import { Skeleton } from "./skeleton"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "./table"
type Column<Row> = { header: ReactNode; className?: string } & (
  | { key: Extract<keyof Row, string>; render?: (row: Row) => ReactNode }
  | { key: string; render: (row: Row) => ReactNode }
)
interface AdminTableProps<Row> {
  columns: readonly Column<Row>[]
  rows: readonly Row[]
  rowKey: (row: Row) => Key
  loading?: boolean
  error?: Error | string | null
  emptyLabel: string
  onRetry: () => void
}
export function AdminTable<Row>({ columns, rows, rowKey, loading, error, emptyLabel, onRetry }: AdminTableProps<Row>) {
  if (!loading && error) return (
    <div className="flex flex-col items-start gap-3">
      <p role="alert">{error instanceof Error ? error.message : error}</p>
      <Button type="button" variant="outline" onClick={onRetry}>Reintentar</Button>
    </div>
  )
  if (!loading && !rows.length) return <EmptyState title={emptyLabel} />
  return (
    <Table aria-busy={loading || undefined}>
      <TableHeader>
        <TableRow>{columns.map(({ key, header, className }) => (
          <TableHead key={key} scope="col" className={className}>{header}</TableHead>
        ))}</TableRow>
      </TableHeader>
      <TableBody>
        {loading ? [0, 1, 2].map((index) => (
          <TableRow key={index} aria-hidden="true">{columns.map(({ key }) => (
            <TableCell key={key}><Skeleton className="h-4 w-full" /></TableCell>
          ))}</TableRow>
        )) : rows.map((row) => (
          <TableRow key={rowKey(row)}>{columns.map((column) => (
            <TableCell key={column.key} className={column.className}>
              {/* A column without a renderer is constrained to an actual row key. */}
              {column.render ? column.render(row) : String(row[column.key as keyof Row] ?? "")}
            </TableCell>
          ))}</TableRow>
        ))}
      </TableBody>
    </Table>
  )
}
