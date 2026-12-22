import { useEffect, useState, type FormEvent } from 'react'
import {
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  Download,
  ListChecks,
  PencilLine,
  Plus,
  Search,
  Trash2,
} from 'lucide-react'
import {
  mean,
  percent,
  statistic,
  type Performance,
} from '../academic/analytics'
import {
  catalog,
  lookup,
  number,
  rowLabel,
  value,
  type Actor,
  type Cell,
  type Collection,
  type Dataset,
  type Field,
  type Row,
} from '../academic/catalog'
import {
  Avatar,
  Dialog,
  downloadCsv,
  Empty,
  formatDate,
  Pill,
} from './AcademicUI'
import type { Page } from './AcademicOverview'

type Save = (command: Record<string, unknown>) => Promise<void>
type IdentityOption = { id: string; email?: string; name?: string }
const size = 12
const tabsFor: Partial<Record<Page, Collection[]>> = {
  students: ['students', 'enrollments'],
  courses: ['courses', 'offerings'],
  attendance: ['sessions', 'attendance'],
  assessments: ['assessments', 'marks'],
  results: ['semesterResults', 'courseResults'],
  interventions: ['interventions'],
  administration: [
    'faculties',
    'departments',
    'programs',
    'teachers',
    'semesters',
    'rules',
    'advisorLinks',
    'accounts',
  ],
  audit: ['audit'],
}
const pageTitles: Partial<Record<Page, [string, string]>> = {
  students: [
    'Students',
    'Student profiles, program details, and course enrollments.',
  ],
  courses: ['Courses', 'Course catalog and semester teaching assignments.'],
  attendance: [
    'Attendance',
    'Track class participation from individual lecture records.',
  ],
  assessments: [
    'Assessments',
    'Manage coursework, examinations, and student marks.',
  ],
  results: ['Results', 'Review published semester and course outcomes.'],
  interventions: [
    'Interventions',
    'Record academic support, follow-up dates, and outcomes.',
  ],
  administration: [
    'Administration',
    'Manage academic structure, advising assignments, rules, and access.',
  ],
  audit: ['Audit log', 'Review recent changes to academic records and access.'],
}
const teacherWrite = [
  'sessions',
  'attendance',
  'assessments',
  'marks',
  'courseResults',
]

function owningOffering(data: Dataset, collection: Collection, row: Row): Cell {
  switch (collection) {
    case 'offerings':
      return row.id
    case 'enrollments':
    case 'sessions':
    case 'assessments':
      return row.offeringId
    case 'attendance':
    case 'marks':
    case 'courseResults':
      return lookup(data.enrollments, row.enrollmentId)?.offeringId
    case 'interventions':
      return lookup(
        data.enrollments,
        lookup(data.risks, lookup(data.warnings, row.warningId)?.riskId)
          ?.enrollmentId,
      )?.offeringId
    default:
      return undefined
  }
}

function cellText(data: Dataset, field: Field, row: Row): Cell {
  const cell = row[field.key]
  if (field.relation)
    return rowLabel(data, field.relation, lookup(data[field.relation], cell))
  if (field.type === 'date' || field.key === 'timestamp')
    return formatDate(cell)
  if (['sgpa', 'cgpa', 'gradePoint'].includes(field.key))
    return statistic(typeof cell === 'number' ? cell : null, 2)
  if (field.key === 'weightage')
    return typeof cell === 'number' ? `${cell}%` : '—'
  return cell ?? '—'
}

function SearchInput({
  query,
  onChange,
  placeholder,
}: {
  query: string
  onChange: (value: string) => void
  placeholder: string
}) {
  return (
    <label className="input-search">
      <Search size={17} />
      <input
        aria-label={placeholder}
        placeholder={placeholder}
        value={query}
        onChange={(event) => onChange(event.target.value)}
      />
    </label>
  )
}

