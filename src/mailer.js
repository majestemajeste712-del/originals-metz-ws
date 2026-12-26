const nodemailer = require('nodemailer');

/**
 * Moteur d'envoi d'emails WS V3 (vérification de compte 6 chiffres).
 * Supporte :
 *  1) SMTP réel configuré dans WS Admin (Gmail App Password, Brevo, OVH, Ionos, etc.) ou env SMTP_*
 *  2) API Resend (RESEND_API_KEY ou clé configurée dans WS Admin)
 *  3) Mode aperçu sécurisé si aucun serveur email n'est encore configuré (retourne previewCode pour test immédiat)
 */
async function sendVerificationCodeEmail({ to, fullName, code, store }) {
  const emailCfg = store?.emailConfig || {};
  const fromEmail = emailCfg.fromEmail || process.env.SMTP_FROM || emailCfg.smtpUser || 'no-reply@ws-commande.fr';
  const fromName = emailCfg.fromName || 'WS — Commande directe';
  const subject = `${code} — Votre code de vérification WS`;

  const html = `
    <div style="font-family:Inter,system-ui,-apple-system,sans-serif;max-width:480px;margin:0 auto;background:#ffffff;border:1px solid #e7e5e4;border-radius:16px;overflow:hidden;">
      <div style="background:#111215;color:#f5efe6;padding:24px 28px;text-align:center;">
        <div style="display:inline-block;padding:6px 14px;border:1px solid rgba(212,161,84,0.45);border-radius:10px;font-weight:800;letter-spacing:4px;font-size:18px;color:#e7c280;">WS</div>
        <div style="font-size:13px;color:rgba(245,239,230,0.75);margin-top:8px;">Sécurité de votre compte client</div>
      </div>
      <div style="padding:28px;">
        <p style="font-size:15px;color:#111215;margin:0 0 12px;">Bonjour <strong>${String(fullName || '').replace(/[<>&"]/g, '')}</strong>,</p>
        <p style="font-size:14px;color:#57534e;line-height:1.6;margin:0 0 20px;">
          Saisissez ce code à 6 chiffres dans l’application <strong>WS</strong> pour valider votre adresse email et commander dans le restaurant de votre choix :
        </p>
        <div style="background:#f6f4ef;border:1px solid #e7e2d9;border-radius:14px;padding:18px;text-align:center;margin-bottom:20px;">
          <div style="font-size:34px;font-weight:800;letter-spacing:10px;color:#111215;font-family:'Courier New',monospace;">${code}</div>
          <div style="font-size:12px;color:#78716c;margin-top:8px;">Valable pendant 15 minutes</div>
        </div>
        <p style="font-size:12px;color:#a8a29e;margin:0;">Si vous n’êtes pas à l’origine de cette inscription, ignorez simplement cet email.</p>
      </div>
    </div>
  `;
  const text = `Bonjour ${fullName},\n\nVotre code de vérification WS est : ${code}\n(Valable 15 minutes)\n\nL'équipe WS`;

  // 1) Resend API si configurée
  const resendKey = emailCfg.resendApiKey || process.env.RESEND_API_KEY || '';
  if (resendKey && resendKey.startsWith('re_')) {
    try {
      const r = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${resendKey}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          from: `${fromName} <${fromEmail}>`,
          to: [to],
          subject,
          html,
          text
        }),
        signal: AbortSignal.timeout(8000)
      });
      if (r.ok) return { sent: true, mode: 'resend', previewCode: null };
      const errBody = await r.json().catch(() => ({}));
      console.error('[MAILER] Resend error:', errBody);
      return { sent: false, mode: 'resend_error', error: errBody.message || `Erreur Resend (${r.status})`, previewCode: null };
    } catch (err) {
      console.error('[MAILER] Resend network error:', err.message);
      return { sent: false, mode: 'resend_error', error: err.message, previewCode: null };
    }
  }

  // 2) SMTP réel (Gmail, Brevo, OVH, etc.)
  const host = emailCfg.smtpHost || process.env.SMTP_HOST || '';
  const port = Number(emailCfg.smtpPort || process.env.SMTP_PORT || 587);
  const user = emailCfg.smtpUser || process.env.SMTP_USER || '';
  const pass = emailCfg.smtpPass || process.env.SMTP_PASS || '';

  if (host && user && pass) {
    try {
      const transporter = nodemailer.createTransport({
        host,
        port,
        secure: port === 465,
        auth: { user, pass },
        connectionTimeout: 8000,
        greetingTimeout: 8000
      });
      await transporter.sendMail({
        from: `"${fromName}" <${fromEmail}>`,
        to,
        subject,
        text,
        html
      });
      return { sent: true, mode: 'smtp', previewCode: null };
    } catch (err) {
      console.error('[MAILER] SMTP error:', err.message);
      return { sent: false, mode: 'smtp_error', error: err.message, previewCode: null };
    }
  }

  // 3) Mode aperçu (aucun SMTP/Resend configuré pour l'instant -> permet de tester immédiatement)
  console.log(`[MAILER PREVIEW] Code de vérification WS pour ${to} : ${code}`);
  return { sent: false, mode: 'preview', previewCode: code };
}

async function testEmailConnection({ to, store }) {
  const code = '123456';
  const res = await sendVerificationCodeEmail({ to, fullName: 'Test WS Admin', code, store });
  if (res.sent) return { ok: true, mode: res.mode, message: `Email de test envoyé avec succès à ${to} via ${res.mode.toUpperCase()}.` };
  if (res.mode === 'preview') {
    return { ok: false, mode: 'preview', message: 'Aucun serveur SMTP ou clé Resend n’est encore configuré. Enregistrez vos identifiants SMTP (ex. Gmail/Brevo) ou Resend puis re-testez.' };
  }
  return { ok: false, mode: res.mode, message: `Échec de l’envoi : ${res.error || 'vérifiez vos identifiants SMTP/Resend.'}` };
}

module.exports = { sendVerificationCodeEmail, testEmailConnection };
