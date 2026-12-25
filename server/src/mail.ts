import { createTransport } from 'nodemailer'
import { env } from './env.ts'

const transport = env.SMTP_URL ? createTransport(env.SMTP_URL) : undefined

/** Assistants may be able to read a user's email, so never put a member's name or address in one. */
export async function sendMail(to: string, subject: string, text: string) {
  if (transport) await transport.sendMail({ from: env.MAIL_FROM, to, subject, text })
  else console.info(`Mail to ${to}: ${subject}\n${text}`)
}
