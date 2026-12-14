import { CredentialType } from "@/generated/prisma";
import { createExecutor, fail, requireFields } from "../../_shared/executor";
import { httpRequest } from "../../_shared/http";
import { asList } from "../../_shared/params";
import { getGoogleAccessToken } from "../_google/auth";

const iso = (text: string, label: string) => {
  const date = new Date(text);
  if (Number.isNaN(date.getTime()))
    return fail(`Google Calendar: ${label} is not a valid date/time`);
  return date.toISOString();
};

export const executor = createExecutor<{
  credentialId?: string;
  operation?: "create" | "list" | "delete";
  calendarId?: string;
  summary?: string;
  description?: string;
  location?: string;
  start?: string;
  end?: string;
  timeZone?: string;
  attendees?: string;
  eventId?: string;
  timeMin?: string;
  timeMax?: string;
  maxResults?: string | number;
}>({
  name: "google-calendar",
  defaultVariable: "event",
  run: async ({ data, render, jsonSecret }) => {
    requireFields("Google Calendar", data, {
      credentialId: "Service account",
      calendarId: "Calendar ID",
    });
    const token = await getGoogleAccessToken(
      await jsonSecret(
        data.credentialId,
        CredentialType.GOOGLE_SERVICE_ACCOUNT,
      ),
      ["https://www.googleapis.com/auth/calendar"],
    );
    const headers = { Authorization: `Bearer ${token}` };
    const base = `https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(render(data.calendarId))}/events`;

    switch (data.operation ?? "create") {
      case "list": {
        const { data: res } = await httpRequest(base, {
          headers,
          query: {
            singleEvents: "true",
            orderBy: "startTime",
            maxResults: String(Math.min(Number(data.maxResults) || 25, 250)),
            ...(data.timeMin
              ? { timeMin: iso(render(data.timeMin), "“From”") }
              : {}),
            ...(data.timeMax
              ? { timeMax: iso(render(data.timeMax), "“Until”") }
              : {}),
          },
        });
        const events = ((res as { items?: unknown[] }).items ??
          []) as unknown[];
        return { output: { events, count: events.length } };
      }
      case "delete": {
        requireFields("Google Calendar", data, { eventId: "Event id" });
        const id = render(data.eventId);
        await httpRequest(`${base}/${encodeURIComponent(id)}`, {
          method: "DELETE",
          headers,
        });
        return { output: { deleted: true, id } };
      }
      default: {
        requireFields("Google Calendar", data, {
          summary: "Title",
          start: "Start",
          end: "End",
        });
        const timeZone = data.timeZone?.trim() || undefined;
        const attendees = asList(render(data.attendees)).map((email) => ({
          email,
        }));
        const { data: res } = await httpRequest(base, {
          method: "POST",
          headers,
          json: {
            summary: render(data.summary),
            description: render(data.description) || undefined,
            location: data.location ? render(data.location) : undefined,
            start: { dateTime: iso(render(data.start), "Start"), timeZone },
            end: { dateTime: iso(render(data.end), "End"), timeZone },
            ...(attendees.length ? { attendees } : {}),
          },
        });
        const event = res as { id: string; htmlLink: string };
        return { output: { id: event.id, link: event.htmlLink } };
      }
    }
  },
});