export function RecordEditor({
  collection,
  data,
  actor,
  row,
  initial,
  onClose,
  onSave,
}: {
  collection: Collection
  data: Dataset
  actor: Actor
  row?: Row
  initial?: Record<string, Cell>
  onClose: () => void
  onSave: Save
}) {
  const definition = catalog[collection]
  const [form, setForm] = useState<Record<string, Cell>>(() =>
    Object.fromEntries(
      definition.fields.map((field) => [
        field.key,
        row?.[field.key] ??
          initial?.[field.key] ??
          field.default ??
          (field.key === 'advisorId' && actor.role === 'advisor'
            ? actor.teacherId
            : ''),
      ]),
    ),
  )
  const [directory, setDirectory] = useState<IdentityOption[]>([])
  const [directoryError, setDirectoryError] = useState('')
  const [error, setError] = useState('')
  const [pending, setPending] = useState(false)

  useEffect(() => {
    if (collection !== 'accounts' || row) return
    const controller = new AbortController()
    fetch('/api/academic?directory=identity', { signal: controller.signal })
      .then(async (response) => {
        const payload = await response.json()
        if (!response.ok) throw new Error(payload.error)
        setDirectory(payload.users)
      })
      .catch((issue) => {
        if (!controller.signal.aborted)
          setDirectoryError(
            issue.message || 'Unable to load Identity accounts.',
          )
      })
    return () => controller.abort()
  }, [collection, row])

  function change(field: Field, entry: Cell) {
    setForm((previous) => {
      const next = { ...previous, [field.key]: entry }
      if (
        ['assessmentId', 'sessionId'].includes(field.key) &&
        previous[field.key] !== entry
      )
        next.enrollmentId = ''
      if (field.key === 'role') {
        next.teacherId = ''
        next.studentId = ''
      }
      return next
    })
  }
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (pending) return
    setError('')
    setPending(true)
    try {
      await onSave({ operation: 'save', collection, id: row?.id, fields: form })
      onClose()
    } catch (issue) {
      setError(
        issue instanceof Error
          ? issue.message
          : 'The record could not be saved.',
      )
    } finally {
      setPending(false)
    }
  }

  return (
    <Dialog
      title={`${row ? 'Edit' : 'Add'} ${definition.singular}`}
      onClose={onClose}
    >
      <form onSubmit={submit} className="form">
        <fieldset disabled={pending} className="form-grid">
          {definition.fields
            .filter(
              (field) =>
                !(
                  collection === 'accounts' &&
                  ((field.key === 'teacherId' &&
                    !['teacher', 'advisor'].includes(String(form.role))) ||
                    (field.key === 'studentId' && form.role !== 'student'))
                ),
            )
            .map((field) => {
              const current = form[field.key]
              const locked =
                !!(row && field.fixed) ||
                (field.key === 'advisorId' && actor.role === 'advisor')
              const required =
                !field.optional ||
                (collection === 'accounts' &&
                  ['teacherId', 'studentId'].includes(field.key))
              const offering =
                lookup(data.sessions, form.sessionId)?.offeringId ??
                lookup(data.assessments, form.assessmentId)?.offeringId
              const references = field.relation
                ? data[field.relation].filter(
                    (option) =>
                      field.relation !== 'enrollments' ||
                      ((!offering || option.offeringId === offering) &&
                        (option.status !== 'Withdrawn' ||
                          option.id === current)),
                  )
                : []
              const options =
                field.type === 'reference'
                  ? references.map((option) => [
                      option.id,
                      rowLabel(data, field.relation!, option),
                    ])
                  : field.type === 'identity'
                    ? directory
                        .filter(
                          (option) =>
                            !data.accounts.some(
                              (record) => record.identityId === option.id,
                            ),
                        )
                        .map((option) => [
                          option.id,
                          option.email || option.name || option.id,
                        ])
                    : field.options?.map((option) => [option, option])
              if (field.type === 'boolean')
                return (
                  <label className="checkbox-label" key={field.key}>
                    <input
                      type="checkbox"
                      checked={current === true}
                      onChange={(event) => change(field, event.target.checked)}
                    />
                    {field.label}
                  </label>
                )
              return (
                <label
                  key={field.key}
                  className={field.type === 'long' ? 'span-two' : undefined}
                >
                  {field.label}
                  {locked ? (
                    <input
                      value={
                        field.relation
                          ? rowLabel(
                              data,
                              field.relation,
                              lookup(data[field.relation], current),
                            )
                          : String(current ?? '')
                      }
                      readOnly
                      disabled
                    />
                  ) : options ? (
                    <select
                      value={String(current ?? '')}
                      onChange={(event) => change(field, event.target.value)}
                      required={required}
                    >
                      <option value="">
                        {required ? 'Select an option' : 'None'}
                      </option>
                      {options
                        .sort((a, b) =>
                          field.type === 'select'
                            ? 0
                            : a[1].localeCompare(b[1]),
                        )
                        .map(([id, label]) => (
                          <option value={id} key={id}>
                            {label}
                          </option>
                        ))}
                    </select>
                  ) : field.type === 'long' ? (
                    <textarea
                      rows={3}
                      value={String(current ?? '')}
                      maxLength={2000}
                      required={required}
                      onChange={(event) => change(field, event.target.value)}
                    />
                  ) : (
                    <input
                      type={field.type}
                      value={String(current ?? '')}
                      required={required}
                      min={field.min}
                      max={field.max}
                      maxLength={field.type === 'email' ? 254 : 160}
                      step={
                        field.type === 'number'
                          ? field.integer
                            ? '1'
                            : 'any'
                          : undefined
                      }
                      onChange={(event) =>
                        change(
                          field,
                          field.type === 'number' && event.target.value !== ''
                            ? event.target.valueAsNumber
                            : event.target.value,
                        )
                      }
                    />
                  )}
                </label>
              )
            })}
        </fieldset>
        {collection === 'accounts' && !row && (
          <p className="form-hint">
            {directoryError ||
              'Choose an existing Identity account. New users can sign in after their application access is linked.'}
          </p>
        )}
        {error && (
          <p className="form-error" role="alert">
            {error}
          </p>
        )}
        <div className="dialog-actions">
          <button type="button" className="button secondary" onClick={onClose}>
            Cancel
          </button>
          <button className="button primary" disabled={pending}>
            {pending ? 'Saving…' : 'Save record'}
          </button>
        </div>
      </form>
    </Dialog>
  )
}

