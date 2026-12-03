// Depuración según la política de privacidad. Sin --ejecutar solo informa; nunca imprime rutas, nombres ni correos.
// Documentos: postulaciones rechazadas o abandonadas sin actividad por 90 días. Cuentas inactivas 24 meses: solo se cuentan
// (el aviso de 30 días y el cierre son manuales).
import assert from 'node:assert/strict';
import { createClient } from '@supabase/supabase-js';

const env = process.env;
assert.match(env.FIXO_INSPECTION_PROJECT ?? '', /^[a-z0-9]{20}$/);
assert.equal(new URL(env.NEXT_PUBLIC_SUPABASE_URL).hostname, env.FIXO_INSPECTION_PROJECT + '.supabase.co');
const client = createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false, autoRefreshToken: false } });
const execute = process.argv.includes('--ejecutar');

const found = await client.rpc('retention_candidates');
if (found.error) { console.error(JSON.stringify({ event: 'retention_unavailable' })); process.exit(1); }
const { documents, inactiveAccounts } = found.data;
console.log(JSON.stringify({ event: 'retention_candidates', expiredDocuments: documents.length, inactiveAccounts: inactiveAccounts.length, execute }));
if (inactiveAccounts.length) console.log(JSON.stringify({ event: 'inactive_account_ids', ids: inactiveAccounts }));

let removed = 0, failed = 0;
if (execute) for (const document of documents) {
  // El archivo se borra primero: si algo falla, el registro queda y se reintenta en la próxima ejecución.
  const file = await client.storage.from('technician-documents').remove([document.path]);
  const row = file.error ? null : await client.rpc('retention_purge_document', { target: document.id });
  if (!row || row.error || row.data !== true) failed++; else removed++;
}
if (execute) console.log(JSON.stringify({ event: 'retention_finished', removed, failed }));
if (failed) process.exitCode = 1;
