import { prisma } from '@/lib/prisma';
import { created, fail, ok, withErrorHandling } from '@/lib/api-response';
import { requireRole } from '@/lib/auth';
import { Role } from '@prisma/client';
import * as XLSX from 'xlsx';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const DAY_NAME_MAP: Record<string, number> = {
  sunday: 0,
  sun: 0,
  monday: 1,
  mon: 1,
  tuesday: 2,
  tue: 2,
  wednesday: 3,
  wed: 3,
  thursday: 4,
  thu: 4,
  friday: 5,
  fri: 5,
  saturday: 6,
  sat: 6,
};

function parseDayOfWeek(raw: string): number | null {
  const trimmed = raw.trim().toLowerCase();
  if (/^[0-6]$/.test(trimmed)) return parseInt(trimmed, 10);
  return DAY_NAME_MAP[trimmed] ?? null;
}

function normalizeTime(raw: unknown): string | null {
  if (typeof raw === 'number' && Number.isFinite(raw) && raw >= 0 && raw < 1) {
    // Excel serial time fraction of a day
    const totalMinutes = Math.round(raw * 24 * 60);
    const hh = String(Math.floor(totalMinutes / 60) % 24).padStart(2, '0');
    const mm = String(totalMinutes % 60).padStart(2, '0');
    return `${hh}:${mm}`;
  }
  const s = String(raw ?? '').trim();
  const match = s.match(/^(\d{1,2}):([0-5]\d)(?::[0-5]\d)?$/);
  if (!match) return null;
  const h = parseInt(match[1], 10);
  if (h < 0 || h > 23) return null;
  return `${String(h).padStart(2, '0')}:${match[2]}`;
}

function normalizeHeader(h: string): string {
  return h.trim().toLowerCase().replace(/[^a-z0-9]/g, '');
}

function pickField(row: Record<string, unknown>, aliases: string[]): string {
  for (const key of Object.keys(row)) {
    const norm = normalizeHeader(key);
    if (aliases.includes(norm)) {
      return String(row[key] ?? '').trim();
    }
  }
  return '';
}

function pickRaw(row: Record<string, unknown>, aliases: string[]): unknown {
  for (const key of Object.keys(row)) {
    if (aliases.includes(normalizeHeader(key))) {
      return row[key];
    }
  }
  return '';
}

const ROOM_ALIASES = ['roomcode', 'resourcecode', 'resourcecodeclassroom', 'classroom', 'room'];
const COURSE_CODE_ALIASES = ['coursecode', 'subjectcode'];
const COURSE_NAME_ALIASES = ['coursename', 'subjectname', 'course'];
const FACULTY_ALIASES = ['instructorname', 'faculty', 'instructor', 'teacher'];
const DAY_ALIASES = ['dayofweek', 'day'];
const START_ALIASES = ['starttime', 'start'];
const END_ALIASES = ['endtime', 'end'];
const DEPT_ALIASES = ['department', 'dept'];
const SEMESTER_ALIASES = ['semester', 'sem'];
const SECTION_ALIASES = ['section', 'sec'];

