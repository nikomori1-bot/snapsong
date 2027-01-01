// Permanently deletes the caller's account: photo files, avatars, then the auth user.
// Every table row goes with it through "on delete cascade".
import { createClient, type SupabaseClient } from 'npm:@supabase/supabase-js@2';
import { json, preflight } from '../_shared/http.ts';

async function emptyFolder(admin: SupabaseClient, bucket: string, folder: string) {
  for (;;) {
    const { data, error } = await admin.storage.from(bucket).list(folder, { limit: 100 });
    if (error) throw error;
    if (!data?.length) return;
    const { data: removed, error: rmErr } = await admin.storage
      .from(bucket)
      .remove(data.map((f) => `${folder}/${f.name}`));
    if (rmErr) throw rmErr;
    if (!removed?.length) throw new Error(`Could not empty ${bucket}`);
  }
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return preflight();
  if (req.method !== 'POST') return json({ error: 'POST only' }, 405);

  const url = Deno.env.get('SUPABASE_URL')!;
  const asUser = createClient(url, Deno.env.get('SUPABASE_ANON_KEY')!, {
    global: { headers: { Authorization: req.headers.get('Authorization') ?? '' } },
  });
  const { data } = await asUser.auth.getUser();
  if (!data?.user) return json({ error: 'Not signed in' }, 401);

  const admin = createClient(url, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
  try {
    await emptyFolder(admin, 'photos', data.user.id);
    await emptyFolder(admin, 'avatars', data.user.id);
    const { error } = await admin.auth.admin.deleteUser(data.user.id);
    if (error) throw error;
    return json({ deleted: true });
  } catch (e) {
    console.error('delete-account failed', e);
    return json({ error: 'Could not delete the account' }, 500);
  }
});
