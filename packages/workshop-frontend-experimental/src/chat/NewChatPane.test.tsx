// @vitest-environment jsdom
/* eslint-disable react/react-in-jsx-scope */
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { AdminConnectionDialogProps } from '@/blocks/AdminConnectionDialog'
import type { AddConnectionProps, AddedConnection } from '@/connections/AddConnection'
import type { ChatStartProps } from '@/blocks/ChatStart'
import type { ComposerConnection } from '@/blocks/ComposerConnectionLines'
import { ADMIN_KEY, ADMIN_SERVICE } from '@/connections/connectionChoices'
import { unsentWork } from '@/hooks/unsentWork'
import { NewChatPane, type NewChatPaneProps } from './NewChatPane'

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

const chatStart = { props: undefined as ChatStartProps | undefined }
const addConnection = { props: undefined as AddConnectionProps | undefined }
const adminDialog = { props: undefined as AdminConnectionDialogProps | undefined }

// The admin connection as the + menu made it in another workspace than the one the chat starts in.
const adminMade: AddedConnection = {
  gatekeeperId: 7,
  workspaceId: 'other-ws',
  source: { admin: true },
  description: { url: 'https://example.com/admin', title: 'Admin', snippet: '', suggestedBindingName: 'ADMIN', tsType: 'Thing' },
  vendorId: ADMIN_KEY,
  service: ADMIN_SERVICE,
  kind: 'Deployment admin',
}
const adminPill: ComposerConnection = { key: 'gatekeeper:other-ws:7', title: 'Deployment admin', kind: 'Deployment admin', service: ADMIN_SERVICE }

vi.mock('@/blocks/AdminConnectionDialog', () => ({
  AdminConnectionDialog: (props: AdminConnectionDialogProps) => {
    adminDialog.props = props
    return null
  },
}))

vi.mock('@/connections/AddConnection', () => ({
  AddConnection: (props: AddConnectionProps) => {
    addConnection.props = props
    return null
  },
}))

vi.mock('@/blocks/ChatStart', () => ({
  ChatStart: (props: ChatStartProps) => {
    chatStart.props = props
    return null
  },
}))

vi.mock('@/blocks/Composer', () => ({ Composer: () => null }))
vi.mock('@/blocks/MessageList', () => ({ MessageList: () => null }))
vi.mock('@/blocks/UserMessage', () => ({ UserMessage: () => null }))
vi.mock('@/blocks/AssistantPresence', () => ({ AssistantPresence: () => null }))
vi.mock('./ComposerMenu', () => ({ ComposerMenu: () => null }))
vi.mock('@/connections/SetUpConnection', () => ({ ConnectResource: () => null }))
vi.mock('@/workspaces/WorkspaceStorageNotice', () => ({ WorkspaceStorageNotice: () => null }))
vi.mock('@/layouts/StartLayout', () => ({ StartLayout: ({ children }: { children?: unknown }) => children ?? null }))
vi.mock('@/layouts/ChatLayout', () => ({ ChatLayout: ({ children }: { children?: unknown }) => children ?? null }))
vi.mock('@/hooks/useDocumentTitle', () => ({ useDocumentTitle: () => {} }))
vi.mock('@/rpc/ConnectionNoticeContext', () => ({ useConnectionNotice: () => undefined }))
vi.mock('@/rpc/serverConfig', () => ({ useServerConfig: () => undefined }))
vi.mock('@/workspaces/WorkspacesContext', () => ({ useWorkspaces: () => ({ status: 'ready', workspaces: [] }) }))
vi.mock('./useDefaultModel', () => ({
  useDefaultModel: () => ({ status: 'ready', id: 'model-1' }),
  describeModelProblem: () => 'model problem',
}))
vi.mock('./useViewing', () => ({ useViewing: () => undefined }))
vi.mock('./viewing', () => ({ messageFocusOf: () => ({ gadgetId: 0 }), offersUpToNow: () => () => {} }))
vi.mock('./useChatCommands', () => ({ useChatCommands: () => ({ commands: [], loading: false }) }))
vi.mock('./useLinkConnections', () => ({ useLinkConnections: () => undefined }))
vi.mock('./useComposerOffers', () => ({ useComposerOffers: () => [] }))
vi.mock('./useDraftUploads', () => ({ useDraftUploads: () => undefined }))

