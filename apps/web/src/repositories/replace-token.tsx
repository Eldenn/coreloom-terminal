import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Dialog, DialogTrigger } from '@/components/ui/dialog'
import type { Repository } from '@/lib/api'
import { useAppI18n } from '@/lib/app-i18n'
import { shortAddress } from './addresses'
import { RepositoryDialog } from './repository-dialog'
import { RepositoryForm } from './repository-form'

export function ReplaceToken({ repository }: { repository: Repository }) {
  const { repositories: t } = useAppI18n().messages
  const [open, setOpen] = useState(false)
  const name = shortAddress(repository.address)
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button type="button" variant="outline" size="sm" aria-label={t.replaceOf(name)}>
          {t.replace}
        </Button>
      </DialogTrigger>
      <RepositoryDialog title={t.replace} description={t.replaceDescription(name)}>
        <RepositoryForm repository={repository} onSaved={() => setOpen(false)} />
      </RepositoryDialog>
    </Dialog>
  )
}
