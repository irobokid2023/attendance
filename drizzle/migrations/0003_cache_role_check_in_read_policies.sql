ALTER POLICY "All authenticated view notifications" ON public.notifications USING ((SELECT public.has_any_role(auth.uid())));
ALTER POLICY "Authenticated users can view attendance" ON public.attendance USING ((SELECT public.has_any_role(auth.uid())));
ALTER POLICY "Authenticated users can view topics" ON public.topics USING ((SELECT public.has_any_role(auth.uid())));
ALTER POLICY "Authenticated can view curriculum" ON public.curriculum USING ((SELECT public.has_any_role(auth.uid())));
ALTER POLICY "Authenticated users can view grading" ON public.grading USING ((SELECT public.has_any_role(auth.uid())));
ALTER POLICY "Authenticated users can view classes" ON public.classes USING ((SELECT public.has_any_role(auth.uid())));
ALTER POLICY "Authenticated users can view misc_tasks" ON public.misc_tasks USING ((SELECT public.has_any_role(auth.uid())));
ALTER POLICY "Authenticated users can view holidays" ON public.holidays USING ((SELECT public.has_any_role(auth.uid())));
ALTER POLICY "Authenticated users can view settings" ON public.app_settings USING ((SELECT public.has_any_role(auth.uid())));