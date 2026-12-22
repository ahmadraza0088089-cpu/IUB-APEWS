import { admin, getUser } from '@netlify/identity'
import { desc, eq, sql } from 'drizzle-orm'
import type { NodePgDatabase } from 'drizzle-orm/node-postgres'
import type { PgColumn, PgTable } from 'drizzle-orm/pg-core'
import { z } from 'zod'
import { academicDatabase } from '../../db/index'
import * as schema from '../../db/schema'
import { performance, scoreRisk, trainModel } from '../academic/analytics'
import {
  catalog,
  emptyDataset,
  keys,
  lookup,
  number,
  type Actor,
  type Cell,
  type Collection,
  type Dataset,
  type Row,
  value,
} from '../academic/catalog'
import { demoData } from '../academic/demo'
import { scopeDataset } from '../academic/scope'

type Database = NodePgDatabase<typeof schema>
type Connection = Pick<
  Database,
  'select' | 'insert' | 'update' | 'delete' | 'execute'
>
const getDatabase = () => academicDatabase() as Database
const tables: Record<Collection, PgTable & { id: PgColumn }> = schema
const projectOwnerId = '6a8774bcc5efe0ea246099aa'
const teacherWrites = new Set<Collection>([
  'sessions',
  'attendance',
  'assessments',
  'marks',
  'courseResults',
])
const systemCollections = new Set<Collection>(['audit', 'risks', 'warnings'])
const isoDate = z.iso.date()
const idInput = z
  .string()
  .min(1)
  .max(128)
  .regex(/^[a-zA-Z0-9_-]+$/)
const cells = z.record(
  z.string().max(60),
  z.union([z.string().max(2000), z.number(), z.boolean(), z.null()]),
)
const collectionInput = z.enum(keys)
const commandInput = z.discriminatedUnion('operation', [
  z.object({
    operation: z.literal('save'),
    collection: collectionInput,
    id: idInput.optional(),
    fields: cells,
  }),
  z.object({
    operation: z.literal('delete'),
    collection: collectionInput,
    id: idInput,
  }),
  z.object({
    operation: z.literal('review'),
    warningId: idInput,
    status: z.enum(['Open', 'In review', 'Resolved']),
  }),
  z.object({ operation: z.literal('generate'), semesterId: idInput }),
  z.object({
    operation: z.literal('bulk'),
    collection: z.enum(['attendance', 'marks']),
    parentId: idInput,
    entries: z
      .array(
        z.object({
          enrollmentId: idInput,
          entry: z.union([z.string().max(30), z.number()]),
        }),
      )
      .min(1)
      .max(150),
  }),
  z.object({ operation: z.literal('seed') }),
])

export class WorkspaceError extends Error {
  constructor(
    message: string,
    readonly status = 400,
  ) {
    super(message)
  }
}
const forbidden = () =>
  new WorkspaceError('Your role does not allow this action.', 403)

async function getActor(connection: Connection): Promise<Actor> {
  const user = await getUser()
  if (!user) {
    const runtime = globalThis as typeof globalThis & {
      Netlify?: { context?: { user?: { id?: string } } }
    }
    if (runtime.Netlify?.context?.user?.id === projectOwnerId) {
      return {
        id: `team-${projectOwnerId}`,
        role: 'admin',
        name: 'Project administrator',
        via: 'team',
      }
    }
    throw new WorkspaceError('Sign in to open the academic workspace.', 401)
  }
  const [account] = await connection
    .select()
    .from(schema.accounts)
    .where(eq(schema.accounts.identityId, user.id))
    .limit(1)
  if (account?.active) {
    return {
      id: user.id,
      name: account.name,
      role: account.role,
      teacherId: account.teacherId ?? undefined,
      studentId: account.studentId ?? undefined,
      via: 'identity',
    }
  }
  if (!account && user.roles?.includes('academic-admin')) {
    return {
      id: user.id,
      name: user.name ?? 'Administrator',
      role: 'admin',
      via: 'identity',
    }
  }
  throw new WorkspaceError(
    'This account is awaiting academic workspace access. Ask an administrator to link your account.',
    403,
  )
}