const start = vi.fn<NewChatPaneProps['start']>(async () => ({ workspaceId: 'ws-1', chatId: 9 }))
const onStarted = vi.fn<NewChatPaneProps['onStarted']>(async () => {})
const listCommands = vi.fn<NewChatPaneProps['listCommands']>(async () => [])

let host: HTMLDivElement | undefined
let root: Root | undefined

const render = async () => {
  host = document.body.appendChild(document.createElement('div'))
  root = createRoot(host)
  await act(async () => {
    root!.render(
      <NewChatPane
        greeting="Hello"
        startIn="ws-1"
        start={start}
        listCommands={listCommands}
        onStarted={onStarted}
      />,
    )
  })
}

// Sends a first message carrying the admin connection made in another workspace, which asks the
// user to agree before the connection is made again where the chat starts.
const askToCarry = async (file: File) => {
  await act(async () => {
    await addConnection.props!.onAdded(adminMade)
  })
  let sent: boolean | void = undefined
  await act(async () => {
    sent = await chatStart.props!.onSend('hello', [file], undefined, [adminPill])
  })
  expect(sent).toBe(false)
}

afterEach(async () => {
  await act(async () => root?.unmount())
  host?.remove()
  host = undefined
  root = undefined
  chatStart.props = undefined
  addConnection.props = undefined
  adminDialog.props = undefined
  start.mockReset()
  start.mockImplementation(async () => ({ workspaceId: 'ws-1', chatId: 9 }))
  onStarted.mockClear()
  listCommands.mockClear()
})

describe('NewChatPane admin-connection consent', () => {
  it('holds the page’s unsent work, files and connections while the consent dialog is open, and lets go when it is put away', async () => {
    await render()
    const file = new File(['agenda'], 'agenda.txt', { type: 'text/plain' })
    await askToCarry(file)

    expect(adminDialog.props?.open).toBe(true)
    // Nothing was sent while the user has not agreed.
    expect(start).not.toHaveBeenCalled()
    // Switching design or leaving the page now would drop the files and connections only the page
    // holds: they are unsent work until the dialog is answered.
    expect(unsentWork.has()).toBe(true)

    // Put away without agreeing: nothing is sent, and the page is no longer held.
    await act(async () => {
      adminDialog.props!.onOpenChange(false)
      await Promise.resolve()
    })
    expect(start).not.toHaveBeenCalled()
    expect(unsentWork.has()).toBe(false)
  })

  it('sends the held message from Add itself, carrying the admin connection, even when the dialog never reports closing', async () => {
    await render()
    const file = new File(['agenda'], 'agenda.txt', { type: 'text/plain' })
    await askToCarry(file)

    // Add is the agreement and sends the held message itself. The dialog's onOpenChange(false) is
    // NOT called here: a dialog that resolves Add but stays open must not leave the draft stalled
    // in `adminCarry`.
    let resolveStart!: (started: { workspaceId: string; chatId: number }) => void
    start.mockImplementationOnce(() => new Promise((resolve) => { resolveStart = resolve }))
    await act(async () => {
      expect(await adminDialog.props!.onAdd()).toBe(true)
      await new Promise((resolve) => setTimeout(resolve, 0))
    })

    expect(start).toHaveBeenCalledOnce()
    const [text, files, modelId, , , connections, , , allowAdminCarry] = start.mock.calls[0]!
    expect(text).toBe('hello')
    expect(files).toEqual([file])
    expect(modelId).toBe('model-1')
    expect(connections).toMatchObject([{ gatekeeperId: 7, workspaceId: 'other-ws', source: { admin: true } }])
    expect(allowAdminCarry).toBe(true)
    // Still held while the message is on its way: the page cannot go until it has gone.
    expect(unsentWork.has()).toBe(true)

    // The close the real dialog reports afterwards (onDone) only clears state that is already gone
    // and must not send the message a second time.
    await act(async () => {
      adminDialog.props!.onOpenChange(false)
      await new Promise((resolve) => setTimeout(resolve, 0))
    })
    expect(start).toHaveBeenCalledOnce()

    await act(async () => {
      resolveStart({ workspaceId: 'ws-1', chatId: 9 })
      await new Promise((resolve) => setTimeout(resolve, 0))
    })
    expect(onStarted).toHaveBeenCalledWith({ workspaceId: 'ws-1', chatId: 9 })
  })
})