export const POST = withErrorHandling(async (request: Request) => {
  const admin = await requireRole(request, Role.ADMINISTRATOR);
  const { searchParams } = new URL(request.url);
  const formData = await request.formData();

  const file = formData.get('file');
  if (!file || !(file instanceof File)) {
    return fail(400, 'A CSV or Excel (.xlsx) file is required.');
  }

  const fileName = (file.name || '').toLowerCase();
  if (!fileName.endsWith('.csv') && !fileName.endsWith('.xlsx') && !fileName.endsWith('.xls')) {
    return fail(400, 'Unsupported file format. Please upload a .csv or .xlsx file.');
  }

  const confirm =
    formData.get('confirm') === 'true' || searchParams.get('confirm') === 'true';
  const replaceSemesterRaw = formData.get('replaceSemester');
  const replaceSemester =
    typeof replaceSemesterRaw === 'string' && replaceSemesterRaw.trim()
      ? replaceSemesterRaw.trim()
      : undefined;

  let rawRows: Record<string, unknown>[] = [];
  try {
    const buf = Buffer.from(await file.arrayBuffer());
    const workbook = XLSX.read(buf, { type: 'buffer' });
    const firstSheetName = workbook.SheetNames[0];
    if (!firstSheetName) {
      return fail(400, 'Uploaded file contains no sheets.');
    }
    const sheet = workbook.Sheets[firstSheetName];
    rawRows = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, {
      defval: '',
      raw: true,
    });
  } catch {
    return fail(400, 'Unable to parse uploaded file. Verify it is a valid CSV or Excel (.xlsx) file.');
  }

  if (rawRows.length === 0) {
    return fail(400, 'Uploaded file contains no data rows.');
  }

  const headerKeys = Object.keys(rawRows[0]).map(normalizeHeader);
  const hasRoom = headerKeys.some((k) => ROOM_ALIASES.includes(k));
  const hasCourseCode = headerKeys.some((k) => COURSE_CODE_ALIASES.includes(k));
  const hasCourseName = headerKeys.some((k) => COURSE_NAME_ALIASES.includes(k));
  const hasDay = headerKeys.some((k) => DAY_ALIASES.includes(k));
  const hasStart = headerKeys.some((k) => START_ALIASES.includes(k));
  const hasEnd = headerKeys.some((k) => END_ALIASES.includes(k));

  const missingCols: string[] = [];
  if (!hasRoom) missingCols.push('Resource Code / Classroom (or roomCode)');
  if (!hasCourseCode) missingCols.push('Course Code');
  if (!hasCourseName) missingCols.push('Course Name');
  if (!hasDay) missingCols.push('Day');
  if (!hasStart) missingCols.push('Start Time');
  if (!hasEnd) missingCols.push('End Time');

  if (missingCols.length > 0) {
    return fail(400, `Missing required columns: ${missingCols.join(', ')}`);
  }

  const [resources, existingEntries] = await Promise.all([
    prisma.resource.findMany({
      where: { deletedAt: null },
      select: { id: true, code: true, name: true, department: true, isAvailableNow: true },
    }),
    prisma.timetableEntry.findMany({
      select: {
        id: true,
        resourceId: true,
        dayOfWeek: true,
        startTime: true,
        endTime: true,
        courseCode: true,
        semester: true,
        section: true,
      },
    }),
  ]);

  const resourceByCode = new Map(resources.map((r) => [r.code.toUpperCase(), r]));
  const activeExisting = replaceSemester
    ? existingEntries.filter((e) => e.semester !== replaceSemester)
    : existingEntries;

  const errors: Array<{
    rowIndex: number;
    error: string;
    type: 'INVALID' | 'DUPLICATE' | 'CONFLICT';
  }> = [];

  const validRows: Array<{
    rowIndex: number;
    resourceId: string;
    roomCode: string;
    resourceName: string;
    courseCode: string;
    courseName: string;
    instructorName: string;
    dayOfWeek: number;
    dayOfWeekNum: number;
    startTime: string;
    endTime: string;
    department: string;
    semester: string;
    section: string;
  }> = [];

  const seenKeys = new Set<string>();
  let duplicateCount = 0;
  let conflictCount = 0;

  for (let idx = 0; idx < rawRows.length; idx++) {
    const rowNumber = idx + 2; // 1-indexed spreadsheet row (after header)
    const row = rawRows[idx];

    const roomCode = pickField(row, ROOM_ALIASES);
    const courseCode = pickField(row, COURSE_CODE_ALIASES);
    const courseName = pickField(row, COURSE_NAME_ALIASES);
    const instructorName = pickField(row, FACULTY_ALIASES) || 'TBA';
    const dayRaw = pickField(row, DAY_ALIASES);
    const startTime = normalizeTime(pickRaw(row, START_ALIASES));
    const endTime = normalizeTime(pickRaw(row, END_ALIASES));
    const department = pickField(row, DEPT_ALIASES);
    const semester = pickField(row, SEMESTER_ALIASES) || replaceSemester || 'Current';
    const section = pickField(row, SECTION_ALIASES) || 'A';

    if (!roomCode || !courseCode || !courseName) {
      errors.push({
        rowIndex: rowNumber,
        type: 'INVALID',
        error: 'Resource Code, Course Code, and Course Name are required.',
      });
      continue;
    }

    const resource = resourceByCode.get(roomCode.toUpperCase());
    if (!resource) {
      errors.push({
        rowIndex: rowNumber,
        type: 'INVALID',
        error: `Unknown or inactive resource code "${roomCode}".`,
      });
      continue;
    }

    const dayOfWeek = parseDayOfWeek(dayRaw);
    if (dayOfWeek === null) {
      errors.push({
        rowIndex: rowNumber,
        type: 'INVALID',
        error: `Invalid day "${dayRaw}". Use Monday-Sunday or 0-6.`,
      });
      continue;
    }

    if (!startTime || !endTime || startTime >= endTime) {
      errors.push({
        rowIndex: rowNumber,
        type: 'INVALID',
        error: `Invalid time range (Start Time must precede End Time in HH:mm format).`,
      });
      continue;
    }

    if (!semester || semester.length > 50 || !section || section.length > 30) {
      errors.push({
        rowIndex: rowNumber,
        type: 'INVALID',
        error: 'Invalid semester or section value.',
      });
      continue;
    }

    const dedupeKey = `${resource.id}|${dayOfWeek}|${startTime}|${endTime}|${courseCode.toUpperCase()}|${section.toUpperCase()}`;
    if (seenKeys.has(dedupeKey)) {
      duplicateCount++;
      errors.push({
        rowIndex: rowNumber,
        type: 'DUPLICATE',
        error: `Duplicate entry for ${resource.code} (${courseCode} ${startTime}-${endTime}).`,
      });
      continue;
    }

    const batchOverlap = validRows.find(
      (v) =>
        v.resourceId === resource.id &&
        v.dayOfWeek === dayOfWeek &&
        startTime < v.endTime &&
        endTime > v.startTime
    );
    if (batchOverlap) {
      conflictCount++;
      errors.push({
        rowIndex: rowNumber,
        type: 'CONFLICT',
        error: `Overlaps with row ${batchOverlap.rowIndex} (${batchOverlap.courseCode} ${batchOverlap.startTime}-${batchOverlap.endTime}) in ${resource.code}.`,
      });
      continue;
    }

    const dbOverlap = activeExisting.find(
      (e) =>
        e.resourceId === resource.id &&
        e.dayOfWeek === dayOfWeek &&
        startTime < e.endTime &&
        endTime > e.startTime
    );
    if (dbOverlap) {
      conflictCount++;
      errors.push({
        rowIndex: rowNumber,
        type: 'CONFLICT',
        error: `Overlaps with existing timetable class ${dbOverlap.courseCode} (${dbOverlap.startTime}-${dbOverlap.endTime}) in ${resource.code}.`,
      });
      continue;
    }

    seenKeys.add(dedupeKey);
    validRows.push({
      rowIndex: rowNumber,
      resourceId: resource.id,
      roomCode: resource.code,
      resourceName: resource.name,
      courseCode,
      courseName,
      instructorName,
      dayOfWeek,
      dayOfWeekNum: dayOfWeek,
      startTime,
      endTime,
      department: department || resource.department,
      semester,
      section,
    });
  }

  const invalidOnlyCount = errors.filter((e) => e.type === 'INVALID').length;

  if (!confirm) {
    return ok({
      summary: {
        total: rawRows.length,
        valid: validRows.length,
        invalid: invalidOnlyCount,
        duplicates: duplicateCount,
        conflicts: conflictCount,
      },
      totalRows: validRows.length,
      preview: validRows,
      errors,
    });
  }

  if (validRows.length === 0) {
    return fail(400, 'No valid timetable rows to import.', { errors });
  }

  const createdCount = await prisma.$transaction(async (tx) => {
    if (replaceSemester) {
      await tx.timetableEntry.deleteMany({
        where: { semester: replaceSemester },
      });
    }

    const result = await tx.timetableEntry.createMany({
      data: validRows.map((r) => ({
        resourceId: r.resourceId,
        courseCode: r.courseCode,
        courseName: r.courseName,
        instructorName: r.instructorName,
        dayOfWeek: r.dayOfWeek,
        startTime: r.startTime,
        endTime: r.endTime,
        department: r.department,
        semester: r.semester,
        section: r.section,
      })),
    });

    await tx.auditLog.create({
      data: {
        action: 'TIMETABLE_IMPORT',
        userId: admin.id,
        entityType: 'TimetableEntry',
        entityId: replaceSemester || 'batch',
        details: `Imported ${result.count} timetable entries${
          replaceSemester ? ` (replaced semester ${replaceSemester})` : ''
        }`,
      },
    });

    return result.count;
  });

  return created({
    created: createdCount,
    createdCount,
    rejectedCount: errors.length,
    errors,
    summary: {
      total: rawRows.length,
      valid: validRows.length,
      invalid: invalidOnlyCount,
      duplicates: duplicateCount,
      conflicts: conflictCount,
    },
  });
});
