import * as React from "react"
import { AlertDialog as AlertDialogPrimitive } from "@base-ui/react/alert-dialog"

import { cn } from "@/lib/utils"
import { Button } from "@/components/ui/button"

interface ConfirmDialogProps
  extends Omit<AlertDialogPrimitive.Root.Props, "onOpenChange" | "children"> {
  open: boolean
  onOpenChange: (open: boolean) => void
  title: string
  description?: string
  action?: string
  actionVariant?: "destructive" | "default" | "outline"
  onAction: () => void
  cancelLabel?: string
  size?: "default" | "sm"
  className?: string
  children?: React.ReactNode
}

function ConfirmDialog({
  open,
  onOpenChange,
  title,
  description,
  action = "Eliminar",
  actionVariant = "destructive",
  onAction,
  cancelLabel = "Cancelar",
  size = "default",
  className,
  children,
  ...props
}: ConfirmDialogProps) {
  return (
    <AlertDialogPrimitive.Root
      open={open}
      onOpenChange={onOpenChange}
      {...props}
    >
      <AlertDialogPrimitive.Portal />
      <AlertDialogPrimitive.Backdrop />
      <AlertDialogPrimitive.Popup
        data-size={size}
        className={cn("max-w-sm sm:max-w-md", className)}
      >
        <AlertDialogPrimitive.Title className="text-base font-semibold">
          {title}
        </AlertDialogPrimitive.Title>
        {description && (
          <AlertDialogPrimitive.Description
            className="text-sm text-cem-secondary-elevated leading-snug"
          >
            {description}
          </AlertDialogPrimitive.Description>
        )}
        {children}
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end pt-2">
          <Button
            type="button"
            variant="outline"
            onClick={() => onOpenChange(false)}
            className="w-auto"
          >
            {cancelLabel}
          </Button>
          <Button
            type="button"
            variant={actionVariant}
            onClick={() => {
              onAction()
              onOpenChange(false)
            }}
            className="w-auto"
            aria-label={action}
          >
            {action}
          </Button>
        </div>
      </AlertDialogPrimitive.Popup>
    </AlertDialogPrimitive.Root>
  )
}

export { ConfirmDialog }
