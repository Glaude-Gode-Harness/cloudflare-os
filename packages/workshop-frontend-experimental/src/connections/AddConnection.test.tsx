// @vitest-environment jsdom
/* eslint-disable react/react-in-jsx-scope */
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { GatekeeperVendorInfo } from '@gadgets/workshop-shared/api'
import type { SupportedResource, VendorDescription } from '@gadgets/workshop-shared/gatekeeper'
import type { AddConnectionDialogProps } from '@/blocks/AddConnectionDialog'
import type { AddToolDialogProps } from '@/blocks/AddToolDialog'
import type { ConnectResourceProps } from './SetUpConnection'
import type { Connection } from './connectionList'
import { addableServices } from './connectionChoices'
import { AddConnection } from './AddConnection'

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

const toolDialog = { props: undefined as AddToolDialogProps | undefined }
const addDialog = { props: undefined as AddConnectionDialogProps | undefined }
const connect = { props: undefined as ConnectResourceProps | undefined }

const provisionAmbientAccount = vi.fn<(vendorId: string) => Promise<void>>(async () => {})
const getMetadata = vi.fn<() => Promise<{ id: string }>>(async () => ({ id: 'ws-1' }))
const dispose = vi.fn<() => void>()
const openWorkspace = vi.fn<(id: string) => { getMetadata: typeof getMetadata; [Symbol.dispose]: typeof dispose }>((_id) => ({ getMetadata, [Symbol.dispose]: dispose }))
const api = { provisionAmbientAccount, openWorkspace }

const vendor = (displayName: string, extra: Partial<VendorDescription> = {}): VendorDescription => ({ displayName, url: `https://${displayName.toLowerCase()}.example`, ...extra })
const resource = (id: string, urlPattern: string, title: string): SupportedResource => ({ id, urlPattern, title, description: `${title} to connect.` })
const info = (id: string, description: VendorDescription, supportedResources: SupportedResource[]): GatekeeperVendorInfo => ({ id, description, supportedResources })

const GITHUB = info('github', vendor('GitHub'), [
  resource('repository', 'https://github.com/:owner/:repo', 'GitHub Repository'),
  resource('issue', 'https://github.com/:owner/:repo/issues/:number', 'GitHub Issue'),
])
const MCP = info('mcp', vendor('MCP Server'), [resource('https-server', 'https://*', 'Any MCP server')])
const CONTEXT = info('context', vendor('Skills', { tagline: 'Reusable instructions and workflows for agents', description: 'Skills for agents.', autoProvisionsAccount: true }), [])

// The chat's addable set: the connected resources and the tool not turned on yet.
const CONNECTIONS: Connection[] = [
  { kind: 'service', key: 'service:github', vendorId: 'github', vendor: GITHUB.description, resources: GITHUB.supportedResources },
  { kind: 'service', key: 'service:mcp', vendorId: 'mcp', vendor: MCP.description, resources: MCP.supportedResources },
  { kind: 'service', key: 'service:context', vendorId: 'context', vendor: CONTEXT.description, resources: [] },
]
const services = addableServices(CONNECTIONS)

vi.mock('@gadgets/ui', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@gadgets/ui')>()
  return {
    ...actual,
    // A passthrough: the pages under test are mocked, so only what is rendered inside it matters.
    Dialog: ({ children }: { children?: unknown }) => children ?? null,
  }
})

vi.mock('@/blocks/AddToolDialog', () => ({
  AddToolDialog: (props: AddToolDialogProps) => {
    toolDialog.props = props
    return null
  },
}))

vi.mock('@/blocks/AddConnectionDialog', () => ({
  AddConnectionDialog: (props: AddConnectionDialogProps) => {
    addDialog.props = props
    return null
  },
}))

vi.mock('@/blocks/AdminConnectionDialog', () => ({ AdminConnectionDialog: () => null }))
vi.mock('@/blocks/ChatModelDialog', () => ({ ChatModelDialog: () => null }))
vi.mock('./SetUpConnection', () => ({
  ConnectResource: (props: ConnectResourceProps) => {
    connect.props = props
    return null
  },
  MakeAgent: () => null,
}))

