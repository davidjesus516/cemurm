import { useLayoutEffect, useRef, useState, type FormEvent, type ReactNode } from "react"
import { Button } from "./button"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "./dialog"
import { FieldError, FieldGroup } from "./field"
interface FormDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  title: string
  description?: string
  submitLabel: string
  pending: boolean
  error?: string | null
  /** Resolve after saving to close; reject on failure to keep the form open. */
  onSubmit: (data: FormData) => Promise<void>
  children: ReactNode
}
export function FormDialog({ open, onOpenChange, title, description, submitLabel, pending, error, onSubmit, children }: FormDialogProps) {
  const fields = useRef<HTMLDivElement>(null)
  const opening = useRef<symbol | null>(null)
  const inFlight = useRef(false)
  const [submitting, setSubmitting] = useState(false)
  const [failure, setFailure] = useState<string | null>(null)
  const busy = pending || submitting

  useLayoutEffect(() => {
    opening.current = open ? Symbol() : null
    inFlight.current = false
    setSubmitting(false)
    setFailure(null)
    return () => { opening.current = null }
  }, [open])

  function changeOpen(next: boolean) {
    if (!next && (pending || inFlight.current)) return
    setFailure(null)
    onOpenChange(next)
  }
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const scope = opening.current
    if (!scope || pending || inFlight.current) return
    const data = new FormData(event.currentTarget)
    inFlight.current = true
    setSubmitting(true)
    setFailure(null)
    try {
      await onSubmit(data)
    } catch (cause) {
      if (opening.current === scope) setFailure(cause instanceof Error ? cause.message : "No se pudo guardar.")
      return
    } finally {
      if (opening.current === scope) { inFlight.current = false; setSubmitting(false) }
    }
    if (opening.current === scope) onOpenChange(false)
  }
  return (
    <Dialog open={open} onOpenChange={changeOpen}>
      <DialogContent showCloseButton={false} initialFocus={() => {
        const candidates = fields.current?.querySelectorAll<HTMLElement>([
          'input:enabled:not([type="hidden"], [type="button"], [type="submit"], [type="reset"], [type="image"])',
          'select:enabled',
          'textarea:enabled',
          '[role="combobox"]:not([aria-disabled="true"])',
        ].join(", "))
        return Array.from(candidates ?? []).find((field) =>
          !field.closest("[hidden]") && field.getClientRects().length > 0 &&
          getComputedStyle(field).visibility === "visible",
        ) ?? true
      }}>
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          {description && <DialogDescription>{description}</DialogDescription>}
        </DialogHeader>
        <form className="grid gap-4" onSubmit={submit} aria-busy={busy}>
          <FieldGroup ref={fields}>{children}</FieldGroup>
          <FieldError>{error || failure}</FieldError>
          <DialogFooter>
            <Button type="button" variant="outline" disabled={busy} onClick={() => changeOpen(false)}>Cancelar</Button>
            <Button type="submit" disabled={busy}>{submitLabel}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
