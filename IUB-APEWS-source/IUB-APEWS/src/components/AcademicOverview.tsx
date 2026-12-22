import { useMemo, useState, type CSSProperties, type ReactNode } from 'react'
import {
  Activity,
  ArrowDownRight,
  ArrowRight,
  BookOpen,
  CalendarDays,
  ChartNoAxesCombined,
  CircleAlert,
  ClipboardCheck,
  GraduationCap,
  Landmark,
  UsersRound,
} from 'lucide-react'
import {
  CategoryScale,
  Chart as ChartJS,
  Filler,
  LinearScale,
  LineElement,
  PointElement,
  Tooltip,
  type ChartOptions,
} from 'chart.js'
import { Line } from 'react-chartjs-2'
import {
  mean,
  percent,
  statistic,
  warningDetails,
  type Performance,
} from '../academic/analytics'
import {
  type Actor,
  type Dataset,
  type Level,
  lookup,
  number,
  type Row,
  value,
} from '../academic/catalog'
import { Avatar, Empty, formatDate, Pill, TextButton } from './AcademicUI'

ChartJS.register(
  CategoryScale,
  LinearScale,
  LineElement,
  PointElement,
  Filler,
  Tooltip,
)
export type Page =
  | 'overview'
  | 'students'
  | 'courses'
  | 'attendance'
  | 'assessments'
  | 'results'
  | 'warnings'
  | 'interventions'
  | 'reports'
  | 'administration'
  | 'audit'

