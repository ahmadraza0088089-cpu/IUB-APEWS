import { useMemo, useState } from 'react'
import {
  Activity,
  ArrowRight,
  BookOpen,
  CircleAlert,
  Download,
  FileText,
  GraduationCap,
  ListChecks,
  Presentation,
  RefreshCw,
  Search,
} from 'lucide-react'
import {
  mean,
  percent,
  performance,
  statistic,
  trainModel,
  warningDetails,
  type Performance,
} from '../academic/analytics'
import {
  lookup,
  number,
  rowLabel,
  value,
  type Actor,
  type Cell,
  type Dataset,
  type Row,
} from '../academic/catalog'
import { TrendChart, WarningTable } from './AcademicOverview'
import { RecordEditor } from './AcademicRecords'
import {
  Avatar,
  Dialog,
  downloadCsv,
  Empty,
  formatDate,
  Pill,
} from './AcademicUI'

type Save = (command: Record<string, unknown>) => Promise<void>

export function WarningsPage({
  data,
  actor,
  demo,
  termId,
  onWarning,
  onSave,
}: {
  data: Dataset
  actor: Actor
  demo: boolean
  termId: string
  onWarning: (id: string) => void
  onSave: Save
}) {
  const [severity, setSeverity] = useState('All levels')
  const [status, setStatus] = useState('All statuses')
  const [query, setQuery] = useState('')
  const [visible, setVisible] = useState(12)
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')
  const entries = warningDetails(data, termId)
  const filtered = entries.filter(
    ({ student, course, warning }) =>
      (severity === 'All levels' || warning.severity === severity) &&
      (status === 'All statuses' || warning.status === status) &&
      [
        student.name,
        student.rollNo,
        course.code,
        course.name,
        warning.message,
      ].some((item) =>
        String(item).toLowerCase().includes(query.toLowerCase().trim()),
      ),
  )
  const canRun = !demo && ['admin', 'teacher'].includes(actor.role)
  async function generate() {
    setPending(true)
    setError('')
    try {
      await onSave({ operation: 'generate', semesterId: termId })
    } catch (issue) {
      setError(
        issue instanceof Error
          ? issue.message
          : 'Scores could not be generated.',
      )
    } finally {
      setPending(false)
    }
  }
  return (
    <>
      <div className="page-heading">
        <div>
          <h1>{actor.role === 'student' ? 'My alerts' : 'Early warnings'}</h1>
          <p>Review academic risk factors and the status of each case.</p>
        </div>
        {canRun && (
          <button
            className="button primary"
            disabled={pending || !termId}
            onClick={() => void generate()}
          >
            <RefreshCw size={16} />
            {pending ? 'Generating scores…' : 'Generate risk scores'}
          </button>
        )}
      </div>
      {canRun && !termId && (
        <div className="notice">Select a semester to generate risk scores.</div>
      )}
      {error && (
        <div className="notice error" role="alert">
          {error}
        </div>
      )}
      <div className="count-strip">
        {(['High', 'Medium', 'Resolved'] as const).map((item) => (
          <div className="card" key={item}>
            <Pill value={item} suffix={item === 'Resolved' ? '' : ' risk'} />
            <strong>
              {
                entries.filter(({ warning }) =>
                  item === 'Resolved'
                    ? warning.status === item
                    : warning.severity === item &&
                      warning.status !== 'Resolved',
                ).length
              }
            </strong>
          </div>
        ))}
      </div>
      <section className="card management-card">
        <div className="record-toolbar wrap">
          <div>
            <h2>Warning register</h2>
            <span>
              {filtered.length} {filtered.length === 1 ? 'case' : 'cases'}
            </span>
          </div>
          <div className="toolbar-actions">
            <label className="input-search">
              <Search size={16} />
              <input
                aria-label="Search warnings"
                value={query}
                placeholder="Find a student or course…"
                onChange={(event) => {
                  setQuery(event.target.value)
                  setVisible(12)
                }}
              />
            </label>
            <select
              aria-label="Risk level"
              value={severity}
              onChange={(event) => {
                setSeverity(event.target.value)
                setVisible(12)
              }}
            >
              {['All levels', 'High', 'Medium'].map((item) => (
                <option key={item}>{item}</option>
              ))}
            </select>
            <select
              aria-label="Warning status"
              value={status}
              onChange={(event) => {
                setStatus(event.target.value)
                setVisible(12)
              }}
            >
              {['All statuses', 'Open', 'In review', 'Resolved'].map((item) => (
                <option key={item}>{item}</option>
              ))}
            </select>
          </div>
        </div>
        <WarningTable
          entries={filtered.slice(0, visible)}
          onWarning={onWarning}
        />
        {filtered.length > visible && (
          <div className="pagination">
            <span>
              Showing {visible} of {filtered.length}
            </span>
            <button
              className="button secondary"
              onClick={() => setVisible(visible + 12)}
            >
              Show more
            </button>
          </div>
        )}
      </section>
    </>
  )
}

