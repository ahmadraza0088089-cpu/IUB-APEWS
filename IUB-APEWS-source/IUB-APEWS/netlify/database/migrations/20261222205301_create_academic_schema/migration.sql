CREATE TYPE "assessment_type" AS ENUM('Quiz', 'Assignment', 'Presentation / Seminar', 'Class participation', 'Midterm', 'Final');--> statement-breakpoint
CREATE TYPE "attendance_status" AS ENUM('Present', 'Absent', 'Late', 'Excused');--> statement-breakpoint
CREATE TYPE "enrollment_status" AS ENUM('Enrolled', 'Completed', 'Withdrawn');--> statement-breakpoint
CREATE TYPE "intervention_status" AS ENUM('Planned', 'In progress', 'Completed');--> statement-breakpoint
CREATE TYPE "mark_status" AS ENUM('Pass', 'Fail', 'Incomplete');--> statement-breakpoint
CREATE TYPE "risk_level" AS ENUM('Low', 'Medium', 'High');--> statement-breakpoint
CREATE TYPE "academic_role" AS ENUM('admin', 'teacher', 'advisor', 'student');--> statement-breakpoint
CREATE TYPE "academic_rule" AS ENUM('Attendance threshold', 'Performance threshold', 'CGPA threshold', 'Attendance weight', 'Performance weight', 'CGPA weight', 'Trend weight', 'Medium risk boundary', 'High risk boundary');--> statement-breakpoint
CREATE TYPE "student_status" AS ENUM('Active', 'On leave', 'Graduated', 'Withdrawn');--> statement-breakpoint
CREATE TYPE "term_status" AS ENUM('Planned', 'Active', 'Closed');--> statement-breakpoint
CREATE TYPE "warning_status" AS ENUM('Open', 'In review', 'Resolved');--> statement-breakpoint
CREATE TABLE "academic_accounts" (
	"id" text PRIMARY KEY DEFAULT gen_random_uuid(),
	"identity_id" text NOT NULL UNIQUE,
	"name" text NOT NULL,
	"role" "academic_role" NOT NULL,
	"teacher_id" text,
	"student_id" text,
	"active" boolean DEFAULT true NOT NULL,
	CONSTRAINT "account_scope_check" CHECK (
    ("role" = 'admin' and "teacher_id" is null and "student_id" is null)
    or ("role" in ('teacher', 'advisor') and "teacher_id" is not null and "student_id" is null)
    or ("role" = 'student' and "student_id" is not null and "teacher_id" is null)
  )
);
--> statement-breakpoint
CREATE TABLE "advisor_assignments" (
	"id" text PRIMARY KEY DEFAULT gen_random_uuid(),
	"teacher_id" text NOT NULL,
	"student_id" text NOT NULL,
	CONSTRAINT "advisor_assignments_teacher_id_student_id_unique" UNIQUE("teacher_id","student_id")
);
--> statement-breakpoint
CREATE TABLE "assessments" (
	"id" text PRIMARY KEY DEFAULT gen_random_uuid(),
	"offering_id" text NOT NULL,
	"type" "assessment_type" NOT NULL,
	"title" text NOT NULL,
	"assessment_date" date NOT NULL,
	"total_marks" real NOT NULL,
	"weightage" real NOT NULL,
	CONSTRAINT "assessments_offering_id_title_unique" UNIQUE("offering_id","title"),
	CONSTRAINT "assessment_marks_check" CHECK ("total_marks" > 0 and "total_marks" <= 1000 and "weightage" between 0 and 100)
);
--> statement-breakpoint
CREATE TABLE "attendance_records" (
	"id" text PRIMARY KEY DEFAULT gen_random_uuid(),
	"session_id" text NOT NULL,
	"enrollment_id" text NOT NULL,
	"status" "attendance_status" NOT NULL,
	CONSTRAINT "attendance_records_session_id_enrollment_id_unique" UNIQUE("session_id","enrollment_id")
);
--> statement-breakpoint
CREATE TABLE "audit_logs" (
	"id" text PRIMARY KEY DEFAULT gen_random_uuid(),
	"user_id" text NOT NULL,
	"action" text NOT NULL,
	"table_name" text NOT NULL,
	"record_id" text NOT NULL,
	"timestamp" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "course_results" (
	"id" text PRIMARY KEY DEFAULT gen_random_uuid(),
	"enrollment_id" text NOT NULL UNIQUE,
	"total_marks" real NOT NULL,
	"grade" text NOT NULL,
	"grade_point" real NOT NULL,
	"status" "mark_status" NOT NULL,
	CONSTRAINT "course_result_check" CHECK ("total_marks" between 0 and 100 and "grade_point" between 0 and 4)
);
--> statement-breakpoint
CREATE TABLE "courses" (
	"id" text PRIMARY KEY DEFAULT gen_random_uuid(),
	"code" text NOT NULL UNIQUE,
	"name" text NOT NULL,
	"credit_hours" integer NOT NULL,
	"department_id" text NOT NULL,
	CONSTRAINT "course_credits_check" CHECK ("credit_hours" between 1 and 12)
);
--> statement-breakpoint
CREATE TABLE "departments" (
	"id" text PRIMARY KEY DEFAULT gen_random_uuid(),
	"name" text NOT NULL UNIQUE,
	"faculty_id" text NOT NULL,
	"campus" text NOT NULL
);
--> statement-breakpoint
CREATE TABLE "enrollments" (
	"id" text PRIMARY KEY DEFAULT gen_random_uuid(),
	"student_id" text NOT NULL,
	"offering_id" text NOT NULL,
	"status" "enrollment_status" NOT NULL,
	CONSTRAINT "enrollments_offering_id_student_id_unique" UNIQUE("offering_id","student_id")
);
--> statement-breakpoint
CREATE TABLE "faculties" (
	"id" text PRIMARY KEY DEFAULT gen_random_uuid(),
	"name" text NOT NULL UNIQUE
);
--> statement-breakpoint
CREATE TABLE "interventions" (
	"id" text PRIMARY KEY DEFAULT gen_random_uuid(),
	"warning_id" text NOT NULL,
	"advisor_id" text NOT NULL,
	"action_taken" text NOT NULL,
	"follow_up_date" date NOT NULL,
	"outcome" text,
	"status" "intervention_status" NOT NULL,
	"student_note" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "assessment_results" (
	"id" text PRIMARY KEY DEFAULT gen_random_uuid(),
	"assessment_id" text NOT NULL,
	"enrollment_id" text NOT NULL,
	"obtained_marks" real NOT NULL,
	CONSTRAINT "assessment_results_assessment_id_enrollment_id_unique" UNIQUE("assessment_id","enrollment_id"),
	CONSTRAINT "mark_nonnegative_check" CHECK ("obtained_marks" between 0 and 1000)
);
--> statement-breakpoint
CREATE TABLE "course_offerings" (
	"id" text PRIMARY KEY DEFAULT gen_random_uuid(),
	"course_id" text NOT NULL,
	"semester_id" text NOT NULL,
	"teacher_id" text NOT NULL,
	CONSTRAINT "course_offerings_course_id_semester_id_unique" UNIQUE("course_id","semester_id")
);
--> statement-breakpoint
CREATE TABLE "programs" (
	"id" text PRIMARY KEY DEFAULT gen_random_uuid(),
	"name" text NOT NULL,
	"department_id" text NOT NULL,
	"degree_level" text NOT NULL,
	"duration_years" integer NOT NULL,
	CONSTRAINT "programs_department_id_name_unique" UNIQUE("department_id","name"),
	CONSTRAINT "program_duration_check" CHECK ("duration_years" between 1 and 10)
);
--> statement-breakpoint
CREATE TABLE "risk_assessments" (
	"id" text PRIMARY KEY DEFAULT gen_random_uuid(),
	"enrollment_id" text NOT NULL UNIQUE,
	"risk_score" real NOT NULL,
	"risk_level" "risk_level" NOT NULL,
	"failure_probability" real,
	"factors" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "risk_range_check" CHECK ("risk_score" between 0 and 100 and ("failure_probability" is null or "failure_probability" between 0 and 1))
);
--> statement-breakpoint
CREATE TABLE "academic_rules" (
	"id" text PRIMARY KEY DEFAULT gen_random_uuid(),
	"rule_name" "academic_rule" NOT NULL,
	"threshold" real NOT NULL,
	"program_id" text,
	"effective_from" date NOT NULL,
	"effective_to" date,
	"active" boolean DEFAULT true NOT NULL,
	CONSTRAINT "academic_rule_dates_check" CHECK ("effective_to" is null or "effective_from" <= "effective_to"),
	CONSTRAINT "academic_rule_threshold_check" CHECK ("threshold" between 0 and (case when "rule_name" = 'CGPA threshold' then 4 else 100 end))
);
--> statement-breakpoint
CREATE TABLE "semester_results" (
	"id" text PRIMARY KEY DEFAULT gen_random_uuid(),
	"student_id" text NOT NULL,
	"semester_id" text NOT NULL,
	"sgpa" real NOT NULL,
	"cgpa" real NOT NULL,
	"failed_courses" integer NOT NULL,
	"status" "mark_status" NOT NULL,
	CONSTRAINT "semester_results_student_id_semester_id_unique" UNIQUE("student_id","semester_id"),
	CONSTRAINT "semester_result_check" CHECK ("sgpa" between 0 and 4 and "cgpa" between 0 and 4 and "failed_courses" between 0 and 50)
);
--> statement-breakpoint
CREATE TABLE "semesters" (
	"id" text PRIMARY KEY DEFAULT gen_random_uuid(),
	"name" text NOT NULL,
	"academic_year" text NOT NULL,
	"start_date" date NOT NULL,
	"end_date" date NOT NULL,
	"status" "term_status" NOT NULL,
	CONSTRAINT "semesters_name_academic_year_unique" UNIQUE("name","academic_year"),
	CONSTRAINT "semester_dates_check" CHECK ("start_date" < "end_date")
);
--> statement-breakpoint
CREATE TABLE "attendance_sessions" (
	"id" text PRIMARY KEY DEFAULT gen_random_uuid(),
	"offering_id" text NOT NULL,
	"session_date" date NOT NULL,
	"title" text NOT NULL,
	CONSTRAINT "attendance_sessions_offering_id_session_date_title_unique" UNIQUE("offering_id","session_date","title")
);
--> statement-breakpoint
CREATE TABLE "students" (
	"id" text PRIMARY KEY DEFAULT gen_random_uuid(),
	"roll_no" text NOT NULL UNIQUE,
	"name" text NOT NULL,
	"email" text NOT NULL UNIQUE,
	"program_id" text NOT NULL,
	"semester_number" integer NOT NULL,
	"status" "student_status" NOT NULL,
	CONSTRAINT "student_semester_check" CHECK ("semester_number" between 1 and 20)
);
--> statement-breakpoint
CREATE TABLE "teachers" (
	"id" text PRIMARY KEY DEFAULT gen_random_uuid(),
	"name" text NOT NULL,
	"email" text NOT NULL UNIQUE,
	"department_id" text NOT NULL,
	"designation" text NOT NULL
);
--> statement-breakpoint
CREATE TABLE "early_warnings" (
	"id" text PRIMARY KEY DEFAULT gen_random_uuid(),
	"risk_id" text NOT NULL UNIQUE,
	"warning_type" text NOT NULL,
	"severity" "risk_level" NOT NULL,
	"message" text NOT NULL,
	"status" "warning_status" DEFAULT 'Open'::"warning_status" NOT NULL,
	"issued_on" date DEFAULT current_date NOT NULL
);
--> statement-breakpoint
CREATE INDEX "advisor_student_idx" ON "advisor_assignments" ("student_id");--> statement-breakpoint
CREATE INDEX "attendance_enrollment_idx" ON "attendance_records" ("enrollment_id");--> statement-breakpoint
CREATE INDEX "audit_timestamp_idx" ON "audit_logs" ("timestamp");--> statement-breakpoint
CREATE INDEX "course_department_idx" ON "courses" ("department_id");--> statement-breakpoint
CREATE INDEX "department_faculty_idx" ON "departments" ("faculty_id");--> statement-breakpoint
CREATE INDEX "enrollment_student_idx" ON "enrollments" ("student_id");--> statement-breakpoint
CREATE INDEX "intervention_warning_idx" ON "interventions" ("warning_id");--> statement-breakpoint
CREATE INDEX "intervention_followup_idx" ON "interventions" ("follow_up_date","status");--> statement-breakpoint
CREATE INDEX "mark_enrollment_idx" ON "assessment_results" ("enrollment_id");--> statement-breakpoint
CREATE INDEX "offering_teacher_idx" ON "course_offerings" ("teacher_id","semester_id");--> statement-breakpoint
CREATE INDEX "academic_rules_lookup_idx" ON "academic_rules" ("rule_name","program_id","effective_from");--> statement-breakpoint
CREATE INDEX "student_program_idx" ON "students" ("program_id");--> statement-breakpoint
CREATE INDEX "teacher_department_idx" ON "teachers" ("department_id");--> statement-breakpoint
CREATE INDEX "warning_status_idx" ON "early_warnings" ("status");--> statement-breakpoint
ALTER TABLE "academic_accounts" ADD CONSTRAINT "academic_accounts_teacher_id_teachers_id_fkey" FOREIGN KEY ("teacher_id") REFERENCES "teachers"("id");--> statement-breakpoint
ALTER TABLE "academic_accounts" ADD CONSTRAINT "academic_accounts_student_id_students_id_fkey" FOREIGN KEY ("student_id") REFERENCES "students"("id");--> statement-breakpoint
ALTER TABLE "advisor_assignments" ADD CONSTRAINT "advisor_assignments_teacher_id_teachers_id_fkey" FOREIGN KEY ("teacher_id") REFERENCES "teachers"("id");--> statement-breakpoint
ALTER TABLE "advisor_assignments" ADD CONSTRAINT "advisor_assignments_student_id_students_id_fkey" FOREIGN KEY ("student_id") REFERENCES "students"("id");--> statement-breakpoint
ALTER TABLE "assessments" ADD CONSTRAINT "assessments_offering_id_course_offerings_id_fkey" FOREIGN KEY ("offering_id") REFERENCES "course_offerings"("id");--> statement-breakpoint
ALTER TABLE "attendance_records" ADD CONSTRAINT "attendance_records_session_id_attendance_sessions_id_fkey" FOREIGN KEY ("session_id") REFERENCES "attendance_sessions"("id");--> statement-breakpoint
ALTER TABLE "attendance_records" ADD CONSTRAINT "attendance_records_enrollment_id_enrollments_id_fkey" FOREIGN KEY ("enrollment_id") REFERENCES "enrollments"("id");--> statement-breakpoint
ALTER TABLE "course_results" ADD CONSTRAINT "course_results_enrollment_id_enrollments_id_fkey" FOREIGN KEY ("enrollment_id") REFERENCES "enrollments"("id");--> statement-breakpoint
ALTER TABLE "courses" ADD CONSTRAINT "courses_department_id_departments_id_fkey" FOREIGN KEY ("department_id") REFERENCES "departments"("id");--> statement-breakpoint
ALTER TABLE "departments" ADD CONSTRAINT "departments_faculty_id_faculties_id_fkey" FOREIGN KEY ("faculty_id") REFERENCES "faculties"("id");--> statement-breakpoint
ALTER TABLE "enrollments" ADD CONSTRAINT "enrollments_student_id_students_id_fkey" FOREIGN KEY ("student_id") REFERENCES "students"("id");--> statement-breakpoint
ALTER TABLE "enrollments" ADD CONSTRAINT "enrollments_offering_id_course_offerings_id_fkey" FOREIGN KEY ("offering_id") REFERENCES "course_offerings"("id");--> statement-breakpoint
ALTER TABLE "interventions" ADD CONSTRAINT "interventions_warning_id_early_warnings_id_fkey" FOREIGN KEY ("warning_id") REFERENCES "early_warnings"("id");--> statement-breakpoint
ALTER TABLE "interventions" ADD CONSTRAINT "interventions_advisor_id_teachers_id_fkey" FOREIGN KEY ("advisor_id") REFERENCES "teachers"("id");--> statement-breakpoint
ALTER TABLE "assessment_results" ADD CONSTRAINT "assessment_results_assessment_id_assessments_id_fkey" FOREIGN KEY ("assessment_id") REFERENCES "assessments"("id");--> statement-breakpoint
ALTER TABLE "assessment_results" ADD CONSTRAINT "assessment_results_enrollment_id_enrollments_id_fkey" FOREIGN KEY ("enrollment_id") REFERENCES "enrollments"("id");--> statement-breakpoint
ALTER TABLE "course_offerings" ADD CONSTRAINT "course_offerings_course_id_courses_id_fkey" FOREIGN KEY ("course_id") REFERENCES "courses"("id");--> statement-breakpoint
ALTER TABLE "course_offerings" ADD CONSTRAINT "course_offerings_semester_id_semesters_id_fkey" FOREIGN KEY ("semester_id") REFERENCES "semesters"("id");--> statement-breakpoint
ALTER TABLE "course_offerings" ADD CONSTRAINT "course_offerings_teacher_id_teachers_id_fkey" FOREIGN KEY ("teacher_id") REFERENCES "teachers"("id");--> statement-breakpoint
ALTER TABLE "programs" ADD CONSTRAINT "programs_department_id_departments_id_fkey" FOREIGN KEY ("department_id") REFERENCES "departments"("id");--> statement-breakpoint
ALTER TABLE "risk_assessments" ADD CONSTRAINT "risk_assessments_enrollment_id_enrollments_id_fkey" FOREIGN KEY ("enrollment_id") REFERENCES "enrollments"("id");--> statement-breakpoint
ALTER TABLE "academic_rules" ADD CONSTRAINT "academic_rules_program_id_programs_id_fkey" FOREIGN KEY ("program_id") REFERENCES "programs"("id");--> statement-breakpoint
ALTER TABLE "semester_results" ADD CONSTRAINT "semester_results_student_id_students_id_fkey" FOREIGN KEY ("student_id") REFERENCES "students"("id");--> statement-breakpoint
ALTER TABLE "semester_results" ADD CONSTRAINT "semester_results_semester_id_semesters_id_fkey" FOREIGN KEY ("semester_id") REFERENCES "semesters"("id");--> statement-breakpoint
ALTER TABLE "attendance_sessions" ADD CONSTRAINT "attendance_sessions_offering_id_course_offerings_id_fkey" FOREIGN KEY ("offering_id") REFERENCES "course_offerings"("id");--> statement-breakpoint
ALTER TABLE "students" ADD CONSTRAINT "students_program_id_programs_id_fkey" FOREIGN KEY ("program_id") REFERENCES "programs"("id");--> statement-breakpoint
ALTER TABLE "teachers" ADD CONSTRAINT "teachers_department_id_departments_id_fkey" FOREIGN KEY ("department_id") REFERENCES "departments"("id");--> statement-breakpoint
ALTER TABLE "early_warnings" ADD CONSTRAINT "early_warnings_risk_id_risk_assessments_id_fkey" FOREIGN KEY ("risk_id") REFERENCES "risk_assessments"("id");