// Type stand-ins for the parts of the host SDK this page uses, so `npm run typecheck` works without
// the host installed. The host ships the real types (kirocrew-app-sdk.d.ts in the kirocrew package);
// these are a strict subset of them, and nothing here is bundled.

declare module '@kirocrew/app-sdk' {
  export interface AppApi {
    get<T = unknown>(path: string, init?: RequestInit): Promise<T>
    post<T = unknown>(path: string, body?: unknown, init?: RequestInit): Promise<T>
  }
  /** HTTP failures from AppApi; `body` is the response text. */
  export interface AppApiError extends Error {
    readonly status: number
    readonly body: string
  }
  export function useAppApi(): AppApi
  export function useTheme(): { mode: 'dark' | 'light'; accent: string; colorTheme: string }
  export function useAppInfo(): { name: string; version: string; active?: boolean }
  export function useNotify(): (message: string, opts?: { type?: 'info' | 'success' | 'error' }) => void
}

declare module '@kirocrew/app-sdk/ui' {
  import type { ReactElement, ReactNode } from 'react'
  export function PageHeader(props: { title: string; subtitle?: string }): ReactElement
  export function Card(props: { children?: ReactNode }): ReactElement
  export function CardTitle(props: { children?: ReactNode }): ReactElement
}
