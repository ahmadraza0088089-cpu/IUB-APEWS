import { describe, expect, it } from 'vitest'
import { performance, scoreRisk, trainModel } from './analytics'
import { demoAccounts, demoData } from './demo'
import { scopeDataset } from './scope'

describe('academic risk', () => {
  it('uses recorded attendance and explains a low-attendance case', () => {
    const row = performance(demoData).find(
      (item) => item.enrollment.id === 'e-3-0-0',
    )!
    expect(row.attendance).toBeCloseTo((9 / 13) * 100)
    expect(row.midterm).toBeCloseTo(43)
    expect(row.previousCgpa).toBe(2.18)
    expect(scoreRisk(row, demoData, '2026-11-23')?.factors).toContain(
      'Attendance 69%',
    )
  })

  it('evaluates on the latest eligible closed term and reconciles its outcomes', () => {
    const result = trainModel(performance(demoData, true), '2026-09-07')!
    expect(result.testTerm).toBe('Spring 2026')
    expect(result.training).toBe(384)
    expect(result.testing).toBe(192)
    expect(result.confusion.reduce((sum, count) => sum + count, 0)).toBe(
      result.testing,
    )
  })
})

describe('academic access scope', () => {
  it('limits students to their own enrollments and public follow-up notes', () => {
    const data = scopeDataset(demoData, demoAccounts.student)
    expect(data.students.map((row) => row.id)).toEqual(['s-0'])
    expect(data.enrollments.every((row) => row.studentId === 's-0')).toBe(true)
    expect(data.interventions.length).toBeGreaterThan(0)
    expect(
      data.interventions.every(
        (row) => row.studentNote && !row.action && !row.outcome,
      ),
    ).toBe(true)
    expect(data.audit).toHaveLength(0)
    expect(data.accounts).toHaveLength(0)
  })

  it('removes other teachers’ offerings and keeps advisor notes out of the teacher view', () => {
    const data = scopeDataset(demoData, demoAccounts.teacher)
    expect(data.offerings.length).toBeGreaterThan(0)
    expect(data.offerings.every((row) => row.teacherId === 't-0')).toBe(true)
    expect(data.interventions).toHaveLength(0)
  })
})
