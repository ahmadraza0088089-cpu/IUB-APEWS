import {
  lookup,
  number,
  ruleDefaults,
  type Dataset,
  type Level,
  type Row,
  value,
} from './catalog.ts'

export type Performance = {
  enrollment: Row
  student: Row
  course: Row
  offering: Row
  term: Row
  department?: Row
  attendance: number | null
  average: number | null
  quiz: number | null
  assignment: number | null
  midterm: number | null
  previousSgpa: number | null
  previousCgpa: number | null
  previousFails: number | null
  trend: number | null
  result?: Row
  creditHours: number
}
export type Risk = {
  score: number
  level: Level
  factors: string
  probability?: number | null
}
export const mean = (values: (number | null | undefined)[]) => {
  const available = values.filter(
    (entry): entry is number =>
      typeof entry === 'number' && Number.isFinite(entry),
  )
  return available.length
    ? available.reduce((sum, entry) => sum + entry, 0) / available.length
    : null
}
export const percent = (n: number | null | undefined, decimals = 0) =>
  n == null ? '—' : `${n.toFixed(decimals)}%`
export const statistic = (n: number | null | undefined, decimals = 1) =>
  n == null ? '—' : n.toFixed(decimals)
export const clip = (n: number, min = 0, max = 100) =>
  Math.min(max, Math.max(min, n))
const index = (rows: Row[]) => new Map(rows.map((row) => [row.id, row]))
const group = (rows: Row[], field: string) => {
  const groups = new Map<string, Row[]>()
  for (const row of rows) {
    const key = value(row, field)
    const members = groups.get(key) ?? []
    members.push(row)
    groups.set(key, members)
  }
  return groups
}

export function performance(
  data: Dataset,
  earlyOnly = false,
  asOf?: string,
): Performance[] {
  const students = index(data.students)
  const offerings = index(data.offerings)
  const courses = index(data.courses)
  const semesters = index(data.semesters)
  const departments = index(data.departments)
  const sessions = index(data.sessions)
  const assessmentIndex = index(data.assessments)
  const attendance = group(data.attendance, 'enrollmentId')
  const marks = group(data.marks, 'enrollmentId')
  const results = group(data.courseResults, 'enrollmentId')
  const history = group(data.semesterResults, 'studentId')
  const rows: Performance[] = []
  for (const enrollment of data.enrollments) {
    if (enrollment.status === 'Withdrawn') continue
    const student = students.get(value(enrollment, 'studentId'))
    const offering = offerings.get(value(enrollment, 'offeringId'))
    const course = courses.get(value(offering, 'courseId'))
    const term = semesters.get(value(offering, 'semesterId'))
    if (!student || !offering || !course || !term) continue
    const start = Date.parse(value(term, 'startDate'))
    const end = Date.parse(value(term, 'endDate'))
    // Score early signals at the midpoint, excluding finals even if misdated.
    const cutoff = new Date(start + (end - start) * 0.6)
      .toISOString()
      .slice(0, 10)
    const attended = (attendance.get(enrollment.id) ?? []).filter((record) => {
      const session = sessions.get(value(record, 'sessionId'))
      return (
        session &&
        record.status !== 'Excused' &&
        (!asOf || value(session, 'sessionDate') <= asOf) &&
        (!earlyOnly || value(session, 'sessionDate') <= cutoff)
      )
    })
    const recordedMarks = (marks.get(enrollment.id) ?? []).flatMap((record) => {
      const assessment = assessmentIndex.get(value(record, 'assessmentId'))
      const total = number(assessment, 'totalMarks')
      const earned = number(record, 'obtainedMarks')
      if (!assessment || !total || earned === null) return []
      if (asOf && value(assessment, 'assessmentDate') > asOf) return []
      if (
        earlyOnly &&
        (assessment.type === 'Final' ||
          value(assessment, 'assessmentDate') > cutoff)
      )
        return []
      return [
        {
          type: assessment.type,
          percentage: (100 * earned) / total,
          weight: number(assessment, 'weightage') ?? 0,
        },
      ]
    })
    const averageFor = (type: string) =>
      mean(
        recordedMarks
          .filter((item) => item.type === type)
          .map((item) => item.percentage),
      )
    const totalWeight = recordedMarks.reduce(
      (sum, item) => sum + item.weight,
      0,
    )
    const historyRows = (history.get(student.id) ?? [])
      .filter(
        (result) =>
          result.status !== 'Incomplete' &&
          value(semesters.get(value(result, 'semesterId')), 'endDate') <
            value(term, 'startDate') &&
          semesters.has(value(result, 'semesterId')),
      )
      .sort((a, b) =>
        value(semesters.get(value(b, 'semesterId')), 'endDate').localeCompare(
          value(semesters.get(value(a, 'semesterId')), 'endDate'),
        ),
      )
    const previousSgpa = number(historyRows[0], 'sgpa')
    const earlierSgpa = number(historyRows[1], 'sgpa')
    rows.push({
      enrollment,
      student,
      offering,
      course,
      term,
      department: departments.get(value(course, 'departmentId')),
      attendance: attended.length
        ? (100 *
            attended.filter(
              (record) =>
                record.status === 'Present' || record.status === 'Late',
            ).length) /
          attended.length
        : null,
      average: totalWeight
        ? recordedMarks.reduce(
            (sum, item) => sum + item.percentage * item.weight,
            0,
          ) / totalWeight
        : mean(recordedMarks.map((item) => item.percentage)),
      quiz: averageFor('Quiz'),
      assignment: averageFor('Assignment'),
      midterm: averageFor('Midterm'),
      previousSgpa,
      previousCgpa: number(historyRows[0], 'cgpa'),
      previousFails: number(historyRows[0], 'failedCourses'),
      trend:
        previousSgpa !== null && earlierSgpa !== null
          ? previousSgpa - earlierSgpa
          : null,
      creditHours: number(course, 'creditHours') ?? 0,
      result: results.get(enrollment.id)?.[0],
    })
  }
  return rows
}

