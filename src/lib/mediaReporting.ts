import { z } from 'zod';
import { FunctionsHttpError } from '@supabase/supabase-js';
import { supabase } from '@/integrations/supabase/client';

export const mediaReportSchema = z.object({ classes: z.array(z.object({
  id: z.string(), school: z.string(), className: z.string(), day: z.string(), timing: z.string(),
  instructors: z.string(), venue: z.string(), sessions: z.number().nonnegative(), count: z.number().int().nonnegative(),
})) });
export type MediaReport = z.infer<typeof mediaReportSchema>;

export async function fetchMediaReport(signal?: AbortSignal): Promise<MediaReport> {
  const { data, error } = await supabase.functions.invoke('media-summary', { body: {}, signal });
  if (error) {
    const details = error instanceof FunctionsHttpError ? await error.context.text() : error.message;
    throw new Error(details);
  }
  return mediaReportSchema.parse(data);
}