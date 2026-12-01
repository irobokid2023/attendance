CREATE INDEX IF NOT EXISTS idx_attendance_date ON public.attendance(date);
CREATE OR REPLACE FUNCTION public.dashboard_summary(_day date) RETURNS jsonb LANGUAGE sql STABLE SECURITY INVOKER SET search_path = public AS $$
SELECT jsonb_build_object('schools',(SELECT count(*) FROM public.schools),'classes',(SELECT count(*) FROM public.classes),'students',(SELECT count(*) FROM public.students),'todayPresent',count(*) FILTER (WHERE status IN ('present','kit','quiz')),'todayAbsent',count(*) FILTER (WHERE status='absent')) FROM public.attendance WHERE date=_day;
$$;
REVOKE ALL ON FUNCTION public.dashboard_summary(date) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.dashboard_summary(date) TO authenticated;
CREATE OR REPLACE FUNCTION public.analytics_summary(_section text) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY INVOKER SET search_path = public AS $$
DECLARE result jsonb;
BEGIN
IF NOT public.has_role(auth.uid(), 'admin') THEN RAISE EXCEPTION 'Forbidden' USING ERRCODE='42501'; END IF;
IF _section = 'overview' THEN
SELECT jsonb_build_object('schools',(SELECT count(*) FROM public.schools),'classes',(SELECT count(*) FROM public.classes),'students',(SELECT count(*) FROM public.students),'records',count(*),'attended',count(*) FILTER(WHERE lower(status) IN ('present','kit','quiz')),'sessions',count(DISTINCT (class_id,date))) INTO result FROM public.attendance;
ELSIF _section = 'enrollment' THEN
WITH sc AS MATERIALIZED (SELECT c.id,c.name,c.school_id,c.day,count(s.id) AS kids FROM public.classes c LEFT JOIN public.students s ON s.class_id=c.id GROUP BY c.id),
programs AS (SELECT name AS program_name,sum(kids) AS count FROM sc GROUP BY name HAVING sum(kids)>0),
schools AS (SELECT s.id,s.name AS school_name,coalesce(sum(sc.kids),0) AS count,count(sc.id) AS classes FROM public.schools s LEFT JOIN sc ON sc.school_id=s.id GROUP BY s.id)
SELECT jsonb_build_object('kidsByProgram',coalesce((SELECT jsonb_agg(p ORDER BY count DESC,program_name) FROM programs p),'[]'::jsonb),'kidsBySchool',coalesce((SELECT jsonb_agg(jsonb_build_object('id',id,'school_name',school_name,'count',count) ORDER BY count DESC,school_name) FROM schools WHERE count>0),'[]'::jsonb),'classesBySchool',coalesce((SELECT jsonb_agg(jsonb_build_object('id',id,'school',school_name,'count',classes) ORDER BY classes DESC,school_name) FROM schools WHERE classes>0),'[]'::jsonb),'classesByDay',coalesce((SELECT jsonb_agg(d ORDER BY position(day IN 'Monday Tuesday Wednesday Thursday Friday Saturday Sunday')) FROM (SELECT day,count(*) AS count FROM sc WHERE day IN ('Monday','Tuesday','Wednesday','Thursday','Friday','Saturday','Sunday') GROUP BY day) d),'[]'::jsonb)) INTO result;
ELSIF _section = 'attendance' THEN
WITH ac AS MATERIALIZED (SELECT class_id,count(*) AS records,count(*) FILTER(WHERE lower(status) IN ('present','kit','quiz')) AS attended FROM public.attendance GROUP BY class_id),
sc AS MATERIALIZED (SELECT class_id,count(*) AS students FROM public.students GROUP BY class_id),
base AS MATERIALIZED (SELECT c.name AS program,c.school_id,coalesce(ac.records,0) AS records,coalesce(ac.attended,0) AS attended,coalesce(sc.students,0) AS students FROM public.classes c LEFT JOIN ac ON ac.class_id=c.id LEFT JOIN sc ON sc.class_id=c.id),
p AS (SELECT program,sum(students) AS students,sum(records) AS records,round(100.0*sum(attended)/nullif(sum(records),0),1) AS rate FROM base GROUP BY program HAVING sum(records)>0),
s AS (SELECT schools.id,schools.name AS school,count(*) AS programs,sum(base.students) AS students,sum(base.records) AS records,round(100.0*sum(base.attended)/nullif(sum(base.records),0),1) AS rate FROM base JOIN public.schools schools ON schools.id=base.school_id GROUP BY schools.id HAVING sum(base.records)>0)
SELECT jsonb_build_object('attendanceByProgram',coalesce((SELECT jsonb_agg(p ORDER BY rate DESC,program) FROM p),'[]'::jsonb),'attendanceBySchool',coalesce((SELECT jsonb_agg(s ORDER BY rate DESC,school,id) FROM s),'[]'::jsonb)) INTO result;
ELSIF _section='payments' THEN
SELECT jsonb_build_object('paymentsBySchool',coalesce(jsonb_agg(p ORDER BY total DESC,school,id),'[]'::jsonb)) INTO result FROM (SELECT s.id,s.name AS school,count(*) FILTER(WHERE p.status='paid') AS paid,count(*) FILTER(WHERE p.status='not_paid') AS pending,count(*) AS total FROM public.payments p JOIN public.schools s ON s.id=p.school_id GROUP BY s.id) p;
ELSE RAISE EXCEPTION 'Invalid report section'; END IF;
RETURN result;
END;
$$;
REVOKE ALL ON FUNCTION public.analytics_summary(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.analytics_summary(text) TO authenticated;