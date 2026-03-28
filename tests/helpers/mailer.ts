import nodemailer from 'nodemailer';

const smtpUrl = process.env.MAILPIT_SMTP_URL ?? 'smtp://mailpit:1025';
const transport = nodemailer.createTransport(smtpUrl);

export const sendTestEmail = async (to: string, subject: string, html: string) => {
  await transport.sendMail({
    from: 'Ship Tests <no-reply@ship.test>',
    to,
    subject,
    html,
  });
};
