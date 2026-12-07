import { readdirSync } from 'node:fs'
import { join, relative } from 'node:path'
import { fileURLToPath } from 'node:url'
import { NextRequest } from 'next/server'
import { describe, expect, it, vi } from 'vitest'

// Every mutating handler under /api must refuse a cross-origin request before
// it does anything (server/csrf.ts). This finds the route files on disk, so a
// new route that skips apiHandler fails here instead of shipping.

const API_DIR = fileURLToPath(new URL('.', import.meta.url))
const MUTATING = ['POST', 'PUT', 'PATCH', 'DELETE'] as const

const routeFiles = readdirSync(API_DIR, { recursive: true, encoding: 'utf8' })
  .filter((file) => /(^|[\\/])route\.ts$/.test(file))
  .map((file) => join(API_DIR, file))

type Handler = (request: NextRequest, context: unknown) => Promise<Response>

describe('the Origin check', () => {
  it('finds the route files', () => {
    expect(routeFiles.length).toBeGreaterThan(5)
  })

  it.each(routeFiles.map((file) => [relative(API_DIR, file), file]))(
    '%s refuses every cross-origin mutation without calling the backend',
    async (_name, file) => {
      const fetch = vi.spyOn(globalThis, 'fetch')
      const route = (await import(file)) as Partial<Record<string, Handler>>
      for (const method of MUTATING) {
        const handler = route[method]
        if (!handler) continue
        const request = new NextRequest('http://localhost:3001/api/x', {
          method,
          headers: {
            host: 'localhost:3001',
            origin: 'https://evil.example',
            'content-type': 'application/json',
          },
          body: '{}',
        })
        const res = await handler(request, { params: Promise.resolve({ path: ['cms', 'users'] }) })
        expect(res.status, `${method} ${_name}`).toBe(403)
      }
      expect(fetch).not.toHaveBeenCalled()
      fetch.mockRestore()
    },
  )
})