async function readDataset(
  connection: Connection,
  includeAdmin: boolean,
): Promise<Dataset> {
  const data = emptyDataset()
  await Promise.all(
    keys
      .filter((key) => !['audit', 'accounts'].includes(key) || includeAdmin)
      .map(async (key) => {
        if (key === 'audit') {
          data.audit = await connection
            .select()
            .from(schema.audit)
            .orderBy(desc(schema.audit.timestamp), desc(schema.audit.id))
            .limit(150)
        } else {
          data[key] = (await connection
            .select()
            .from(tables[key])
            .orderBy(tables[key].id)) as unknown as Row[]
        }
      }),
  )
  return data
}
export async function workspace() {
  const database = getDatabase()
  const actor = await getActor(database)
  const data = await readDataset(database, actor.role === 'admin')
  return { actor, data: scopeDataset(data, actor) }
}
export async function identityDirectory() {
  if ((await getActor(getDatabase())).role !== 'admin') throw forbidden()
  const users = await admin.listUsers({ page: 1, perPage: 1000 }).catch(() => {
    throw new WorkspaceError(
      'The Identity account directory is temporarily unavailable.',
      503,
    )
  })
  return {
    users: users.map((user) => ({
      id: user.id,
      email: user.email,
      name: user.name,
    })),
  }
}

function canWrite(actor: Actor, collection: Collection) {
  if (systemCollections.has(collection)) return false
  if (actor.role === 'admin') return true
  if (actor.role === 'teacher') return teacherWrites.has(collection)
  return actor.role === 'advisor' && collection === 'interventions'
}

function validateFields(
  collection: Collection,
  supplied: Record<string, Cell>,
  data: Dataset,
  actor: Actor,
  existing?: Row,
) {
  const fields: Record<string, Cell> = {}
  for (const field of catalog[collection].fields) {
    let input =
      supplied[field.key] ??
      (field.optional && field.key in supplied
        ? null
        : (existing?.[field.key] ?? field.default))
    if (field.fixed && existing) input = existing[field.key]
    if (field.key === 'advisorId' && actor.role === 'advisor')
      input = actor.teacherId
    if (
      collection === 'accounts' &&
      ((field.key === 'teacherId' &&
        !['teacher', 'advisor'].includes(String(supplied.role))) ||
        (field.key === 'studentId' && supplied.role !== 'student'))
    )
      input = null
    if (typeof input === 'string') input = input.trim()
    if (input === undefined || input === null || input === '') {
      if (!field.optional)
        throw new WorkspaceError(`Enter ${field.label.toLowerCase()}.`)
      fields[field.key] = null
      continue
    }
    const valid =
      field.type === 'number'
        ? typeof input === 'number' &&
          Number.isFinite(input) &&
          input >= (field.min ?? -Infinity) &&
          input <= (field.max ?? Infinity) &&
          (!field.integer || Number.isInteger(input))
        : field.type === 'boolean'
          ? typeof input === 'boolean'
          : typeof input === 'string' &&
            (field.type === 'date'
              ? isoDate.safeParse(input).success
              : field.type === 'email'
                ? z.email().safeParse(input).success && input.length <= 254
                : field.type === 'select'
                  ? !!field.options?.includes(input)
                  : field.type === 'reference'
                    ? !!field.relation && !!lookup(data[field.relation], input)
                    : field.type === 'identity'
                      ? idInput.safeParse(input).success
                      : input.length <= (field.type === 'long' ? 2000 : 160))
    if (!valid)
      throw new WorkspaceError(
        `Enter a valid value for ${field.label.toLowerCase()}.`,
      )
    if (
      ['email', 'rollNo', 'code'].includes(field.key) &&
      typeof input === 'string'
    ) {
      input = field.key === 'email' ? input.toLowerCase() : input.toUpperCase()
    }
    fields[field.key] = input
  }
  return fields
}

