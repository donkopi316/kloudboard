import { Resend } from "resend";

const resend = new Resend(process.env.NEXT_PUBLIC_RESEND_API_KEY);

export async function sendInvitationEmail({
  to,
  projectName,
  inviterEmail,
  role,
  inviteLink,
}: {
  to: string;
  projectName: string;
  inviterEmail: string;
  role: string;
  inviteLink: string;
}) {
  try {
    const { data, error } = await resend.emails.send({
      from: `${process.env.NEXT_PUBLIC_RESEND_FROM_NAME} <${process.env.NEXT_PUBLIC_RESEND_FROM_EMAIL}>`,
      to: [to],
      subject: `You've been invited to join ${projectName}`,
      html: `
        <!DOCTYPE html PUBLIC "-//W3C//DTD XHTML 1.0 Transitional//EN" "http://www.w3.org/TR/xhtml1/DTD/xhtml1-transitional.dtd">
        <html xmlns="http://www.w3.org/1999/xhtml">
          <head>
            <meta http-equiv="Content-Type" content="text/html; charset=UTF-8" />
            <meta name="viewport" content="width=device-width, initial-scale=1.0" />
            <meta name="color-scheme" content="light only" />
            <meta name="supported-color-schemes" content="light only" />
            <style>
              :root { color-scheme: light only; }
              [data-ogsc] .fw, .fw { color: #ffffff !important; }
              u + .body .fw { color: #ffffff !important; }
            </style>
          </head>
          <body class="body" style="margin:0;padding:0;background-color:#ffffff;font-family:Arial,Helvetica,sans-serif;">
            <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background-color:#ffffff;">
              <!-- Blue Hero Header -->
              <tr>
                <td align="center" bgcolor="#3d83f6" style="background-color:#3d83f6;padding:36px 20px;">
                  <table role="presentation" cellpadding="0" cellspacing="0" border="0">
                    <tr>
                      <td valign="middle" style="padding-right:10px;">
                        <img src="https://app.kloudboard.com/logo-inverted.png" alt="k" width="32" height="32" style="display:block;border:0;outline:none;" />
                      </td>
                      <td valign="middle">
                        <span class="fw" style="font-size:22px;font-weight:700;color:#ffffff !important;letter-spacing:-0.3px;text-decoration:none;">kloudboard</span>
                      </td>
                    </tr>
                  </table>
                </td>
              </tr>
              <!-- Body Content -->
              <tr>
                <td align="center" bgcolor="#ffffff" style="background-color:#ffffff;padding:44px 40px 48px 40px;">
                  <table role="presentation" width="520" cellpadding="0" cellspacing="0" border="0" style="max-width:520px;width:100%;">
                    <tr>
                      <td style="font-size:26px;font-weight:700;color:#1a1a1a;padding-bottom:12px;">You've been invited to join ${projectName}</td>
                    </tr>
                    <tr>
                      <td style="font-size:16px;line-height:24px;color:#555555;padding-bottom:36px;">
                        <strong>${inviterEmail}</strong> has invited you to join as a <strong>${role}</strong>. This invitation will expire in 7 days.
                      </td>
                    </tr>
                    <tr>
                      <td align="center">
                        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
                          <tr>
                            <td align="center" bgcolor="#3d83f6" style="background-color:#3d83f6;border-radius:12px;">
                              <!--[if mso]>
                              <v:roundrect xmlns:v="urn:schemas-microsoft-com:vml" xmlns:w="urn:schemas-microsoft-com:office:word" href="${inviteLink}" style="height:56px;v-text-anchor:middle;width:100%;" arcsize="21%" fillcolor="#3d83f6" stroke="f">
                              <w:anchorlock/>
                              <center style="font-size:18px;font-weight:bold;color:#ffffff;">Accept Invitation &rarr;</center>
                              </v:roundrect>
                              <![endif]-->
                              <!--[if !mso]><!-->
                              <a href="${inviteLink}" target="_blank" class="fw" style="display:block;padding:18px 0;font-size:18px;font-weight:700;color:#ffffff !important;text-decoration:none;text-align:center;mso-hide:all;">
                              <!--<![endif]-->
                              <span class="fw" style="color:#ffffff !important;">Accept Invitation &rarr;</span>
                              <!--[if !mso]><!-->
                              </a>
                              <!--<![endif]-->
                            </td>
                          </tr>
                        </table>
                      </td>
                    </tr>
                  </table>
                </td>
              </tr>
              <!-- Footer -->
              <tr>
                <td align="center" bgcolor="#ffffff" style="background-color:#ffffff;padding:20px 20px 40px 20px;border-top:1px solid #f0f0f0;">
                  <table role="presentation" cellpadding="0" cellspacing="0" border="0">
                    <tr>
                      <td align="center" style="font-size:13px;color:#999999;">
                        <a href="https://app.kloudboard.com" style="color:#999999;text-decoration:none;">Website</a>
                        <span style="padding:0 6px;">&middot;</span>
                        <a href="https://twitter.com/kloudboard" style="color:#999999;text-decoration:none;">Twitter</a>
                        <span style="padding:0 6px;">&middot;</span>
                        <a href="https://discord.gg/XZh4aYH4D7" style="color:#999999;text-decoration:none;">Discord</a>
                      </td>
                    </tr>
                    <tr>
                      <td align="center" style="font-size:12px;color:#bbbbbb;padding-top:8px;">
                        &copy; 2026 kloudboard &middot; 124 City Road, London, EC1V 2NX, UK
                      </td>
                    </tr>
                  </table>
                </td>
              </tr>
            </table>
          </body>
        </html>
      `,
    });

    if (error) {
      console.error("Error sending invitation email:", error);
      return { success: false, error };
    }

    return { success: true, data };
  } catch (error) {
    console.error("Error in sendInvitationEmail:", error);
    return { success: false, error };
  }
}

