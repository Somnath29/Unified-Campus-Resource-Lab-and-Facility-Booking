import { prisma } from '@/lib/prisma';
import { fail, ok, withErrorHandling } from '@/lib/api-response';
import { requireRole } from '@/lib/auth';
import { Role } from '@prisma/client';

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

function isValidTime(t: string): boolean {
  return /^([01]\d|2[0-3]):[0-5]\d$/.test(t.trim());
}

export const POST = withErrorHandling(async (request: Request) => {
  const admin = await requireRole(request, Role.ADMINISTRATOR);
  const { searchParams } = new URL(request.url);
  const formData = await request.formData();

  const file = formData.get('file');
  if (!file || !(file instanceof File)) {
    return fail(400, 'A CSV file is required.');
  }

  const confirm =
    formData.get('confirm') === 'true' || searchParams.get('confirm') === 'true';
  const replaceSemesterRaw = formData.get('replaceSemester');
  const replaceSemester =
    typeof replaceSemesterRaw === 'string' && replaceSemesterRaw.trim()
      ? replaceSemesterRaw.trim()
      : undefined;

  const text = await file.text();
  const lines = text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  if (lines.length < 2) {
    return fail(400, 'CSV file must contain a header row and at least one data row.');
  }

  const headers = lines[0].split(',').map((h) => h.trim().toLowerCase());
  const requiredCols = ['roomcode', 'coursecode', 'coursename', 'instructorname', 'dayofweek', 'starttime', 'endtime'];
  const missingCols = requiredCols.filter((c) => !headers.includes(c));
  if (missingCols.length > 0) {
    return fail(400, `Missing required CSV columns: ${missingCols.join(', ')}`);
  }

  const colIdx = (name: string) => headers.indexOf(name);
  const resources = await prisma.resource.findMany({
    where: { deletedAt: null },
    select: { id: true, code: true, department: true },
  });
  const resourceByCode = new Map(resources.map((r) => [r.code.toUpperCase(), r]));

  const errors: Array<{ rowIndex: number; error: string }> = [];
  const validRows: Array<{
    resourceId: string;
    roomCode: string;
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

  for (let i = 1; i < lines.length; i++) {
    const cols = lines[i].split(',').map((c) => c.trim());
    const roomCode = cols[colIdx('roomcode')] || '';
    const courseCode = cols[colIdx('coursecode')] || '';
    const courseName = cols[colIdx('coursename')] || '';
    const instructorName = cols[colIdx('instructorname')] || '';
    const dayRaw = cols[colIdx('dayofweek')] || '';
    const startTime = cols[colIdx('starttime')] || '';
    const endTime = cols[colIdx('endtime')] || '';
    const department =
      colIdx('department') >= 0 && cols[colIdx('department')]
        ? cols[colIdx('department')]
        : '';
    const semester =
      (colIdx('semester') >= 0 && cols[colIdx('semester')]) || replaceSemester || 'Current';
    const section = (colIdx('section') >= 0 && cols[colIdx('section')]) || 'A';

    const resource = resourceByCode.get(roomCode.toUpperCase());
    if (!resource) {
      errors.push({ rowIndex: i, error: `Unknown roomCode "${roomCode}"` });
      continue;
    }
    if (!courseCode || !courseName || !instructorName) {
      errors.push({ rowIndex: i, error: 'courseCode, courseName, and instructorName are required' });
      continue;
    }
    const dayOfWeek = parseDayOfWeek(dayRaw);
    if (dayOfWeek === null) {
      errors.push({ rowIndex: i, error: `Invalid dayOfWeek "${dayRaw}"` });
      continue;
    }
    if (!isValidTime(startTime) || !isValidTime(endTime) || startTime >= endTime) {
      errors.push({ rowIndex: i, error: `Invalid time range "${startTime}-${endTime}"` });
      continue;
    }

    validRows.push({
      resourceId: resource.id,
      roomCode: resource.code,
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

  if (!confirm) {
    return ok({
      summary: {
        total: lines.length - 1,
        valid: validRows.length,
        invalid: errors.length,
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
        details: `Imported ${result.count} timetable entries${replaceSemester ? ` (replaced semester ${replaceSemester})` : ''}`,
      },
    });

    return result.count;
  });

  return ok({
    created: createdCount,
    createdCount,
    errors,
  });
});