vi.mock('@/rpc/ApiContext', () => ({ useApi: () => ({ api, reconnecting: false }) }))
vi.mock('@/rpc/ConnectionNoticeContext', () => ({ useConnectionNotice: () => undefined }))
vi.mock('@/rpc/serverConfig', () => ({ useServerConfig: () => undefined }))
vi.mock('@/gadgets/useBindableModels', () => ({ useBindableModels: () => undefined }))
vi.mock('./useWorkspaceConnections', () => ({ useWorkspaceConnections: () => undefined }))
vi.mock('./useOffersAdminConnection', () => ({ useOffersAdminConnection: () => false }))
vi.mock('./useConnections', () => ({
  useConnections: () => ({
    state: { status: 'ready', connections: CONNECTIONS, unreachable: [], complete: true },
    accountsSnapshot: undefined,
    reloadAddable: () => {},
  }),
}))

const onOpenChange = vi.fn<(open: boolean) => void>()
const onAdded = vi.fn<() => Promise<void>>(async () => {})

let host: HTMLDivElement | undefined
let root: Root | undefined

const render = async (start: (typeof services)[number]) => {
  host = document.body.appendChild(document.createElement('div'))
  root = createRoot(host)
  await act(async () => {
    root!.render(<AddConnection workspaceId="ws-1" open onOpenChange={onOpenChange} to="this chat" start={start} onAdded={onAdded} />)
  })
}

afterEach(async () => {
  await act(async () => root?.unmount())
  host?.remove()
  host = undefined
  root = undefined
  toolDialog.props = undefined
  addDialog.props = undefined
  connect.props = undefined
  onOpenChange.mockClear()
  onAdded.mockClear()
  provisionAmbientAccount.mockClear()
  openWorkspace.mockClear()
  getMetadata.mockClear()
  dispose.mockClear()
})

describe('AddConnection from the chat + menu', () => {
  it('turns on the Context Library tool for the user and reconciles the workspace, adding nothing to the draft', async () => {
    const context = services.find(({ key }) => key === 'context')!
    await render(context)

    expect(toolDialog.props).toMatchObject({
      open: true,
      name: 'Skills',
      tagline: 'Reusable instructions and workflows for agents',
      description: 'Skills for agents.',
    })

    let result: boolean | void = undefined
    await act(async () => {
      result = await toolDialog.props!.onAdd()
    })

    expect(result).toBe(true)
    expect(provisionAmbientAccount).toHaveBeenCalledExactlyOnceWith('context')
    // The ambient capsule is reconciled when the workspace opens, so the next turn sees the tool.
    expect(openWorkspace).toHaveBeenCalledExactlyOnceWith('ws-1')
    expect(getMetadata).toHaveBeenCalledOnce()
    expect(dispose).toHaveBeenCalledOnce()
    // A tool is not a connection capsule of this chat's message.
    expect(onAdded).not.toHaveBeenCalled()
  })

  it('passes a refusal through so the tool dialog can say why, and opens no workspace for it', async () => {
    const context = services.find(({ key }) => key === 'context')!
    await render(context)
    provisionAmbientAccount.mockRejectedValueOnce(new Error('The "context" gatekeeper is disabled on this deployment.'))
    await act(async () => {
      await expect(toolDialog.props!.onAdd()).rejects.toThrow('disabled')
    })
    expect(openWorkspace).not.toHaveBeenCalled()
  })

  it('lists a multi-kind service’s kinds and goes on to its form with the one chosen', async () => {
    await render(services.find(({ key }) => key === 'github')!)
    expect(addDialog.props?.service).toBe('GitHub')
    expect(addDialog.props?.choices?.map(({ title }) => title)).toEqual(['GitHub Repository', 'GitHub Issue'])

    const chosen = addDialog.props!.choices![0]!
    await act(async () => {
      addDialog.props!.onChoose(chosen)
    })
    expect(connect.props).toMatchObject({
      vendorId: 'github',
      name: 'GitHub',
      resourceUrlPattern: 'https://github.com/:owner/:repo',
      resource: 'GitHub Repository',
    })
  })

  it('opens the MCP server’s own form for its one kind of resource', async () => {
    await render(services.find(({ key }) => key === 'mcp')!)
    expect(connect.props).toMatchObject({
      vendorId: 'mcp',
      name: 'MCP Server',
      resourceUrlPattern: 'https://*',
      resource: 'Any MCP server',
    })
  })
})
