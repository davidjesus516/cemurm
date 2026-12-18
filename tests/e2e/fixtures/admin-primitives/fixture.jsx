/* eslint-disable react/prop-types */
import { StrictMode, useLayoutEffect, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { AdminTable } from '@/components/ui/admin-table'
import { FormDialog } from '@/components/ui/form-dialog'
import { useResource } from '@/components/ui/use-resource'
const requests = [], submissions = [], paints = []
window.fixture = { requests, submissions, paints }
function Resource({ org }) {
  const { data, loading, error, reload } = useResource((signal) =>
    new Promise((resolve, reject) => requests.push({ org, signal, resolve, reject })), [org])
  useLayoutEffect(() => { paints.push({ org, data }) }, [org, data])
  return <>
    <output>{loading ? 'Cargando' : error?.message ?? data}</output>
    {error ? <AdminTable columns={[]} rows={[]} rowKey={() => 0} error={error} emptyLabel="Vacío" onRetry={reload} />
      : <button onClick={reload}>Recargar</button>}
  </>
}

function App() {
  const [org, setOrg] = useState('A')
  const [open, setOpen] = useState(false)
  const [pending, setPending] = useState(false)
  useLayoutEffect(() => { window.fixture.setOpen = (next) => { setPending(false); setOpen(next) } }, [])
  return <>
    <button onClick={() => setOpen(true)}>Abrir</button>
    <FormDialog open={open} onOpenChange={setOpen} title="Período" submitLabel="Guardar"
      pending={pending} onSubmit={async (data) => {
        setPending(true)
        try {
          await new Promise((resolve, reject) => submissions.push({ value: data.get('name'), resolve, reject }))
        } finally { setPending(false) }
      }}>
      <button type="button">Ayuda</button>
      <input hidden />
      <input type="button" value="Más ayuda" />
      <label>Nombre<input name="name" required /></label>
    </FormDialog>
    <button onClick={() => setOrg('B')}>Cambiar organización</button>
    <button onClick={() => setOrg(null)}>Desmontar</button>
    {org && <Resource org={org} />}
  </>
}
createRoot(document.getElementById('root')).render(<StrictMode><App /></StrictMode>)
