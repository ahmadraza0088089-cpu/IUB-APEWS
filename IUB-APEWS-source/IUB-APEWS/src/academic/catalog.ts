export const keys = [
  'faculties',
  'departments',
  'programs',
  'students',
  'teachers',
  'courses',
  'semesters',
  'offerings',
  'enrollments',
  'sessions',
  'attendance',
  'assessments',
  'marks',
  'semesterResults',
  'courseResults',
  'rules',
  'advisorLinks',
  'accounts',
  'risks',
  'warnings',
  'interventions',
  'audit',
] as const
export type Collection = (typeof keys)[number]
export type Role = 'admin' | 'teacher' | 'advisor' | 'student'
export type Level = 'Low' | 'Medium' | 'High'
export type Cell = string | number | boolean | null | undefined
export type Row = { id: string } & Record<string, Cell>
export type Dataset = Record<Collection, Row[]>
export type Actor = {
  id: string
  name: string
  role: Role
  teacherId?: string
  studentId?: string
  via?: 'team' | 'identity'
}

export const roleLabel: Record<Role, string> = {
  admin: 'Administrator',
  teacher: 'Teacher',
  advisor: 'Academic advisor',
  student: 'Student',
}
export const assessmentTypes = [
  'Quiz',
  'Assignment',
  'Presentation / Seminar',
  'Class participation',
  'Midterm',
  'Final',
] as const
export const ruleNames = [
  'Attendance threshold',
  'Performance threshold',
  'CGPA threshold',
  'Attendance weight',
  'Performance weight',
  'CGPA weight',
  'Trend weight',
  'Medium risk boundary',
  'High risk boundary',
] as const
export const ruleDefaults: Record<(typeof ruleNames)[number], number> = {
  'Attendance threshold': 80,
  'Performance threshold': 50,
  'CGPA threshold': 2.5,
  'Attendance weight': 30,
  'Performance weight': 30,
  'CGPA weight': 20,
  'Trend weight': 20,
  'Medium risk boundary': 35,
  'High risk boundary': 55,
}
export type Field = {
  key: string
  label: string
  type:
    | 'text'
    | 'long'
    | 'email'
    | 'number'
    | 'date'
    | 'select'
    | 'boolean'
    | 'reference'
    | 'identity'
  options?: readonly string[]
  relation?: Collection
  optional?: boolean
  min?: number
  max?: number
  integer?: boolean
  fixed?: boolean
  default?: Cell
}
const field = (
  key: string,
  label: string,
  type: Field['type'] = 'text',
  extras: Partial<Field> = {},
): Field => ({ key, label, type, ...extras })
const ref = (
  key: string,
  label: string,
  relation: Collection,
  extras: Partial<Field> = {},
) => field(key, label, 'reference', { relation, ...extras })
const num = (
  key: string,
  label: string,
  min: number,
  max: number,
  integer = false,
  defaultValue?: number,
) => field(key, label, 'number', { min, max, integer, default: defaultValue })
const choice = (
  key: string,
  label: string,
  options: readonly string[],
  defaultValue?: string,
) => field(key, label, 'select', { options, default: defaultValue })
const outcome = () =>
  choice('status', 'Result status', ['Pass', 'Fail', 'Incomplete'], 'Pass')
const fixed = { fixed: true }
type Definition = {
  title: string
  singular: string
  fields: Field[]
  columns: string[]
}
const define = (
  title: string,
  singular: string,
  fields: Field[],
  columns: string[] = fields.slice(0, 5).map((f) => f.key),
): Definition => ({ title, singular, fields, columns })