export function WarningDetail({
  id,
  data,
  rows,
  actor,
  demo,
  onClose,
  onSave,
}: {
  id: string
  data: Dataset
  rows: Performance[]
  actor: Actor
  demo: boolean
  onClose: () => void
  onSave: Save
}) {
  const detail = warningDetails(data).find(({ warning }) => warning.id === id)
  const [editing, setEditing] = useState(false)
  const [error, setError] = useState('')
  const [pending, setPending] = useState(false)
  if (!detail) return null
  const { warning, student, course, enrollment, risk } = detail
  const performanceRow = rows.find((row) => row.enrollment.id === enrollment.id)
  const interventions = data.interventions
    .filter((item) => item.warningId === id)
    .sort((a, b) => value(a, 'followUp').localeCompare(value(b, 'followUp')))
  const canIntervene = !demo && ['admin', 'advisor'].includes(actor.role)
  const canReview = !demo && actor.role !== 'student'
  const availableStatuses =
    actor.role === 'teacher' ? ['In review'] : ['Open', 'In review', 'Resolved']
  const probability = number(risk, 'probability')
  async function review(status: string) {
    setPending(true)
    setError('')
    try {
      await onSave({ operation: 'review', warningId: id, status })
    } catch (issue) {
      setError(
        issue instanceof Error
          ? issue.message
          : 'Warning status could not be updated.',
      )
    } finally {
      setPending(false)
    }
  }
  if (editing)
    return (
      <RecordEditor
        collection="interventions"
        data={data}
        actor={actor}
        initial={{ warningId: id, advisorId: actor.teacherId }}
        onClose={() => setEditing(false)}
        onSave={onSave}
      />
    )
  return (
    <Dialog
      title="Academic warning"
      subtitle={`${course.code} · ${course.name}`}
      onClose={onClose}
    >
      <div className="detail-content">
        <div className="case-student">
          <Avatar name={value(student, 'name')} size="large" />
          <div>
            <strong>{student.name}</strong>
            <small>{student.rollNo}</small>
          </div>
          <Pill value={warning.severity} suffix=" risk" />
          <Pill value={warning.status} />
        </div>
        <div className="detail-metrics">
          <div>
            <small>Risk score</small>
            <strong>{risk.score}/100</strong>
          </div>
          <div>
            <small>Attendance</small>
            <strong>{percent(performanceRow?.attendance, 1)}</strong>
          </div>
          <div>
            <small>Midterm</small>
            <strong>{percent(performanceRow?.midterm, 1)}</strong>
          </div>
        </div>
        <h3>Risk factors</h3>
        <ul className="factor-list">
          {value(warning, 'message')
            .split('; ')
            .map((factor) => (
              <li key={factor}>{factor}</li>
            ))}
        </ul>
        {probability !== null && (
          <p className="model-note">
            <Activity size={16} /> Estimated failure probability{' '}
            {percent(probability * 100)} from the logistic-regression model.
            Review alongside the student’s academic record.
          </p>
        )}
        <div className="case-section">
          <h3>Suggested action</h3>
          <p>
            {actor.role === 'student'
              ? 'Meet with your academic advisor to review your attendance, assessment feedback, and study plan.'
              : 'Review the source records with the student and agree on a follow-up date.'}
          </p>
        </div>
        <div className="case-section">
          <h3>Follow-ups</h3>
          {interventions.length ? (
            <ul className="follow-up-list">
              {interventions.map((row) => (
                <li key={row.id}>
                  <div>
                    <strong>
                      {actor.role === 'student' ? row.studentNote : row.action}
                    </strong>
                    <small>
                      {formatDate(row.followUp)}
                      {row.outcome ? ` · ${row.outcome}` : ''}
                    </small>
                  </div>
                  <Pill value={row.status} />
                </li>
              ))}
            </ul>
          ) : (
            <p>No follow-ups recorded.</p>
          )}
        </div>
        {error && (
          <p className="form-error" role="alert">
            {error}
          </p>
        )}
      </div>
      {(canReview || canIntervene) && (
        <div className="dialog-actions case-actions">
          {canReview && (
            <label className="status-select">
              Status
              <select
                aria-label="Update warning status"
                value={value(warning, 'status')}
                disabled={pending}
                onChange={(event) => void review(event.target.value)}
              >
                {!availableStatuses.includes(value(warning, 'status')) && (
                  <option disabled>{warning.status}</option>
                )}
                {availableStatuses.map((status) => (
                  <option key={status}>{status}</option>
                ))}
              </select>
            </label>
          )}
          {canIntervene && (
            <button className="button primary" onClick={() => setEditing(true)}>
              <ListChecks size={16} /> Add follow-up
            </button>
          )}
        </div>
      )}
    </Dialog>
  )
}

