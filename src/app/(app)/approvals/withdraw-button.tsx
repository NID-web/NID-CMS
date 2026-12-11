'use client'

import Button, { type ButtonProps } from '@mui/material/Button'
import { useState } from 'react'
import { ConfirmDialog } from '@/components/ui'
import { ApiError, bodyMessage, cms } from '@/lib/api/client'
import { CHANGE_ACTION_PHRASE, type ChangeAction } from '@/lib/approvals'
import { describeError } from '@/lib/errors'
import { notify } from '@/lib/notify'
import { useAfterChange } from './queries'

/**
 * §9.3 POST /cms/approvals/{id}/withdraw: the sender cancels their change
 * while it still waits. The live page stays as it is.
 */
export function WithdrawButton({
  changeId,
  itemId,
  action,
  title,
  onDone,
  ...button
}: {
  changeId: number
  itemId: number
  action: ChangeAction
  /** The page's title, for the question. */
  title: string
  onDone?: () => void
} & Omit<ButtonProps, 'onClick' | 'action'>) {
  const afterChange = useAfterChange()
  const [asking, setAsking] = useState(false)
  const [busy, setBusy] = useState(false)

  async function withdraw() {
    setBusy(true)
    try {
      const { error, response } = await cms.POST('/cms/approvals/{id}/withdraw', {
        params: { path: { id: changeId } },
      })
      if (!response.ok) {
        throw new ApiError(response.status, bodyMessage(error) ?? response.statusText, error)
      }
      notify('Withdrawn. The page on the website is as it was.', 'success')
      onDone?.()
    } catch (e) {
      // 409: no longer waiting (approved or rejected meanwhile), in the backend's words.
      const message = describeError(e)
      if (message) notify(message, 'error')
    } finally {
      setBusy(false)
      setAsking(false)
      await afterChange(itemId)
    }
  }

  return (
    <>
      <Button {...button} onClick={() => setAsking(true)} disabled={busy || button.disabled}>
        Withdraw
      </Button>
      <ConfirmDialog
        open={asking}
        title="Withdraw your change?"
        confirmLabel="Withdraw"
        busy={busy}
        onConfirm={() => void withdraw()}
        onClose={() => setAsking(false)}
      >
        You sent {CHANGE_ACTION_PHRASE[action].replace('this page', `“${title}”`)}. Withdrawing it
        cancels it: nothing on the website changes, and approvers no longer see it.
        {action === 'EDIT' && ' Your proposed content is not kept on the page.'}
      </ConfirmDialog>
    </>
  )
}
