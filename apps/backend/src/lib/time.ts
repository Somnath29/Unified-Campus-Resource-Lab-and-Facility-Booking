// src/lib/time.ts
import { formatInTimeZone, utcToZonedTime, zonedTimeToUtc } from "date-fns-tz";
import { startOfDay, endOfDay, parseISO } from "date-fns";

export const APP_TIMEZONE = "Asia/Kolkata";

/**
 * Convert a Date to the app timezone string representation.
 */
export function formatToAppTimezone(date: Date, format: string = "yyyy-MM-dd HH:mm:ss"): string {
  return formatInTimeZone(date, APP_TIMEZONE, format);
}

/**
 * Parse a date string in app timezone.
 */
export function parseInAppTimezone(dateString: string): Date {
  return zonedTimeToUtc(parseISO(dateString), APP_TIMEZONE);
}

/**
 * Convert UTC Date to app timezone Date (preserving wall-clock time).
 */
export function toAppTimezone(utcDate: Date): Date {
  return utcToZonedTime(utcDate, APP_TIMEZONE);
}

/**
 * Get the day of week in app timezone (0 = Sunday, 1 = Monday, ..., 6 = Saturday).
 */
export function getDayOfWeekInAppTz(date: Date): number {
  const zonedDate = utcToZonedTime(date, APP_TIMEZONE);
  return zonedDate.getDay();
}

/**
 * Get hours in app timezone.
 */
export function getHoursInAppTz(date: Date): number {
  const zonedDate = utcToZonedTime(date, APP_TIMEZONE);
  return zonedDate.getHours();
}

/**
 * Get start of day in app timezone (00:00:00).
 */
export function getStartOfDayInAppTz(date: Date): Date {
  const zonedDate = utcToZonedTime(date, APP_TIMEZONE);
  return startOfDay(zonedDate);
}

/**
 * Get end of day in app timezone (23:59:59).
 */
export function getEndOfDayInAppTz(date: Date): Date {
  const zonedDate = utcToZonedTime(date, APP_TIMEZONE);
  return endOfDay(zonedDate);
}

/**
 * Check if two time ranges overlap in app timezone.
 */
export function doTimesOverlap(start1: Date, end1: Date, start2: Date, end2: Date): boolean {
  return start1 < end2 && start2 < end1;
}

/**
 * Parse day of week string to number (Mon=1, Sun=0, etc).
 */
export function parseDayOfWeek(dayStr: string): number {
  const days: Record<string, number> = {
    sunday: 0,
    monday: 1,
    tuesday: 2,
    wednesday: 3,
    thursday: 4,
    friday: 5,
    saturday: 6,
  };
  return days[dayStr.toLowerCase()] ?? 1;
}

/**
 * Create a Date object for a given day of week and time within app timezone.
 * Stores as UTC but represents the wall-clock time in the app timezone.
 */
export function createDateInAppTimezone(dayOfWeek: number, timeMinutes: number): Date {
  const now = new Date();
  
  // Calculate how many days to add/subtract to get the target day
  const currentDay = getDayOfWeekInAppTz(now);
  const daysOffset = (dayOfWeek - currentDay + 7) % 7;
  
  // Create target date in app timezone
  const targetDate = new Date(now);
  targetDate.setDate(targetDate.getDate() + daysOffset);
  
  const hours = Math.floor(timeMinutes / 60);
  const minutes = timeMinutes % 60;
  
  // Format as ISO string and parse back in app timezone
  const isoString = formatToAppTimezone(targetDate, "yyyy-MM-dd");
  const dateTimeString = `${isoString} ${String(hours).padStart(2, "0")}:${String(minutes).padStart(2, "0")}:00`;
  
  return parseInAppTimezone(dateTimeString);
}
