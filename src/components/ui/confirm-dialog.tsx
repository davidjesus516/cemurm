import * as React from "react"
import { AlertDialog as AlertDialogPrimitive } from "@base-ui/react/alert-dialog"

import { cn } from "@/lib/utils"
import { Button } from "@/components/ui/button"
import {
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog"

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

/**
 * A confirmation is a modal, so it mounts inside the shared alert-dialog layer:
 * `AlertDialogContent` supplies the portal, the backdrop and the centering
 * transform that a bare `Popup` cannot. Rendering the popup on its own left it
 * in the page flow, where a scrolled list could clip or cover it.
 */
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
      <AlertDialogContent
        size={size}
        className={cn("max-w-sm sm:max-w-md", className)}
      >
        <AlertDialogHeader>
          <AlertDialogTitle className="text-base font-semibold">
            {title}
          </AlertDialogTitle>
          {description && (
            <AlertDialogDescription className="leading-snug">
              {description}
            </AlertDialogDescription>
          )}
        </AlertDialogHeader>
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
      </AlertDialogContent>
    </AlertDialogPrimitive.Root>
  )
}

export { ConfirmDialog }
