import * as core from '@actions/core'
import {
  KeyVaultStore,
  KeyVaultReadError
} from '../../gh-convert-stack-inputs/src/keyvault-store.js'
import { convertKey } from '../../gh-convert-stack-inputs/src/keystore-key.js'

const ALLOWED_CREDENTIALS = new Set([
  'AWS_ACCESS_KEY_ID',
  'AWS_SECRET_ACCESS_KEY',
  'AWS_SESSION_TOKEN',
  'HCLOUD_TOKEN',
  'INFRACOST_API_KEY',
  'CI_GITHUB_PAT',
  'CI_GITHUB_TOKEN_TERRAFORM',
  'TF_PROVIDER_GH_OWNER'
])
const REFERENCE = /^(secret_backend|gh)\.secret\.([A-Za-z0-9_]+)$/
const NAME = /^[A-Z][A-Z0-9_]*$/

type VaultReader = Pick<KeyVaultStore, 'getSecret'>
type VaultFactory = (
  prefix: string,
  url: string,
  credentials: { tenantId: string; clientId: string; clientSecret: string },
  oidcEnabled: boolean
) => VaultReader

type ActionCore = Pick<
  typeof core,
  'setSecret' | 'exportVariable' | 'setOutput'
>

export interface ResolverInputs {
  required: string
  externalRepos?: string
  githubServerUrl?: string
  repositoryOwner?: string
  appTokenAvailable?: boolean
  credentials: string
  secretBackend: string
  environment: string
  ghSecrets: string
  keyVaultUrl: string
  keyVaultSpClientId: string
  keyVaultSpClientSecret: string
  keyVaultSpTenantId: string
  oidcEnabled: string
  keystoreSpClientId: string
  keystoreSpClientSecret: string
  keystoreSpTenantId: string
  keystoreOidcEnabled: string
}

export class CredentialResolutionError extends Error {}

function parseObject(raw: string, label: string): Record<string, unknown> {
  let parsed: unknown
  try {
    parsed = JSON.parse(raw || '{}')
  } catch {
    throw new CredentialResolutionError(`${label} must be a JSON object`)
  }
  if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new CredentialResolutionError(`${label} must be a JSON object`)
  }
  return parsed as Record<string, unknown>
}

function vaultFactory(
  prefix: string,
  url: string,
  credentials: { tenantId: string; clientId: string; clientSecret: string },
  oidcEnabled: boolean
): VaultReader {
  return new KeyVaultStore(prefix, url, credentials, oidcEnabled)
}

function createVaultReader(
  inputs: ResolverInputs,
  createVault: VaultFactory
): VaultReader {
  if (!inputs.keyVaultUrl) {
    throw new CredentialResolutionError(
      'REPO_KEYSTORE_KEY_VAULT_URL is required for mapped keyvault credentials'
    )
  }
  try {
    const url = new URL(inputs.keyVaultUrl)
    if (
      url.protocol !== 'https:' ||
      url.username ||
      url.password ||
      url.pathname !== '/' ||
      url.search ||
      url.hash
    ) {
      throw new Error('Invalid vault origin')
    }
  } catch {
    throw new CredentialResolutionError(
      'REPO_KEYSTORE_KEY_VAULT_URL must be an HTTPS vault origin'
    )
  }
  if (!inputs.environment) {
    throw new CredentialResolutionError(
      'Environment is required for mapped keyvault credentials'
    )
  }
  const keystore = !!inputs.keystoreSpClientId
  const clientId = keystore
    ? inputs.keystoreSpClientId
    : inputs.keyVaultSpClientId
  const tenantId = keystore
    ? inputs.keystoreSpTenantId
    : inputs.keyVaultSpTenantId
  const clientSecret = keystore
    ? inputs.keystoreSpClientSecret
    : inputs.keyVaultSpClientSecret
  const oidcEnabled =
    (keystore ? inputs.keystoreOidcEnabled : inputs.oidcEnabled) === 'true'
  if (!clientId || !tenantId || (!oidcEnabled && !clientSecret)) {
    throw new CredentialResolutionError(
      'Key Vault service principal credentials are incomplete'
    )
  }
  try {
    return createVault(
      inputs.environment,
      inputs.keyVaultUrl,
      { tenantId, clientId, clientSecret },
      oidcEnabled
    )
  } catch {
    throw new CredentialResolutionError(
      'Key Vault client initialization failed for mapped credentials'
    )
  }
}