export const catalog: Record<Collection, Definition> = {
  faculties: define('Faculties', 'faculty', [field('name', 'Faculty name')]),
  departments: define('Departments', 'department', [
    field('name', 'Department name'),
    ref('facultyId', 'Faculty', 'faculties'),
    field('campus', 'Campus'),
  ]),
  programs: define('Programs', 'program', [
    field('name', 'Program name'),
    ref('departmentId', 'Department', 'departments'),
    field('degreeLevel', 'Degree level'),
    num('duration', 'Duration (years)', 1, 10, true),
  ]),
  students: define(
    'Students',
    'student',
    [
      field('name', 'Student name'),
      field('rollNo', 'Roll number'),
      field('email', 'Email', 'email'),
      ref('programId', 'Program', 'programs'),
      num('semester', 'Semester number', 1, 20, true),
      choice(
        'status',
        'Status',
        ['Active', 'On leave', 'Graduated', 'Withdrawn'],
        'Active',
      ),
    ],
    ['name', 'rollNo', 'programId', 'semester', 'status'],
  ),
  teachers: define('Faculty members', 'faculty member', [
    field('name', 'Full name'),
    field('email', 'Email', 'email'),
    ref('departmentId', 'Department', 'departments'),
    field('designation', 'Designation'),
  ]),
  courses: define('Courses', 'course', [
    field('code', 'Course code'),
    field('name', 'Course name'),
    ref('departmentId', 'Department', 'departments'),
    num('creditHours', 'Credit hours', 1, 12, true, 3),
  ]),
  semesters: define('Semesters', 'semester', [
    field('name', 'Semester name'),
    field('academicYear', 'Academic year'),
    field('startDate', 'Start date', 'date'),
    field('endDate', 'End date', 'date'),
    choice('status', 'Status', ['Planned', 'Active', 'Closed'], 'Planned'),
  ]),
  offerings: define('Course offerings', 'course offering', [
    ref('courseId', 'Course', 'courses', fixed),
    ref('semesterId', 'Semester', 'semesters', fixed),
    ref('teacherId', 'Teacher', 'teachers'),
  ]),
  enrollments: define('Enrollments', 'enrollment', [
    ref('studentId', 'Student', 'students', fixed),
    ref('offeringId', 'Course offering', 'offerings', fixed),
    choice(
      'status',
      'Status',
      ['Enrolled', 'Completed', 'Withdrawn'],
      'Enrolled',
    ),
  ]),
  sessions: define('Attendance sessions', 'session', [
    ref('offeringId', 'Course offering', 'offerings', fixed),
    field('title', 'Session title'),
    field('sessionDate', 'Session date', 'date'),
  ]),
  attendance: define('Attendance records', 'attendance record', [
    ref('sessionId', 'Session', 'sessions', fixed),
    ref('enrollmentId', 'Student enrollment', 'enrollments', fixed),
    choice(
      'status',
      'Status',
      ['Present', 'Absent', 'Late', 'Excused'],
      'Present',
    ),
  ]),
  assessments: define('Assessments', 'assessment', [
    field('title', 'Assessment title'),
    ref('offeringId', 'Course offering', 'offerings', fixed),
    choice('type', 'Assessment type', assessmentTypes),
    field('assessmentDate', 'Assessment date', 'date'),
    num('totalMarks', 'Total marks', 0.01, 1000),
    num('weightage', 'Weight (%)', 0, 100),
  ]),
  marks: define('Assessment results', 'assessment result', [
    ref('assessmentId', 'Assessment', 'assessments', fixed),
    ref('enrollmentId', 'Student enrollment', 'enrollments', fixed),
    num('obtainedMarks', 'Obtained marks', 0, 1000),
  ]),
  semesterResults: define('Semester results', 'semester result', [
    ref('studentId', 'Student', 'students', fixed),
    ref('semesterId', 'Semester', 'semesters', fixed),
    num('sgpa', 'SGPA', 0, 4),
    num('cgpa', 'CGPA', 0, 4),
    num('failedCourses', 'Failed courses', 0, 50, true, 0),
    outcome(),
  ]),
  courseResults: define('Course results', 'course result', [
    ref('enrollmentId', 'Student enrollment', 'enrollments', fixed),
    num('totalMarks', 'Course total (%)', 0, 100),
    field('grade', 'Grade'),
    num('gradePoint', 'Grade point', 0, 4),
    outcome(),
  ]),
  rules: define('Academic rules', 'academic rule', [
    choice('name', 'Rule', ruleNames),
    num('threshold', 'Value', 0, 100),
    ref('programId', 'Program (optional)', 'programs', { optional: true }),
    field('effectiveFrom', 'Effective from', 'date'),
    field('effectiveTo', 'Effective to', 'date', { optional: true }),
    field('active', 'Active', 'boolean', { default: true }),
  ]),
  advisorLinks: define('Advisor assignments', 'advisor assignment', [
    ref('teacherId', 'Advisor', 'teachers'),
    ref('studentId', 'Advisee', 'students'),
  ]),
  accounts: define(
    'User access',
    'access record',
    [
      field('identityId', 'Identity account', 'identity', fixed),
      field('name', 'Display name'),
      choice('role', 'Role', Object.keys(roleLabel)),
      ref('teacherId', 'Staff record', 'teachers', { optional: true }),
      ref('studentId', 'Student record', 'students', { optional: true }),
      field('active', 'Active', 'boolean', { default: true }),
    ],
    ['name', 'role', 'teacherId', 'studentId', 'active'],
  ),
  risks: define('Risk assessments', 'risk assessment', [
    ref('enrollmentId', 'Student enrollment', 'enrollments'),
    num('score', 'Risk score', 0, 100),
    field('level', 'Risk level'),
    num('probability', 'Estimated failure probability', 0, 1),
    field('factors', 'Risk factors'),
  ]),
  warnings: define('Early warnings', 'warning', [
    ref('riskId', 'Student enrollment', 'risks'),
    field('severity', 'Severity'),
    field('message', 'Reason'),
    field('status', 'Status'),
    field('date', 'Issued on', 'date'),
  ]),
  interventions: define(
    'Interventions',
    'intervention',
    [
      ref('warningId', 'Warning', 'warnings', fixed),
      ref('advisorId', 'Advisor', 'teachers', fixed),
      field('action', 'Action taken', 'long'),
      field('followUp', 'Follow-up date', 'date'),
      choice(
        'status',
        'Status',
        ['Planned', 'In progress', 'Completed'],
        'Planned',
      ),
      field('outcome', 'Outcome', 'long', { optional: true }),
      field('studentNote', 'Student-facing note', 'long', { optional: true }),
    ],
    ['warningId', 'advisorId', 'action', 'followUp', 'status'],
  ),
  audit: define('Audit log', 'audit event', [
    field('timestamp', 'Timestamp'),
    field('action', 'Action'),
    field('tableName', 'Table'),
    field('recordId', 'Record ID'),
    field('userId', 'Actor'),
  ]),
}

