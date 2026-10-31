import type {
  AuthMeResponse,
  LoginRequest,
  LoginResponse,
  LogoutResponse,
} from '@zoo-v5/contracts'
import { apiFetch } from './http'

export async function login(body: LoginRequest): Promise<LoginResponse> {
  return apiFetch<LoginResponse>('/auth/login', {
    method: 'POST',
    body: JSON.stringify(body),
  })
}

export async function fetchMe(): Promise<AuthMeResponse> {
  return apiFetch<AuthMeResponse>('/auth/me')
}

export async function logoutApi(): Promise<LogoutResponse> {
  return apiFetch<LogoutResponse>('/auth/logout', { method: 'POST', body: '{}' })
}