export function scoreRisk(
  row: Performance,
  data: Dataset,
  asOf: string,
): Risk | null {
  if (row.attendance === null && row.average === null) return null
  const eligible = data.rules
    .filter(
      (rule) =>
        rule.active &&
        (!rule.programId || rule.programId === row.student.programId) &&
        value(rule, 'effectiveFrom') <= asOf &&
        (!rule.effectiveTo || value(rule, 'effectiveTo') >= asOf),
    )
    .sort(
      (a, b) =>
        Number(!!b.programId) - Number(!!a.programId) ||
        value(b, 'effectiveFrom').localeCompare(value(a, 'effectiveFrom')) ||
        b.id.localeCompare(a.id),
    )
  const rule = (key: keyof typeof ruleDefaults) =>
    number(
      eligible.find((item) => item.name === key),
      'threshold',
    ) ?? ruleDefaults[key]
  const attendanceTarget = rule('Attendance threshold')
  const performanceTarget = rule('Performance threshold')
  const gpaTarget = rule('CGPA threshold')
  const shortfall = (reading: number | null, target: number, scale: number) =>
    reading === null ? null : clip((target - reading) * scale)
  const current = row.midterm ?? row.average
  const components = [
    [shortfall(row.attendance, attendanceTarget, 4), rule('Attendance weight')],
    [shortfall(current, performanceTarget, 5), rule('Performance weight')],
    [shortfall(row.previousCgpa, gpaTarget, 100), rule('CGPA weight')],
    [row.trend === null ? null : clip(-row.trend * 125), rule('Trend weight')],
  ] as const
  let weighted = 0
  let weight = 0
  for (const [risk, contribution] of components) {
    if (risk === null) continue
    weighted += risk * contribution
    weight += contribution
  }
  if (!weight) return null
  const score = Math.round(weighted / weight)
  const boundaries = [
    rule('Medium risk boundary'),
    rule('High risk boundary'),
  ].sort((a, b) => a - b)
  const level =
    score >= boundaries[1] ? 'High' : score >= boundaries[0] ? 'Medium' : 'Low'
  const factors: string[] = []
  if (row.attendance !== null && row.attendance < attendanceTarget)
    factors.push(
      `Attendance ${percent(row.attendance)} (target ${percent(attendanceTarget)})`,
    )
  if (current !== null && current < performanceTarget)
    factors.push(
      `${row.midterm !== null ? 'Midterm' : 'Assessment average'} ${percent(current)} (target ${percent(performanceTarget)})`,
    )
  if (row.previousCgpa !== null && row.previousCgpa < gpaTarget)
    factors.push(`Previous CGPA ${statistic(row.previousCgpa, 2)}`)
  if (row.trend !== null && row.trend <= -0.15)
    factors.push(`SGPA fell by ${statistic(-row.trend, 2)}`)
  if (row.previousFails && row.previousFails > 0)
    factors.push(
      `${row.previousFails} prior failed ${row.previousFails === 1 ? 'course' : 'courses'}`,
    )
  return {
    score,
    level,
    factors:
      factors.join('; ') ||
      'Recorded indicators meet the configured thresholds.',
  }
}

