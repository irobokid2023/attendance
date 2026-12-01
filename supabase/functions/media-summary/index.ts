import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.45.0';
import { corsHeaders } from 'npm:@supabase/supabase-js@2/cors';
import { buildMediaSummary, type MediaClass, type MediaSchool, type FolderTotal } from './summary.ts';

const GATEWAY = 'https://connector-gateway.lovable.dev/google_drive/drive/v3';
const FOLDER = 'application/vnd.google-apps.folder';
const CACHE_MS = 60_000;
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), {
  status, headers: { ...corsHeaders, 'Content-Type': 'application/json', ...(status === 429 ? { 'Retry-After': '60' } : {}) },
});
type DriveFile = { id: string; name?: string; parents?: string[] };
class ProviderError extends Error {
  constructor(public status: number, public details: string) { super(`Drive request failed [${status}]: ${details}`); }
}
let cache: { at: number; totals: FolderTotal[] } | null = null;
let inFlight: Promise<FolderTotal[]> | null = null;
let cooldownUntil = 0;

async function scan(): Promise<FolderTotal[]> {
  const apiKey = Deno.env.get('LOVABLE_API_KEY');
  const connectionKey = Deno.env.get('GOOGLE_DRIVE_API_KEY');
  if (!apiKey || !connectionKey) throw new Error('Drive connection not configured');
  const signal = AbortSignal.timeout(90_000);
  const list = async (q: string, fields: string): Promise<DriveFile[]> => {
    const rows: DriveFile[] = [];
    let token = '';
    do {
      signal.throwIfAborted();
      const params = new URLSearchParams({ q, fields: `nextPageToken,files(${fields})`, pageSize: '1000', spaces: 'drive' });
      if (token) params.set('pageToken', token);
      const response = await fetch(`${GATEWAY}/files?${params}`, {
        headers: { Authorization: `Bearer ${apiKey}`, 'X-Connection-Api-Key': connectionKey },
        signal: AbortSignal.any([signal, AbortSignal.timeout(25_000)]),
      });
      if (!response.ok) {
        const details = await response.text();
        console.error(`Drive media summary failed [${response.status}]: ${details}`);
        if (response.status === 429) cooldownUntil = Date.now() + 60_000;
        throw new ProviderError(response.status, details);
      }
      const data = await response.json();
      rows.push(...(data.files ?? []));
      token = data.nextPageToken ?? '';
    } while (token);
    return rows;
  };
  const children = async (parents: string[], folders: boolean) => {
    const batches = Array.from({ length: Math.ceil(parents.length / 20) }, (_, i) => parents.slice(i * 20, (i + 1) * 20));
    const rows = new Map<string, DriveFile>();
    for (let i = 0; i < batches.length; i += 2) {
      const results = await Promise.all(batches.slice(i, i + 2).map(batch => {
        const parentQuery = batch.map(id => `'${id.replaceAll('\\', '\\\\').replaceAll("'", "\\'")}' in parents`).join(' or ');
        return list(`(${parentQuery}) and trashed=false and mimeType${folders ? '=' : '!='}'${FOLDER}'`, folders ? 'id,name,parents' : 'id,parents');
      }));
      for (const result of results) for (const row of result) rows.set(row.id, row);
    }
    return [...rows.values()];
  };
  const roots = await list(`name='iRobokid Media' and mimeType='${FOLDER}' and 'root' in parents and trashed=false`, 'id');
  const schools = await children(roots.map(r => r.id), true);
  const schoolNames = new Map(schools.map(s => [s.id, s.name ?? '']));
  const classes = await children(schools.map(s => s.id), true);
  const files = await children(classes.map(c => c.id), false);
  const counts = new Map<string, number>();
  for (const file of files) for (const parent of new Set(file.parents ?? [])) counts.set(parent, (counts.get(parent) ?? 0) + 1);
  return classes.flatMap(c => {
    const schoolId = c.parents?.find(p => schoolNames.has(p));
    if (!schoolId) return [];
    return [{ school: schoolNames.get(schoolId) ?? '', className: c.name ?? '', count: counts.get(c.id) ?? 0 }];
  });
}

Deno.serve(async req => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (req.method !== 'POST') return json({ error: 'Method not allowed' }, 405);
  try {
    const authorization = req.headers.get('Authorization');
    if (!authorization) return json({ error: 'Unauthorized' }, 401);
    const client = createClient(Deno.env.get('SUPABASE_URL') ?? '', Deno.env.get('SUPABASE_ANON_KEY') ?? '', {
      global: { headers: { Authorization: authorization } },
    });
    const { data: auth, error: authError } = await client.auth.getUser();
    if (authError || !auth.user) return json({ error: 'Unauthorized' }, 401);
    const { data: admin, error: roleError } = await client.rpc('has_role', { _user_id: auth.user.id, _role: 'admin' });
    if (roleError) throw roleError;
    if (!admin) return json({ error: 'Administrator access required' }, 403);

    // Only small class/school metadata is read, never attendance or file contents.
    const allClasses: MediaClass[] = [];
    let lastId = '';
    while (true) {
      let query = client.from('classes').select('id,name,grade,div,school_id,day,timing,instructor_names,venue,num_sessions').order('id').limit(500);
      if (lastId) query = query.gt('id', lastId);
      const { data, error } = await query;
      if (error) throw error;
      allClasses.push(...(data ?? []));
      const last = data?.at(-1);
      if (!last || data.length < 500) break;
      lastId = last.id;
    }
    const schools: MediaSchool[] = [];
    lastId = '';
    while (true) {
      let query = client.from('schools').select('id,name').order('id').limit(500);
      if (lastId) query = query.gt('id', lastId);
      const { data, error } = await query;
      if (error) throw error;
      schools.push(...(data ?? []));
      const last = data?.at(-1);
      if (!last || data.length < 500) break;
      lastId = last.id;
    }
    if (!cache || Date.now() - cache.at >= CACHE_MS) {
      if (Date.now() < cooldownUntil) return json({ error: 'Google Drive is busy. Please retry in 60 seconds.' }, 429);
      if (!inFlight) inFlight = scan().then(totals => { cache = { at: Date.now(), totals }; return totals; }).finally(() => { inFlight = null; });
      await inFlight;
    }
    if (!cache) throw new Error('Media summary unavailable');
    return json({ classes: buildMediaSummary(allClasses, schools, cache.totals) });
  } catch (error) {
    if (error instanceof ProviderError) return json({ error: 'Drive request failed', status: error.status, details: error.details }, error.status);
    return json({ error: error instanceof Error ? error.message : String(error) }, 500);
  }
});