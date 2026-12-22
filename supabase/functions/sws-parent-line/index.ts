// Sends queued parent-line email. Takes no input: it only sends what the database has queued,
// so calling it from outside can do nothing but flush mail that was already due.
// Same Gmail setup as sws-notify (secrets GMAIL_USER, GMAIL_APP_PASSWORD).
import { createClient } from 'npm:@supabase/supabase-js@2'
import nodemailer from 'npm:nodemailer@6.9.14'
import { updateEmail, questionEmail } from './message.js'

const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!)

Deno.serve(async () => {
  const user = Deno.env.get('GMAIL_USER'), pass = Deno.env.get('GMAIL_APP_PASSWORD')
  if (!user || !pass) return new Response('email not configured', { status: 503 })
  const { data, error } = await db.rpc('sws_claim_mail')
  if (error) return new Response(error.message, { status: 500 })
  const mail = nodemailer.createTransport({ host: 'smtp.gmail.com', port: 465, secure: true, auth: { user, pass: pass.replace(/\s+/g, '') } })
  let sent = 0
  for (const m of data || []) {
    let problem: string | null = null
    try {
      const e = m.to_coach ? questionEmail(m) : updateEmail(m)
      await mail.sendMail({ from: `Coach Gabe | Speed Work Sundays <${user}>`, to: m.to_coach ? user : m.email, replyTo: m.to_coach ? m.email : 'info@speedworksundays.com', subject: e.subject, text: e.text })
      sent++
    } catch (e) { problem = String((e as Error)?.message || e) }
    await db.rpc('sws_mail_done', { p_id: m.id, p_error: problem })
  }
  return new Response(JSON.stringify({ sent }), { headers: { 'Content-Type': 'application/json' } })
})
