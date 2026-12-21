export interface CalendarExportEvent {
  id?: string;
  title: string;
  description?: string;
  location?: string;
  startTime: string;
  endTime?: string;
}

function formatIcsUtc(iso: string): string {
  const date = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, '0');
  return (
    `${date.getUTCFullYear()}` +
    `${pad(date.getUTCMonth() + 1)}` +
    `${pad(date.getUTCDate())}T` +
    `${pad(date.getUTCHours())}` +
    `${pad(date.getUTCMinutes())}` +
    `${pad(date.getUTCSeconds())}Z`
  );
}

function escapeIcsText(value: string): string {
  return value
    .replace(/\\/g, '\\\\')
    .replace(/\r?\n/g, '\\n')
    .replace(/,/g, '\\,')
    .replace(/;/g, '\\;');
}

function resolveEndIso(startTime: string, endTime?: string): string {
  if (endTime) return endTime;
  const start = new Date(startTime);
  return new Date(start.getTime() + 2 * 60 * 60 * 1000).toISOString();
}

export function generateEventIcsContent(event: CalendarExportEvent): string {
  const startUtc = formatIcsUtc(event.startTime);
  const endUtc = formatIcsUtc(resolveEndIso(event.startTime, event.endTime));
  const nowUtc = formatIcsUtc(new Date().toISOString());
  const uid = `${event.id || Date.now()}@unievent.edu.vn`;

  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//UniEvent//Student Event Management System//VI',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'BEGIN:VEVENT',
    `UID:${uid}`,
    `DTSTAMP:${nowUtc}`,
    `DTSTART:${startUtc}`,
    `DTEND:${endUtc}`,
    `SUMMARY:${escapeIcsText(event.title)}`,
    event.location ? `LOCATION:${escapeIcsText(event.location)}` : null,
    event.description ? `DESCRIPTION:${escapeIcsText(event.description)}` : null,
    'BEGIN:VALARM',
    'TRIGGER:-PT30M',
    'ACTION:DISPLAY',
    `DESCRIPTION:Nhắc nhở sắp diễn ra sự kiện ${escapeIcsText(event.title)}`,
    'END:VALARM',
    'END:VEVENT',
    'END:VCALENDAR',
  ].filter(Boolean);

  return `${lines.join('\r\n')}\r\n`;
}

export function downloadEventIcs(event: CalendarExportEvent): void {
  const icsContent = generateEventIcsContent(event);
  const blob = new Blob([icsContent], { type: 'text/calendar;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const safeName =
    event.title
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-zA-Z0-9-_]+/g, '_')
      .slice(0, 40) || 'UniEvent';

  const link = document.createElement('a');
  link.href = url;
  link.download = `${safeName}.ics`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

export function buildGoogleCalendarUrl(event: CalendarExportEvent): string {
  const startUtc = formatIcsUtc(event.startTime);
  const endUtc = formatIcsUtc(resolveEndIso(event.startTime, event.endTime));
  const params = new URLSearchParams({
    action: 'TEMPLATE',
    text: event.title,
    dates: `${startUtc}/${endUtc}`,
  });

  if (event.location) {
    params.set('location', event.location);
  }
  if (event.description) {
    params.set('details', event.description.slice(0, 1200));
  }

  return `https://calendar.google.com/calendar/render?${params.toString()}`;
}
