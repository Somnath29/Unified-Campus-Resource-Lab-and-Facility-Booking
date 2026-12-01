// src/services/timetableService.ts
import { PrismaClient } from "@prisma/client";
import { z } from "zod";
import * as XLSX from "xlsx";
import csv from "csv-parse/sync";
import { 
  parseInAppTimezone, 
  formatToAppTimezone, 
  getDayOfWeekInAppTz, 
  parseDayOfWeek,
  doTimesOverlap 
} from "../lib/time";
import { auditLog } from "./auditLog";

const prisma = new PrismaClient() as any;

// Type alias for Timetable Slot from Prisma (use any to avoid module conflicts)
type TimetableSlot = any;

/**
 * Schema for validating timetable row input.
 */
export const timetableRowSchema = z.object({
  roomCode: z.string().min(1, "Room code required"),
  courseCode: z.string().min(1, "Course code required"),
  courseName: z.string().min(1, "Course name required"),
  instructor: z.string().optional(),
  dayOfWeek: z.union([z.string(), z.number()]),
  startTime: z.string().regex(/^\d{1,2}:\d{2}$/, "Time must be HH:MM format"),
  endTime: z.string().regex(/^\d{1,2}:\d{2}$/, "Time must be HH:MM format"),
  department: z.string().optional(),
  semester: z.string().optional(),
  section: z.string().optional(),
});

export type TimetableRow = z.infer<typeof timetableRowSchema>;

/**
 * Parse time string (HH:MM or H:MM) into minutes from midnight in app timezone.
 */
export function parseTimeToMinutes(timeStr: string): number {
  const [hours, minutes] = timeStr.split(":").map(Number);
  if (isNaN(hours) || isNaN(minutes)) {
    throw new Error(`Invalid time format: ${timeStr}`);
  }
  return hours * 60 + minutes;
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
  
  // Set hours/minutes but we need to convert back to UTC
  const appDate = new Date();
  appDate.setUTCFullYear(targetDate.getUTCFullYear());
  appDate.setUTCMonth(targetDate.getUTCMonth());
  appDate.setUTCDate(targetDate.getUTCDate());
  
  // For now, store in UTC with the intended local time
  // This is handled by parseInAppTimezone
  const isoString = formatToAppTimezone(targetDate, "yyyy-MM-dd");
  const dateTimeString = `${isoString} ${String(hours).padStart(2, "0")}:${String(minutes).padStart(2, "0")}:00`;
  
  return parseInAppTimezone(dateTimeString);
}

/**
 * Validate CSV or XLSX file and return preview with errors.
 */
