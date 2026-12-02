// Inline SVG icons. No icon set and no emoji: each shape is drawn here and inherits the text color.

import type { ReactElement } from 'react'

export type IconName =
  | 'check'
  | 'clock'
  | 'alert'
  | 'minus'
  | 'circle'
  | 'info'
  | 'back'
  | 'download'
  | 'refresh'
  | 'shield'

const SHAPES: Record<IconName, ReactElement> = {
  check: <path d="M3.5 8.5l3 3 6-7" />,
  clock: (
    <>
      <circle cx="8" cy="8" r="6" />
      <path d="M8 4.6V8l2.4 1.5" />
    </>
  ),
  alert: (
    <>
      <path d="M8 2.2l6.2 11.1H1.8L8 2.2z" />
      <path d="M8 6.6v3" />
      <path d="M8 11.5v.1" />
    </>
  ),
  minus: (
    <>
      <circle cx="8" cy="8" r="6" />
      <path d="M5.2 8h5.6" />
    </>
  ),
  circle: <circle cx="8" cy="8" r="5.5" strokeDasharray="2 2.2" />,
  info: (
    <>
      <circle cx="8" cy="8" r="6" />
      <path d="M8 7.4V11" />
      <path d="M8 5v.1" />
    </>
  ),
  back: <path d="M13 8H3.2M7 4L3 8l4 4" />,
  download: <path d="M8 2.5v8M4.6 7.4L8 10.8l3.4-3.4M3 13.5h10" />,
  refresh: <path d="M13 8a5 5 0 1 1-1.7-3.8M13 2.6v3h-3" />,
  shield: (
    <>
      <path d="M8 1.8l5 1.8v4.2c0 3-2.2 5-5 6.4-2.8-1.4-5-3.4-5-6.4V3.6L8 1.8z" />
      <path d="M5.7 8l1.7 1.7 3-3.4" />
    </>
  ),
}

export function Icon({ name, size = 16 }: { name: IconName; size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      {SHAPES[name]}
    </svg>
  )
}
