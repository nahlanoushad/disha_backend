import sendEmail from './sendEmail.js';

let customEmailSender = null;

/**
 * Override the email sender in automated tests without sending real emails.
 * Pass null to restore the default sendEmail utility.
 */
export const setInvitationEmailSender = (senderFn) => {
  customEmailSender = typeof senderFn === 'function' ? senderFn : null;
};

/**
 * Check required email and frontend URL environment variables.
 * Does not expose secret values.
 * @returns {{ configured: boolean, missing: string[] }}
 */
export const checkInvitationEmailConfig = () => {
  const missing = [];
  if (!process.env.EMAIL_USER || !process.env.EMAIL_USER.trim()) {
    missing.push('EMAIL_USER');
  }
  if (!process.env.EMAIL_PASS || !process.env.EMAIL_PASS.trim()) {
    missing.push('EMAIL_PASS');
  }
  if (!process.env.FRONTEND_URL || !process.env.FRONTEND_URL.trim()) {
    missing.push('FRONTEND_URL');
  }
  return {
    configured: missing.length === 0,
    missing
  };
};

/**
 * Escape user-provided strings before inserting into HTML templates.
 */
export const escapeHtml = (value) => {
  if (value === null || value === undefined) return '';
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
};

/**
 * Send a DISHA Admin Invitation email using the existing sendEmail utility.
 */
export const sendAdminInvitationEmail = async ({
  name,
  email,
  title,
  collegeName,
  permissions = [],
  rawToken,
  expiresAt,
  invitedByName
}) => {
  const config = checkInvitationEmailConfig();
  if (!config.configured) {
    throw new Error(
      `Email service is not configured. Missing environment variable(s): ${config.missing.join(', ')}`
    );
  }

  const baseFrontendUrl = process.env.FRONTEND_URL.trim().replace(/\/+$/, '');
  const invitationUrl = `${baseFrontendUrl}/admin/accept-invite?token=${encodeURIComponent(rawToken)}`;
  const expiryString = new Date(expiresAt).toUTCString();

  const safeName = escapeHtml(name);
  const safeEmail = escapeHtml(email);
  const safeTitle = escapeHtml(title || 'Sub-Admin');
  const safeCollegeName = escapeHtml(collegeName || 'Assigned Institution');
  const safeInviter = escapeHtml(invitedByName || 'Super Administrator');
  const safeUrl = escapeHtml(invitationUrl);
  const safeExpiry = escapeHtml(expiryString);
  const formattedModules = Array.isArray(permissions) && permissions.length > 0
    ? permissions.map((p) => escapeHtml(p)).join(', ')
    : 'Assigned modules';

  const subject = 'DISHA Admin Invitation';

  const message = [
    `Hello ${name},`,
    '',
    `You have been invited by ${invitedByName || 'Super Administrator'} to join the DISHA Admin Portal as a ${title || 'Sub-Admin'} for ${collegeName || 'your assigned college'}.`,
    `Assigned Modules: ${Array.isArray(permissions) ? permissions.join(', ') : ''}`,
    '',
    `Accept your invitation and set up your password using the link below:`,
    invitationUrl,
    '',
    `This invitation expires in 24 hours (${expiryString}).`,
    `Security Notice: This invitation is intended exclusively for ${email}. Do not share this link with anyone.`
  ].join('\n');

  const html = `
    <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Arial, sans-serif; max-width: 600px; margin: 0 auto; background-color: #f8fafc; padding: 24px; color: #0f172a;">
      <div style="background: linear-gradient(135deg, #0f172a 0%, #1e3a8a 100%); padding: 24px 28px; border-radius: 14px 14px 0 0; text-align: left;">
        <span style="display: inline-block; font-size: 20px; font-weight: 800; color: #ffffff; letter-spacing: -0.02em;">DISHA</span>
        <span style="display: inline-block; margin-left: 8px; padding: 2px 8px; font-size: 11px; font-weight: 700; background-color: #2563eb; color: #ffffff; border-radius: 6px; vertical-align: middle;">ADMIN</span>
        <p style="margin: 6px 0 0; font-size: 13px; color: #cbd5e1;">Higher Education Guidance Platform</p>
      </div>
      <div style="background-color: #ffffff; padding: 28px; border: 1px solid #e2e8f0; border-top: none; border-radius: 0 0 14px 14px;">
        <h2 style="margin: 0 0 14px; font-size: 20px; color: #0f172a;">You're Invited to DISHA Admin Portal</h2>
        <p style="margin: 0 0 14px; font-size: 15px; line-height: 1.6; color: #334155;">
          Hello <strong>${safeName}</strong>,
        </p>
        <p style="margin: 0 0 16px; font-size: 15px; line-height: 1.6; color: #334155;">
          <strong>${safeInviter}</strong> has invited you to join the DISHA Admin Portal as a <strong>${safeTitle}</strong> for <strong>${safeCollegeName}</strong>.
        </p>
        <div style="margin: 0 0 18px; padding: 12px 14px; background-color: #f8fafc; border: 1px solid #e2e8f0; border-radius: 8px; font-size: 13px; color: #334155;">
          <div style="margin-bottom: 4px;"><strong>Assigned College:</strong> ${safeCollegeName}</div>
          <div><strong>Assigned Modules:</strong> ${formattedModules}</div>
        </div>
        <div style="margin: 24px 0; text-align: center;">
          <a href="${safeUrl}" style="display: inline-block; padding: 12px 24px; background-color: #2563eb; color: #ffffff; text-decoration: none; font-weight: 600; font-size: 15px; border-radius: 10px;">
            Accept Invitation &amp; Set Password
          </a>
        </div>
        <p style="margin: 0 0 12px; font-size: 13px; line-height: 1.5; color: #475569;">
          <strong>Expiration:</strong> This invitation link is valid for <strong>24 hours</strong> (until ${safeExpiry}) and can only be used once.
        </p>
        <div style="margin-top: 18px; padding: 12px 14px; background-color: #f1f5f9; border-left: 4px solid #2563eb; border-radius: 6px;">
          <p style="margin: 0; font-size: 12px; line-height: 1.5; color: #475569;">
            <strong>Security Notice:</strong> This invitation is intended exclusively for <strong>${safeEmail}</strong>. If you did not expect this invitation, please ignore this email or contact the DISHA Super Administrator.
          </p>
        </div>
      </div>
    </div>
  `;

  const sender = customEmailSender || sendEmail;
  await sender({
    email,
    subject,
    message,
    html
  });
};
