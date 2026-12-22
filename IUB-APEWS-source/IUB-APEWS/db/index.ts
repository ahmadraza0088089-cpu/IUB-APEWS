import { getDatabase } from '@netlify/database'
import { drizzle } from 'drizzle-orm/netlify-db'
import * as schema from './schema.js'

export function academicDatabase() {
  const client = getDatabase()
  return client.driver === 'server'
    ? drizzle({ client, schema })
    : drizzle({ client, schema })
}