export async function sendBetaWelcomeEmail(to: string) {
  try {
    const { data, error } = await resend.emails.send({
      from: `${process.env.NEXT_PUBLIC_RESEND_FROM_NAME} <${process.env.NEXT_PUBLIC_RESEND_FROM_EMAIL}>`,
      to: [to],
      subject: "You're on the list!",
      html: `
        <!DOCTYPE html PUBLIC "-
        <html style="height:100%" dir="ltr" lang="en">
          <head>
            <meta name="viewport" content="width=device-width, initial-scale=1.0">
            <meta http-equiv="Content-Type" content="text/html; charset=UTF-8">
          </head>
          <body style="font-family:ui-sans-serif,system-ui,-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,'Helvetica Neue',Arial,'Noto Sans',sans-serif;margin:0;background-color:#ffffff;padding:2rem">
            <table align="center" width="100%" border="0" cellPadding="0" cellSpacing="0" role="presentation" style="max-width:600px;margin:0 auto;">
              <tbody><tr><td>
                <div style="text-align:left">
                  <p style="font-size:16px;line-height:26px;color:#374151;margin-bottom:24px">
                    You're on the kloudboard beta list. We'll email you when it's your turn.
                  </p>
                  
                  <p style="font-size:14px;color:#6B7280">
                    – Leo
                  </p>
                </div>
              </td></tr></tbody>
            </table>
          </body>
        </html>
      `,
    });

    if (error) {
      console.error("Error sending beta welcome email:", error);
      return { success: false, error };
    }

    return { success: true, data };
  } catch (error) {
    console.error("Error in sendBetaWelcomeEmail:", error);
    return { success: false, error };
  }
}

