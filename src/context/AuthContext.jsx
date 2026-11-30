import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import * as authApi from '@/db/remote/auth.api'
import { MODULE_KEYS } from '@/lib/permissions'

const AuthContext = createContext(null)

function applyLock(error, setAccess) {
  if (error?.payload?.access) setAccess(error.payload.access)
  throw error
}

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null)
  const [company, setCompany] = useState(null)
  const [access, setAccess] = useState(null)
  const [ready, setReady] = useState(false)
  const [error, setError] = useState(null)

  const adopt = useCallback((result) => {
    const account = result?.account ?? null
    setUser(account?.user ?? null)
    setCompany(account?.company ?? null)
    if (result?.access) setAccess(result.access)
    setError(null)
    return account?.user ?? null
  }, [])

  useEffect(() => {
    let cancelled = false
    authApi
      .restore()
      .then((result) => {
        if (!cancelled) adopt(result)
      })
      .catch((cause) => {
        if (!cancelled) {
          setError(cause.message)
          if (cause?.payload?.access) setAccess(cause.payload.access)
        }
      })
      .finally(() => {
        if (!cancelled) setReady(true)
      })
    return () => {
      cancelled = true
    }
  }, [adopt])

  useEffect(() => {
    const locked = (event) => setAccess(event.detail)
    window.addEventListener('devolve:access-locked', locked)
    return () => window.removeEventListener('devolve:access-locked', locked)
  }, [])

  const signIn = useCallback(
    async (credentials) => {
      try {
        return adopt(await authApi.signIn(credentials.email, credentials.password, credentials.role))
      } catch (cause) {
        return applyLock(cause, setAccess)
      }
    },
    [adopt],
  )

  const requestSetup = useCallback((email, role) => authApi.requestSetup(email, role), [])

  const completeSetup = useCallback(
    async (values) => {
      try {
        return adopt(await authApi.completeSetup(values))
      } catch (cause) {
        return applyLock(cause, setAccess)
      }
    },
    [adopt],
  )

  const requestPasswordReset = useCallback(
    (email, role) => authApi.requestPasswordReset(email, role),
    [],
  )

  const completePasswordReset = useCallback(
    async (values) => {
      try {
        return adopt(await authApi.completePasswordReset(values))
      } catch (cause) {
        return applyLock(cause, setAccess)
      }
    },
    [adopt],
  )

  const changePassword = useCallback((values) => authApi.changePassword(values), [])

  const signOut = useCallback(async () => {
    await authApi.signOut().catch(() => {})
    setUser(null)
    setCompany(null)
  }, [])

  const refresh = useCallback(async () => {
    const result = await authApi.restore()
    if (result?.account) {
      setUser(result.account.user)
      setCompany(result.account.company)
    }
    if (result?.access) setAccess(result.access)
    return result
  }, [])

  const isAdmin = user?.role === 'admin'
  const permissions = useMemo(() => {
    if (isAdmin) return MODULE_KEYS
    return Array.isArray(user?.permissions) ? user.permissions : []
  }, [isAdmin, user?.permissions])
  const can = useCallback(
    (module) => module === 'dashboard' || isAdmin || permissions.includes(module),
    [isAdmin, permissions],
  )

  const value = useMemo(
    () => ({
      user,
      company,
      access,
      ready,
      error,
      isAuthenticated: Boolean(user),
      isAdmin,
      permissions,
      can,
      signIn,
      requestSetup,
      completeSetup,
      requestPasswordReset,
      completePasswordReset,
      changePassword,
      signOut,
      refresh,
      clearError: () => setError(null),
      setCompany,
    }),
    [
      user,
      company,
      access,
      ready,
      error,
      isAdmin,
      permissions,
      can,
      signIn,
      requestSetup,
      completeSetup,
      requestPasswordReset,
      completePasswordReset,
      changePassword,
      signOut,
      refresh,
    ],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth() {
  const context = useContext(AuthContext)
  if (!context) throw new Error('useAuth must be used inside <AuthProvider>')
  return context
}
