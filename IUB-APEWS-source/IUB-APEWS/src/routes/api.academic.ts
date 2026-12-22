import { createFileRoute } from '@tanstack/react-router'
import { verifyRequestOrigin } from '@netlify/identity'
import {
  applyCommand,
  errorResponse,
  identityDirectory,
  workspace,
} from '../server/workspace'

const json = (payload: unknown, status = 200) =>
  Response.json(payload, {
    status,
    headers: {
      'Cache-Control': 'private, no-store',
      'X-Content-Type-Options': 'nosniff',
    },
  })

export const Route = createFileRoute('/api/academic')({
  server: {
    handlers: {
      GET: async ({ request }) => {
        try {
          const directory =
            new URL(request.url).searchParams.get('directory') === 'identity'
          return json(directory ? await identityDirectory() : await workspace())
        } catch (error) {
          const { status, message } = errorResponse(error)
          return json({ error: message }, status)
        }
      },
      POST: async ({ request }) => {
        try {
          verifyRequestOrigin(request)
        } catch {
          return json(
            { error: 'This action requires a same-origin request.' },
            403,
          )
        }
        const body = await request.text()
        if (body.length > 65_536)
          return json({ error: 'Request is too large.' }, 413)
        let action: unknown
        try {
          action = JSON.parse(body)
        } catch {
          return json({ error: 'Send valid JSON.' }, 400)
        }
        try {
          return json({ message: await applyCommand(action) })
        } catch (error) {
          const { status, message } = errorResponse(error)
          return json({ error: message }, status)
        }
      },
    },
  },
})
