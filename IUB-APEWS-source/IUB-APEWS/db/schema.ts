import { sql } from 'drizzle-orm'
import {
  boolean,
  check,
  date,
  index,
  integer,
  pgEnum,
  pgTable,
  real,
  text,
  timestamp,
  unique,
} from 'drizzle-orm/pg-core'

const id = () =>
  text('id')
    .primaryKey()
    .default(sql`gen_random_uuid()::text`)
const created = () =>
  timestamp('created_at', { withTimezone: true, mode: 'string' })
    .notNull()
    .defaultNow()

export const termStatus = pgEnum('term_status', ['Planned', 'Active', 'Closed'])
export const studentStatus = pgEnum('student_status', [
  'Active',
  'On leave',
  'Graduated',
  'Withdrawn',
])
export const enrolStatus = pgEnum('enrollment_status', [
  'Enrolled',
  'Completed',
  'Withdrawn',
])
export const attendanceStatus = pgEnum('attendance_status', [
  'Present',
  'Absent',
  'Late',
  'Excused',
])
export const assessmentType = pgEnum('assessment_type', [
  'Quiz',
  'Assignment',
  'Presentation / Seminar',
  'Class participation',
  'Midterm',
  'Final',
])
export const markStatus = pgEnum('mark_status', ['Pass', 'Fail', 'Incomplete'])
export const riskLevel = pgEnum('risk_level', ['Low', 'Medium', 'High'])
export const warningStatus = pgEnum('warning_status', [
  'Open',
  'In review',
  'Resolved',
])
export const interventionStatus = pgEnum('intervention_status', [
  'Planned',
  'In progress',
  'Completed',
])
export const roles = pgEnum('academic_role', [
  'admin',
  'teacher',
  'advisor',
  'student',
])
export const ruleNames = pgEnum('academic_rule', [
  'Attendance threshold',
  'Performance threshold',
  'CGPA threshold',
  'Attendance weight',
  'Performance weight',
  'CGPA weight',
  'Trend weight',
  'Medium risk boundary',
  'High risk boundary',
])

