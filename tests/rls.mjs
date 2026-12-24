// Menguji RLS pada PostgreSQL (PGlite) dengan stub skema auth Supabase.
import { PGlite } from '@electric-sql/pglite'
import { readFileSync } from 'node:fs'
import assert from 'node:assert/strict'

const db = new PGlite()
const [pic, spv, spvLain, admin] = [1, 2, 3, 4].map(n => `00000000-0000-0000-0000-00000000000${n}`)
await db.exec(`create role anon; create role authenticated; create schema auth;
  create table auth.users(id uuid primary key);
  create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('app.uid', true),'')::uuid $$;
  grant usage on schema auth to authenticated, anon;`)
await db.exec(readFileSync(new URL('../supabase/migrations/0001_init.sql', import.meta.url), 'utf8'))
await db.exec(`insert into auth.users values ('${pic}'),('${spv}'),('${spvLain}'),('${admin}');
  insert into profiles values ('${pic}','p','PIC','A'),('${spv}','s','SPV','A'),('${spvLain}','x','SPV','B'),('${admin}','a','Admin','A');`)

const as = async (id, sql) => {
  await db.exec(`reset role; set app.uid = '${id}'; set role authenticated;`)
  return db.query(sql)
}
const ditolak = (id, sql) => assert.rejects(as(id, sql))
const set = s => `update temuan set status='${s}' returning id`

await as(pic, `insert into temuan(plant,data) values ('A','{}')`)
await ditolak(pic, `insert into temuan(plant,data) values ('B','{}')`)
await ditolak(pic, `insert into temuan(plant,data,status) values ('A','{}','Tervalidasi')`)
assert.equal((await as(pic, set('Tervalidasi'))).rows.length, 0)
assert.equal((await as(spvLain, 'select * from temuan')).rows.length, 0)
assert.equal((await as(admin, set('Tervalidasi'))).rows.length, 0) // belum lewat SPV
await ditolak(spv, set('Tervalidasi'))
await ditolak(spv, `update temuan set data='{"qty":9}'`)
await ditolak(spv, set('Ditolak')) // tanpa alasan
assert.equal((await as(spv, `update profiles set peran='Admin' where id='${spv}' returning id`)).rows.length, 0)
assert.equal((await as(spv, set('Menunggu Admin'))).rows.length, 1)
assert.equal((await as(admin, set('Tervalidasi'))).rows.length, 1)
await db.exec('reset role; set role anon;')
await assert.rejects(db.query('select * from temuan'))
console.log('RLS LULUS')
