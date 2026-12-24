import { describe, expect, it } from 'vitest'
import type { GatekeeperVendorInfo } from '@gadgets/workshop-shared/api'
import type { SupportedResource, VendorDescription } from '@gadgets/workshop-shared/gatekeeper'
import { addableServices, serviceChoices } from './connectionChoices'
import { connectionsOf, type ConnectedAccount } from './connectionList'

const vendor = (displayName: string, extra: Partial<VendorDescription> = {}): VendorDescription => ({ displayName, url: `https://${displayName.toLowerCase()}.example`, ...extra })
const resource = (id: string, urlPattern: string, title: string): SupportedResource => ({ id, urlPattern, title, description: `${title} to connect.` })
const info = (id: string, description: VendorDescription, supportedResources: SupportedResource[]): GatekeeperVendorInfo => ({ id, description, supportedResources })

const MCP = info('mcp', vendor('MCP Server', { tagline: 'Connect any Model Context Protocol server' }), [
  resource('https-server', 'https://*', 'Any MCP server'),
])
const GITHUB = info('github', vendor('GitHub', { tagline: 'Triage issues, review PRs, and manage repos' }), [
  resource('repository', 'https://github.com/:owner/:repo', 'GitHub Repository'),
  resource('issue', 'https://github.com/:owner/:repo/issues/:number', 'GitHub Issue'),
  resource('pull-request', 'https://github.com/:owner/:repo/pull/:number', 'GitHub Pull Request'),
])
const GITLAB = info('gitlab', vendor('GitLab', { tagline: 'Triage issues, review merge requests, and push to projects' }), [
  resource('merge-request', 'https://gitlab.com/:project+/-/merge_requests/:iid{/*}?', 'GitLab Merge Request'),
  resource('issue', 'https://gitlab.com/:project+/-/issues/:iid{/*}?', 'GitLab Issue'),
  resource('project', 'https://gitlab.com/:project+', 'GitLab Project'),
])
const CONTEXT = info('context', vendor('Skills', { tagline: 'Reusable instructions and workflows for agents', autoProvisionsAccount: true }), [])

const connections = (vendors: GatekeeperVendorInfo[], addable: GatekeeperVendorInfo[] = [], accounts: ConnectedAccount[] = []) =>
  connectionsOf({ vendors, addable, accounts })

const contextAccount = (): ConnectedAccount => ({
  id: 1,
  vendorId: 'context',
  vendor: CONTEXT.description,
  description: { displayName: 'Skills', avatar: { url: '' } },
  supportedResources: [],
  credentialsValid: true,
})

describe('serviceChoices', () => {
  it('offers MCP, GitHub and GitLab as the kinds of resource they connect, one choice per kind', () => {
    const choices = serviceChoices(connections([MCP, GITHUB, GITLAB]))
    expect(choices.map(({ key, service, title }) => [key, service.name, title])).toEqual([
      ['github https://github.com/:owner/:repo/issues/:number', 'GitHub', 'GitHub Issue'],
      ['github https://github.com/:owner/:repo/pull/:number', 'GitHub', 'GitHub Pull Request'],
      ['github https://github.com/:owner/:repo', 'GitHub', 'GitHub Repository'],
      ['gitlab https://gitlab.com/:project+/-/issues/:iid{/*}?', 'GitLab', 'GitLab Issue'],
      ['gitlab https://gitlab.com/:project+/-/merge_requests/:iid{/*}?', 'GitLab', 'GitLab Merge Request'],
      ['gitlab https://gitlab.com/:project+', 'GitLab', 'GitLab Project'],
      ['mcp https://*', 'MCP Server', 'Any MCP server'],
    ])
  })

  it('leaves out a tool the deployment adds as it is: it is turned on, not connected to a resource', () => {
    // The Context Library has no kinds of resource to connect, so it is not a service choice; the
    // addable set offers it as a tool instead (`addableServices`).
    const choices = serviceChoices(connections([GITHUB], [CONTEXT]))
    expect(choices.map(({ vendorId }) => vendorId)).toEqual(['github', 'github', 'github'])
  })

  it('marks a service as connected only when the user has an account on it', () => {
    const githubAccount: ConnectedAccount = {
      id: 2, vendorId: 'github', vendor: GITHUB.description, description: { displayName: 'octocat', avatar: { url: '' } },
      supportedResources: GITHUB.supportedResources, credentialsValid: true,
    }
    const choices = serviceChoices(connections([GITHUB, GITLAB], [], [githubAccount]))
    expect(choices.map(({ vendorId, connected }) => [vendorId, connected])).toEqual([
      ['github', true], ['github', true], ['github', true], ['gitlab', false], ['gitlab', false], ['gitlab', false],
    ])
  })
})

describe('addableServices', () => {
  it('offers the four things a chat can connect: MCP, the Context Library, and GitHub/GitLab repos', () => {
    const services = addableServices(connections([MCP, GITHUB, GITLAB], [CONTEXT]))
    const byKey = new Map(services.map((each) => [each.key, each]))
    // MCP and the Git services are connected as resources of theirs.
    expect(byKey.get('mcp')).toMatchObject({ connected: false, kinds: [{ title: 'Any MCP server' }] })
    expect(byKey.get('github')).toMatchObject({ connected: false, kinds: [{ title: 'GitHub Repository' }, { title: 'GitHub Issue' }, { title: 'GitHub Pull Request' }] })
    expect(byKey.get('gitlab')).toMatchObject({ connected: false, kinds: [{ title: 'GitLab Merge Request' }, { title: 'GitLab Issue' }, { title: 'GitLab Project' }] })
    // The Context Library is a tool the deployment adds as it is: choosing it turns it on for
    // every chat, with no resource kind to pick.
    expect(byKey.get('context')).toMatchObject({ instant: true, connected: false, kinds: [], about: 'Turn on for your chats' })
  })

  it('lists tools last, after the services still to be signed in to', () => {
    expect(addableServices(connections([MCP, GITHUB, GITLAB], [CONTEXT])).map(({ key }) => key)).toEqual([
      'ai-model', 'agent-spawner', 'github', 'gitlab', 'mcp', 'context',
    ])
  })

  it('offers a tool only while the user does not have it yet, and once they do, as an account elsewhere', () => {
    expect(addableServices(connections([GITHUB], [CONTEXT])).some(({ key }) => key === 'context')).toBe(true)
    // With an account, `listAddableGatekeepers` no longer returns it and `connectionsOf` lists the
    // account instead of an available service: nothing left to turn on.
    expect(addableServices(connections([GITHUB], [], [contextAccount()])).some(({ key }) => key === 'context')).toBe(false)
  })
})
