import type { NextConfig } from 'next'

const nextConfig: NextConfig = {
  // The dev server refuses its dev-only endpoints to any host but localhost,
  // and the page then never hydrates. 127.0.0.1 is the second host used to
  // hold a second session while testing (cookies are per host). Dev only.
  allowedDevOrigins: ['127.0.0.1'],
  // An invite or reset link's token is a key to the account
  // (cms-access-and-workflow.md §3 D). Keep it out of the dev server's request
  // log, and out of the Referer of anything the page loads before it removes
  // the token from the address bar.
  logging: {
    incomingRequests: { ignore: [/^\/set-password/] },
  },
  async headers() {
    return [
      {
        source: '/set-password',
        headers: [{ key: 'Referrer-Policy', value: 'no-referrer' }],
      },
    ]
  },
}

export default nextConfig
