import { useState } from 'react'
import { LockKeyhole, Phone, RefreshCw, ShieldAlert } from 'lucide-react'

const formatDate = (value) => {
  if (!value) return '—'
  return new Date(value).toLocaleString('en-GB', {
    timeZone: 'Africa/Harare',
    day: '2-digit',
    month: 'long',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
}

export default function LockScreen({ access, onCheck }) {
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState(null)
  const contacts = access?.contacts?.length
    ? access.contacts
    : ['+263788031274', '+263715484082']
  const text = access?.message || `Please contact the superadmin for approval. Call ${contacts.join(' or ')}.`

  async function check() {
    setBusy(true)
    setMessage(null)
    try {
      await onCheck?.()
    } catch {
      setMessage('Could not check right now. Try again shortly.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <main className="grid min-h-screen place-items-center bg-ink-950 px-4 py-10">
      <div className="w-full max-w-lg">
        <div className="mb-6 flex flex-col items-center text-center">
          <img src="/logo2.jpg" alt="Devolve" className="h-16 w-16 rounded-xl object-cover ring-2 ring-white/15" />
          <p className="mt-4 text-lg font-bold tracking-wide text-white uppercase">Devolve ERP</p>
          <p className="text-sm text-ink-400">Truck &amp; Trailer Spares</p>
        </div>

        <section className="rounded-2xl border border-white/10 bg-ink-900 p-7 text-center shadow-2xl">
          <span className="mx-auto grid size-14 place-items-center rounded-full bg-brand-600/15 text-brand-400">
            <LockKeyhole size={27} />
          </span>
          <p className="mt-5 text-xs font-semibold tracking-widest text-brand-400 uppercase">
            System locked
          </p>
          <h1 className="mt-2 text-xl font-semibold text-white">Approval required</h1>
          <p className="mt-3 text-sm leading-relaxed text-ink-300">{text}</p>

          <div className="mt-6 space-y-2">
            {contacts.map((number) => (
              <a
                key={number}
                href={`tel:${number}`}
                className="flex items-center justify-center gap-2 rounded-lg border border-white/10 bg-white/5 px-4 py-3 text-sm font-semibold text-white transition-colors hover:border-brand-500 hover:bg-white/10"
              >
                <Phone size={16} className="text-brand-400" /> {number}
              </a>
            ))}
          </div>

          {access?.reason === 'expired' && (
            <p className="mt-5 flex items-center justify-center gap-2 text-xs text-ink-400">
              <ShieldAlert size={14} /> Access expired on {formatDate(access.expiresAt)}.
            </p>
          )}
          {access?.reason === 'deactivated' && (
            <p className="mt-5 flex items-center justify-center gap-2 text-xs text-ink-400">
              <ShieldAlert size={14} /> The superadmin deactivated this system.
            </p>
          )}

          <button
            type="button"
            onClick={check}
            disabled={busy}
            className="mt-6 flex h-10 w-full items-center justify-center gap-2 rounded-lg bg-brand-600 px-4 text-sm font-semibold text-white transition-colors hover:bg-brand-700 disabled:opacity-60"
          >
            <RefreshCw size={15} className={busy ? 'animate-spin' : ''} />
            {busy ? 'Checking...' : 'I have been approved — check again'}
          </button>
          {message && <p className="mt-3 text-xs text-brand-300">{message}</p>}
        </section>

        <p className="mt-5 text-center text-xs text-ink-500">
          Do not share your login details. Contact the superadmin to restore access.
        </p>
      </div>
    </main>
  )
}
