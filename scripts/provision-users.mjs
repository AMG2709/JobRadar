import { createClient } from '@supabase/supabase-js';

const accounts = [['Ahmed', 'ahmeddmostafa.2709@gmail.com'], ['Fatma', 'fatmagoda111999@gmail.com']];
const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY;
try {
  if (!url || !key || new URL(url).protocol !== 'https:') throw new Error('Check your private .env.local configuration.');
  const client = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
  const check = await client.rpc('jobradar_can_request_magic_link', { p_email: 'outside@example.invalid' });
  if (check.error || check.data !== false) throw new Error('Install migration 003 and check the server key first.');
  const existing = new Map();
  for (let page = 1; ; page++) {
    const { data, error } = await client.auth.admin.listUsers({ page, perPage: 100 });
    if (error) throw new Error('Could not read Auth users. Check the server key.');
    for (const user of data.users) existing.set(user.email?.toLowerCase(), user);
    if (data.users.length < 100) break;
  }
  for (const [name, email] of accounts) {
    const user = existing.get(email);
    if (!user) {
      const { error } = await client.auth.admin.createUser({ email, email_confirm: true });
      if (error) throw new Error(`Could not create ${name}. Check database allowlist and Auth configuration.`);
    } else if (!user.email_confirmed_at) {
      const { error } = await client.auth.admin.updateUserById(user.id, { email_confirm: true });
      if (error) throw new Error(`Could not confirm ${name}.`);
    }
    const result = await client.rpc('jobradar_can_request_magic_link', { p_email: email });
    if (result.error || result.data !== true) throw new Error(`${name} is not an active allowlisted member. Check Stage 1 setup.`);
    console.log(`${name}: ready for magic-link login`);
  }
  console.log('Both accounts ready. No emails sent.');
} catch (error) {
  console.error(error instanceof Error ? error.message : 'Account provisioning failed.');
  process.exitCode = 1;
}
