export function SearchIcon() {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24">
      <circle cx="10.8" cy="10.8" r="6.6" />
      <path d="m16 16 4.3 4.3" />
    </svg>
  )
}

export function ProfileIcon() {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24">
      <circle cx="12" cy="7.5" r="3.5" />
      <path d="M4.8 20c.6-4.1 3.2-6.2 7.2-6.2s6.6 2.1 7.2 6.2" />
    </svg>
  )
}

export function CartIcon() {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24">
      <circle cx="9" cy="20" r="1.35" />
      <circle cx="18" cy="20" r="1.35" />
      <path d="M2.5 3.5h2.8l2.4 11.1a2 2 0 0 0 2 1.6h8.1a2 2 0 0 0 1.9-1.5L21.5 8H6.1" />
    </svg>
  )
}

export function HeartIcon({ filled = false }: { filled?: boolean }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" className={filled ? 'is-filled' : undefined}>
      <path
        d="M12 20.5 4.9 13.4a4.7 4.7 0 0 1 6.7-6.6L12 7.2l.4-.4a4.7 4.7 0 0 1 6.7 6.6L12 20.5Z"
        fill={filled ? 'currentColor' : 'none'}
      />
    </svg>
  )
}

export function ShareIcon() {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24">
      <circle cx="18" cy="5.5" r="2.5" />
      <circle cx="6" cy="12" r="2.5" />
      <circle cx="18" cy="18.5" r="2.5" />
      <path d="m8.2 10.7 7.6-4m-7.6 6.6 7.6 4" />
    </svg>
  )
}

export function TruckIcon() {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24">
      <path d="M2 6h12v10H2zM14 9h4l3 3.5V16h-7z" />
      <circle cx="6.5" cy="17.5" r="1.8" />
      <circle cx="17.5" cy="17.5" r="1.8" />
    </svg>
  )
}

export function ShieldIcon() {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24">
      <path d="M12 3 4.5 6v5.5c0 4.6 3.1 8.6 7.5 9.8 4.4-1.2 7.5-5.2 7.5-9.8V6L12 3Z" />
      <path d="m8.8 12.2 2.2 2.2 4.2-4.6" />
    </svg>
  )
}

export function RefreshIcon() {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24">
      <path d="M20 12a8 8 0 1 1-2.3-5.6" />
      <path d="M20 4v4.5h-4.5" />
    </svg>
  )
}

export function SunIcon() {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24">
      <circle cx="12" cy="12" r="4.2" />
      <path d="M12 2.5v2.2M12 19.3v2.2M2.5 12h2.2M19.3 12h2.2M5.3 5.3l1.6 1.6M17.1 17.1l1.6 1.6M5.3 18.7l1.6-1.6M17.1 6.9l1.6-1.6" />
    </svg>
  )
}

export function MoonIcon() {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24">
      <path d="M20 14.6A8.2 8.2 0 0 1 9.4 4a8.2 8.2 0 1 0 10.6 10.6z" />
    </svg>
  )
}
