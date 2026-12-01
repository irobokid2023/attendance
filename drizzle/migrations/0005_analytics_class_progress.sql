CREATE OR REPLACE FUNCTION public.analytics_class_progress()
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY INVOKER SET search_path = public
AS $$
BEGIN
 IF NOT (SELECT public.has_role(auth.uid(), 'admin'::public.app_role)) THEN
  RAISE EXCEPTION 'Administrator access required' USING ERRCODE = '42501';
 END IF;
 RETURN (
 WITH session_totals AS (
  SELECT class_id, count(DISTINCT (date, coalesce(topic, ''))) AS conducted, max(date) AS last_date
  FROM public.attendance GROUP BY class_id
 ), school_holidays AS (
  SELECT school_id, jsonb_agg(jsonb_build_object('date', date, 'end_date', end_date)) AS holidays
  FROM public.holidays GROUP BY school_id
 )
 SELECT coalesce(jsonb_agg(jsonb_build_object(
  'id', c.id, 'school', coalesce(s.name, ''),
  'className', concat_ws(' - ', c.name, nullif(c.grade, ''), nullif(c.div, '')),
  'day', c.day, 'planned', c.num_sessions, 'conducted', coalesce(st.conducted, 0),
  'lastAttendance', st.last_date, 'holidays', coalesce(h.holidays, '[]'::jsonb)
 ) ORDER BY s.name, c.name, c.grade, c.div), '[]'::jsonb)
 FROM public.classes c LEFT JOIN public.schools s ON s.id = c.school_id
 LEFT JOIN session_totals st ON st.class_id = c.id
 LEFT JOIN school_holidays h ON h.school_id = c.school_id
 );
END;
$$;
REVOKE ALL ON FUNCTION public.analytics_class_progress() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.analytics_class_progress() TO authenticated, service_role;