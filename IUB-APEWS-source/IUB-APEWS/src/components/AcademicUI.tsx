import { useEffect, useId, useRef, type ReactNode } from 'react'
import { ArrowRight, Inbox, X } from 'lucide-react'
import { type Cell } from '../academic/catalog'

export function Avatar({ name, size = '' }: { name: string; size?: string }) {
  const short = name
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((word) => word[0])
    .join('')
    .toUpperCase()
  const hue =
    [...name].reduce((sum, character) => sum + character.charCodeAt(0), 0) % 5
  return (
    <span className={`avatar avatar-${hue} ${size}`} aria-hidden="true">
      {short || 'IU'}
    </span>
  )
}

export function Pill({ value, suffix = '' }: { value: Cell; suffix?: string }) {
  if (value == null || value === '') return <span className="subtle">—</span>
  const label =
    typeof value === 'boolean' ? (value ? 'Active' : 'Inactive') : String(value)
  const tone = ['High', 'Fail', 'Absent', 'Withdrawn'].includes(label)
    ? 'red'
    : ['Medium', 'Late', 'In review', 'In progress', 'On leave'].includes(label)
      ? 'amber'
      : [
            'Low',
            'Pass',
            'Present',
            'Completed',
            'Active',
            'Resolved',
            'Enrolled',
          ].includes(label)
        ? 'green'
        : ['Open', 'Planned'].includes(label)
          ? 'blue'
          : 'neutral'
  return (
    <span className={`pill pill-${tone}`}>
      <i />
      {label}
      {suffix}
    </span>
  )
}

export function Empty({
  title = 'No records found',
  text,
  action,
}: {
  title?: string
  text?: string
  action?: ReactNode
}) {
  return (
    <div className="empty-state">
      <span>
        <Inbox size={23} />
      </span>
      <strong>{title}</strong>
      {text && <p>{text}</p>}
      {action}
    </div>
  )
}

export function Dialog({
  title,
  subtitle,
  onClose,
  children,
}: {
  title: string
  subtitle?: string
  onClose: () => void
  children: ReactNode
}) {
  const ref = useRef<HTMLDialogElement>(null)
  const heading = useId()
  const description = useId()
  useEffect(() => {
    const element = ref.current
    element?.showModal()
    return () => {
      if (element?.open) element.close()
    }
  }, [])
  return (
    <dialog
      className="dialog"
      ref={ref}
      aria-labelledby={heading}
      aria-describedby={subtitle ? description : undefined}
      onCancel={(event) => {
        event.preventDefault()
        onClose()
      }}
      onClick={(event) => {
        if (event.target === ref.current) onClose()
      }}
    >
      <div className="dialog-inner">
        <div className="dialog-header">
          <div>
            <h2 id={heading}>{title}</h2>
            {subtitle && <p id={description}>{subtitle}</p>}
          </div>
          <button
            className="icon-button"
            aria-label="Close dialog"
            onClick={onClose}
          >
            <X size={19} />
          </button>
        </div>
        {children}
      </div>
    </dialog>
  )
}

export function TextButton({
  children,
  onClick,
}: {
  children: ReactNode
  onClick: () => void
}) {
  return (
    <button className="text-button" onClick={onClick}>
      {children}
      <ArrowRight size={15} />
    </button>
  )
}

export function formatDate(input: Cell) {
  if (!input) return '—'
  const date = new Date(String(input))
  return Number.isNaN(date.valueOf())
    ? String(input)
    : new Intl.DateTimeFormat('en-GB', {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
        timeZone: 'UTC',
      }).format(date)
}

export function downloadCsv(name: string, headers: string[], rows: Cell[][]) {
  const encode = (entry: Cell) => {
    const raw = entry == null ? '' : String(entry)
    const escaped =
      typeof entry === 'string' && /^[\s\uFEFF]*[=+\-@\t\r\n]/.test(raw)
        ? `'${raw}`
        : raw
    return `"${escaped.replaceAll('"', '""')}"`
  }
  const blob = new Blob(
    [
      '\uFEFF',
      [headers, ...rows].map((row) => row.map(encode).join(',')).join('\r\n'),
    ],
    { type: 'text/csv;charset=utf-8' },
  )
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = `${name}.csv`
  anchor.click()
  window.setTimeout(() => URL.revokeObjectURL(url), 1000)
}
