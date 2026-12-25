import { useState } from 'react'
import { Banner, Button, Dialog } from '@gadgets/ui'
import { ServiceDialogBody } from './ServiceDialogBody'
import { ServiceDialogHeader } from './ServiceDialogHeader'

export type AddToolDialogProps = {
  open: boolean
  onOpenChange: (open: boolean) => void
  /** Goes back to choosing what to connect. */
  onBack?: () => void
  /** What the tool is called. */
  name: string
  logoUrl?: string
  color?: string
  /** What it is for, in a few words. */
  tagline?: string
  /** What it is for, in a few sentences. */
  description?: string
  /**
   * Turns it on, holding the dialog while it does, and leaving it open under why if it cannot.
   * Resolving `false` says it was not tried, as over a lost connection, which leaves the dialog as
   * it was.
   */
  onAdd: () => Promise<boolean | void>
}

const messageOf = (error: unknown) => (error instanceof Error ? error.message : String(error))

const AddToolContent = ({ name, logoUrl, color, tagline, description, onBack, onAdd, onDone }: Omit<AddToolDialogProps, 'open' | 'onOpenChange'> & { onDone: () => void }) => {
  const [pending, setPending] = useState(false)
  const [problem, setProblem] = useState<string>()

  const add = async () => {
    if (pending) return
    setProblem(undefined)
    setPending(true)
    try {
      if (await onAdd() !== false) onDone()
    } catch (error) {
      setProblem(messageOf(error))
    } finally {
      setPending(false)
    }
  }

  return (
    <>
      <ServiceDialogHeader name={name} logoUrl={logoUrl} color={color} title={`Turn on ${name}`} pending={pending}>
        {tagline && <Dialog.Description className="text-sm text-kumo-subtle">{tagline}</Dialog.Description>}
      </ServiceDialogHeader>
      <ServiceDialogBody description={description} label="What it is" access={[]}>
        <p className="text-base/5 text-pretty text-kumo-default">
          It is added to your account, with nothing to sign in to, and every chat in the workspaces you own can use it.
        </p>
      </ServiceDialogBody>
      <footer className="flex flex-col gap-3 p-6">
        {problem && <Banner title={problem} />}
        <div className="flex items-center justify-end gap-2">
          {onBack && <Button variant="ghost" className="me-auto" disabled={pending} onClick={onBack}>Back</Button>}
          <Dialog.Close render={(props) => <Button {...props} disabled={pending}>Cancel</Button>} />
          <Button variant="primary" disabled={pending} onClick={() => void add()}>{pending ? 'Turning on…' : 'Turn on'}</Button>
        </div>
      </footer>
    </>
  )
}

/**
 * A tool the deployment adds as it is (the Context Library, Web Search, Scheduled Tasks, …), turned
 * on from the chat as from the Connections page: what it is for, and that it is added to the user's
 * account for every chat in the workspaces they own, with nothing to sign in to.
 */
export const AddToolDialog = ({ open, onOpenChange, ...props }: AddToolDialogProps) => (
  <Dialog open={open} onOpenChange={onOpenChange}>
    <AddToolContent {...props} onDone={() => onOpenChange(false)} />
  </Dialog>
)