export async function validateTimetableImport(
  fileBuffer: Buffer,
  filename: string,
  semester?: string
) {
  const errors: Array<{ rowIndex: number; rowContent?: Record<string, any>; error: string }> = [];
  const warnings: Array<{ rowIndex: number; warning: string }> = [];
  const validated: Array<TimetableRow & { dayOfWeekNum: number; startMinutes: number; endMinutes: number }> = [];

  let rows: any[] = [];

  try {
    // Parse file based on extension
    if (filename.endsWith(".xlsx") || filename.endsWith(".xls")) {
      const workbook = XLSX.read(fileBuffer, { type: "buffer" });
      const sheetName = workbook.SheetNames[0];
      if (!sheetName) throw new Error("No sheets found in workbook");
      const sheet = workbook.Sheets[sheetName];
      rows = XLSX.utils.sheet_to_json(sheet);
    } else if (filename.endsWith(".csv")) {
      const text = fileBuffer.toString("utf-8");
      rows = csv.parse(text, {
        columns: true,
        skip_empty_lines: true,
        trim: true,
      });
    } else {
      throw new Error("File must be .csv or .xlsx");
    }

    if (!rows || rows.length === 0) {
      throw new Error("File is empty");
    }

    // Normalize keys to lowercase
    rows = rows.map((r: any) => {
      const normalized: any = {};
      for (const key in r) {
        normalized[key.toLowerCase()] = r[key];
      }
      return normalized;
    });

    // Validate each row
    for (let i = 0; i < rows.length; i++) {
      try {
        const rowData = rows[i];

        // Parse schema
        const parsed = timetableRowSchema.parse(rowData);

        // Parse day of week
        let dayOfWeekNum: number;
        if (typeof parsed.dayOfWeek === "string") {
          dayOfWeekNum = parseDayOfWeek(parsed.dayOfWeek);
        } else {
          dayOfWeekNum = parsed.dayOfWeek;
        }

        if (dayOfWeekNum < 0 || dayOfWeekNum > 6) {
          throw new Error(`Invalid day of week: ${parsed.dayOfWeek}`);
        }

        // Parse times
        const startMinutes = parseTimeToMinutes(parsed.startTime);
        const endMinutes = parseTimeToMinutes(parsed.endTime);

        // Handle cross-midnight entries (e.g., 22:00 to 02:00 next day)
        if (endMinutes <= startMinutes && endMinutes > 0) {
          warnings.push({
            rowIndex: i + 2,
            warning: `Entry crosses midnight (${parsed.startTime} to ${parsed.endTime})`,
          });
        }

        // Check room exists
        const resource = await prisma.resource.findFirst({
          where: { name: parsed.roomCode, deletedAt: null },
        });
        if (!resource) {
          throw new Error(`Room not found: ${parsed.roomCode}`);
        }

        validated.push({
          ...parsed,
          dayOfWeekNum,
          startMinutes,
          endMinutes,
        });
      } catch (err: any) {
        const message = err instanceof z.ZodError 
          ? err.errors.map(e => `${e.path.join(".")}: ${e.message}`).join("; ")
          : err instanceof Error ? err.message : "Unknown error";
        errors.push({
          rowIndex: i + 2, // Row numbers start at 2 (after header)
          rowContent: rows[i],
          error: message,
        });
      }
    }

    // Check for overlaps within validated rows
    for (let i = 0; i < validated.length; i++) {
      for (let j = i + 1; j < validated.length; j++) {
        const row1 = validated[i];
        const row2 = validated[j];

        // Check if same room, same day
        if (row1.roomCode === row2.roomCode && row1.dayOfWeekNum === row2.dayOfWeekNum) {
          // Check time overlap (handling cross-midnight)
          let overlap = false;
          if (row1.startMinutes < row1.endMinutes && row2.startMinutes < row2.endMinutes) {
            overlap = row1.startMinutes < row2.endMinutes && row2.startMinutes < row1.endMinutes;
          } else if (row1.startMinutes >= row1.endMinutes || row2.startMinutes >= row2.endMinutes) {
            // One or both cross midnight
            overlap = !(row1.endMinutes < row2.startMinutes || row2.endMinutes < row1.startMinutes);
          }

          if (overlap) {
            warnings.push({
              rowIndex: i + 2,
              warning: `Overlap detected with row ${j + 2} in ${row1.roomCode} on day ${row1.dayOfWeek}`,
            });
          }
        }
      }
    }

    // Check for overlaps with existing timetable entries
    if (semester) {
      for (const row of validated) {
        const existingConflicts = await prisma.timetableSlot.findMany({
          where: {
            resourceId: (await prisma.resource.findFirst({
              where: { name: row.roomCode },
            }))?.id,
            dayOfWeek: row.dayOfWeekNum,
            semester,
            validTo: null, // Only check active entries
          },
        });

        for (const existing of existingConflicts) {
          const existingStart = getDayOfWeekInAppTz(existing.startTime) === row.dayOfWeekNum 
            ? (existing.startTime.getHours() * 60 + existing.startTime.getMinutes())
            : 0;
          const existingEnd = getDayOfWeekInAppTz(existing.endTime) === row.dayOfWeekNum
            ? (existing.endTime.getHours() * 60 + existing.endTime.getMinutes())
            : 24 * 60;

          if (!(row.endMinutes <= existingStart || row.startMinutes >= existingEnd)) {
            warnings.push({
              rowIndex: validated.indexOf(row) + 2,
              warning: `Overlaps with existing entry: ${existing.courseCode} at ${existing.startTime}-${existing.endTime}`,
            });
          }
        }
      }
    }
  } catch (err: any) {
    throw new Error(`File parsing error: ${err.message}`);
  }

  return {
    errors,
    warnings,
    validated,
    summary: {
      total: rows.length,
      valid: validated.length,
      invalid: errors.length,
      withWarnings: warnings.length,
    },
  };
}

