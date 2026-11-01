export function createApiFetch(baseUrl: string) {
  return async function apiFetch<T>(path: string, init?: RequestInit): Promise<T> {
    const res = await fetch(`${baseUrl}${path}`, {
      ...init,
      headers: {
        'content-type': 'application/json',
        ...init?.headers,
      },
    })

    if (!res.ok) {
      const text = await res.text()
      try {
        const body = JSON.parse(text) as { error?: string; code?: string }
        if (body.error) {
          throw new Error(`API ${res.status} (${body.code ?? 'ERROR'}): ${body.error}`)
        }
      } catch (e) {
        if (e instanceof Error && e.message.startsWith('API ')) throw e
      }
      throw new Error(`API ${res.status}: ${text}`)
    }

    return res.json() as Promise<T>
  }
}

/** Default client (legacy); prefer SkillsBackend in cs mode. */
const defaultFetch = createApiFetch(process.env.ZOO_API_URL ?? 'http://localhost:43124/api')

export async function apiFetch<T>(path: string, init?: RequestInit): Promise<T> {
  return defaultFetch<T>(path, init)
}