function validateRelationships(
  collection: Collection,
  fields: Record<string, Cell>,
  data: Dataset,
  existing?: Row,
) {
  if (
    collection === 'accounts' &&
    ((fields.role === 'student' && !fields.studentId) ||
      (['teacher', 'advisor'].includes(String(fields.role)) &&
        !fields.teacherId))
  ) {
    throw new WorkspaceError(
      'Link a matching student or staff record for this role.',
    )
  }
  if (
    collection === 'semesters' &&
    String(fields.startDate) >= String(fields.endDate)
  )
    throw new WorkspaceError(
      'The semester end date must follow its start date.',
    )
  if (collection === 'rules') {
    if (
      fields.effectiveTo &&
      String(fields.effectiveTo) < String(fields.effectiveFrom)
    )
      throw new WorkspaceError(
        'The effective end date must follow the start date.',
      )
    if (fields.name === 'CGPA threshold' && Number(fields.threshold) > 4)
      throw new WorkspaceError('A CGPA threshold must be within 0–4.')
    if (
      data.rules.some(
        (row) =>
          row.id !== existing?.id &&
          row.name === fields.name &&
          (row.programId ?? null) === fields.programId &&
          row.effectiveFrom === fields.effectiveFrom &&
          row.active &&
          fields.active,
      )
    )
      throw new WorkspaceError(
        'An active rule already starts on this date for this program.',
        409,
      )
  }
  if (collection === 'sessions' || collection === 'assessments') {
    const term = lookup(
      data.semesters,
      lookup(data.offerings, fields.offeringId)?.semesterId,
    )
    const day = String(fields.sessionDate ?? fields.assessmentDate)
    if (!term || day < value(term, 'startDate') || day > value(term, 'endDate'))
      throw new WorkspaceError('Choose a date within the offering’s semester.')
  }
  if (collection === 'assessments') {
    const otherWeight = data.assessments
      .filter(
        (row) =>
          row.id !== existing?.id && row.offeringId === fields.offeringId,
      )
      .reduce((sum, row) => sum + (number(row, 'weightage') ?? 0), 0)
    if (otherWeight + Number(fields.weightage) > 100.00001)
      throw new WorkspaceError(
        'The weights for this offering would exceed 100%.',
      )
    if (
      existing &&
      data.marks.some(
        (row) =>
          row.assessmentId === existing.id &&
          Number(row.obtainedMarks) > Number(fields.totalMarks),
      )
    ) {
      throw new WorkspaceError('Existing marks exceed this assessment total.')
    }
  }
  if (collection === 'attendance' || collection === 'marks') {
    const parent =
      collection === 'attendance'
        ? lookup(data.sessions, fields.sessionId)
        : lookup(data.assessments, fields.assessmentId)
    const enrollment = lookup(data.enrollments, fields.enrollmentId)
    if (!parent || !enrollment || parent.offeringId !== enrollment.offeringId)
      throw new WorkspaceError(
        'Select a student enrolled in the same course offering.',
      )
    if (!existing && enrollment.status === 'Withdrawn')
      throw new WorkspaceError('This enrollment has been withdrawn.')
    if (
      collection === 'marks' &&
      Number(fields.obtainedMarks) > Number(parent.totalMarks)
    ) {
      throw new WorkspaceError(
        `Obtained marks cannot exceed ${parent.totalMarks}.`,
      )
    }
  }
  if (
    collection === 'interventions' &&
    fields.status === 'Completed' &&
    !fields.outcome
  )
    throw new WorkspaceError(
      'Record an outcome before marking this follow-up completed.',
    )
}
async function saveRow(
  connection: Connection,
  collection: Collection,
  fields: Record<string, Cell>,
  data: Dataset,
  actor: Actor,
  id?: string,
) {
  const existing = id ? lookup(data[collection], id) : undefined
  if (id && !existing) throw new WorkspaceError('Record not found.', 404)
  if (
    collection === 'interventions' &&
    actor.role === 'advisor' &&
    existing &&
    existing.advisorId !== actor.teacherId
  )
    throw forbidden()
  if (!canWrite(actor, collection)) throw forbidden()
  const values = validateFields(collection, fields, data, actor, existing)
  validateRelationships(collection, values, data, existing)
  if (collection === 'accounts' && !existing) {
    await admin.getUser(String(values.identityId)).catch(() => {
      throw new WorkspaceError('Choose an existing Identity account.')
    })
  }
  const table = tables[collection]
  if (existing) {
    await connection.update(table).set(values).where(eq(table.id, existing.id))
  } else {
    await connection.insert(table).values(values)
  }
}

