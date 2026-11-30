const ENDPOINT = '/api/auth'

export class AuthApiError extends Error {
  constructor(message, status, payload = null) {
    super(message)
    this.name = 'AuthApiError'
    this.status = status
    this.payload = payload
  }
}

async function call(action, payload = {}) {
  let response
  try {
    response = await fetch(ENDPOINT, {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ action, ...payload }),
    })
  } catch {
    throw new AuthApiError('Could not reach the server. Check your connection and try again.', 0)
  }

  let result = null
  try {
    result = await response.json()
  } catch {
    result = null
  }

  if (!response.ok) {
    throw new AuthApiError(
      result?.error || 'The request could not be completed.',
      response.status,
      result?.access ? result : null,
    )
  }
  return result
}

export function restore() {
  return call('session')
}

export function signIn(email, password, role) {
  return call('signIn', { email, password, role })
}

export function requestSetup(email, role) {
  return call('requestSetup', { email, role })
}

export function completeSetup({ email, code, password, confirmPassword }) {
  return call('completeSetup', { email, code, password, confirmPassword })
}

export function requestPasswordReset(email, role) {
  return call('requestPasswordReset', { email, role })
}

export function completePasswordReset({ email, code, password, confirmPassword }) {
  return call('completePasswordReset', { email, code, password, confirmPassword })
}

export function changePassword({ currentPassword, password, confirmPassword }) {
  return call('changePassword', { currentPassword, password, confirmPassword })
}

export async function signOut() {
  await call('signOut')
}
