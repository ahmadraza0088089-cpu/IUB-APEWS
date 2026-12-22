import { performance, scoreRisk, trainModel, clip } from './analytics.ts'
import {
  emptyDataset,
  lookup,
  ruleDefaults,
  type Actor,
  type Role,
  value,
} from './catalog.ts'

export const demoAccounts: Record<Role, Actor> = {
  admin: { id: 'demo-admin', name: 'Academic Affairs', role: 'admin' },
  teacher: {
    id: 'demo-teacher',
    name: 'Dr. Sara Malik',
    role: 'teacher',
    teacherId: 't-0',
  },
  advisor: {
    id: 'demo-advisor',
    name: 'Ms. Hina Javed',
    role: 'advisor',
    teacherId: 't-1',
  },
  student: {
    id: 'demo-student',
    name: 'Ayesha Khan',
    role: 'student',
    studentId: 's-0',
  },
}

const firstNames = [
  'Ayesha',
  'Muhammad',
  'Fatima',
  'Hassan',
  'Maham',
  'Ali',
  'Zainab',
  'Usman',
  'Hira',
  'Hamza',
  'Maryam',
  'Bilal',
  'Noor',
  'Fahad',
  'Iqra',
  'Saad',
  'Sidra',
  'Ibrahim',
  'Amna',
  'Abdullah',
  'Sana',
  'Ahmad',
  'Anum',
  'Taha',
]
const surnames = [
  'Khan',
  'Raza',
  'Iqbal',
  'Ahmed',
  'Shah',
  'Hussain',
  'Malik',
  'Akram',
]
const round = (n: number, decimals = 1) => Number(n.toFixed(decimals))
const iso = (n: number) => new Date(n).toISOString().slice(0, 10)
const days = 86400000
const issued = '2026-11-23'