/**
 * Commit timetable import in a transaction.
 */
export async function commitTimetableImport(
  validatedRows: Array<TimetableRow & { dayOfWeekNum: number; startMinutes: number; endMinutes: number }>,
  options: {
    replaceSemester?: string;
    actorId: string;
  }
): Promise<{ createdCount: number; deletedCount: number }> {
  return await prisma.$transaction(async (tx: any) => {
    let deletedCount = 0;

    // Delete old entries if replacing semester
    if (options.replaceSemester) {
      const deleted = await tx.timetableSlot.deleteMany({
        where: { semester: options.replaceSemester },
      });
      deletedCount = deleted.count;
    }

    // Create new entries
    let createdCount = 0;
    for (const row of validatedRows) {
      const resource = await tx.resource.findFirst({
        where: { name: row.roomCode, deletedAt: null },
      });
      if (!resource) throw new Error(`Room not found: ${row.roomCode}`);

      // Create Date objects in app timezone
      const startTime = createDateInAppTimezone(row.dayOfWeekNum, row.startMinutes);
      let endTime = createDateInAppTimezone(row.dayOfWeekNum, row.endMinutes);

      // Handle cross-midnight: if end < start (in minutes), push to next day
      if (row.endMinutes < row.startMinutes) {
        endTime.setDate(endTime.getDate() + 1);
      }

      await tx.timetableSlot.create({
        data: {
          resourceId: resource.id,
          courseCode: row.courseCode,
          courseName: row.courseName,
          instructor: row.instructor || "",
          dayOfWeek: row.dayOfWeekNum,
          startTime,
          endTime,
          department: row.department,
          semester: row.semester || options.replaceSemester,
          section: row.section,
          validFrom: new Date(),
          validTo: null, // Active
        },
      });
      createdCount++;
    }

    return { createdCount, deletedCount };
  });
}

/**
 * Check if a time slot overlaps with any active timetable entries.
 */
export async function checkTimetableConflict(
  resourceId: string,
  startTime: Date,
  endTime: Date,
  excludeSemester?: string
): Promise<TimetableSlot | null> {
  const startDay = getDayOfWeekInAppTz(startTime);
  const endDay = getDayOfWeekInAppTz(endTime);

  // For now, check same day conflicts
  if (startDay !== endDay) {
    // Handle multi-day bookings by checking each day
    // This is simplified; a full implementation would check each day
  }

  const startMinutes = startTime.getHours() * 60 + startTime.getMinutes();
  const endMinutes = endTime.getHours() * 60 + endTime.getMinutes();

  const conflict = await prisma.timetableSlot.findFirst({
    where: {
      resourceId,
      dayOfWeek: startDay,
      validTo: null, // Only check active entries
      ...(excludeSemester && { NOT: { semester: excludeSemester } }),
    },
  });

  if (conflict) {
    const conflictStart = conflict.startTime.getHours() * 60 + conflict.startTime.getMinutes();
    const conflictEnd = conflict.endTime.getHours() * 60 + conflict.endTime.getMinutes();

    if (!(endMinutes <= conflictStart || startMinutes >= conflictEnd)) {
      return conflict;
    }
  }

  return null;
}

/**
 * Get active timetable entries for a resource in a specific semester.
 */
export async function getTimetableForResource(
  resourceId: string,
  semester?: string
): Promise<TimetableSlot[]> {
  return prisma.timetableSlot.findMany({
    where: {
      resourceId,
      validTo: null,
      ...(semester && { semester }),
    },
    orderBy: [{ dayOfWeek: "asc" }, { startTime: "asc" }],
  });
}

/**
 * Invalidate old timetable entries (soft-delete by setting validTo).
 */
export async function invalidateTimetableForSemester(
  semester: string,
  actorId: string
): Promise<number> {
  const result = await prisma.timetableSlot.updateMany({
    where: { semester, validTo: null },
    data: { validTo: new Date() },
  });

  await auditLog({
    actorId,
    action: "TIMETABLE_INVALIDATE",
    entityId: semester,
    entityType: "TIMETABLE",
    after: { invalidatedCount: result.count },
  });

  return result.count;
}