export function WarningTable({
  entries,
  onWarning,
}: {
  entries: ReturnType<typeof warningDetails>
  onWarning: (id: string) => void
}) {
  if (!entries.length)
    return (
      <Empty
        title="No warnings in this view"
        text="Warnings appear here when eligible academic risk scores are generated."
      />
    )
  return (
    <div className="table-scroll">
      <table className="data-table warning-table">
        <thead>
          <tr>
            <th>Student</th>
            <th>Course</th>
            <th>Risk level</th>
            <th>Primary signal</th>
            <th>Status</th>
            <th>
              <span className="sr-only">Open warning</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {entries.map(({ student, course, warning }) => (
            <tr key={warning.id}>
              <td>
                <button
                  className="student-cell"
                  onClick={() => onWarning(warning.id)}
                >
                  <Avatar name={value(student, 'name')} />
                  <span>
                    <strong>{student.name}</strong>
                    <small>{student.rollNo}</small>
                  </span>
                </button>
              </td>
              <td>
                <strong className="course-code">{course.code}</strong>
                <small className="table-detail">{course.name}</small>
              </td>
              <td>
                <Pill value={warning.severity} suffix=" risk" />
              </td>
              <td className="signal">
                {value(warning, 'message').split('; ')[0]}
              </td>
              <td>
                <Pill value={warning.status} />
              </td>
              <td>
                <button
                  className="icon-button table-arrow"
                  aria-label={`Open warning for ${student.name}`}
                  onClick={() => onWarning(warning.id)}
                >
                  <ArrowRight size={17} />
                </button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

function Metric({
  title,
  amount,
  description,
  icon,
  tone,
}: {
  title: string
  amount: ReactNode
  description: string
  icon: ReactNode
  tone: string
}) {
  return (
    <div className="metric card">
      <div className="metric-top">
        <span className={`metric-icon ${tone}`}>{icon}</span>
        <span>{title}</span>
      </div>
      <strong>{amount}</strong>
      <small>{description}</small>
    </div>
  )
}

export function TrendChart({
  data,
  rows,
}: {
  data: Dataset
  rows: Performance[]
}) {
  const [metric, setMetric] = useState<'SGPA' | 'Attendance'>('SGPA')
  const terms = [...data.semesters].sort((a, b) =>
    value(a, 'startDate').localeCompare(value(b, 'startDate')),
  )
  const points = terms.map((term) => ({
    name: value(term, 'name'),
    amount:
      metric === 'SGPA'
        ? mean(
            data.semesterResults
              .filter(
                (result) =>
                  result.semesterId === term.id &&
                  result.status !== 'Incomplete',
              )
              .map((result) => number(result, 'sgpa')),
          )
        : mean(
            rows
              .filter((row) => row.term.id === term.id)
              .map((row) => row.attendance),
          ),
  }))
  // Keep the most recent published SGPA as the rightmost point on that series.
  const shown =
    metric === 'SGPA' ? points.filter((point) => point.amount != null) : points
  const attendance = metric === 'Attendance'
  const tickLabels = attendance
    ? { min: 0, max: 100, step: 25, decimals: 0 }
    : { min: 0, max: 4, step: 1, decimals: 1 }
  const options: ChartOptions<'line'> = {
    responsive: true,
    maintainAspectRatio: false,
    animation: false,
    interaction: { mode: 'index', intersect: false },
    plugins: {
      tooltip: {
        callbacks: {
          label: (context) =>
            attendance
              ? percent(context.parsed.y, 1)
              : statistic(context.parsed.y, 2),
        },
      },
    },
    scales: {
      x: {
        border: { display: false },
        grid: { display: false },
        ticks: { color: '#607086', font: { size: 11, family: 'DM Sans' } },
      },
      y: {
        min: tickLabels.min,
        max: tickLabels.max,
        border: { display: false, dash: [4, 4] },
        grid: { color: '#e3eaf4', tickLength: 0 },
        ticks: {
          stepSize: tickLabels.step,
          padding: 11,
          color: '#607086',
          font: { size: 11, family: 'DM Sans' },
          callback: (tick) =>
            attendance ? `${tick}%` : Number(tick).toFixed(tickLabels.decimals),
        },
      },
    },
  }
  return (
    <section className="card chart-card">
      <div className="card-heading">
        <div>
          <h2>Performance trends</h2>
          <p>
            Average {metric === 'SGPA' ? 'semester GPA' : 'attendance'} across
            semesters
          </p>
        </div>
        <div className="segmented" aria-label="Trend metric">
          {(['SGPA', 'Attendance'] as const).map((item) => (
            <button
              key={item}
              aria-pressed={item === metric}
              onClick={() => setMetric(item)}
            >
              {item}
            </button>
          ))}
        </div>
      </div>
      {shown.some((point) => point.amount !== null) ? (
        <>
          <div className="trend-chart">
            <Line
              aria-label={`Average ${metric} by semester`}
              role="img"
              options={options}
              data={{
                labels: shown.map((point) => point.name),
                datasets: [
                  {
                    data: shown.map((point) => point.amount),
                    borderColor: '#3c64e8',
                    fill: true,
                    borderWidth: 2.7,
                    tension: 0.36,
                    pointRadius: 4.4,
                    pointHoverRadius: 6,
                    pointBackgroundColor: '#fff',
                    pointBorderColor: '#3c64e8',
                    pointBorderWidth: 2.5,
                    backgroundColor: ({ chart }) => {
                      const gradient = chart.ctx.createLinearGradient(
                        0,
                        0,
                        0,
                        chart.height || 170,
                      )
                      gradient.addColorStop(0, 'rgba(70, 111, 244, .24)')
                      gradient.addColorStop(1, 'rgba(70, 111, 244, .025)')
                      return gradient
                    },
                  },
                ],
              }}
            />
          </div>
          <details className="chart-details">
            <summary>View data</summary>
            <table className="data-table">
              <thead>
                <tr>
                  <th>Semester</th>
                  <th>{metric}</th>
                </tr>
              </thead>
              <tbody>
                {shown.map((point) => (
                  <tr key={point.name}>
                    <td>{point.name}</td>
                    <td>
                      {attendance
                        ? percent(point.amount, 1)
                        : statistic(point.amount, 2)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </details>
        </>
      ) : (
        <Empty
          title="No trend data yet"
          text="Record academic results or attendance to populate the chart."
        />
      )}
    </section>
  )
}

const levels: Level[] = ['Low', 'Medium', 'High']

export function AcademicOverview({
  data,
  rows,
  term,
  actor,
  demo,
  navigate,
  onWarning,
}: {
  data: Dataset
  rows: Performance[]
  term?: Row
  actor: Actor
  demo: boolean
  navigate: (page: Page) => void
  onWarning: (id: string) => void
}) {
  const current = useMemo(
    () => rows.filter((row) => !term || row.term.id === term.id),
    [rows, term],
  )
  const enrollmentIds = new Set(current.map((row) => row.enrollment.id))
  const risks = data.risks.filter((risk) =>
    enrollmentIds.has(value(risk, 'enrollmentId')),
  )
  const counts = levels.map(
    (level) => risks.filter((risk) => risk.level === level).length,
  )
  const total = risks.length
  const lowLimit = total ? (counts[0] / total) * 100 : 0
  const mediumLimit = total ? ((counts[0] + counts[1]) / total) * 100 : 0
  const warnings = warningDetails(data, term?.id)
  const open = warnings.filter(({ warning }) => warning.status !== 'Resolved')
  const recent = [...open.slice(0, 4)]
  const averageAttendance = mean(current.map((row) => row.attendance))
  const atRisk = new Set(
    risks
      .filter((risk) => risk.level === 'High' || risk.level === 'Medium')
      .map((risk) => lookup(data.enrollments, risk.enrollmentId)?.studentId),
  ).size
  const courseCount = data.offerings.filter(
    (offering) => !term || offering.semesterId === term.id,
  ).length
  const semesterResults = [...data.semesterResults].filter(
    (row) => row.status !== 'Incomplete',
  )
  const recentGpa = semesterResults.filter((row) => row.semesterId === term?.id)
  const sorted = [...data.semesters].sort((a, b) =>
    value(b, 'startDate').localeCompare(value(a, 'startDate')),
  )
  const priorTerm = sorted.find(
    (entry) =>
      (!term || value(entry, 'startDate') <= value(term, 'startDate')) &&
      semesterResults.some((row) => row.semesterId === entry.id),
  )
  const gpa = mean(
    (recentGpa.length
      ? recentGpa
      : semesterResults.filter((row) => row.semesterId === priorTerm?.id)
    ).map((row) => number(row, 'cgpa')),
  )
  const student = actor.role === 'student'
  const teacher = actor.role === 'teacher'
  const advisor = actor.role === 'advisor'
  const displayName = actor.name.split(' ')[0]
  const title = student
    ? 'My academic progress'
    : teacher
      ? 'Teaching overview'
      : advisor
        ? 'Advising overview'
        : 'Academic overview'
  const heroText = student
    ? `Track your course performance and academic support, ${displayName}.`
    : teacher
      ? 'Monitor your classes, enter academic records, and review students who need support.'
      : advisor
        ? 'Review your advisees’ progress and keep track of the support they receive.'
        : 'Monitor student performance, identify academic risks, and coordinate timely support.'
  return (
    <div className="overview">
      <section className="dashboard-hero">
        <div className="hero-content">
          <div className="hero-university">
            <Landmark size={14} /> The Islamia University of Bahawalpur
          </div>
          <h1>{title}</h1>
          <p>{heroText}</p>
          <button
            onClick={() => navigate('warnings')}
            className="button hero-button"
          >
            <CircleAlert size={16} />{' '}
            {student ? 'View my alerts' : 'View early warnings'}{' '}
            <ArrowRight size={15} />
          </button>
        </div>
        <div className="hero-art" aria-hidden="true">
          <div className="hero-ring ring-one" />
          <div className="hero-ring ring-two" />
          <div className="hero-ring ring-three" />
          <span className="hero-art-main">
            <GraduationCap size={88} strokeWidth={1.35} />
          </span>
          <span className="hero-art-tile hero-art-tile-one">
            <ChartNoAxesCombined size={24} strokeWidth={1.7} />
          </span>
          <span className="hero-art-tile hero-art-tile-two">
            <BookOpen size={23} strokeWidth={1.6} />
          </span>
          <i className="art-dot art-dot-one" />
          <i className="art-dot art-dot-two" />
          <i className="art-dot art-dot-three" />
        </div>
      </section>
      <div className="section-label">
        <div>
          <h2>Semester snapshot</h2>
          <p>
            Academic indicators{' '}
            {term ? `for ${term.name}` : 'across all semesters'}
          </p>
        </div>
        <span className="period-label">
          <CalendarDays size={15} />{' '}
          {term
            ? `${formatDate(term.startDate)} – ${formatDate(term.endDate)}`
            : 'All academic periods'}
        </span>
      </div>
      <div className="metrics">
        <Metric
          title={
            student
              ? 'My courses'
              : advisor
                ? 'Assigned advisees'
                : teacher
                  ? 'Enrolled students'
                  : 'Total students'
          }
          amount={
            student
              ? courseCount
              : new Set(current.map((row) => row.student.id)).size ||
                (!teacher ? data.students.length : 0)
          }
          description={
            student
              ? 'Courses in the selected semester'
              : advisor
                ? 'Students in your advising scope'
                : teacher
                  ? 'Unique students in assigned courses'
                  : `${courseCount} course offerings · ${data.departments.length} departments`
          }
          icon={student ? <BookOpen size={19} /> : <UsersRound size={19} />}
          tone="blue"
        />
        <Metric
          title={student ? 'My attendance' : 'Average attendance'}
          amount={percent(averageAttendance, 1)}
          description={
            averageAttendance === null
              ? 'Awaiting recorded sessions'
              : 'Recorded class sessions'
          }
          icon={<ClipboardCheck size={19} />}
          tone="mint"
        />
        <Metric
          title={
            student ? 'Latest CGPA' : teacher ? 'Average marks' : 'Average CGPA'
          }
          amount={
            teacher
              ? percent(mean(current.map((row) => row.average)), 1)
              : statistic(gpa, 2)
          }
          description={
            teacher
              ? 'Weighted recorded assessments'
              : priorTerm
                ? `Published results · ${priorTerm.name}`
                : 'Published semester results'
          }
          icon={<GraduationCap size={20} />}
          tone="violet"
        />
        <Metric
          title={student ? 'Active alerts' : 'Students at risk'}
          amount={student ? open.length : atRisk}
          description={
            student
              ? 'Warnings awaiting resolution'
              : `${open.length} open or in-review warnings`
          }
          icon={<CircleAlert size={19} />}
          tone="orange"
        />
      </div>
      <div className="chart-grid">
        <TrendChart data={data} rows={rows} />
        <section className="card chart-card risk-card">
          <div className="card-heading">
            <div>
              <h2>Risk distribution</h2>
              <p>Course enrollments by risk level</p>
            </div>
            <span className="card-heading-icon">
              <Activity size={19} />
            </span>
          </div>
          {total ? (
            <>
              <div className="donut-row">
                <div
                  className="donut"
                  style={
                    {
                      '--low-limit': `${lowLimit}%`,
                      '--medium-limit': `${mediumLimit}%`,
                    } as CSSProperties
                  }
                  role="img"
                  aria-label={levels
                    .map(
                      (level, i) => `${counts[i]} ${level.toLowerCase()} risk`,
                    )
                    .join(', ')}
                >
                  <div>
                    <strong>{total}</strong>
                    <span>Assessed</span>
                  </div>
                </div>
                <div className="risk-legend">
                  {levels.map((level, i) => (
                    <div key={level}>
                      <i className={`risk-dot ${level.toLowerCase()}`} />
                      <span>{level} risk</span>
                      <b>{counts[i]}</b>
                    </div>
                  ))}
                </div>
              </div>
              <div className="risk-footer">
                <ArrowDownRight size={16} /> {counts[1] + counts[2]} enrollments
                need attention{' '}
                <TextButton onClick={() => navigate('warnings')}>
                  Review
                </TextButton>
              </div>
            </>
          ) : (
            <Empty
              title="No risk assessments yet"
              text={
                demo
                  ? 'Choose Fall 2026 to review sample risk assessments.'
                  : 'Generate scores from the Early Warnings page.'
              }
            />
          )}
        </section>
      </div>
      <section className="card warnings-card">
        <div className="card-heading">
          <div>
            <h2>Recent early warnings</h2>
            <p>
              {student
                ? 'Course alerts that may need your attention'
                : 'Academic cases that may need timely support'}
            </p>
          </div>
          <TextButton onClick={() => navigate('warnings')}>
            View all warnings
          </TextButton>
        </div>
        <WarningTable entries={recent} onWarning={onWarning} />
      </section>
      {advisor ? (
        <section className="card overview-extra">
          <div className="card-heading">
            <div>
              <h2>Follow-up schedule</h2>
              <p>Open academic support actions</p>
            </div>
            <TextButton onClick={() => navigate('interventions')}>
              View interventions
            </TextButton>
          </div>
          {data.interventions.some((row) => row.status !== 'Completed') ? (
            <div className="table-scroll">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Student</th>
                    <th>Action</th>
                    <th>Follow-up</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {[...data.interventions]
                    .filter((row) => row.status !== 'Completed')
                    .sort((a, b) =>
                      value(a, 'followUp').localeCompare(value(b, 'followUp')),
                    )
                    .slice(0, 5)
                    .map((row) => {
                      const linked = warningDetails(data).find(
                        ({ warning }) => warning.id === row.warningId,
                      )
                      return (
                        <tr key={row.id}>
                          <td>{linked?.student.name ?? '—'}</td>
                          <td>{row.action}</td>
                          <td>{formatDate(row.followUp)}</td>
                          <td>
                            <Pill value={row.status} />
                          </td>
                        </tr>
                      )
                    })}
                </tbody>
              </table>
            </div>
          ) : (
            <Empty title="No pending follow-ups" />
          )}
        </section>
      ) : (
        <section className="card overview-extra">
          <div className="card-heading">
            <div>
              <h2>
                {student
                  ? 'My course performance'
                  : teacher
                    ? 'Assigned course performance'
                    : 'Department performance'}
              </h2>
              <p>
                {student
                  ? 'Attendance, recorded assessment marks, and results'
                  : 'Enrollment, attendance, and performance in the selected semester'}
              </p>
            </div>
            <TextButton onClick={() => navigate('reports')}>
              View reports
            </TextButton>
          </div>
          {current.length ? (
            <div className="table-scroll">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>{student || teacher ? 'Course' : 'Department'}</th>
                    <th>{student ? 'Midterm' : 'Enrollments'}</th>
                    <th>Attendance</th>
                    <th>Average marks</th>
                    <th>{student ? 'Grade' : 'Failure rate'}</th>
                  </tr>
                </thead>
                <tbody>
                  {student
                    ? current.map((row) => (
                        <tr key={row.enrollment.id}>
                          <td>{row.course.name}</td>
                          <td>{percent(row.midterm, 1)}</td>
                          <td>{percent(row.attendance, 1)}</td>
                          <td>{percent(row.average, 1)}</td>
                          <td>{row.result?.grade ?? '—'}</td>
                        </tr>
                      ))
                    : [
                        ...new Set(
                          current
                            .map((row) =>
                              teacher ? row.course : row.department,
                            )
                            .map((item) => item?.id),
                        ),
                      ].map((id) => {
                        const group = current.filter(
                          (row) =>
                            (teacher ? row.course : row.department)?.id === id,
                        )
                        const completed = group.filter((row) =>
                          ['Pass', 'Fail'].includes(
                            value(row.result, 'status'),
                          ),
                        )
                        const failure = completed.length
                          ? (100 *
                              completed.filter(
                                (row) => row.result?.status === 'Fail',
                              ).length) /
                            completed.length
                          : null
                        return (
                          <tr key={id ?? 'unassigned'}>
                            <td>
                              {(teacher ? group[0].course : group[0].department)
                                ?.name ?? 'Unassigned'}
                            </td>
                            <td>{group.length}</td>
                            <td>
                              {percent(
                                mean(group.map((row) => row.attendance)),
                                1,
                              )}
                            </td>
                            <td>
                              {percent(
                                mean(group.map((row) => row.average)),
                                1,
                              )}
                            </td>
                            <td>{percent(failure, 1)}</td>
                          </tr>
                        )
                      })}
                </tbody>
              </table>
            </div>
          ) : (
            <Empty title="No enrollments for this period" />
          )}
        </section>
      )}
      {actor.role === 'admin' && data.audit.length > 0 && (
        <section className="card audit-preview">
          <div className="card-heading">
            <div>
              <h2>Recent system activity</h2>
              <p>Changes to academic records and warnings</p>
            </div>
            <TextButton onClick={() => navigate('audit')}>
              Open audit log
            </TextButton>
          </div>
          <div className="audit-list">
            {[...data.audit]
              .sort((a, b) =>
                value(b, 'timestamp').localeCompare(value(a, 'timestamp')),
              )
              .slice(0, 4)
              .map((row) => (
                <div key={row.id}>
                  <Activity size={16} />
                  <strong>{value(row, 'action').toLowerCase()}</strong>
                  <span>{value(row, 'tableName').replaceAll('_', ' ')}</span>
                  <small>{formatDate(row.timestamp)}</small>
                </div>
              ))}
          </div>
        </section>
      )}
    </div>
  )
}
