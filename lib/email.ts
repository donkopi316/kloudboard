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
        <!DOCTYPE html PUBLIC "-
        <html style="height:100%" dir="ltr" lang="en">
          <head>
            <meta name="viewport" content="width=device-width, initial-scale=1.0">
            <meta http-equiv="Content-Type" content="text/html; charset=UTF-8">
          </head>
          <body style="font-family:ui-sans-serif,system-ui,-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,'Helvetica Neue',Arial,'Noto Sans',sans-serif;margin:0;display:flex;height:100%;justify-content:center;background-color:#ffffff;padding-top:2rem">
            <table align="center" width="100%" border="0" cellPadding="0" cellSpacing="0" role="presentation" style="max-width:37.5em;margin:0 auto;height:100%">
              <tbody><tr><td>
                <table align="center" width="100%" border="0" cellPadding="0" cellSpacing="0" role="presentation" style="display:flex;height:100%;justify-content:center;background-color:#ffffff;padding:2rem 1.5rem;font-size:1rem;line-height:1.5rem">
                  <tbody><tr><td>
                    <div style="width:100%;text-align:center">
                      <h1 style="font-size:1.5rem;line-height:2rem;margin-bottom:1rem">You've been invited to join ${projectName}</h1>
                      <p style="font-size:14px;line-height:24px;margin:16px 0">${inviterEmail} has invited you to join as a <strong>${role}</strong>.</p>
                      <p style="font-size:14px;line-height:24px;margin:16px 0;color:#666">This invitation will expire in 7 days.</p>
                    </div>
                    <div style="width:100%;text-align:center;margin-top:2rem">
                      <a href="${inviteLink}" style="color:#000000;text-decoration:underline;font-weight:500">Accept invitation</a>
                    </div>
                  </td></tr></tbody>
                </table>
              </td></tr></tbody>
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
                  
                  ${
                    link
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
