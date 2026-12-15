import { useCallback } from "react"
import { toast as sonnerToast } from "sonner"

export function useToast() {
  const toast = useCallback(
    (message: string, options?: Parameters<typeof sonnerToast>[1]) =>
      sonnerToast(message, options),
    []
  )

  return { toast }
}
