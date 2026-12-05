import 'server-only'

import { NextResponse, type NextRequest } from 'next/server'
import { BackendUnreachableError } from './backend'
import { rejectCrossOrigin } from './csrf'

/**
 * Passes a backend refusal to the browser with its status and body, so screens
 * can show the backend's own message instead of guessing why (CLAUDE.md).
 */
export function relayError(response: Response, error: unknown): NextResponse {
  const body =
    error && typeof error === 'object'
      ? error
      : { message: typeof error === 'string' && error ? error : response.statusText }
  return NextResponse.json(body, { status: response.status })
}

/** Reads a JSON object body; null if the body isn't one. */
export async function readJsonObject(request: Request): Promise<Record<string, unknown> | null> {
  try {
    const body: unknown = await request.json()
    return body && typeof body === 'object' && !Array.isArray(body)
      ? (body as Record<string, unknown>)
      : null
  } catch {
    return null
  }
}

export function badRequest(message = 'Expected a JSON object.') {
  return NextResponse.json({ message }, { status: 400 })
}

type Handler<C> = (request: NextRequest, context: C) => Promise<Response>

/**
 * Wraps every /api handler: refuses cross-origin mutations first, and answers
 * 502 when the backend can't be reached, so the browser can tell "the server
 * is down" from "you're logged out".
 */
export function apiHandler<C = unknown>(handler: Handler<C>): Handler<C> {
  return async (request, context) => {
    const refused = rejectCrossOrigin(request)
    if (refused) return refused
    try {
      return await handler(request, context)
    } catch (error) {
      if (error instanceof BackendUnreachableError) {
        return NextResponse.json({ message: error.message }, { status: 502 })
      }
      throw error
    }
  }
}
