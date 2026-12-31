import type { ReactNode } from 'react'
import { DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'

/** With the help on a phone, it is taller than the screen. */
export function RepositoryDialog({
  title,
  description,
  onCloseAutoFocus,
  children,
}: {
  title: string
  description: string
  onCloseAutoFocus?: (event: Event) => void
  children: ReactNode
}) {
  return (
    <DialogContent
      className="max-h-[calc(100dvh-2rem)] overflow-y-auto"
      onCloseAutoFocus={onCloseAutoFocus}
    >
      <DialogHeader>
        <DialogTitle>{title}</DialogTitle>
        <DialogDescription className="wrap-anywhere">{description}</DialogDescription>
      </DialogHeader>
      {children}
    </DialogContent>
  )
}