const featureNames = [
  'Attendance',
  'Quiz average',
  'Assignment average',
  'Midterm',
  'Prior SGPA',
  'Prior CGPA',
  'Prior failed courses',
  'Credit hours',
  'SGPA trend',
]
const features = (row: Performance) => [
  row.attendance,
  row.quiz,
  row.assignment,
  row.midterm,
  row.previousSgpa,
  row.previousCgpa,
  row.previousFails,
  row.creditHours,
  row.trend,
]
const logistic = (x: number) => 1 / (1 + Math.exp(-clip(x, -35, 35)))
export type Model = {
  training: number
  testing: number
  testTerm: string
  accuracy: number
  precision: number | null
  recall: number | null
  f1: number | null
  confusion: [number, number, number, number]
  influences: string[]
  predict: (row: Performance) => number | null
}
export function trainModel(
  early: Performance[],
  before?: string,
): Model | null {
  const labeled = early.filter(
    (row) =>
      row.term.status === 'Closed' &&
      (!before || value(row.term, 'endDate') < before) &&
      (row.result?.status === 'Pass' || row.result?.status === 'Fail') &&
      (row.attendance !== null || row.average !== null),
  )
  const terms = [
    ...new Set(labeled.map((row) => value(row.term, 'startDate'))),
  ].sort()
  const holdout = terms.at(-1)
  if (terms.length < 2 || !holdout) return null
  const training = labeled.filter((row) => row.term.startDate !== holdout)
  const testing = labeled.filter((row) => row.term.startDate === holdout)
  if (
    training.length < 16 ||
    testing.length < 8 ||
    new Set(training.map((row) => row.result?.status)).size < 2
  )
    return null
  const trainingFeatures = training.map(features)
  const centers = featureNames.map(
    (_, i) => mean(trainingFeatures.map((point) => point[i])) ?? 0,
  )
  const deviations = centers.map(
    (center, i) =>
      Math.sqrt(
        mean(
          trainingFeatures.map((point) =>
            point[i] == null ? null : (point[i]! - center) ** 2,
          ),
        ) ?? 0,
      ) || 1,
  )
  const vector = (row: Performance) => [
    1,
    ...features(row).map((x, i) =>
      clip(((x ?? centers[i]) - centers[i]) / deviations[i], -8, 8),
    ),
  ]
  const weights = Array(featureNames.length + 1).fill(0) as number[]
  const evaluate = (x: number[]) =>
    logistic(x.reduce((sum, value, i) => sum + value * weights[i], 0))
  const samples = training.map((row) => ({
    x: vector(row),
    y: Number(row.result?.status === 'Fail'),
  }))
  for (let iteration = 0; iteration < 400; iteration++) {
    const gradient = weights.map(() => 0)
    for (const { x, y } of samples) {
      const error = evaluate(x) - y
      x.forEach((v, i) => {
        gradient[i] += error * v
      })
    }
    weights.forEach((w, i) => {
      weights[i] -= 0.12 * (gradient[i] / samples.length + (i ? 0.025 * w : 0))
    })
  }
  const confusion: Model['confusion'] = [0, 0, 0, 0]
  for (const row of testing) {
    const predicted = evaluate(vector(row)) >= 0.5
    const actual = row.result?.status === 'Fail'
    confusion[Number(actual) * 2 + Number(predicted)]++
  }
  const [tn, fp, fn, tp] = confusion
  return {
    training: training.length,
    testing: testing.length,
    testTerm: value(testing[0].term, 'name'),
    accuracy: (tn + tp) / testing.length,
    precision: tp + fp ? tp / (tp + fp) : null,
    recall: tp + fn ? tp / (tp + fn) : null,
    f1: 2 * tp + fp + fn ? (2 * tp) / (2 * tp + fp + fn) : null,
    confusion,
    influences: featureNames
      .map((name, i) => ({ name, weight: Math.abs(weights[i + 1]) }))
      .sort((a, b) => b.weight - a.weight)
      .slice(0, 3)
      .map((item) => item.name),
    predict: (row) =>
      row.attendance === null && row.average === null
        ? null
        : evaluate(vector(row)),
  }
}

export function warningDetails(data: Dataset, semesterId?: string) {
  return data.warnings
    .flatMap((warning) => {
      const risk = lookup(data.risks, warning.riskId)
      const enrollment = lookup(data.enrollments, risk?.enrollmentId)
      const student = lookup(data.students, enrollment?.studentId)
      const offering = lookup(data.offerings, enrollment?.offeringId)
      const course = lookup(data.courses, offering?.courseId)
      if (
        !risk ||
        !enrollment ||
        !student ||
        !offering ||
        !course ||
        (semesterId && offering.semesterId !== semesterId)
      )
        return []
      return [{ warning, risk, enrollment, student, offering, course }]
    })
    .sort(
      (a, b) =>
        value(b.warning, 'date').localeCompare(value(a.warning, 'date')) ||
        Number(b.risk.score) - Number(a.risk.score),
    )
}