const reports = [
  [
    'Student performance',
    'Course progress, attendance, and academic results.',
    GraduationCap,
  ],
  [
    'Course performance',
    'Class size, average marks, and course failure rates.',
    BookOpen,
  ],
  [
    'Department performance',
    'Compare course activity and results by department.',
    Activity,
  ],
  [
    'Attendance report',
    'Attendance percentages and the latest course records.',
    ListChecks,
  ],
  [
    'At-risk students',
    'Risk scores, probability, and contributing factors.',
    CircleAlert,
  ],
  ['Early warning report', 'Warnings, severity, and case status.', FileText],
  [
    'Interventions and follow-ups',
    'Academic support and intervention outcomes.',
    ListChecks,
  ],
  [
    'Semester trends',
    'Average SGPA, CGPA, and attendance across terms.',
    Activity,
  ],
] as const

function groupedReport(rows: Performance[], field: 'course' | 'department') {
  const grouped = new Map<string, Performance[]>()
  for (const row of rows) {
    const label = value(row[field], 'name') || 'Unassigned'
    grouped.set(label, [...(grouped.get(label) ?? []), row])
  }
  return [...grouped.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([label, entries]) => {
      const final = entries.filter(
        (row) => row.result?.status === 'Pass' || row.result?.status === 'Fail',
      )
      const failed = final.filter((row) => row.result?.status === 'Fail').length
      return [
        label,
        entries.length,
        percent(mean(entries.map((row) => row.attendance)), 1),
        percent(mean(entries.map((row) => row.average)), 1),
        final.length,
        failed,
        final.length ? percent((100 * failed) / final.length, 1) : '—',
      ]
    })
}
function reportTable(
  index: number,
  data: Dataset,
  scoped: Performance[],
  rows: Performance[],
  termId: string,
): { headings: string[]; rows: Cell[][] } {
  const enrollmentById = new Map(scoped.map((row) => [row.enrollment.id, row]))
  if (index === 0) {
    const attempts = new Map<string, number>()
    for (const row of rows) {
      const key = `${row.student.id}/${row.course.id}`
      attempts.set(key, (attempts.get(key) ?? 0) + 1)
    }
    return {
      headings: [
        'Student',
        'Roll number',
        'Course',
        'Semester',
        'Attendance',
        'Assessment average',
        'Midterm',
        'Grade',
        'Attempts',
      ],
      rows: scoped.map((row) => [
        row.student.name,
        row.student.rollNo,
        row.course.code,
        row.term.name,
        percent(row.attendance, 1),
        percent(row.average, 1),
        percent(row.midterm, 1),
        row.result?.grade ?? '—',
        attempts.get(`${row.student.id}/${row.course.id}`),
      ]),
    }
  }
  if (index === 1 || index === 2)
    return {
      headings: [
        index === 1 ? 'Course' : 'Department',
        'Enrollments',
        'Attendance',
        'Average marks',
        'Published outcomes',
        'Fails',
        'Failure rate',
      ],
      rows: groupedReport(scoped, index === 1 ? 'course' : 'department'),
    }
  if (index === 3)
    return {
      headings: [
        'Student',
        'Course',
        'Semester',
        'Present / Late',
        'Absent',
        'Excused',
        'Attendance',
      ],
      rows: scoped.map((row) => {
        const records = data.attendance.filter(
          (entry) => entry.enrollmentId === row.enrollment.id,
        )
        return [
          row.student.name,
          row.course.code,
          row.term.name,
          records.filter((r) => r.status === 'Present' || r.status === 'Late')
            .length,
          records.filter((r) => r.status === 'Absent').length,
          records.filter((r) => r.status === 'Excused').length,
          percent(row.attendance, 1),
        ]
      }),
    }
  if (index === 4)
    return {
      headings: [
        'Student',
        'Course',
        'Risk level',
        'Score',
        'Estimated failure',
        'Factors',
      ],
      rows: [...data.risks]
        .filter(
          (risk) =>
            risk.level !== 'Low' &&
            enrollmentById.has(value(risk, 'enrollmentId')),
        )
        .sort((a, b) => Number(b.score) - Number(a.score))
        .map((risk) => {
          const row = enrollmentById.get(value(risk, 'enrollmentId'))
          const probability = number(risk, 'probability')
          return [
            row?.student.name,
            row?.course.code,
            risk.level,
            risk.score,
            probability === null ? '—' : percent(probability * 100),
            risk.factors,
          ]
        }),
    }
  if (index === 5)
    return {
      headings: ['Student', 'Course', 'Issued', 'Severity', 'Status', 'Reason'],
      rows: warningDetails(data, termId).map(({ student, course, warning }) => [
        student.name,
        course.code,
        warning.date,
        warning.severity,
        warning.status,
        warning.message,
      ]),
    }
  if (index === 6) {
    const warningIds = new Set(
      warningDetails(data, termId).map(({ warning }) => warning.id),
    )
    return {
      headings: [
        'Case',
        'Action',
        'Follow-up',
        'Status',
        'Outcome',
        'Student-facing note',
      ],
      rows: data.interventions
        .filter((row) => warningIds.has(value(row, 'warningId')))
        .map((row) => [
          rowLabel(data, 'warnings', lookup(data.warnings, row.warningId)),
          row.action,
          row.followUp,
          row.status,
          row.outcome,
          row.studentNote,
        ]),
    }
  }
  return {
    headings: [
      'Semester',
      'Average SGPA',
      'Average CGPA',
      'Attendance',
      'Failed courses recorded',
    ],
    rows: [...data.semesters]
      .sort((a, b) =>
        value(a, 'startDate').localeCompare(value(b, 'startDate')),
      )
      .map((term) => {
        const results = data.semesterResults.filter(
          (row) => row.semesterId === term.id && row.status !== 'Incomplete',
        )
        return [
          term.name,
          statistic(mean(results.map((row) => number(row, 'sgpa'))), 2),
          statistic(mean(results.map((row) => number(row, 'cgpa'))), 2),
          percent(
            mean(
              rows
                .filter((row) => row.term.id === term.id)
                .map((row) => row.attendance),
            ),
            1,
          ),
          results.length
            ? results.reduce(
                (sum, row) => sum + (number(row, 'failedCourses') ?? 0),
                0,
              )
            : '—',
        ]
      }),
  }
}

