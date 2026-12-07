import { describe, expect, it, vi } from 'vitest'
import { createRefreshGrace, type RefreshResult } from './refresh-grace'

const pair = (n: number): RefreshResult => ({
  ok: true,
  tokens: {
    accessToken: `access-${n}`,
    refreshToken: `refresh-${n}`,
    accessTokenExpiresIn: '15m',
    mustChangePassword: false,
  },
})

function clock(start = 1_800_000_000_000) {
  let time = start
  return { now: () => time, advance: (ms: number) => (time += ms) }
}

describe('refreshGrace', () => {
  it('hands back the same pair when an old token returns within 30 s', async () => {
    const { now, advance } = clock()
    const grace = createRefreshGrace({ now })
    const call = vi.fn(async () => pair(25))

    const first = await grace.refresh('refresh-23', call)
    advance(29_000)
    const second = await grace.refresh('refresh-23', call)

    expect(call).toHaveBeenCalledTimes(1)
    expect(second).toEqual(first)
  })

  it('asks the backend again once 30 s have passed', async () => {
    const { now, advance } = clock()
    const grace = createRefreshGrace({ now })
    const call = vi.fn(async () => pair(25))

    await grace.refresh('refresh-23', call)
    advance(30_001)
    await grace.refresh('refresh-23', call)

    expect(call).toHaveBeenCalledTimes(2)
  })

  it('shares a refresh that is still on its way to the backend', async () => {
    const grace = createRefreshGrace()
    let answer!: (result: RefreshResult) => void
    const call = vi.fn(() => new Promise<RefreshResult>((resolve) => (answer = resolve)))

    const first = grace.refresh('refresh-23', call)
    const second = grace.refresh('refresh-23', call)
    answer(pair(25))

    expect(await second).toEqual(await first)
    expect(call).toHaveBeenCalledTimes(1)
  })

  it('remembers nothing when the backend refused or failed', async () => {
    const grace = createRefreshGrace()
    const refused: RefreshResult = { ok: false, status: 401, error: {}, statusText: 'Unauthorized' }
    const call = vi.fn(async () => refused)

    await grace.refresh('refresh-23', call)
    await grace.refresh('refresh-23', call)
    expect(call).toHaveBeenCalledTimes(2)

    const unreachable = vi.fn(async (): Promise<RefreshResult> => {
      throw new Error('down')
    })
    await expect(grace.refresh('refresh-24', unreachable)).rejects.toThrow('down')
    await expect(grace.refresh('refresh-24', unreachable)).rejects.toThrow('down')
    expect(unreachable).toHaveBeenCalledTimes(2)
  })

  it('keeps different tokens apart', async () => {
    const grace = createRefreshGrace()
    expect(await grace.refresh('refresh-a', async () => pair(1))).toEqual(pair(1))
    expect(await grace.refresh('refresh-b', async () => pair(2))).toEqual(pair(2))
  })

  it('caps its size, dropping the oldest', async () => {
    const grace = createRefreshGrace({ maxEntries: 3 })
    for (const n of [1, 2, 3, 4]) await grace.refresh(`refresh-${n}`, async () => pair(n + 10))
    expect(grace.size).toBe(3)

    const call = vi.fn(async () => pair(99))
    await grace.refresh('refresh-1', call)
    expect(call).toHaveBeenCalledTimes(1)
  })

  it('expires entries rather than keeping them', async () => {
    const { now, advance } = clock()
    const grace = createRefreshGrace({ now })
    await grace.refresh('refresh-1', async () => pair(2))
    expect(grace.size).toBe(1)
    advance(30_001)
    expect(grace.size).toBe(0)
  })

  it('forgets a pair once its new refresh token is logged out', async () => {
    const grace = createRefreshGrace()
    await grace.refresh('refresh-23', async () => pair(25))
    grace.forget('refresh-25')

    const call = vi.fn(async () => pair(26))
    await grace.refresh('refresh-23', call)
    expect(call).toHaveBeenCalledTimes(1)
  })
})