export function createDemo() {
  let state = 8057
  const random = () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0
    return state / 4294967296
  }
  const data = emptyDataset()
  data.faculties = [
    { id: 'f-0', name: 'Faculty of Computing' },
    { id: 'f-1', name: 'Faculty of Sciences' },
    { id: 'f-2', name: 'Faculty of Management Sciences' },
  ]
  const departments = [
    'Computer Science',
    'Information Technology',
    'Mathematics',
    'Management Sciences',
  ]
  const courseNames = [
    ['CS-301', 'Database Management Systems'],
    ['CS-303', 'Data Structures'],
    ['IT-205', 'Web Technologies'],
    ['IT-315', 'Information Systems'],
    ['MTH-201', 'Probability & Statistics'],
    ['MTH-204', 'Linear Algebra'],
    ['MGT-201', 'Principles of Management'],
    ['MGT-223', 'Business Analytics'],
  ]
  const teacherNames = [
    'Dr. Sara Malik',
    'Ms. Hina Javed',
    'Mr. Omar Farooq',
    'Dr. Nadia Aslam',
    'Dr. Khalid Abbas',
    'Ms. Amina Qureshi',
    'Dr. Danish Rehman',
    'Ms. Rabia Ashraf',
  ]
  departments.forEach((name, i) => {
    data.departments.push({
      id: `d-${i}`,
      name,
      facultyId: `f-${Math.max(0, i - 1)}`,
      campus: 'Baghdad-ul-Jadeed Campus',
    })
    data.programs.push({
      id: `p-${i}`,
      name: i === 3 ? 'BBA' : `BS ${name}`,
      departmentId: `d-${i}`,
      degreeLevel: 'Undergraduate',
      duration: 4,
    })
  })
  courseNames.forEach(([code, name], i) => {
    const departmentId = `d-${Math.floor(i / 2)}`
    data.courses.push({
      id: `c-${i}`,
      code,
      name,
      creditHours: i === 1 ? 4 : 3,
      departmentId,
    })
    data.teachers.push({
      id: `t-${i}`,
      name: teacherNames[i],
      departmentId,
      email: `lecturer${i + 1}@iub.example`,
      designation: i % 2 ? 'Lecturer & advisor' : 'Assistant professor',
    })
  })
  data.semesters = [
    {
      id: 'term-0',
      name: 'Spring 2025',
      academicYear: '2024–25',
      startDate: '2025-02-03',
      endDate: '2025-06-06',
      status: 'Closed',
    },
    {
      id: 'term-1',
      name: 'Fall 2025',
      academicYear: '2025–26',
      startDate: '2025-09-01',
      endDate: '2025-12-30',
      status: 'Closed',
    },
    {
      id: 'term-2',
      name: 'Spring 2026',
      academicYear: '2025–26',
      startDate: '2026-02-02',
      endDate: '2026-06-05',
      status: 'Closed',
    },
    {
      id: 'term-3',
      name: 'Fall 2026',
      academicYear: '2026–27',
      startDate: '2026-09-07',
      endDate: '2026-12-24',
      status: 'Active',
    },
  ]
  Object.entries(ruleDefaults).forEach(([name, threshold], i) => {
    data.rules.push({
      id: `rule-${i}`,
      name,
      threshold,
      programId: null,
      effectiveFrom: '2024-09-01',
      effectiveTo: null,
      active: true,
    })
  })
  data.semesters.forEach((term, t) => {
    const start = Date.parse(value(term, 'startDate'))
    data.courses.forEach((course, c) => {
      const offeringId = `o-${t}-${c}`
      data.offerings.push({
        id: offeringId,
        courseId: course.id,
        semesterId: term.id,
        teacherId: `t-${c}`,
      })
      for (let k = 0; k < 13; k++) {
        data.sessions.push({
          id: `session-${t}-${c}-${k}`,
          offeringId,
          sessionDate: iso(start + (k * 5 + 1) * days),
          title: `Lecture ${k + 1}`,
        })
      }
      const definitions = [
        {
          title: 'Quiz 1',
          type: 'Quiz',
          day: 18,
          totalMarks: 20,
          weightage: 10,
        },
        {
          title: 'Assignment 1',
          type: 'Assignment',
          day: 35,
          totalMarks: 30,
          weightage: 15,
        },
        {
          title: 'Midterm examination',
          type: 'Midterm',
          day: 56,
          totalMarks: 50,
          weightage: 25,
        },
        {
          title: 'Final examination',
          type: 'Final',
          day: 98,
          totalMarks: 100,
          weightage: 50,
        },
      ]
      for (const [k, item] of definitions.entries()) {
        if (t === 3 && k === 3) continue
        const { day, ...assessment } = item
        data.assessments.push({
          id: `assessment-${t}-${c}-${k}`,
          offeringId,
          ...assessment,
          assessmentDate: iso(start + day * days),
        })
      }
    })
  })
  const size = 96
  for (let i = 0; i < size; i++) {
    const department = i % 4
    const block = Math.floor(i / 24)
    const member = i % 24
    const name = `${firstNames[member]} ${surnames[(member + block * 3) % surnames.length]}`
    const studentId = `s-${i}`
    data.students.push({
      id: studentId,
      name,
      rollNo: `IUB-23-${['CS', 'IT', 'MTH', 'MGT'][department]}-${String(i + 1).padStart(3, '0')}`,
      email: `student${i + 1}@iub.example`,
      programId: `p-${department}`,
      semester: 7,
      status: 'Active',
    })
    data.advisorLinks.push({
      id: `advice-${i}`,
      studentId,
      teacherId: `t-${department * 2 + 1}`,
    })
    const profile = i <= 3 ? 0.24 : 0.28 + 0.71 * random()
    let cumulative = 0
    for (let t = 0; t < 4; t++) {
      let points = 0
      let failures = 0
      const strength = clip(
        profile +
          (t === 0 ? -0.07 : t === 1 ? -0.025 : t === 2 ? 0.04 : 0.01) +
          (random() - 0.5) * 0.25,
        0.05,
        0.99,
      )
      for (let c = department * 2; c < department * 2 + 2; c++) {
        const enrollmentId = `e-${t}-${c}-${i}`
        const offeringId = `o-${t}-${c}`
        data.enrollments.push({
          id: enrollmentId,
          offeringId,
          studentId,
          status: t === 3 ? 'Enrolled' : 'Completed',
        })
        for (let k = 0; k < 13; k++) {
          const draw = random()
          let status =
            draw < 0.03
              ? 'Excused'
              : draw < 0.09
                ? 'Late'
                : draw < 0.56 + strength * 0.45
                  ? 'Present'
                  : 'Absent'
          if (t === 3 && i === 0 && c === 0)
            status = k < 9 ? 'Present' : 'Absent'
          data.attendance.push({
            id: `att-${t}-${c}-${i}-${k}`,
            enrollmentId,
            sessionId: `session-${t}-${c}-${k}`,
            status,
          })
        }
        let weighted = 0
        const totals = [20, 30, 50, 100]
        const weights = [0.1, 0.15, 0.25, 0.5]
        for (let k = 0; k < (t === 3 ? 3 : 4); k++) {
          let mark = clip(
            26 + 68 * strength + (random() - 0.5) * (k === 3 ? 36 : 28),
            15,
            100,
          )
          if (t === 3 && i === 0 && c === 0) mark = [42, 53, 43][k]
          weighted += mark * weights[k]
          data.marks.push({
            id: `mark-${t}-${c}-${i}-${k}`,
            enrollmentId,
            assessmentId: `assessment-${t}-${c}-${k}`,
            obtainedMarks: round((mark * totals[k]) / 100, 2),
          })
        }
        if (t < 3) {
          const grade =
            weighted < 50
              ? 'F'
              : weighted < 60
                ? 'C'
                : weighted < 70
                  ? 'B−'
                  : weighted < 80
                    ? 'B+'
                    : 'A'
          const gp = weighted < 50 ? 0 : clip((weighted - 45) / 10, 1, 4)
          points += gp
          failures += Number(grade === 'F')
          data.courseResults.push({
            id: `cr-${t}-${c}-${i}`,
            enrollmentId,
            totalMarks: round(weighted),
            grade,
            gradePoint: round(gp, 2),
            status: grade === 'F' ? 'Fail' : 'Pass',
          })
        }
      }
      if (t < 3) {
        const sgpa = i === 0 ? [2.52, 2.37, 1.65][t] : points / 2
        cumulative += sgpa
        data.semesterResults.push({
          id: `sr-${t}-${i}`,
          studentId,
          semesterId: `term-${t}`,
          sgpa: round(sgpa, 2),
          cgpa: round(cumulative / (t + 1), 2),
          failedCourses: failures,
          status: failures ? 'Fail' : 'Pass',
        })
      }
    }
  }
  const prior = performance(data, true)
  const earlyIndex = new Map(prior.map((row) => [row.enrollment.id, row]))
  const model = trainModel(prior, '2026-09-07')
  const risks = performance(data).filter((row) => row.term.id === 'term-3')
  for (const [i, row] of risks.entries()) {
    const risk = scoreRisk(row, data, issued)
    if (!risk) continue
    const riskId = `risk-${i}`
    const early = earlyIndex.get(row.enrollment.id)
    data.risks.push({
      id: riskId,
      enrollmentId: row.enrollment.id,
      ...risk,
      probability: early && model ? model.predict(early) : null,
      createdAt: issued + 'T08:00:00Z',
    })
    if (risk.level === 'Low') continue
    const warningId = `warning-${i}`
    data.warnings.push({
      id: warningId,
      riskId,
      type: 'Academic risk',
      severity: risk.level,
      message: risk.factors,
      date:
        row.student.id === 's-0'
          ? issued
          : iso(Date.parse(issued) - ((7 + i) % 9) * days),
      status: i % 11 === 0 ? 'In review' : i % 13 === 0 ? 'Resolved' : 'Open',
    })
    if (i % 11 === 0 || i % 13 === 0) {
      const link = data.advisorLinks.find(
        (item) => item.studentId === row.student.id,
      )
      data.interventions.push({
        id: `int-${i}`,
        warningId,
        advisorId: link?.teacherId,
        action: 'Reviewed class participation and agreed a weekly study plan.',
        followUp: '2026-12-03',
        status: i % 13 === 0 ? 'Completed' : 'In progress',
        outcome:
          i % 13 === 0 ? 'Student completed the first study session.' : null,
        studentNote:
          'Bring your study plan and recent quiz feedback to the next advising meeting.',
        createdAt: '2026-11-23T09:05:00Z',
      })
    }
  }
  const firstWarning = data.warnings[0]
  data.audit = [
    {
      id: 'log-0',
      userId: 'demo-admin',
      action: 'UPDATE',
      tableName: 'risk_assessments',
      recordId: value(lookup(data.risks, firstWarning?.riskId), 'id'),
      timestamp: '2026-11-23T08:00:00Z',
    },
    {
      id: 'log-1',
      userId: 'demo-advisor',
      action: 'INSERT',
      tableName: 'interventions',
      recordId: 'int-0',
      timestamp: '2026-11-23T09:05:00Z',
    },
  ]
  return data
}

export const demoData = createDemo()
