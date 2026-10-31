const TOKEN_KEY = 'zoo_access_token'

export function getAccessToken(): string | null {
  return sessionStorage.getItem(TOKEN_KEY)
}

export function setAccessToken(token: string | null): void {
  if (token) sessionStorage.setItem(TOKEN_KEY, token)
  else sessionStorage.removeItem(TOKEN_KEY)
}

export async function parseError(res: Response): Promise<string> {
  const text = await res.text()
  try {
    const body = JSON.parse(text) as { error?: string; code?: string }
    if (body.error) return `${body.code ?? res.status}: ${body.error}`
  } catch {
    /* ignore */
  }
  return text || res.statusText
}

export async function apiFetch<T>(path: string, init?: RequestInit): Promise<T> {
  const headers = new Headers(init?.headers)
  if (!headers.has('content-type') && init?.body) {
    headers.set('content-type', 'application/json')
  }
  const token = getAccessToken()
  if (token) {
    headers.set('Authorization', `Bearer ${token}`)
  }

  const res = await fetch(path.startsWith('/api') ? path : `/api${path}`, {
    ...init,
    headers,
  })

  if (!res.ok) {
    throw new Error(await parseError(res))
  }

  if (res.status === 204) {
    return undefined as T
  }

  return res.json() as Promise<T>
}