async function seed(connection: Connection, data: Dataset) {
  if (
    keys.some((key) => !['audit', 'accounts'].includes(key) && data[key].length)
  ) {
    throw new WorkspaceError(
      'Sample records can only be loaded into an empty academic workspace.',
      409,
    )
  }
  const seedOrder = keys.filter((key) => !['audit', 'accounts'].includes(key))
  for (const key of seedOrder) {
    const rows = demoData[key]
    for (let i = 0; i < rows.length; i += 500)
      await connection.insert(tables[key]).values(rows.slice(i, i + 500))
  }
}

async function generate(
  connection: Connection,
  data: Dataset,
  semesterId: string,
) {
  const term = lookup(data.semesters, semesterId)
  if (!term) throw new WorkspaceError('Choose an existing semester.')
  if (term.status === 'Planned')
    throw new WorkspaceError(
      'Risk scoring is available after the semester starts.',
    )
  const today = new Date().toISOString().slice(0, 10)
  const asOf = term.status === 'Closed' ? value(term, 'endDate') : today
  const early = performance(data, true, asOf)
  const earlyRows = new Map(early.map((row) => [row.enrollment.id, row]))
  const model = trainModel(early, value(term, 'startDate'))
  let scored = 0
  let opened = 0
  for (const row of performance(data, false, asOf)) {
    if (row.term.id !== semesterId) continue
    const risk = scoreRisk(row, data, asOf)
    if (!risk) continue
    const earlyRow = earlyRows.get(row.enrollment.id)
    const values = {
      ...risk,
      enrollmentId: row.enrollment.id,
      probability: model && earlyRow ? model.predict(earlyRow) : null,
      createdAt: new Date().toISOString(),
    }
    const [saved] = await connection
      .insert(schema.risks)
      .values(values)
      .onConflictDoUpdate({
        target: schema.risks.enrollmentId,
        set: values,
      })
      .returning({ id: schema.risks.id })
    scored++
    if (risk.level === 'Low' || term.status === 'Closed') continue
    const warning = data.warnings.find((item) => item.riskId === saved.id)
    if (!warning) {
      await connection
        .insert(schema.warnings)
        .values({
          riskId: saved.id,
          type: 'Academic risk',
          severity: risk.level,
          message: risk.factors,
          date: today,
        })
      opened++
    } else if (
      warning.status !== 'Resolved' ||
      (warning.severity === 'Medium' && risk.level === 'High')
    ) {
      const escalated = warning.severity === 'Medium' && risk.level === 'High'
      await connection
        .update(schema.warnings)
        .set({
          severity: risk.level,
          message: risk.factors,
          ...(escalated ? { status: 'Open', date: today } : {}),
        })
        .where(eq(schema.warnings.id, warning.id))
      opened += Number(escalated)
    }
  }
  return `${scored} enrollment${scored === 1 ? '' : 's'} scored · ${opened} warning${opened === 1 ? '' : 's'} opened or escalated.`
}