function RosterEditor({
  collection,
  parent,
  data,
  onClose,
  onSave,
}: {
  collection: 'attendance' | 'marks'
  parent: Row
  data: Dataset
  onClose: () => void
  onSave: Save
}) {
  const attendance = collection === 'attendance'
  const parentKey = attendance ? 'sessionId' : 'assessmentId'
  const field = attendance ? 'status' : 'obtainedMarks'
  const enrollments = data.enrollments
    .filter(
      (row) =>
        row.offeringId === parent.offeringId && row.status !== 'Withdrawn',
    )
    .sort((a, b) =>
      value(lookup(data.students, a.studentId), 'name').localeCompare(
        value(lookup(data.students, b.studentId), 'name'),
      ),
    )
  const original = Object.fromEntries(
    enrollments.map((enrollment) => [
      enrollment.id,
      data[collection].find(
        (row) =>
          row[parentKey] === parent.id && row.enrollmentId === enrollment.id,
      )?.[field] ?? '',
    ]),
  )
  const [entries, setEntries] = useState<Record<string, Cell>>(original)
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')
  const changes = enrollments.filter(
    (row) => entries[row.id] !== '' && entries[row.id] !== original[row.id],
  )
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setPending(true)
    setError('')
    try {
      await onSave({
        operation: 'bulk',
        collection,
        parentId: parent.id,
        entries: changes.map(({ id }) => ({
          enrollmentId: id,
          entry: entries[id],
        })),
      })
      onClose()
    } catch (issue) {
      setError(
        issue instanceof Error
          ? issue.message
          : 'The roster could not be saved.',
      )
    } finally {
      setPending(false)
    }
  }
  return (
    <Dialog
      title={attendance ? 'Record attendance' : 'Enter assessment marks'}
      subtitle={String(parent.title)}
      onClose={onClose}
    >
      {enrollments.length ? (
        <form className="form" onSubmit={submit}>
          {attendance && (
            <button
              type="button"
              className="button secondary"
              onClick={() =>
                setEntries(
                  Object.fromEntries(
                    enrollments.map((row) => [
                      row.id,
                      entries[row.id] || 'Present',
                    ]),
                  ),
                )
              }
            >
              Mark unrecorded students present
            </button>
          )}
          {!attendance && (
            <p className="form-hint">
              Maximum marks: {parent.totalMarks}. Leave a blank to skip a
              student.
            </p>
          )}
          <fieldset className="roster" disabled={pending}>
            {enrollments.map((row) => {
              const student = lookup(data.students, row.studentId)
              return (
                <label key={row.id}>
                  <span>
                    {student?.name}
                    <small>{student?.rollNo}</small>
                  </span>
                  {attendance ? (
                    <select
                      value={String(entries[row.id])}
                      onChange={(event) =>
                        setEntries({ ...entries, [row.id]: event.target.value })
                      }
                    >
                      {['', 'Present', 'Absent', 'Late', 'Excused'].map(
                        (option) => (
                          <option key={option} value={option}>
                            {option || 'Unrecorded'}
                          </option>
                        ),
                      )}
                    </select>
                  ) : (
                    <input
                      type="number"
                      min="0"
                      max={String(parent.totalMarks)}
                      step="any"
                      value={String(entries[row.id])}
                      onChange={(event) =>
                        setEntries({
                          ...entries,
                          [row.id]:
                            event.target.value === ''
                              ? ''
                              : event.target.valueAsNumber,
                        })
                      }
                    />
                  )}
                </label>
              )
            })}
          </fieldset>
          {error && (
            <p className="form-error" role="alert">
              {error}
            </p>
          )}
          <div className="dialog-actions">
            <button
              type="button"
              className="button secondary"
              onClick={onClose}
            >
              Cancel
            </button>
            <button
              className="button primary"
              disabled={!changes.length || pending}
            >
              {pending
                ? 'Saving…'
                : `Save ${changes.length || ''} entries`.replace('  ', ' ')}
            </button>
          </div>
        </form>
      ) : (
        <Empty
          title="This course has no enrolled students"
          text="Enroll students from the Students page before entering records."
        />
      )}
    </Dialog>
  )
}

