CREATE VIEW enrollment_attendance AS
SELECT e.id AS enrollment_id,
       count(r.id) FILTER (WHERE r.status <> 'Excused') AS counted_sessions,
       count(r.id) FILTER (WHERE r.status IN ('Present', 'Late')) AS attended_sessions,
       round(100.0 * count(r.id) FILTER (WHERE r.status IN ('Present', 'Late'))
         / nullif(count(r.id) FILTER (WHERE r.status <> 'Excused'), 0), 2) AS attendance_percentage
FROM enrollments e LEFT JOIN attendance_records r ON r.enrollment_id = e.id
GROUP BY e.id;

CREATE VIEW course_performance AS
SELECT o.id AS offering_id, o.semester_id, o.course_id, c.department_id,
       count(e.id) AS enrollment_count, round(avg(a.attendance_percentage), 2) AS average_attendance,
       count(r.id) FILTER (WHERE r.status IN ('Pass', 'Fail')) AS completed_results,
       count(r.id) FILTER (WHERE r.status = 'Fail') AS failed_results,
       round((avg(r.total_marks) FILTER (WHERE r.status IN ('Pass', 'Fail')))::numeric, 2) AS average_marks
FROM course_offerings o
JOIN courses c ON c.id = o.course_id
LEFT JOIN enrollments e ON e.offering_id = o.id AND e.status <> 'Withdrawn'
LEFT JOIN enrollment_attendance a ON a.enrollment_id = e.id
LEFT JOIN course_results r ON r.enrollment_id = e.id
GROUP BY o.id, o.semester_id, o.course_id, c.department_id;

CREATE VIEW department_performance AS
SELECT department_id, semester_id, count(offering_id) AS course_count, sum(enrollment_count) AS course_enrollments,
       sum(failed_results) AS failed_results, sum(completed_results) AS completed_results,
       round(100.0 * sum(failed_results) / nullif(sum(completed_results), 0), 2) AS failure_rate
FROM course_performance GROUP BY department_id, semester_id;

CREATE FUNCTION check_offering_entry() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  entry_offering text;
  enrolled_offering text;
  max_marks real;
BEGIN
  SELECT offering_id INTO enrolled_offering FROM enrollments WHERE id = NEW.enrollment_id;
  IF TG_TABLE_NAME = 'attendance_records' THEN
    SELECT offering_id INTO entry_offering FROM attendance_sessions WHERE id = NEW.session_id;
  ELSE
    SELECT offering_id, total_marks INTO entry_offering, max_marks FROM assessments WHERE id = NEW.assessment_id;
    IF NEW.obtained_marks > max_marks THEN
      RAISE EXCEPTION USING ERRCODE = '23514', MESSAGE = 'Obtained marks exceed the assessment total.';
    END IF;
  END IF;
  IF entry_offering IS DISTINCT FROM enrolled_offering THEN
    RAISE EXCEPTION USING ERRCODE = '23514', MESSAGE = 'The student is enrolled in a different course offering.';
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER attendance_offering_guard BEFORE INSERT OR UPDATE ON attendance_records
FOR EACH ROW EXECUTE FUNCTION check_offering_entry();
CREATE TRIGGER assessment_offering_guard BEFORE INSERT OR UPDATE ON assessment_results
FOR EACH ROW EXECUTE FUNCTION check_offering_entry();

CREATE FUNCTION audit_academic_change() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  INSERT INTO audit_logs (user_id, action, table_name, record_id)
    VALUES (coalesce(nullif(current_setting('apews.actor', true), ''), 'system'),
      TG_OP, TG_TABLE_NAME, CASE WHEN TG_OP = 'DELETE' THEN OLD.id ELSE NEW.id END);
  RETURN NULL;
END;
$$;

DO $$
DECLARE
  entity text;
BEGIN
  FOREACH entity IN ARRAY ARRAY[
    'faculties', 'departments', 'programs', 'students', 'teachers', 'courses', 'semesters', 'course_offerings',
    'enrollments', 'attendance_sessions', 'attendance_records', 'assessments', 'assessment_results',
    'semester_results', 'course_results', 'academic_rules', 'academic_accounts', 'advisor_assignments',
    'risk_assessments', 'early_warnings', 'interventions'
  ] LOOP
    EXECUTE format('CREATE TRIGGER write_academic_audit AFTER INSERT OR UPDATE OR DELETE ON %I FOR EACH ROW EXECUTE FUNCTION audit_academic_change()', entity);
  END LOOP;
END;
$$;
