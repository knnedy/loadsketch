import "server-only";

// Outside services are optional. While developing, what needs them is still shown.
const dev = process.env.NODE_ENV === "development";
const { GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET, RESEND_API_KEY, EMAIL_FROM, RESEND_URL } = process.env;

export const google =
  GOOGLE_CLIENT_ID && GOOGLE_CLIENT_SECRET
    ? { clientId: GOOGLE_CLIENT_ID, clientSecret: GOOGLE_CLIENT_SECRET }
    : null;

export const mail =
  RESEND_API_KEY && EMAIL_FROM
    ? { key: RESEND_API_KEY, from: EMAIL_FROM, url: RESEND_URL || "https://api.resend.com/emails" }
    : null;

// "unset" shows the button, which then says that the keys are missing.
export const googleState: "ready" | "unset" | "off" = google ? "ready" : dev ? "unset" : "off";
export const canEmail = mail !== null || dev;