export function StudentDetails({
  student,
  data,
  rows,
  termId,
  onClose,
}: {
  student: Row
  data: Dataset
  rows: Performance[]
  termId: string
  onClose: () => void
}) {
  const courses = rows.filter(
    (row) =>
      row.student.id === student.id && (!termId || row.term.id === termId),
  )
  const results = data.semesterResults
    .filter((row) => row.studentId === student.id)
    .sort((a, b) =>
      value(lookup(data.semesters, b.semesterId), 'startDate').localeCompare(
        value(lookup(data.semesters, a.semesterId), 'startDate'),
      ),
    )
  return (
    <Dialog
      title={value(student, 'name')}
      subtitle={`${student.rollNo} · ${rowLabel(data, 'programs', lookup(data.programs, student.programId))}`}
      onClose={onClose}
    >
      <div className="detail-content">
        <div className="detail-metrics">
          <div>
            <small>Semester</small>
            <strong>{student.semester}</strong>
          </div>
          <div>
            <small>Latest SGPA</small>
            <strong>{statistic(number(results[0], 'sgpa'), 2)}</strong>
          </div>
          <div>
            <small>Latest CGPA</small>
            <strong>{statistic(number(results[0], 'cgpa'), 2)}</strong>
          </div>
        </div>
        <h3>Course performance</h3>
        {courses.length ? (
          <div className="table-scroll">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Course</th>
                  <th>Attendance</th>
                  <th>Marks</th>
                  <th>Risk</th>
                </tr>
              </thead>
              <tbody>
                {courses.map(({ course, enrollment, attendance, average }) => (
                  <tr key={enrollment.id}>
                    <td>{course.name}</td>
                    <td>{percent(attendance, 1)}</td>
                    <td>{percent(average, 1)}</td>
                    <td>
                      <Pill
                        value={
                          data.risks.find(
                            (row) => row.enrollmentId === enrollment.id,
                          )?.level
                        }
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <Empty title="No course performance for this semester" />
        )}
      </div>
    </Dialog>
  )
}

export function CourseDetails({
  course,
  data,
  rows,
  termId,
  onClose,
}: {
  course: Row
  data: Dataset
  rows: Performance[]
  termId: string
  onClose: () => void
}) {
  const offerings = data.offerings.filter(
    (row) =>
      row.courseId === course.id && (!termId || row.semesterId === termId),
  )
  const entries = rows.filter(
    (row) => row.course.id === course.id && (!termId || row.term.id === termId),
  )
  return (
    <Dialog
      title={value(course, 'name')}
      subtitle={`${course.code} · ${course.creditHours} credit hours`}
      onClose={onClose}
    >
      <div className="detail-content">
        <div className="detail-metrics">
          <div>
            <small>Enrollments in scope</small>
            <strong>{entries.length}</strong>
          </div>
          <div>
            <small>Average attendance</small>
            <strong>
              {percent(mean(entries.map((row) => row.attendance)), 1)}
            </strong>
          </div>
          <div>
            <small>Average marks</small>
            <strong>
              {percent(mean(entries.map((row) => row.average)), 1)}
            </strong>
          </div>
        </div>
        <h3>Course offerings</h3>
        {offerings.length ? (
          <div className="table-scroll">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Semester</th>
                  <th>Teacher</th>
                  <th>Enrollments in scope</th>
                </tr>
              </thead>
              <tbody>
                {offerings.map((row) => (
                  <tr key={row.id}>
                    <td>{lookup(data.semesters, row.semesterId)?.name}</td>
                    <td>{lookup(data.teachers, row.teacherId)?.name}</td>
                    <td>
                      {
                        entries.filter((entry) => entry.offering.id === row.id)
                          .length
                      }
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <Empty title="No offering for this semester" />
        )}
      </div>
    </Dialog>
  )
}

export function RecordsPage({
  page,
  actor,
  data,
  demo,
  termId,
  onSave,
  onStudent,
  onCourse,
  rows,
}: {
  page: Page
  actor: Actor
  data: Dataset
  demo: boolean
  termId: string
  onSave: Save
  onStudent: (student: Row) => void
  onCourse: (course: Row) => void
  rows: Performance[]
}) {
  const tabs = tabsFor[page] ?? []
  const [collection, setCollection] = useState<Collection>(tabs[0])
  const [filter, setFilter] = useState('')
  const [currentPage, setCurrentPage] = useState(1)
  const [editing, setEditing] = useState<Row | 'new' | null>(null)
  const [deleting, setDeleting] = useState<Row | null>(null)
  const [roster, setRoster] = useState<Row | null>(null)
  const [error, setError] = useState('')
  const [pending, setPending] = useState(false)
  const definition = catalog[collection]
  const canWrite =
    !demo &&
    collection !== 'audit' &&
    (actor.role === 'admin' ||
      (actor.role === 'teacher' && teacherWrite.includes(collection)) ||
      (actor.role === 'advisor' && collection === 'interventions'))
  const columns = (
    actor.role === 'student' && collection === 'interventions'
      ? ['warningId', 'studentNote', 'followUp', 'status']
      : definition.columns
  ).map((key) => definition.fields.find((field) => field.key === key)!)
  const needle = filter.toLowerCase().trim()
  const matched = data[collection]
    .filter((row) => {
      if (
        termId &&
        collection === 'semesterResults' &&
        row.semesterId !== termId
      )
        return false
      const offering = owningOffering(data, collection, row)
      if (
        termId &&
        offering &&
        lookup(data.offerings, offering)?.semesterId !== termId
      )
        return false
      return (
        !needle ||
        columns.some((field) =>
          String(cellText(data, field, row))
            .toLowerCase()
            .includes(needle),
        )
      )
    })
    .sort((a, b) =>
      collection === 'audit'
        ? value(b, 'timestamp').localeCompare(value(a, 'timestamp'))
        : value(a, 'name').localeCompare(value(b, 'name')) ||
          a.id.localeCompare(b.id, 'en', { numeric: true }),
    )
  const pageCount = Math.max(1, Math.ceil(matched.length / size))
  const displayPage = Math.min(currentPage, pageCount)
  const visible = matched.slice((displayPage - 1) * size, displayPage * size)
  const [title, subtitle] = pageTitles[page] ?? [definition.title, '']
  const sheet = collection === 'sessions' || collection === 'assessments'
  const allowDelete = collection !== 'accounts'
  const canEditRow = (row: Row) =>
    canWrite && !(actor.role === 'advisor' && row.advisorId !== actor.teacherId)
  async function remove() {
    if (!deleting || pending) return
    setPending(true)
    setError('')
    try {
      await onSave({ operation: 'delete', collection, id: deleting.id })
      setDeleting(null)
    } catch (issue) {
      setError(
        issue instanceof Error
          ? issue.message
          : 'The record could not be deleted.',
      )
    } finally {
      setPending(false)
    }
  }
  return (
    <>
      <div className="page-heading">
        <div>
          <h1>{title}</h1>
          <p>{subtitle}</p>
        </div>
        {canWrite && (
          <button className="button primary" onClick={() => setEditing('new')}>
            <Plus size={17} /> Add {definition.singular}
          </button>
        )}
      </div>
      {tabs.length > 1 && (
        <div className="module-tabs" aria-label={`${title} views`}>
          {tabs.map((key) => (
            <button
              key={key}
              aria-pressed={key === collection}
              onClick={() => {
                setCollection(key)
                setFilter('')
                setCurrentPage(1)
              }}
            >
              {catalog[key].title}
            </button>
          ))}
        </div>
      )}
      {actor.role === 'student' &&
        collection === 'students' &&
        data.students[0] && (
          <section className="card profile-teaser">
            <Avatar name={value(data.students[0], 'name')} size="large" />
            <div>
              <h2>{data.students[0].name}</h2>
              <p>
                {rows.filter((row) => row.term.id === termId).length} course
                enrollments this semester
              </p>
            </div>
            <button
              className="button secondary"
              onClick={() => onStudent(data.students[0])}
            >
              View progress <ArrowRight size={16} />
            </button>
          </section>
        )}
      <section className="card management-card">
        <div className="record-toolbar">
          <div>
            <h2>{definition.title}</h2>
            <span>
              {matched.length} {matched.length === 1 ? 'record' : 'records'}
            </span>
          </div>
          <div className="toolbar-actions">
            <SearchInput
              query={filter}
              onChange={(entry) => {
                setFilter(entry)
                setCurrentPage(1)
              }}
              placeholder={`Search ${definition.title.toLowerCase()}…`}
            />
            <button
              className="button secondary"
              disabled={!matched.length}
              onClick={() =>
                downloadCsv(
                  collection,
                  columns.map((field) => field.label),
                  matched.map((row) =>
                    columns.map((field) => cellText(data, field, row)),
                  ),
                )
              }
            >
              <Download size={16} /> CSV
            </button>
          </div>
        </div>
        {visible.length ? (
          <div className="table-scroll">
            <table className="data-table records-table">
              <thead>
                <tr>
                  {columns.map((field) => (
                    <th key={field.key}>{field.label}</th>
                  ))}
                  {canWrite && (
                    <th className="actions-cell">
                      <span className="sr-only">Actions</span>
                    </th>
                  )}
                </tr>
              </thead>
              <tbody>
                {visible.map((row) => (
                  <tr key={row.id}>
                    {columns.map((field) => (
                      <td key={field.key}>
                        {collection === 'students' && field.key === 'name' ? (
                          <button
                            className="student-cell"
                            onClick={() => onStudent(row)}
                          >
                            <Avatar name={value(row, 'name')} />
                            <strong>{row.name}</strong>
                          </button>
                        ) : collection === 'courses' && field.key === 'name' ? (
                          <button
                            className="student-cell"
                            onClick={() => onCourse(row)}
                          >
                            <strong>{row.name}</strong>
                          </button>
                        ) : field.key === 'status' || field.key === 'active' ? (
                          <Pill value={row[field.key]} />
                        ) : (
                          <span title={String(cellText(data, field, row))}>
                            {String(cellText(data, field, row))}
                          </span>
                        )}
                      </td>
                    ))}
                    {canWrite && (
                      <td className="actions-cell">
                        {canEditRow(row) && (
                          <div className="inline-actions">
                            {sheet && (
                              <button
                                className="icon-button"
                                onClick={() => setRoster(row)}
                                aria-label={
                                  collection === 'sessions'
                                    ? 'Record attendance roster'
                                    : 'Enter marks for roster'
                                }
                                title={
                                  collection === 'sessions'
                                    ? 'Record attendance roster'
                                    : 'Enter marks for roster'
                                }
                              >
                                <ListChecks size={17} />
                              </button>
                            )}
                            <button
                              className="icon-button"
                              onClick={() => setEditing(row)}
                              aria-label={`Edit ${definition.singular}`}
                              title="Edit"
                            >
                              <PencilLine size={17} />
                            </button>
                            {allowDelete && (
                              <button
                                className="icon-button danger-icon"
                                onClick={() => {
                                  setDeleting(row)
                                  setError('')
                                }}
                                aria-label={`Delete ${definition.singular}`}
                                title="Delete"
                              >
                                <Trash2 size={16} />
                              </button>
                            )}
                          </div>
                        )}
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <Empty
            text={
              filter
                ? 'Try a different search.'
                : canWrite
                  ? `Add a ${definition.singular} to get started, or select another semester.`
                  : 'Choose a different semester or switch to the sample workspace.'
            }
          />
        )}
        {matched.length > size && (
          <div className="pagination">
            <span>
              Showing {(displayPage - 1) * size + 1}–
              {Math.min(displayPage * size, matched.length)} of {matched.length}
            </span>
            <div>
              <button
                className="icon-button"
                disabled={displayPage <= 1}
                onClick={() => setCurrentPage(displayPage - 1)}
                aria-label="Previous page"
              >
                <ChevronLeft size={17} />
              </button>
              <span>
                Page {displayPage} of {pageCount}
              </span>
              <button
                className="icon-button"
                disabled={displayPage >= pageCount}
                onClick={() => setCurrentPage(displayPage + 1)}
                aria-label="Next page"
              >
                <ChevronRight size={17} />
              </button>
            </div>
          </div>
        )}
      </section>
      {editing && (
        <RecordEditor
          collection={collection}
          actor={actor}
          data={data}
          row={editing === 'new' ? undefined : editing}
          onClose={() => setEditing(null)}
          onSave={onSave}
        />
      )}
      {roster && (
        <RosterEditor
          collection={collection === 'sessions' ? 'attendance' : 'marks'}
          parent={roster}
          data={data}
          onClose={() => setRoster(null)}
          onSave={onSave}
        />
      )}
      {deleting && (
        <Dialog
          title={`Delete ${definition.singular}?`}
          subtitle="This removes the record from the academic workspace."
          onClose={() => setDeleting(null)}
        >
          <div className="form">
            {error && (
              <p role="alert" className="form-error">
                {error}
              </p>
            )}
            <div className="dialog-actions">
              <button
                className="button secondary"
                onClick={() => setDeleting(null)}
              >
                Cancel
              </button>
              <button
                className="button destructive"
                disabled={pending}
                onClick={() => void remove()}
              >
                {pending ? 'Deleting…' : 'Delete record'}
              </button>
            </div>
          </div>
        </Dialog>
      )}
    </>
  )
}
