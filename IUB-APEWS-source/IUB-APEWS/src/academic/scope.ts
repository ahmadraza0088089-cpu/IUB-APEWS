import { type Actor, type Dataset, emptyDataset, value } from './catalog'

export function scopeDataset(data: Dataset, actor: Actor): Dataset {
  if (actor.role === 'admin') return data
  const scoped = emptyDataset()
  const teacher = actor.role === 'teacher'
  const student = actor.role === 'student'
  const assignments = data.advisorLinks.filter(
    (link) => link.teacherId === actor.teacherId,
  )
  const people = new Set(
    student
      ? [actor.studentId]
      : assignments.map((link) => value(link, 'studentId')),
  )
  const teaching = new Set(
    data.offerings
      .filter((offering) => offering.teacherId === actor.teacherId)
      .map((offering) => offering.id),
  )
  scoped.enrollments = data.enrollments.filter((row) =>
    teacher
      ? teaching.has(value(row, 'offeringId'))
      : people.has(value(row, 'studentId')),
  )
  const enrollmentIds = new Set(scoped.enrollments.map((row) => row.id))
  const offeringIds = teacher
    ? teaching
    : new Set(scoped.enrollments.map((row) => value(row, 'offeringId')))
  const studentIds = teacher
    ? new Set(scoped.enrollments.map((row) => value(row, 'studentId')))
    : people
  scoped.students = data.students
    .filter((row) => studentIds.has(row.id))
    .map((row) => (teacher ? { ...row, email: undefined } : row))
  scoped.offerings = data.offerings.filter((row) => offeringIds.has(row.id))
  const courseIds = new Set(
    scoped.offerings.map((row) => value(row, 'courseId')),
  )
  scoped.courses = data.courses.filter((row) => courseIds.has(row.id))
  scoped.semesters = data.semesters
  const teacherIds = new Set([
    actor.teacherId,
    ...scoped.offerings.map((row) => value(row, 'teacherId')),
  ])
  scoped.teachers = data.teachers
    .filter((row) => teacherIds.has(row.id))
    .map((row) => ({ ...row, email: undefined }))
  const programIds = new Set(
    scoped.students.map((row) => value(row, 'programId')),
  )
  scoped.programs = data.programs.filter((row) => programIds.has(row.id))
  const departmentIds = new Set(
    [...scoped.programs, ...scoped.courses].map((row) =>
      value(row, 'departmentId'),
    ),
  )
  scoped.departments = data.departments.filter((row) =>
    departmentIds.has(row.id),
  )
  scoped.rules = data.rules.filter(
    (row) => !row.programId || programIds.has(value(row, 'programId')),
  )
  scoped.sessions = data.sessions.filter((row) =>
    offeringIds.has(value(row, 'offeringId')),
  )
  scoped.attendance = data.attendance.filter((row) =>
    enrollmentIds.has(value(row, 'enrollmentId')),
  )
  scoped.assessments = data.assessments.filter((row) =>
    offeringIds.has(value(row, 'offeringId')),
  )
  scoped.marks = data.marks.filter((row) =>
    enrollmentIds.has(value(row, 'enrollmentId')),
  )
  scoped.semesterResults = data.semesterResults.filter((row) =>
    studentIds.has(value(row, 'studentId')),
  )
  scoped.courseResults = data.courseResults.filter((row) =>
    enrollmentIds.has(value(row, 'enrollmentId')),
  )
  scoped.risks = data.risks.filter((row) =>
    enrollmentIds.has(value(row, 'enrollmentId')),
  )
  const riskIds = new Set(scoped.risks.map((row) => row.id))
  scoped.warnings = data.warnings.filter((row) =>
    riskIds.has(value(row, 'riskId')),
  )
  const warningIds = new Set(scoped.warnings.map((row) => row.id))
  if (!teacher) {
    scoped.interventions = data.interventions.filter((row) =>
      warningIds.has(value(row, 'warningId')),
    )
    if (student)
      scoped.interventions = scoped.interventions
        .filter((row) => row.studentNote)
        .map((row) => ({
          id: row.id,
          warningId: row.warningId,
          followUp: row.followUp,
          status: row.status,
          studentNote: row.studentNote,
        }))
  }
  scoped.advisorLinks = actor.role === 'advisor' ? assignments : []
  return scoped
}
