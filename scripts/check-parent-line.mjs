// Runs supabase/parent-line.sql on a throwaway in-memory Postgres (never the real one) and checks
// who can see and do what. Usage: node scripts/check-parent-line.mjs
import { readFileSync } from 'node:fs'
import { PGlite } from '@electric-sql/pglite'
import { pgcrypto } from '@electric-sql/pglite/contrib/pgcrypto'
import { updateEmail, questionEmail } from '../supabase/functions/sws-parent-line/message.js'
const db = new PGlite({ extensions: { pgcrypto } })
let bad = 0
const ok = (c, m) => { console.log(`  ${c ? 'ok  ' : 'FAIL'} ${m}`); if (!c) bad++ }
const q = async (s, a) => (await db.query(s, a)).rows
const refused = async (s, a) => { try { await db.query(s, a); return false } catch { return true } }
await db.exec(`create extension pgcrypto; create role anon; create role authenticated; create role service_role; create schema net;
 create function net.http_post(url text, body jsonb, headers jsonb, timeout_milliseconds int) returns bigint language sql as 'select 1::bigint';
 create table sws_settings (id int primary key, coach_pin text); insert into sws_settings values (1,'pin');
 create table sws_rsvps (id uuid primary key default gen_random_uuid(), athlete_name text, parent_name text, parent_email text, status text, created_at timestamptz default clock_timestamp());
 create table sws_athletes (id uuid primary key default gen_random_uuid(), display_name text, active boolean default true, rsvp_id uuid, sort_order int);
 create function sws_check_pin(p_pin text) returns void language plpgsql security definer as $$ begin if p_pin is distinct from (select coach_pin from sws_settings where id=1) then raise exception 'bad pin'; end if; end $$;
 insert into sws_rsvps (athlete_name,parent_name,parent_email,status) values ('Ann One','Pat Lee','Pat@x.com','confirmed'),('Ben One','Pat Lee','pat@x.com ','confirmed'),('Cal Two','Sam Roe','sam@x.com','confirmed'),('Dee Wait','Kim Poe','kim@x.com','waitlist'),('Eve None','No Mail',null,'confirmed');
 insert into sws_athletes (display_name, rsvp_id, sort_order) select athlete_name, id, row_number() over (order by created_at) from sws_rsvps where status='confirmed';`)
const sql = readFileSync(new URL('../supabase/parent-line.sql', import.meta.url), 'utf8')
await db.exec(sql); await db.exec(sql)
ok(true, 'migration runs, and runs twice without harm')
await db.exec('set role anon')
ok(await refused("select sws_post_update('nope','on','2027-01-10','2:00 PM',1,'x',true)"), 'posting needs the coach PIN')
const [{ n }] = await q("select sws_post_update('pin','on','2027-01-10','2:00 PM',1,'Bring water',true) n")
ok(n === 2, `siblings share one email, waitlist and no-email rows are skipped (${n} queued)`)
ok((await q('select * from sws_latest_updates()')).length === 1, 'anyone can read the update')
for (const t of ['sws_families', 'sws_attendance', 'sws_mail', 'sws_updates']) ok(await refused(`select * from ${t}`), `the public cannot read ${t} directly`)
ok(await refused('select * from sws_claim_mail()'), 'the public cannot reach the mail queue')
ok(await refused("select sws_family('guess')") && await refused("select sws_family('aaaaaaaaaaaaaaaaaaaaaaaa')"), 'a wrong family link is refused')
await db.exec('reset role')
const fam = Object.fromEntries((await q('select email, token from sws_families')).map(r => [r.email, r.token]))
const id = Object.fromEntries((await q('select display_name, id from sws_athletes')).map(r => [r.display_name, r.id]))
await db.exec('set role anon')
const [{ f }] = await q('select sws_family($1) f', [fam['pat@x.com']])
ok(f.parent === 'Pat' && f.athletes.map(a => a.name).join() === 'Ann One,Ben One', 'a family link shows that family only, both siblings')
await q('select sws_answer($1,$2,$3,false)', [fam['pat@x.com'], id['Ann One'], '2027-01-10'])
ok(await refused('select sws_answer($1,$2,$3,true)', [fam['pat@x.com'], id['Cal Two'], '2027-01-10']), "a parent cannot answer for someone else's athlete")
ok(await refused('select sws_answer($1,$2,$3,true)', [fam['pat@x.com'], id['Ann One'], '2027-02-07']), 'no answers for a day without a session')
const heads = await q("select * from sws_headcount('pin','2027-01-10')")
ok(heads.length === 4 && heads.find(h => h.name === 'Ann One').coming === false && heads.find(h => h.name === 'Cal Two').coming === null, 'the headcount shows out and no answer')
ok(await refused("select * from sws_headcount('x','2027-01-10')"), 'the headcount needs the coach PIN')
for (let i = 0; i < 10; i++) await q('select sws_ask($1,$2,$3)', [fam['sam@x.com'], 'Question', 'Hello ' + i])
ok(await refused('select sws_ask($1,$2,$3)', [fam['sam@x.com'], 'Question', 'one more']), 'ten questions a day per family, then it stops')
await db.exec('reset role; set role service_role')
const mail = await q('select * from sws_claim_mail()')
ok(mail.length === 12 && (await q('select * from sws_claim_mail()')).length === 0, 'each email is claimed once, so nothing sends twice')
const up = updateEmail(mail.find(m => m.email === 'pat@x.com')), qu = questionEmail(mail.find(m => m.to_coach))
ok(up.subject === "We're on: Sunday, January 10, 2:00 PM" && up.text.includes(`#family/${fam['pat@x.com']}`) && up.text.includes('Ann, Ben'), 'the parent email names both kids and carries their own link')
ok(qu.subject.includes('Sam (Cal)') && qu.text.includes('sam@x.com'), 'the coach email says who asked and about whom')
await q('select sws_mail_done($1,null)', [mail.find(m => m.to_coach).id])
await db.exec('reset role')
ok((await q('select body from sws_mail where sent_at is not null'))[0].body === null, 'question text is erased once it has been emailed')
await db.close()
if (bad) { console.error(`\ncheck-parent-line: ${bad} problem(s)`); process.exit(1) }
console.log('\ncheck-parent-line: ok')
