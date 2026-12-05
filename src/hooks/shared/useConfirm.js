import { useCallback, useState } from 'react'

/**
 * A pending confirmation request, held until the user answers it.
 *
 * WHY A HOOK AND NOT PER-PAGE STATE. Every destructive action in the app used
 * to ask for permission with `window.confirm`, which the browser renders
 * outside the app's own surface: it ignores the cem.* palette, it cannot carry
 * a description, and it cannot be styled. The replacement is a ConfirmDialog
 * (see src/components/ui/confirm-dialog.tsx), and a dialog needs a piece of
 * state — which one request is open — that would otherwise be written out
 * six times, once per page.
 *
 * The hook owns that state and returns the props the dialog needs, so a page
 * only says WHAT to ask:
 *
 *   const { requestConfirm, confirmProps } = useConfirm()
 *
 *   requestConfirm({
 *     title: 'Delete song',
 *     description: `Delete "${song.title}"? This cannot be undone.`,
 *     action: 'Delete',
 *     onAction: () => deleteSong(song.id),
 *   })
 *
 *   ...and renders the dialog once:
 *
 *   {confirmProps && <ConfirmDialog {...confirmProps} />}
 *
 * `onAction` runs only after the user confirms; cancelling simply drops the
 * request. The request is dropped BEFORE the action runs, so a slow action
 * cannot leave a dialog on screen showing a stale prompt, and the dialog
 * closes immediately instead of waiting on the work.
 */
export function useConfirm() {
  const [pending, setPending] = useState(null)

  const requestConfirm = useCallback((request) => {
    setPending(request)
  }, [])

  const confirmProps = pending
    ? {
        open: true,
        title: pending.title,
        description: pending.description,
        action: pending.action,
        actionVariant: pending.actionVariant,
        cancelLabel: pending.cancelLabel,
        onOpenChange: (open) => {
          if (!open) setPending(null)
        },
        onAction: async () => {
          const onAction = pending.onAction
          setPending(null)
          await onAction?.()
        },
      }
    : null

  return { requestConfirm, confirmProps }
}