export const emptyDataset = (): Dataset =>
  Object.fromEntries(keys.map((key) => [key, []])) as unknown as Dataset
export const value = (row: Row | undefined, key: string) =>
  String(row?.[key] ?? '')
export const number = (row: Row | undefined, key: string): number | null =>
  typeof row?.[key] === 'number' ? (row[key] as number) : null
export const lookup = (rows: Row[], input: Cell) =>
  rows.find((row) => row.id === input)
export const termLabel = (row?: Row) =>
  row ? value(row, 'name') : 'All semesters'
export function rowLabel(data: Dataset, key: Collection, row?: Row): string {
  if (!row) return '—'
  if (key === 'courses') return [row.code, row.name].join(' · ')
  if (key === 'students') return value(row, 'name')
  if (key === 'offerings')
    return `${rowLabel(data, 'courses', lookup(data.courses, row.courseId))} · ${termLabel(lookup(data.semesters, row.semesterId))}`
  if (key === 'enrollments')
    return `${rowLabel(data, 'students', lookup(data.students, row.studentId))} · ${value(lookup(data.courses, lookup(data.offerings, row.offeringId)?.courseId), 'code')} · ${termLabel(lookup(data.semesters, lookup(data.offerings, row.offeringId)?.semesterId))}`
  if (key === 'assessments' || key === 'sessions')
    return `${row.title} · ${value(lookup(data.courses, lookup(data.offerings, row.offeringId)?.courseId), 'code')} · ${termLabel(lookup(data.semesters, lookup(data.offerings, row.offeringId)?.semesterId))}`
  if (key === 'risks')
    return rowLabel(
      data,
      'enrollments',
      lookup(data.enrollments, row.enrollmentId),
    )
  if (key === 'warnings')
    return rowLabel(data, 'risks', lookup(data.risks, row.riskId))
  return String(row.name ?? row.title ?? row.id)
}
