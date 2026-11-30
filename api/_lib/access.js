/**
 * Shared access state for Devolve ERP and the superadmin console.
 * Both projects point at the same Neon database, so a decision made here is
 * enforced by the ERP API on its very next request.
 */
import { one, query } from './db.js'

export const DEFAULT_STARTED_AT = '2026-11-23'
export const DEFAULT_MONTHS = 1

export const CONTACTS = (process.env.SUPERADMIN_CONTACTS || '+263788031274,+263715484082')
  .split(',')
  .map((value) => value.trim())
  .filter(Boolean)

export const LOCK_MESSAGE = `Please contact the superadmin for approval. Call ${CONTACTS.join(' or ')}.`

const SCHEMA = [
  `CREATE TABLE IF NOT EXISTS system_access (
     scope text PRIMARY KEY DEFAULT 'global' CHECK (scope = 'global'),
     status text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'deactivated')),
     started_at timestamptz NOT NULL DEFAULT now(),
     expires_at timestamptz NOT NULL,
     approved_by text,
     approved_at timestamptz,
     deactivated_by text,
     deactivated_at timestamptz,
     notes text,
     created_at timestamptz NOT NULL DEFAULT now(),
     updated_at timestamptz NOT NULL DEFAULT now()
   )`,
  `CREATE TABLE IF NOT EXISTS superadmin_actions (
     id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
     action text NOT NULL,
     actor text NOT NULL,
     note text,
     details jsonb NOT NULL DEFAULT '{}'::jsonb,
     created_at timestamptz NOT NULL DEFAULT now()
   )`,
  `CREATE INDEX IF NOT EXISTS superadmin_actions_created_idx ON superadmin_actions (created_at DESC)`,
]

let ready

export async function ensureSchema() {
  if (!ready) {
    ready = (async () => {
      for (const statement of SCHEMA) await query(statement)
      const startedAt = startOfDay(process.env.ACCESS_STARTED_AT || DEFAULT_STARTED_AT)
      const months = Number(process.env.ACCESS_MONTHS || DEFAULT_MONTHS)
      await query(
        `INSERT INTO system_access (scope, status, started_at, expires_at, notes)
         VALUES ('global', 'active', $1, $2, $3)
         ON CONFLICT (scope) DO NOTHING`,
        [
          startedAt.toISOString(),
          addMonths(startedAt, Number.isFinite(months) && months > 0 ? months : DEFAULT_MONTHS).toISOString(),
          'Started 23 November 2026. One month of access before superadmin approval is required.',
        ],
      )
    })()
    ready.catch(() => {
      ready = undefined
    })
  }
  return ready
}

export function startOfDay(value) {
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) throw new Error('Enter a valid date.')
  return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()))
}

export function addMonths(value, months) {
  const date = new Date(value)
  const day = date.getUTCDate()
  const shifted = new Date(date)
  shifted.setUTCDate(1)
  shifted.setUTCMonth(shifted.getUTCMonth() + months)
  const lastDay = new Date(
    Date.UTC(shifted.getUTCFullYear(), shifted.getUTCMonth() + 1, 0),
  ).getUTCDate()
  shifted.setUTCDate(Math.min(day, lastDay))
  return shifted
}

function present(row) {
  if (!row) return null
  const now = Date.now()
  const expires = new Date(row.expires_at).getTime()
  const reason = row.status === 'deactivated' ? 'deactivated' : expires <= now ? 'expired' : null
  return {
    scope: row.scope,
    status: row.status,
    startedAt: row.started_at,
    expiresAt: row.expires_at,
    approvedBy: row.approved_by,
    approvedAt: row.approved_at,
    deactivatedBy: row.deactivated_by,
    deactivatedAt: row.deactivated_at,
    notes: row.notes,
    updatedAt: row.updated_at,
    locked: Boolean(reason),
    reason,
    daysRemaining: reason ? 0 : Math.max(0, Math.ceil((expires - now) / 86_400_000)),
    contacts: CONTACTS,
    message: LOCK_MESSAGE,
  }
}

export async function readAccess() {
  await ensureSchema()
  const row = await one('SELECT * FROM system_access WHERE scope = $1', ['global'])
  return present(row)
}

export async function history(limit = 20) {
  await ensureSchema()
  const rows = await query(
    `SELECT id, action, actor, note, details, created_at
     FROM superadmin_actions ORDER BY created_at DESC LIMIT $1`,
    [Math.min(Math.max(Number(limit) || 20, 1), 100)],
  )
  return rows.map((row) => ({
    id: row.id,
    action: row.action,
    actor: row.actor,
    note: row.note,
    details: row.details,
    createdAt: row.created_at,
  }))
}

async function record(action, actor, note, details) {
  await query(
    `INSERT INTO superadmin_actions (action, actor, note, details)
     VALUES ($1,$2,$3,$4::jsonb)`,
    [action, actor, note ?? null, JSON.stringify(details ?? {})],
  )
}

function requireFuture(value, label) {
  const date = new Date(value)
  if (Number.isNaN(date.getTime()) || date.getTime() <= Date.now()) {
    throw new Error(`${label} must be a valid future date.`)
  }
  return date
}

export async function approve({ until, note, actor }) {
  await ensureSchema()
  const expiresAt = until
    ? requireFuture(until, 'The approval end date')
    : new Date(Date.now() + 30 * 86_400_000)
  const row = await one(
    `UPDATE system_access
     SET status = 'active', expires_at = $2, approved_by = $3, approved_at = now(),
         deactivated_by = NULL, deactivated_at = NULL, notes = $4, updated_at = now()
     WHERE scope = 'global'
     RETURNING *`,
    [ 'global', expiresAt.toISOString(), actor, note ?? null ],
  )
  await record('approved', actor, note, {
    expiresAt: expiresAt.toISOString(),
    grantedDays: Math.round((expiresAt.getTime() - Date.now()) / 86_400_000),
  })
  return present(row)
}

export async function deactivate({ note, actor }) {
  await ensureSchema()
  const row = await one(
    `UPDATE system_access
     SET status = 'deactivated', deactivated_by = $2, deactivated_at = now(),
         notes = $3, updated_at = now()
     WHERE scope = 'global'
     RETURNING *`,
    ['global', actor, note ?? null],
  )
  await record('deactivated', actor, note, {})
  return present(row)
}

export async function restart({ startedAt, note, actor }) {
  await ensureSchema()
  const start = startOfDay(startedAt || DEFAULT_STARTED_AT)
  const months = Number(process.env.ACCESS_MONTHS || DEFAULT_MONTHS)
  const expiresAt = addMonths(start, Number.isFinite(months) && months > 0 ? months : DEFAULT_MONTHS)
  const row = await one(
    `UPDATE system_access
     SET status = 'active', started_at = $2, expires_at = $3,
         approved_by = $4, approved_at = now(),
         deactivated_by = NULL, deactivated_at = NULL, notes = $5, updated_at = now()
     WHERE scope = 'global'
     RETURNING *`,
    ['global', start.toISOString(), expiresAt.toISOString(), actor, note ?? null],
  )
  await record('restarted', actor, note, {
    startedAt: start.toISOString(),
    expiresAt: expiresAt.toISOString(),
  })
  return present(row)
}
