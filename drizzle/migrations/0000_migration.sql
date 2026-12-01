CREATE INDEX IF NOT EXISTS idx_attendance_created_at ON public.attendance (created_at);
CREATE INDEX IF NOT EXISTS idx_activity_logs_created_at ON public.activity_logs (created_at);
CREATE INDEX IF NOT EXISTS idx_students_created_at ON public.students (created_at);
CREATE INDEX IF NOT EXISTS idx_topics_created_at ON public.topics (created_at);
CREATE INDEX IF NOT EXISTS idx_payments_created_at ON public.payments (created_at);

CREATE OR REPLACE FUNCTION public.usage_daily_counts(_since timestamptz)
RETURNS TABLE(source text, day date, cnt bigint)
LANGUAGE sql STABLE SECURITY INVOKER SET search_path = public
AS $$
  SELECT 'students', created_at::date, count(*) FROM public.students WHERE created_at >= _since GROUP BY 2
  UNION ALL SELECT 'attendance', created_at::date, count(*) FROM public.attendance WHERE created_at >= _since GROUP BY 2
  UNION ALL SELECT 'topics', created_at::date, count(*) FROM public.topics WHERE created_at >= _since GROUP BY 2
  UNION ALL SELECT 'payments', created_at::date, count(*) FROM public.payments WHERE created_at >= _since GROUP BY 2
  UNION ALL SELECT 'activity', created_at::date, count(*) FROM public.activity_logs WHERE created_at >= _since GROUP BY 2
$$;

REVOKE EXECUTE ON FUNCTION public.usage_daily_counts(timestamptz) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.usage_daily_counts(timestamptz) TO authenticated;