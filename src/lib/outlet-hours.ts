import type { Outlet } from '@/types/database';

function minutes(value: string, allow24 = false): number | null {
  const match = value?.trim().match(/^(\d{1,2}):(\d{2})\s*(AM|PM)?$/i);
  if (!match) return null;
  let hour = Number(match[1]);
  const minute = Number(match[2]);
  if (minute > 59) return null;
  if (match[3]) {
    if (hour < 1 || hour > 12) return null;
    hour = (hour % 12) + (match[3].toUpperCase() === 'PM' ? 12 : 0);
  } else if (allow24 && hour === 24 && minute === 0) {
    return 24 * 60;
  } else if (hour > 23) {
    return null;
  }
  return hour * 60 + minute;
}

export function normalizeTimeString(value: string, allow24 = false): string | null {
  const total = minutes(value, allow24);
  if (total === null) return null;
  const h = Math.floor(total / 60);
  const m = total % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

export function validateTimingsPatch(openRaw: unknown, closeRaw: unknown): { open: string; close: string } | null {
  if (typeof openRaw !== 'string' || typeof closeRaw !== 'string') return null;
  const open = normalizeTimeString(openRaw, false);
  const close = normalizeTimeString(closeRaw, true);
  if (!open || !close) return null;
  const start = minutes(open, false);
  const end = minutes(close, true);
  if (start === null || end === null || start === end) return null;
  return { open, close };
}

export type OutletCloseReason = 'open' | 'manual_closed' | 'paused' | 'hours_missing' | 'outside_hours';

export function outletHours(outlet: Outlet, now = new Date()) {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Kolkata',
    weekday: 'short',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(now);
  const part = (type: string) => parts.find((p) => p.type === type)?.value || '';
  const day = part('weekday').toLowerCase();
  const configured = Boolean(outlet.opening_hours && Object.keys(outlet.opening_hours).length > 0);
  const hours = configured && outlet.opening_hours?.[day] !== undefined ? outlet.opening_hours[day] : outlet.timings;
  const current = Number(part('hour')) * 60 + Number(part('minute'));
  const start = minutes(hours?.open || '', false);
  const end = minutes(hours?.close || '', true);
  let scheduled = start !== null && end !== null && (start === end || (start < end ? current >= start && current < end : current >= start));
  // Overnight service before midnight belongs to yesterday's schedule.
  const days = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];
  const yesterday = days[(days.indexOf(day) + 6) % 7];
  const previous = configured && outlet.opening_hours?.[yesterday] !== undefined ? outlet.opening_hours[yesterday] : outlet.timings;
  const ps = minutes(previous?.open || '', false);
  const pe = minutes(previous?.close || '', true);
  if (ps !== null && pe !== null && ps > pe && current < pe) scheduled = true;
  const paused = Boolean(outlet.pause_until && Date.parse(outlet.pause_until) > now.getTime());
  const manualOpen = Boolean(outlet.is_open && outlet.status !== 'paused');
  const open = manualOpen && !paused && scheduled;
  const reason: OutletCloseReason = open
    ? 'open'
    : paused || outlet.status === 'paused'
      ? 'paused'
      : !outlet.is_open
        ? 'manual_closed'
        : start === null || end === null
          ? 'hours_missing'
          : 'outside_hours';
  const label = open
    ? 'Closes at ' + hours?.close
    : reason === 'paused'
      ? 'Paused temporarily'
      : reason === 'manual_closed'
        ? 'Closed manually'
        : 'Opens at ' + (hours?.open || 'hours to be confirmed');
  return { open, label, hours, reason, scheduled, paused, manualOpen };
}