export async function applyCommand(input: unknown) {
  const parsed = commandInput.safeParse(input)
  if (!parsed.success)
    throw new WorkspaceError('The request contains invalid fields.')
  const action = parsed.data
  const database = getDatabase()
  const actor = await getActor(database)
  return database.transaction(async (connection) => {
    await connection.execute(sql`SET LOCAL lock_timeout = '8s'`)
    await connection.execute(sql`SELECT pg_advisory_xact_lock(45186882)`)
    // Recheck permissions after acquiring the write lock so account revocations take effect first.
    const current = await getActor(connection)
    if (current.id !== actor.id) throw forbidden()
    await connection.execute(
      sql`SELECT set_config('apews.actor', ${current.id}, true)`,
    )
    const everything = await readDataset(connection, current.role === 'admin')
    const data = scopeDataset(everything, current)
    switch (action.operation) {
      case 'seed':
        if (current.role !== 'admin') throw forbidden()
        await seed(connection, everything)
        return 'Synthetic academic records loaded into the workspace.'
      case 'generate':
        if (current.role !== 'admin' && current.role !== 'teacher')
          throw forbidden()
        return generate(connection, data, action.semesterId)
      case 'review':
        if (!['admin', 'advisor', 'teacher'].includes(current.role))
          throw forbidden()
        if (current.role === 'teacher' && action.status !== 'In review')
          throw forbidden()
        const warning = lookup(data.warnings, action.warningId)
        if (!warning) throw new WorkspaceError('Warning not found.', 404)
        if (current.role === 'teacher' && warning.status === 'Resolved')
          throw forbidden()
        await connection
          .update(schema.warnings)
          .set({ status: action.status })
          .where(eq(schema.warnings.id, action.warningId))
        return 'Warning status updated.'
      case 'save':
        await saveRow(
          connection,
          action.collection,
          action.fields,
          data,
          current,
          action.id,
        )
        return 'Record saved.'
      case 'delete': {
        if (
          !canWrite(current, action.collection) ||
          action.collection === 'accounts'
        )
          throw forbidden()
        const existing = lookup(data[action.collection], action.id)
        if (!existing) throw new WorkspaceError('Record not found.', 404)
        if (
          action.collection === 'interventions' &&
          current.role === 'advisor' &&
          existing.advisorId !== current.teacherId
        )
          throw forbidden()
        const table = tables[action.collection]
        await connection.delete(table).where(eq(table.id, existing.id))
        return 'Record deleted.'
      }
      case 'bulk': {
        if (!canWrite(current, action.collection)) throw forbidden()
        const parentField =
          action.collection === 'attendance' ? 'sessionId' : 'assessmentId'
        const resultField =
          action.collection === 'attendance' ? 'status' : 'obtainedMarks'
        if (
          new Set(action.entries.map((entry) => entry.enrollmentId)).size !==
          action.entries.length
        )
          throw new WorkspaceError('Duplicate roster entries.')
        for (const entry of action.entries) {
          const existing = data[action.collection].find(
            (row) =>
              row[parentField] === action.parentId &&
              row.enrollmentId === entry.enrollmentId,
          )
          await saveRow(
            connection,
            action.collection,
            {
              [parentField]: action.parentId,
              [resultField]: entry.entry,
              enrollmentId: entry.enrollmentId,
            },
            data,
            current,
            existing?.id,
          )
        }
        return `${action.entries.length} roster records saved.`
      }
    }
  })
}

export function errorResponse(error: unknown) {
  if (error instanceof WorkspaceError)
    return { status: error.status, message: error.message }
  const info = error as { code?: string; cause?: { code?: string } } | null
  const code = info?.cause?.code ?? info?.code
  if (code === '55P03')
    return {
      status: 409,
      message: 'Another academic update is in progress. Try again shortly.',
    }
  if (code === '23505')
    return {
      status: 409,
      message: 'A record with these details already exists.',
    }
  if (code === '23503')
    return {
      status: 409,
      message:
        'This record is referenced by other records and cannot be deleted.',
    }
  if (code === '23514')
    return {
      status: 400,
      message: 'These values do not meet the academic record constraints.',
    }
  return {
    status: 503,
    message:
      'The academic workspace is temporarily unavailable. Try again shortly.',
  }
}