export const faculties = pgTable('faculties', {
  id: id(),
  name: text('name').notNull().unique(),
})
export const departments = pgTable(
  'departments',
  {
    id: id(),
    name: text('name').notNull().unique(),
    facultyId: text('faculty_id')
      .notNull()
      .references(() => faculties.id),
    campus: text('campus').notNull(),
  },
  (t) => [index('department_faculty_idx').on(t.facultyId)],
)
export const programs = pgTable(
  'programs',
  {
    id: id(),
    name: text('name').notNull(),
    departmentId: text('department_id')
      .notNull()
      .references(() => departments.id),
    degreeLevel: text('degree_level').notNull(),
    duration: integer('duration_years').notNull(),
  },
  (t) => [
    unique().on(t.departmentId, t.name),
    check('program_duration_check', sql`${t.duration} between 1 and 10`),
  ],
)
export const students = pgTable(
  'students',
  {
    id: id(),
    rollNo: text('roll_no').notNull().unique(),
    name: text('name').notNull(),
    email: text('email').notNull().unique(),
    programId: text('program_id')
      .notNull()
      .references(() => programs.id),
    semester: integer('semester_number').notNull(),
    status: studentStatus('status').notNull(),
  },
  (t) => [
    index('student_program_idx').on(t.programId),
    check('student_semester_check', sql`${t.semester} between 1 and 20`),
  ],
)
export const teachers = pgTable(
  'teachers',
  {
    id: id(),
    name: text('name').notNull(),
    email: text('email').notNull().unique(),
    departmentId: text('department_id')
      .notNull()
      .references(() => departments.id),
    designation: text('designation').notNull(),
  },
  (t) => [index('teacher_department_idx').on(t.departmentId)],
)
export const courses = pgTable(
  'courses',
  {
    id: id(),
    code: text('code').notNull().unique(),
    name: text('name').notNull(),
    creditHours: integer('credit_hours').notNull(),
    departmentId: text('department_id')
      .notNull()
      .references(() => departments.id),
  },
  (t) => [
    index('course_department_idx').on(t.departmentId),
    check('course_credits_check', sql`${t.creditHours} between 1 and 12`),
  ],
)
export const semesters = pgTable(
  'semesters',
  {
    id: id(),
    name: text('name').notNull(),
    academicYear: text('academic_year').notNull(),
    startDate: date('start_date').notNull(),
    endDate: date('end_date').notNull(),
    status: termStatus('status').notNull(),
  },
  (t) => [
    unique().on(t.name, t.academicYear),
    check('semester_dates_check', sql`${t.startDate} < ${t.endDate}`),
  ],
)
export const offerings = pgTable(
  'course_offerings',
  {
    id: id(),
    courseId: text('course_id')
      .notNull()
      .references(() => courses.id),
    semesterId: text('semester_id')
      .notNull()
      .references(() => semesters.id),
    teacherId: text('teacher_id')
      .notNull()
      .references(() => teachers.id),
  },
  (t) => [
    unique().on(t.courseId, t.semesterId),
    index('offering_teacher_idx').on(t.teacherId, t.semesterId),
  ],
)
export const enrollments = pgTable(
  'enrollments',
  {
    id: id(),
    studentId: text('student_id')
      .notNull()
      .references(() => students.id),
    offeringId: text('offering_id')
      .notNull()
      .references(() => offerings.id),
    status: enrolStatus('status').notNull(),
  },
  (t) => [
    unique().on(t.offeringId, t.studentId),
    index('enrollment_student_idx').on(t.studentId),
  ],
)
export const sessions = pgTable(
  'attendance_sessions',
  {
    id: id(),
    offeringId: text('offering_id')
      .notNull()
      .references(() => offerings.id),
    sessionDate: date('session_date').notNull(),
    title: text('title').notNull(),
  },
  (t) => [unique().on(t.offeringId, t.sessionDate, t.title)],
)
export const attendance = pgTable(
  'attendance_records',
  {
    id: id(),
    sessionId: text('session_id')
      .notNull()
      .references(() => sessions.id),
    enrollmentId: text('enrollment_id')
      .notNull()
      .references(() => enrollments.id),
    status: attendanceStatus('status').notNull(),
  },
  (t) => [
    unique().on(t.sessionId, t.enrollmentId),
    index('attendance_enrollment_idx').on(t.enrollmentId),
  ],
)
export const assessments = pgTable(
  'assessments',
  {
    id: id(),
    offeringId: text('offering_id')
      .notNull()
      .references(() => offerings.id),
    type: assessmentType('type').notNull(),
    title: text('title').notNull(),
    assessmentDate: date('assessment_date').notNull(),
    totalMarks: real('total_marks').notNull(),
    weightage: real('weightage').notNull(),
  },
  (t) => [
    unique().on(t.offeringId, t.title),
    check(
      'assessment_marks_check',
      sql`${t.totalMarks} > 0 and ${t.totalMarks} <= 1000 and ${t.weightage} between 0 and 100`,
    ),
  ],
)
export const marks = pgTable(
  'assessment_results',
  {
    id: id(),
    assessmentId: text('assessment_id')
      .notNull()
      .references(() => assessments.id),
    enrollmentId: text('enrollment_id')
      .notNull()
      .references(() => enrollments.id),
    obtainedMarks: real('obtained_marks').notNull(),
  },
  (t) => [
    unique().on(t.assessmentId, t.enrollmentId),
    index('mark_enrollment_idx').on(t.enrollmentId),
    check('mark_nonnegative_check', sql`${t.obtainedMarks} between 0 and 1000`),
  ],
)
export const semesterResults = pgTable(
  'semester_results',
  {
    id: id(),
    studentId: text('student_id')
      .notNull()
      .references(() => students.id),
    semesterId: text('semester_id')
      .notNull()
      .references(() => semesters.id),
    sgpa: real('sgpa').notNull(),
    cgpa: real('cgpa').notNull(),
    failedCourses: integer('failed_courses').notNull(),
    status: markStatus('status').notNull(),
  },
  (t) => [
    unique().on(t.studentId, t.semesterId),
    check(
      'semester_result_check',
      sql`${t.sgpa} between 0 and 4 and ${t.cgpa} between 0 and 4 and ${t.failedCourses} between 0 and 50`,
    ),
  ],
)
export const courseResults = pgTable(
  'course_results',
  {
    id: id(),
    enrollmentId: text('enrollment_id')
      .notNull()
      .unique()
      .references(() => enrollments.id),
    totalMarks: real('total_marks').notNull(),
    grade: text('grade').notNull(),
    gradePoint: real('grade_point').notNull(),
    status: markStatus('status').notNull(),
  },
  (t) => [
    check(
      'course_result_check',
      sql`${t.totalMarks} between 0 and 100 and ${t.gradePoint} between 0 and 4`,
    ),
  ],
)
export const rules = pgTable(
  'academic_rules',
  {
    id: id(),
    name: ruleNames('rule_name').notNull(),
    threshold: real('threshold').notNull(),
    programId: text('program_id').references(() => programs.id),
    effectiveFrom: date('effective_from').notNull(),
    effectiveTo: date('effective_to'),
    active: boolean('active').notNull().default(true),
  },
  (t) => [
    index('academic_rules_lookup_idx').on(t.name, t.programId, t.effectiveFrom),
    check(
      'academic_rule_dates_check',
      sql`${t.effectiveTo} is null or ${t.effectiveFrom} <= ${t.effectiveTo}`,
    ),
    check(
      'academic_rule_threshold_check',
      sql`${t.threshold} between 0 and (case when ${t.name} = 'CGPA threshold' then 4 else 100 end)`,
    ),
  ],
)
export const advisorLinks = pgTable(
  'advisor_assignments',
  {
    id: id(),
    teacherId: text('teacher_id')
      .notNull()
      .references(() => teachers.id),
    studentId: text('student_id')
      .notNull()
      .references(() => students.id),
  },
  (t) => [
    unique().on(t.teacherId, t.studentId),
    index('advisor_student_idx').on(t.studentId),
  ],
)
export const accounts = pgTable(
  'academic_accounts',
  {
    id: id(),
    identityId: text('identity_id').notNull().unique(),
    name: text('name').notNull(),
    role: roles('role').notNull(),
    teacherId: text('teacher_id').references(() => teachers.id),
    studentId: text('student_id').references(() => students.id),
    active: boolean('active').notNull().default(true),
  },
  (t) => [
    check(
      'account_scope_check',
      sql`
    (${t.role} = 'admin' and ${t.teacherId} is null and ${t.studentId} is null)
    or (${t.role} in ('teacher', 'advisor') and ${t.teacherId} is not null and ${t.studentId} is null)
    or (${t.role} = 'student' and ${t.studentId} is not null and ${t.teacherId} is null)
  `,
    ),
  ],
)
export const risks = pgTable(
  'risk_assessments',
  {
    id: id(),
    enrollmentId: text('enrollment_id')
      .notNull()
      .unique()
      .references(() => enrollments.id),
    score: real('risk_score').notNull(),
    level: riskLevel('risk_level').notNull(),
    probability: real('failure_probability'),
    factors: text('factors').notNull(),
    createdAt: created(),
  },
  (t) => [
    check(
      'risk_range_check',
      sql`${t.score} between 0 and 100 and (${t.probability} is null or ${t.probability} between 0 and 1)`,
    ),
  ],
)
export const warnings = pgTable(
  'early_warnings',
  {
    id: id(),
    riskId: text('risk_id')
      .notNull()
      .unique()
      .references(() => risks.id),
    type: text('warning_type').notNull(),
    severity: riskLevel('severity').notNull(),
    message: text('message').notNull(),
    status: warningStatus('status').notNull().default('Open'),
    date: date('issued_on')
      .notNull()
      .default(sql`current_date`),
  },
  (t) => [index('warning_status_idx').on(t.status)],
)
export const interventions = pgTable(
  'interventions',
  {
    id: id(),
    warningId: text('warning_id')
      .notNull()
      .references(() => warnings.id),
    advisorId: text('advisor_id')
      .notNull()
      .references(() => teachers.id),
    action: text('action_taken').notNull(),
    followUp: date('follow_up_date').notNull(),
    outcome: text('outcome'),
    status: interventionStatus('status').notNull(),
    studentNote: text('student_note'),
    createdAt: created(),
  },
  (t) => [
    index('intervention_warning_idx').on(t.warningId),
    index('intervention_followup_idx').on(t.followUp, t.status),
  ],
)
export const audit = pgTable(
  'audit_logs',
  {
    id: id(),
    userId: text('user_id').notNull(),
    action: text('action').notNull(),
    tableName: text('table_name').notNull(),
    recordId: text('record_id').notNull(),
    timestamp: timestamp('timestamp', { withTimezone: true, mode: 'string' })
      .notNull()
      .defaultNow(),
  },
  (t) => [index('audit_timestamp_idx').on(t.timestamp)],
)