export async function sendBetaAcceptanceEmail(to: string) {
  try {
    const { data, error } = await resend.emails.send({
      from: `${process.env.NEXT_PUBLIC_RESEND_FROM_NAME} <${process.env.NEXT_PUBLIC_RESEND_FROM_EMAIL}>`,
      to: [to],
      subject: "You're in!",
      html: `
        <!DOCTYPE html PUBLIC "-
        <html style="height:100%" dir="ltr" lang="en">
          <head>
            <meta name="viewport" content="width=device-width, initial-scale=1.0">
            <meta http-equiv="Content-Type" content="text/html; charset=UTF-8">
          </head>
          <body style="font-family:ui-sans-serif,system-ui,-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,'Helvetica Neue',Arial,'Noto Sans',sans-serif;margin:0;background-color:#ffffff;padding:2rem">
            <table align="center" width="100%" border="0" cellPadding="0" cellSpacing="0" role="presentation" style="max-width:600px;margin:0 auto;">
              <tbody><tr><td>
                <div style="text-align:left">
                  <h1 style="font-size:24px;font-weight:bold;color:#111827;margin-bottom:16px">Welcome to kloudboard</h1>
                  
                  <p style="font-size:16px;line-height:26px;color:#374151;margin-bottom:16px">
                    Your account is ready. You can log in now :)
                  </p>
                  
                  <div style="margin:32px 0">
                    <a href="https://app.kloudboard.com/login"
                      Log in →
                    </a>
                  </div>
                  
                  <p style="font-size:15px;line-height:24px;color:#6B7280;margin-bottom:16px">
                    Questions? Just reply to this email, or contact us at support@app.kloudboard.com
                  </p>
                  
                  <p style="font-size:14px;color:#6B7280;margin-top:32px;padding-top:24px;border-top:1px solid #E5E7EB">
                    – Leo<br/>
                    <span style="color:#9CA3AF">kloudboard</span>
                  </p>
                </div>
              </td></tr></tbody>
            </table>
          </body>
        </html>
      `,
    });

    if (error) {
      console.error("Error sending beta acceptance email:", error);
      return { success: false, error };
    }

    return { success: true, data };
  } catch (error) {
    console.error("Error in sendBetaAcceptanceEmail:", error);
    return { success: false, error };
  }
}

export async function sendNotificationEmail({
  to,
  title,
  message,
  link,
}: {
  to: string;
  title: string;
  message: string;
  link?: string;
}) {
  try {
    const { data, error } = await resend.emails.send({
      from: `${process.env.NEXT_PUBLIC_RESEND_FROM_NAME} <${process.env.NEXT_PUBLIC_RESEND_FROM_EMAIL}>`,
      to: [to],
      subject: title,
      html: `
        <!DOCTYPE html PUBLIC "-
        <html style="height:100%" dir="ltr" lang="en">
          <head>
            <meta name="viewport" content="width=device-width, initial-scale=1.0">
            <meta http-equiv="Content-Type" content="text/html; charset=UTF-8">
          </head>
          <body style="font-family:ui-sans-serif,system-ui,-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,'Helvetica Neue',Arial,'Noto Sans',sans-serif;margin:0;background-color:#ffffff;padding:2rem">
            <table align="center" width="100%" border="0" cellPadding="0" cellSpacing="0" role="presentation" style="max-width:600px;margin:0 auto;">
              <tbody><tr><td>
                <div style="text-align:left">
                  <h1 style="font-size:24px;font-weight:bold;color:#111827;margin-bottom:16px">${title}</h1>
                  
                  <p style="font-size:16px;line-height:26px;color:#374151;margin-bottom:16px">
                    ${message}
                  </p>
                  
                  ${link
          ? `
                    <div style="margin:32px 0">
                      <a href="${link}" style="display:inline-block;background-color:#3B82F6;color:#ffffff;text-decoration:none;padding:12px 24px;border-radius:8px;font-weight:600;font-size:16px">
                        View Details →
                      </a>
                    </div>
                  `
          : ""
        }
                  
                  <p style="font-size:14px;color:#6B7280;margin-top:32px;padding-top:24px;border-top:1px solid #E5E7EB">
                    – kloudboard team<br/>
                    <span style="color:#9CA3AF">kloudboard</span>
                  </p>
                </div>
              </td></tr></tbody>
            </table>
          </body>
        </html>
      `,
    });

    if (error) {
      console.error("Error sending notification email:", error);
      return { success: false, error };
    }

    return { success: true, data };
  } catch (error) {
    console.error("Error in sendNotificationEmail:", error);
    return { success: false, error };
  }
}
