import { google } from "googleapis";

const SCOPES = [
  "https://www.googleapis.com/auth/calendar",
  "https://www.googleapis.com/auth/calendar.events",
  // Needed for creating tasks from chat in Google Tasks
  "https://www.googleapis.com/auth/tasks",
];

interface GoogleTokens {
  access_token: string;
  refresh_token?: string;
  expiry_date?: number;
}

interface MeetingAttendee {
  email: string;
  name?: string;
  type: "internal" | "external";
}

interface CreateEventParams {
  title: string;
  description?: string;
  startTime: Date;
  endTime: Date;
  attendees: MeetingAttendee[];
  organizer: {
    email: string;
    name?: string;
  };
  meetingId?: string;
}

export function getOAuth2Client(tokens: GoogleTokens) {
  const oauth2Client = new google.auth.OAuth2(
    process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID,
    process.env.NEXT_PUBLIC_GOOGLE_CLIENT_SECRET,
    process.env.NEXT_PUBLIC_GOOGLE_REDIRECT_URI,
  );

  oauth2Client.setCredentials({
    access_token: tokens.access_token,
    refresh_token: tokens.refresh_token,
    expiry_date: tokens.expiry_date,
  });

  return oauth2Client;
}

export function getAuthUrl(state?: string) {
  const oauth2Client = new google.auth.OAuth2(
    process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID,
    process.env.NEXT_PUBLIC_GOOGLE_CLIENT_SECRET,
    process.env.NEXT_PUBLIC_GOOGLE_REDIRECT_URI,
  );

  const url = oauth2Client.generateAuthUrl({
    access_type: "offline",
    scope: SCOPES,
    prompt: "consent",
    state: state,
  });

  return url;
}

export async function getTokensFromCode(code: string) {
  const oauth2Client = new google.auth.OAuth2(
    process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID,
    process.env.NEXT_PUBLIC_GOOGLE_CLIENT_SECRET,
    process.env.NEXT_PUBLIC_GOOGLE_REDIRECT_URI,
  );

  const { tokens } = await oauth2Client.getToken(code);
  return tokens;
}

export async function refreshAccessToken(refreshToken: string) {
  const oauth2Client = new google.auth.OAuth2(
    process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID,
    process.env.NEXT_PUBLIC_GOOGLE_CLIENT_SECRET,
    process.env.NEXT_PUBLIC_GOOGLE_REDIRECT_URI,
  );

  oauth2Client.setCredentials({
    refresh_token: refreshToken,
  });

  const { credentials } = await oauth2Client.refreshAccessToken();
  return credentials;
}

export async function createCalendarEvent(
  tokens: GoogleTokens,
  params: CreateEventParams,
) {
  const oauth2Client = getOAuth2Client(tokens);
  const calendar = google.calendar({ version: "v3", auth: oauth2Client });

  const attendees = params.attendees.map((attendee) => ({
    email: attendee.email,
    displayName: attendee.name,
    responseStatus: "needsAction",
  }));

  const event = {
    summary: params.title,
    description: params.description,
    start: {
      dateTime: params.startTime.toISOString(),
      timeZone: "UTC",
    },
    end: {
      dateTime: params.endTime.toISOString(),
      timeZone: "UTC",
    },
    attendees: attendees,
    conferenceData: {
      createRequest: {
        requestId: params.meetingId || `meet-${Date.now()}`,
        conferenceSolutionKey: {
          type: "hangoutsMeet",
        },
      },
    },
    reminders: {
      useDefault: false,
      overrides: [
        { method: "email", minutes: 24 * 60 },
        { method: "popup", minutes: 30 },
      ],
    },
    guestsCanModify: false,
    guestsCanInviteOthers: true,
    guestsCanSeeOtherGuests: true,
  };

  const response = await calendar.events.insert({
    calendarId: "primary",
    conferenceDataVersion: 1,
    sendUpdates: "all",
    requestBody: event,
  });

  return {
    eventId: response.data.id!,
    meetLink: response.data.hangoutLink!,
    htmlLink: response.data.htmlLink!,
    attendees: response.data.attendees || [],
  };
}

export async function updateCalendarEvent(
  tokens: GoogleTokens,
  eventId: string,
  params: Partial<CreateEventParams>,
) {
  const oauth2Client = getOAuth2Client(tokens);
  const calendar = google.calendar({ version: "v3", auth: oauth2Client });

  const updateData: any = {};

  if (params.title) updateData.summary = params.title;
  if (params.description !== undefined)
    updateData.description = params.description;
  if (params.startTime) {
    updateData.start = {
      dateTime: params.startTime.toISOString(),
      timeZone: "UTC",
    };
  }
  if (params.endTime) {
    updateData.end = {
      dateTime: params.endTime.toISOString(),
      timeZone: "UTC",
    };
  }
  if (params.attendees) {
    updateData.attendees = params.attendees.map((attendee) => ({
      email: attendee.email,
      displayName: attendee.name,
    }));
  }

  const response = await calendar.events.patch({
    calendarId: "primary",
    eventId: eventId,
    sendUpdates: "all",
    requestBody: updateData,
  });

  return response.data;
}

export async function deleteCalendarEvent(
  tokens: GoogleTokens,
  eventId: string,
) {
  const oauth2Client = getOAuth2Client(tokens);
  const calendar = google.calendar({ version: "v3", auth: oauth2Client });

  await calendar.events.delete({
    calendarId: "primary",
    eventId: eventId,
    sendUpdates: "all",
  });
}

export async function getEventAttendees(tokens: GoogleTokens, eventId: string) {
  const oauth2Client = getOAuth2Client(tokens);
  const calendar = google.calendar({ version: "v3", auth: oauth2Client });

  const response = await calendar.events.get({
    calendarId: "primary",
    eventId: eventId,
  });

  return response.data.attendees || [];
}

export async function watchCalendar(
  tokens: GoogleTokens,
  webhookUrl: string,
  channelId: string,
) {
  const oauth2Client = getOAuth2Client(tokens);
  const calendar = google.calendar({ version: "v3", auth: oauth2Client });

  const response = await calendar.events.watch({
    calendarId: "primary",
    requestBody: {
      id: channelId,
      type: "web_hook",
      address: webhookUrl,
    },
  });

  return response.data;
}
