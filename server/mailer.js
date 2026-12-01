// Sends emails (password reset codes) through any SMTP service: Gmail App Password, Brevo, Resend, Outlook...
// Configure it with SMTP_* lines in .env. Without them, emails are printed in this terminal instead (handy for testing).
const nodemailer = require('nodemailer');

function createMailer(env = process.env) {
  const configured = !!(env.SMTP_HOST && env.SMTP_USER && env.SMTP_PASS);
  const transport = configured ? nodemailer.createTransport({
    host: env.SMTP_HOST,
    port: Number(env.SMTP_PORT) || 587,
    secure: Number(env.SMTP_PORT) === 465,       // 465 = SSL, 587 = STARTTLS
    auth: { user: env.SMTP_USER, pass: env.SMTP_PASS },
  }) : null;
  const from = env.MAIL_FROM || (env.SMTP_USER ? `Decision Journal <${env.SMTP_USER}>` : 'Decision Journal');

  return {
    configured,
    async send({ to, subject, text, html }) {
      if (!transport) {
        console.log(`\n  [email not configured - printed here instead]\n  To: ${to}\n  Subject: ${subject}\n  ${text.replace(/\n/g, '\n  ')}\n`);
        return;
      }
      await transport.sendMail({ from, to, subject, text, html });
    },
  };
}
module.exports = { createMailer };