export function ReportsPage({
  data,
  rows,
  term,
  demo,
  actor,
}: {
  data: Dataset
  rows: Performance[]
  term?: Row
  demo: boolean
  actor: Actor
}) {
  const [section, setSection] = useState<'reports' | 'model'>('reports')
  const [selected, setSelected] = useState(0)
  const [visible, setVisible] = useState(15)
  const canEvaluate = actor.role === 'admin' || actor.role === 'teacher'
  const result = useMemo(
    () =>
      section === 'model'
        ? trainModel(
            performance(data, true),
            term?.status === 'Active' ? value(term, 'startDate') : undefined,
          )
        : null,
    [data, section, term],
  )
  const scoped = rows.filter((row) => !term || row.term.id === term.id)
  const output =
    section === 'reports'
      ? reportTable(selected, data, scoped, rows, term?.id ?? '')
      : null
  return (
    <>
      <div className="page-heading">
        <div>
          <h1>Reports & analytics</h1>
          <p>
            Explore academic performance and export results for the selected
            scope.
          </p>
        </div>
        {output && (
          <button
            className="button primary"
            disabled={!output.rows.length}
            onClick={() =>
              downloadCsv(
                reports[selected][0].toLowerCase().replaceAll(' ', '-'),
                output.headings,
                output.rows,
              )
            }
          >
            <Download size={17} /> Export CSV
          </button>
        )}
      </div>
      {canEvaluate && (
        <div className="module-tabs">
          <button
            aria-pressed={section === 'reports'}
            onClick={() => setSection('reports')}
          >
            Academic reports
          </button>
          <button
            aria-pressed={section === 'model'}
            onClick={() => setSection('model')}
          >
            Model evaluation
          </button>
        </div>
      )}
      {section === 'reports' && output ? (
        <>
          <div className="report-grid">
            {reports.map(([title, subtitle, Icon], index) => (
              <button
                key={title}
                className={`report-tile card ${index === selected ? 'selected' : ''}`}
                aria-pressed={index === selected}
                onClick={() => {
                  setSelected(index)
                  setVisible(15)
                }}
              >
                <span className="metric-icon blue">
                  <Icon size={19} />
                </span>
                <span>
                  <strong>{title}</strong>
                  <small>{subtitle}</small>
                </span>
                <ArrowRight size={15} />
              </button>
            ))}
          </div>
          {selected === 7 && <TrendChart data={data} rows={rows} />}
          <section className="card management-card">
            <div className="record-toolbar">
              <div>
                <h2>{reports[selected][0]}</h2>
                <span>
                  {output.rows.length} rows ·{' '}
                  {selected === 7
                    ? 'All semesters'
                    : term?.name || 'All semesters'}
                </span>
              </div>
            </div>
            {output.rows.length ? (
              <div className="table-scroll">
                <table className="data-table">
                  <thead>
                    <tr>
                      {output.headings.map((heading) => (
                        <th key={heading}>{heading}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {output.rows.slice(0, visible).map((row, index) => (
                      <tr key={index}>
                        {row.map((item, column) => (
                          <td key={column}>{item ?? '—'}</td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <Empty text="No matching report data for the selected semester." />
            )}
            {output.rows.length > visible && (
              <div className="pagination">
                <span>
                  Showing {visible} of {output.rows.length}
                </span>
                <button
                  className="button secondary"
                  onClick={() => setVisible(visible + 15)}
                >
                  Show more
                </button>
              </div>
            )}
          </section>
        </>
      ) : (
        <section className="card model-panel">
          <div className="card-heading">
            <div>
              <h2>Logistic regression</h2>
              <p>
                {demo
                  ? 'Evaluation on synthetic historical results'
                  : 'Evaluation on authorized historical results'}
              </p>
            </div>
            <span className="metric-icon blue">
              <Activity size={19} />
            </span>
          </div>
          {result ? (
            <>
              <div className="detail-metrics model-metrics">
                {(
                  [
                    ['Accuracy', result.accuracy],
                    ['Precision', result.precision],
                    ['Recall', result.recall],
                    ['F1 score', result.f1],
                  ] as const
                ).map(([label, metric]) => (
                  <div key={label}>
                    <small>{label}</small>
                    <strong>
                      {percent(metric === null ? null : metric * 100, 1)}
                    </strong>
                  </div>
                ))}
              </div>
              <p>
                Trained on {result.training} enrollments from earlier closed
                semesters. Evaluated on {result.testing} enrollments from{' '}
                {result.testTerm} at a probability threshold of 0.50.
              </p>
              <div className="table-scroll">
                <table className="data-table model-matrix">
                  <caption>Confusion matrix</caption>
                  <thead>
                    <tr>
                      <th>Actual outcome</th>
                      <th>Predicted pass</th>
                      <th>Predicted fail</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr>
                      <th>Pass</th>
                      <td>{result.confusion[0]}</td>
                      <td>{result.confusion[1]}</td>
                    </tr>
                    <tr>
                      <th>Fail</th>
                      <td>{result.confusion[2]}</td>
                      <td>{result.confusion[3]}</td>
                    </tr>
                  </tbody>
                </table>
              </div>
              <p>
                <strong>Largest standardized coefficients by magnitude</strong>
                <br />
                {result.influences.join(', ')}
              </p>
            </>
          ) : (
            <Empty
              title="More historical results are needed"
              text="The model needs two closed semesters, at least 16 training and 8 holdout enrollments, and both outcomes in the training data."
            />
          )}
          <p className="model-note">
            <Activity size={17} /> The model uses first-60%-of-term records and
            previous-semester history. Estimates are for academic support and
            require human review.
          </p>
        </section>
      )}
      <section className="card project-links">
        <div>
          <h2>Project materials</h2>
          <p>Methodology, relational design, and viva slides.</p>
        </div>
        <a
          className="button secondary"
          href="/project-report.html"
          target="_blank"
          rel="noreferrer"
        >
          <FileText size={16} /> Final report
        </a>
        <a
          className="button secondary"
          href="/presentation.html"
          target="_blank"
          rel="noreferrer"
        >
          <Presentation size={17} /> Presentation
        </a>
      </section>
    </>
  )
}