async function resolveExternalRepoTokens(
  inputs: ResolverInputs,
  getVault: () => VaultReader,
  mask: ActionCore['setSecret']
): Promise<Map<string, string>> {
  const tokens = new Map<string, string>()
  const raw = inputs.externalRepos?.trim()
  if (!raw || raw === '[]') return tokens

  const repos = parseObject(raw, 'external-repos')
  for (const [alias, entries] of Object.entries(repos)) {
    if (!Array.isArray(entries)) continue
    const entry: unknown = entries[0]
    if (!entry || typeof entry !== 'object' || !('token' in entry)) continue
    const { token } = entry
    if (
      typeof token !== 'string' ||
      !token.startsWith('secret_backend.secret.')
    )
      continue
    if (!/^[A-Za-z0-9][A-Za-z0-9_.-]*$/.test(alias) || alias !== alias.trim()) {
      throw new CredentialResolutionError(
        'External repository alias is invalid for a Key Vault token'
      )
    }
    const label = `External repository ${alias}`
    const url = 'repoURL' in entry ? entry.repoURL : undefined
    const repo =
      typeof url === 'string'
        ? /^(?:https:\/\/github\.com\/|github\.com\/|git@github\.com:)([A-Za-z0-9-]+)\/([A-Za-z0-9_][A-Za-z0-9_.-]*)$/.exec(
            url
          )
        : null
    if (
      inputs.githubServerUrl !== 'https://github.com' ||
      !repo ||
      repo[0] !== url
    ) {
      throw new CredentialResolutionError(
        `${label}: Key Vault tokens require a github.com checkout destination and runner context`
      )
    }
    if (
      'use_app_token' in entry &&
      entry.use_app_token === true &&
      repo[1] === inputs.repositoryOwner &&
      inputs.appTokenAvailable
    )
      continue

    const ref = REFERENCE.exec(token)
    if (!ref || ref[0] !== token) {
      throw new CredentialResolutionError(
        `${label}: invalid Key Vault token reference`
      )
    }
    if (inputs.secretBackend !== 'keyvault') {
      throw new CredentialResolutionError(
        `${label}: token reference requires secret_backend: keyvault`
      )
    }
    const vault = getVault()
    let value: string
    try {
      value = await vault.getSecret(ref[2])
    } catch (error) {
      const reason =
        error instanceof KeyVaultReadError && error.missing
          ? 'is missing'
          : 'could not be read'
      throw new CredentialResolutionError(`${label}: Key Vault token ${reason}`)
    }
    if (!value)
      throw new CredentialResolutionError(
        `${label}: Key Vault token is missing`
      )
    if (!/^[A-Za-z0-9_-]+$/.test(value) || value !== value.trim()) {
      throw new CredentialResolutionError(
        `${label}: Key Vault value is not a valid GitHub token`
      )
    }
    mask(value)
    tokens.set(alias, value)
  }
  return tokens
}

export async function resolveCredentials({
  inputs,
  actionCore = core,
  createVault = vaultFactory
}: {
  inputs: ResolverInputs
  actionCore?: ActionCore
  createVault?: VaultFactory
}): Promise<string[]> {
  const credentials = parseObject(inputs.credentials, 'credentials')
  const secrets = parseObject(inputs.ghSecrets, 'gh-secrets')
  if (inputs.secretBackend !== 'gh' && inputs.secretBackend !== 'keyvault') {
    throw new CredentialResolutionError('secret-backend must be gh or keyvault')
  }
  for (const [name, reference] of Object.entries(credentials)) {
    if (!NAME.test(name))
      throw new CredentialResolutionError('Credential name is not allowed')
    if (!ALLOWED_CREDENTIALS.has(name)) {
      throw new CredentialResolutionError(`Credential ${name} is not allowed`)
    }
    if (typeof reference !== 'string' || !REFERENCE.test(reference)) {
      throw new CredentialResolutionError(
        `Credential ${name} must be a gh.secret.KEY or secret_backend.secret.KEY reference`
      )
    }
  }
  const githubSecrets = new Map(
    Object.entries(secrets).map(([name, value]) => [name.toUpperCase(), value])
  )
  const required = [
    ...new Set(
      inputs.required
        .split(',')
        .map((name) => name.trim())
        .filter(Boolean)
    )
  ]
  for (const name of required) {
    if (!NAME.test(name))
      throw new CredentialResolutionError(
        'Required credential name is not allowed'
      )
    if (!ALLOWED_CREDENTIALS.has(name)) {
      throw new CredentialResolutionError(
        `Required credential ${name} is not allowed`
      )
    }
  }
  const resolved: string[] = []
  let vault: VaultReader | undefined
  const getVault = () => (vault ??= createVaultReader(inputs, createVault))
  const repoTokens = await resolveExternalRepoTokens(
    inputs,
    getVault,
    actionCore.setSecret
  )
  for (const name of required) {
    const reference = credentials[name]
    if (reference === undefined) continue
    const match = REFERENCE.exec(reference as string)!
    const key = match[2]
    const backend = match[1] === 'gh' ? 'gh' : inputs.secretBackend
    let value: unknown
    if (backend === 'gh') {
      value = githubSecrets.get(key.toUpperCase())
      if (typeof value !== 'string' || !value) {
        throw new CredentialResolutionError(
          `Credential ${name}: GitHub secret ${key.toUpperCase()} is missing`
        )
      }
    } else {
      const secretName = convertKey(key, inputs.environment)
      const vault = getVault()
      try {
        value = await vault.getSecret(key)
      } catch (error) {
        const reason =
          error instanceof KeyVaultReadError && error.missing
            ? 'is missing'
            : 'could not be read'
        throw new CredentialResolutionError(
          `Credential ${name}: Key Vault secret ${secretName} ${reason}`
        )
      }
      if (typeof value !== 'string' || !value) {
        throw new CredentialResolutionError(
          `Credential ${name}: Key Vault secret ${secretName} is missing`
        )
      }
    }
    actionCore.setSecret(value)
    actionCore.exportVariable(name, value)
    resolved.push(name)
  }
  if (repoTokens.size) {
    actionCore.setOutput(
      'external-repo-tokens',
      JSON.stringify(Object.fromEntries(repoTokens))
    )
  }
  actionCore.setOutput('resolved', JSON.stringify(resolved))
  return resolved
}
