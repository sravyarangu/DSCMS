import nodemailer from 'nodemailer';

export function isEmailConfigured() {
  return Boolean(process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASSWORD && process.env.SMTP_FROM);
}

export async function sendPasswordResetEmail(email, token) {
  if (!isEmailConfigured()) {
    const error = new Error('Password reset email is not configured. Contact the system administrator.');
    error.status = 503;
    throw error;
  }
  const frontendUrl = process.env.FRONTEND_URL;
  if (!frontendUrl) {
    const error = new Error('Password reset email is not configured. Contact the system administrator.');
    error.status = 503;
    throw error;
  }

  const port = Number(process.env.SMTP_PORT || 587);
  const transporter = nodemailer.createTransport({
    host: process.env.SMTP_HOST,
    port,
    secure: process.env.SMTP_SECURE === 'true',
    auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASSWORD },
  });
  const resetUrl = new URL('/reset-password', frontendUrl);
  resetUrl.searchParams.set('token', token);
  try {
    await transporter.sendMail({
      from: process.env.SMTP_FROM,
      to: email,
      subject: 'DSCMS | Password reset',
      text: `Use this one-time link to reset your Digital Spare and Consumables Management System (DSCMS) password. It expires in 30 minutes:\n\n${resetUrl.toString()}\n\nIf you did not request this, ignore this email.`,
    });
  } catch {
    const error = new Error('Password reset email could not be sent. Please try again later.');
    error.status = 502;
    throw error;
  }
}

export async function sendWorkflowNotificationEmail(email, subject, message, link) {
  if (!isEmailConfigured()) {
    const error = new Error('Email notifications are not configured.');
    error.status = 503;
    throw error;
  }
  const port = Number(process.env.SMTP_PORT || 587);
  const transporter = nodemailer.createTransport({
    host: process.env.SMTP_HOST,
    port,
    secure: process.env.SMTP_SECURE === 'true',
    auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASSWORD },
  });
  try {
    await transporter.sendMail({
      from: process.env.SMTP_FROM,
      to: email,
      subject: `DSCMS | ${subject}`,
      text: `${message}\n\nOpen DSCMS: ${new URL(link, process.env.FRONTEND_URL || 'http://localhost:5173').toString()}`,
    });
  } catch {
    const error = new Error('Email notification could not be sent.');
    error.status = 502;
    throw error;
  }
}
