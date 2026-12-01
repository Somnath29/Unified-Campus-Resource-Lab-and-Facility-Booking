// src/services/resourceService.ts
import { PrismaClient, Resource, Booking } from '@prisma/client';
import { Request, Response, NextFunction } from 'express';
import { auditLog } from './auditLog';
import { sendEmail } from './email';
import { z } from 'zod';
import crypto from 'crypto';

const prisma = new PrismaClient() as any;

// Operating hours schema (weekday-based)
const operatingHoursSchema = z.object({
  MONDAY: z.object({ open: z.string().min(5), close: z.string().min(5) }).optional(),
  TUESDAY: z.object({ open: z.string().min(5), close: z.string().min(5) }).optional(),
  WEDNESDAY: z.object({ open: z.string().min(5), close: z.string().min(5) }).optional(),
  THURSDAY: z.object({ open: z.string().min(5), close: z.string().min(5) }).optional(),
  FRIDAY: z.object({ open: z.string().min(5), close: z.string().min(5) }).optional(),
  SATURDAY: z.object({ open: z.string().min(5), close: z.string().min(5) }).optional(),
  SUNDAY: z.object({ open: z.string().min(5), close: z.string().min(5) }).optional(),
});

// Equipment details schema
const equipmentDetailsSchema = z.object({
  assetTag: z.string().optional(),
  serialNumber: z.string().optional(),
  condition: z.enum(['GOOD', 'FAIR', 'NEEDS_REPAIR', 'REPAIRED']).optional(),
  parentResourceId: z.string().optional(),
});

// Vehicle details schema
const vehicleDetailsSchema = z.object({
  checkInSecret: z.string().optional(),
});

// Maintenance window input schema
const maintenanceWindowInputSchema = z.object({
  resourceId: z.string(),
  startsAt: z.string().datetime(),
  endsAt: z.string().datetime(),
  reason: z.string().min(1),
});

// Blackout period input schema
const blackoutPeriodInputSchema = z.object({
  resourceId: z.string().optional(),
  startsAt: z.string().datetime(),
  endsAt: z.string().datetime(),
  reason: z.string().min(1),
});

// Resource validation schemas
const createResourceSchemaBase = z.object({
  name: z.string().min(1),
  description: z.string().optional(),
  location: z.string().optional(),
  capacity: z.number().int().positive().optional(),
  departmentId: z.string().optional(),
  category: z.enum(['CLASSROOM', 'LAB', 'VEHICLE', 'EQUIPMENT']).optional(),
  assetTag: z.string().optional(),
  serialNumber: z.string().optional(),
  condition: z.enum(['GOOD', 'FAIR', 'NEEDS_REPAIR']).optional(),
  parentResourceId: z.string().optional(),
  operatingHours: operatingHoursSchema.optional(),
  equipmentDetails: equipmentDetailsSchema.optional(),
  vehicleDetails: vehicleDetailsSchema.optional(),
});

const createResourceSchema = createResourceSchemaBase;
const updateResourceSchema = createResourceSchemaBase.partial();

// Helper: Parse time string to hours and minutes
function parseTime(timeStr: string): { hours: number; minutes: number } {
  const [hours, minutes] = timeStr.split(':').map(Number);
  return { hours, minutes };
}

// Helper: Check if a time falls within operating hours for a given weekday
function isWithinOperatingHours(
  time: Date,
  operatingHours: any,
  weekday: number
): boolean {
  const days = ['SUNDAY', 'MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY', 'SATURDAY'];
  const dayKey = days[weekday];
  
  const dayHours = operatingHours?.[dayKey];
  if (!dayHours) return false;
  
  const { open, close } = dayHours;
  const { hours: openH, minutes: openM } = parseTime(open);
  const { hours: closeH, minutes: closeM } = parseTime(close);
  
  const openingTime = new Date(time);
  openingTime.setHours(openH, openM, 0, 0);
  
  const closingTime = new Date(time);
  closingTime.setHours(closeH, closeM, 0, 0);
  
  return time >= openingTime && time <= closingTime;
}

// Helper: Check if a time slot falls within operating hours for all days in the range
function checkOperatingHours(
  startTime: Date,
  endTime: Date,
  operatingHours: any
): boolean {
  const startDay = startTime.getDay();
  const endDay = endTime.getDay();
  
  let currentDay = startDay;
  let currentDate = new Date(startTime);
  
  while (currentDate <= endTime) {
    if (!isWithinOperatingHours(currentDate, operatingHours, currentDay)) {
      return false;
    }
    currentDate = new Date(currentDate);
    currentDate.setDate(currentDate.getDate() + 1);
    currentDay = (currentDay + 1) % 7;
  }
  
  return true;
}

// Helper: Check if a booking overlaps with maintenance windows (via resource relation)
async function checkResourceMaintenanceWindow(
  resourceId: string,
  startTime: Date,
  endTime: Date
): Promise<boolean> {
  const resource = await prisma.resource.findUnique({
    where: { id: resourceId },
    include: {
      maintenanceWindows: {
        where: {
          OR: [
            { startsAt: { lte: startTime }, endsAt: { gte: startTime, lte: endTime } },
            { startsAt: { gte: startTime, lte: endTime }, endsAt: { gte: endTime } },
            { startsAt: { lte: startTime }, endsAt: { gte: endTime } },
          ],
        },
      },
    },
  });
  
  return resource?.maintenanceWindows?.length > 0 || false;
}

// Helper: Check if a booking overlaps with blackout periods
async function checkResourceBlackoutPeriod(
  resourceId: string,
  startTime: Date,
  endTime: Date
): Promise<boolean> {
  const resource = await prisma.resource.findUnique({
    where: { id: resourceId },
    include: {
      blackoutPeriods: {
        where: {
          OR: [
            { startsAt: { lte: startTime }, endsAt: { gte: startTime, lte: endTime } },
            { startsAt: { gte: startTime, lte: endTime }, endsAt: { gte: endTime } },
            { startsAt: { lte: startTime }, endsAt: { gte: endTime } },
          ],
        },
      },
    },
  });
  
  const hasResourceBlackout = resource?.blackoutPeriods?.length > 0 || false;
  
  if (hasResourceBlackout) return true;
  
  // Check campus-wide blackout
  const campusBlackout = await prisma.blackoutPeriod.findFirst({
    where: {
      resourceId: null,
      OR: [
        { startsAt: { lte: startTime }, endsAt: { gte: startTime, lte: endTime } },
        { startsAt: { gte: startTime, lte: endTime }, endsAt: { gte: endTime } },
        { startsAt: { lte: startTime }, endsAt: { gte: endTime } },
      ],
    },
  });
  
  return campusBlackout !== null;
}

// Helper: Check if resource has future bookings
async function hasFutureBookings(resourceId: string): Promise<boolean> {
  const futureBooking = await prisma.booking.findFirst({
    where: {
      resourceId,
      startTime: { gte: new Date() },
      status: { notIn: ['CANCELLED', 'REJECTED', 'NO_SHOW'] },
    },
  });
  
  return futureBooking !== null;
}

// Helper: Cancel future bookings for a resource
async function cancelFutureBookings(
  resourceId: string,
  reason: string,
  cancelledBy: string
): Promise<number> {
  const updated = await prisma.booking.updateMany({
    where: {
      resourceId,
      startTime: { gte: new Date() },
      status: { notIn: ['CANCELLED', 'REJECTED', 'NO_SHOW'] },
    },
    data: { status: 'CANCELLED', cancelledAt: new Date() },
  });
  
  const bookings = await prisma.booking.findMany({
    where: { resourceId, startTime: { gte: new Date() }, status: 'CANCELLED' },
  });
  
  for (const booking of bookings) {
    await auditLog({
      actorId: cancelledBy,
      action: 'BOOKING_CANCEL',
      entityId: booking.id,
      entityType: 'BOOKING',
      before: null,
      after: booking,
    });
  }
  
  return updated.count;
}

/**
 * Admin: list all resources with pagination, search, and filters.
 */
export async function listResources(req: Request, res: Response, next: NextFunction) {
  try {
    const page = Math.max(1, parseInt(req.query.page as string) || 1);
    const limit = Math.min(100, Math.max(1, parseInt(req.query.limit as string) || 20));
    const skip = (page - 1) * limit;
    const search = (req.query.search as string)?.toLowerCase() || '';
    const category = req.query.category as string;
    const status = req.query.status as string;

    const where: any = { deletedAt: null };
    
    if (search) {
      where.OR = [
        { name: { contains: search, mode: 'insensitive' } },
        { description: { contains: search, mode: 'insensitive' } },
        { location: { contains: search, mode: 'insensitive' } },
      ];
    }
    
    if (category) where.category = category;
    
    if (status === 'deleted') where.deletedAt = { not: null };
    else if (status === 'maintenance') {
      where.maintenanceWindows = {
        some: { endsAt: { gte: new Date() }, startsAt: { lte: new Date() } },
      };
    }

    const [resources, total] = await Promise.all([
      prisma.resource.findMany({
        where,
        skip,
        take: limit,
        select: {
          id: true,
          name: true,
          description: true,
          location: true,
          capacity: true,
          category: true,
          departmentId: true,
          assetTag: true,
          serialNumber: true,
          condition: true,
          parentResourceId: true,
          deletedAt: true,
          createdAt: true,
          updatedAt: true,
          _count: {
            select: { bookings: true, maintenanceWindows: true, blackoutPeriods: true, vehicleLogs: true },
          },
          department: { select: { name: true } },
        },
      }),
      prisma.resource.count({ where }),
    ]);

    return res.json({ data: resources, total, page, limit });
  } catch (err) {
    next(err);
  }
}

/**
 * Admin: get a single resource by ID.
 */
export async function getResource(req: Request, res: Response, next: NextFunction) {
  try {
    const { id } = req.params;
    const resource = await prisma.resource.findUnique({
      where: { id },
      include: {
        department: { select: { name: true } },
        parentResource: { select: { id: true, name: true } },
        childEquipment: { select: { id: true, name: true } },
        maintenanceWindows: true,
        blackoutPeriods: true,
        vehicleLogs: true,
        _count: { select: { bookings: true } },
      },
    });
    
    if (!resource) return res.status(404).json({ error: 'Resource not found' });
    return res.json(resource);
  } catch (err) {
    next(err);
  }
}

/**
 * Admin: create a new resource.
 */
export async function createResource(req: Request, res: Response, next: NextFunction) {
  try {
    const actorId = (req as any).user?.sub;
    const data = createResourceSchema.parse(req.body);

    const resource = await prisma.resource.create({
      data: {
        name: data.name,
        description: data.description,
        location: data.location,
        capacity: data.capacity,
        departmentId: data.departmentId,
        category: data.category,
        assetTag: data.assetTag,
        serialNumber: data.serialNumber,
        condition: data.condition,
        parentResourceId: data.parentResourceId,
        checkInSecret: data.vehicleDetails?.checkInSecret || undefined,
        operatingHours: data.operatingHours,
      },
    });

    await auditLog({
      actorId,
      action: 'RESOURCE_CREATE',
      entityId: resource.id,
      entityType: 'RESOURCE',
      after: { id: resource.id, name: resource.name, category: resource.category },
    });

    return res.status(201).json(resource);
  } catch (err: any) {
    if (err instanceof z.ZodError) {
      return res.status(400).json({ error: 'Validation failed', details: err.errors });
    }
    next(err);
  }
}

/**
 * Admin: update a resource.
 */
export async function updateResource(req: Request, res: Response, next: NextFunction) {
  try {
    const { id } = req.params;
    const actorId = (req as any).user?.sub;
    const data = updateResourceSchema.parse(req.body);

    const before = await prisma.resource.findUnique({ where: { id } });
    if (!before) return res.status(404).json({ error: 'Resource not found' });

    const updateData: any = {};
    if (data.name !== undefined) updateData.name = data.name;
    if (data.description !== undefined) updateData.description = data.description;
    if (data.location !== undefined) updateData.location = data.location;
    if (data.capacity !== undefined) updateData.capacity = data.capacity;
    if (data.departmentId !== undefined) updateData.departmentId = data.departmentId;
    if (data.category !== undefined) updateData.category = data.category;
    if (data.assetTag !== undefined) updateData.assetTag = data.assetTag;
    if (data.serialNumber !== undefined) updateData.serialNumber = data.serialNumber;
    if (data.condition !== undefined) updateData.condition = data.condition;
    if (data.parentResourceId !== undefined) updateData.parentResourceId = data.parentResourceId;
    if (data.operatingHours !== undefined) updateData.operatingHours = data.operatingHours;
    if (data.vehicleDetails?.checkInSecret !== undefined) {
      updateData.checkInSecret = data.vehicleDetails.checkInSecret;
    }

    const updated = await prisma.resource.update({ where: { id }, data: updateData });

    await auditLog({
      actorId,
      action: 'RESOURCE_UPDATE',
      entityId: id,
      entityType: 'RESOURCE',
      before: { id: before.id, name: before.name, category: before.category },
      after: { id: updated.id, name: updated.name, category: updated.category },
    });

    return res.json(updated);
  } catch (err: any) {
    if (err instanceof z.ZodError) {
      return res.status(400).json({ error: 'Validation failed', details: err.errors });
    }
    next(err);
  }
}

/**
 * Admin: delete a resource with future booking handling.
 */
export async function deleteResource(req: Request, res: Response, next: NextFunction) {
  try {
    const { id } = req.params;
    const actorId = (req as any).user?.sub;
    const { cancelBookings, cancellationReason } = req.body;

    const resource = await prisma.resource.findUnique({ where: { id } });
    if (!resource) return res.status(404).json({ error: 'Resource not found' });

    const hasFuture = await hasFutureBookings(id);
    
    if (hasFuture) {
      if (!cancelBookings) {
        return res.status(400).json({ 
          error: 'Cannot delete resource with future bookings. Set cancelBookings to true.',
          hasFutureBookings: true,
        });
      }
      
      if (!cancellationReason || cancellationReason.length < 3) {
        return res.status(400).json({ 
          error: 'Cancellation reason is required (minimum 3 characters).',
          hasFutureBookings: true,
        });
      }
      
      const cancelledCount = await cancelFutureBookings(id, cancellationReason, actorId);
      
      await auditLog({
        actorId,
        action: 'RESOURCE_DELETE_WITH_CANCELLATION',
        entityId: id,
        entityType: 'RESOURCE',
        before: { id: resource.id, name: resource.name, bookingsCancelled: cancelledCount },
        after: { id: resource.id, name: resource.name, deleted: true },
      });

      const cancelledBookings = await prisma.booking.findMany({
        where: { resourceId: id, cancelledAt: { not: null } },
        include: { user: { select: { email: true, name: true } } },
      });
      
      for (const booking of cancelledBookings) {
        await sendEmail(
          booking.user.email,
          'Campus Booking Platform - Booking Cancelled',
          `<p>Your booking has been cancelled because the resource is being deleted.</p>
           <p><strong>Resource:</strong> ${resource.name}</p>
           <p><strong>Booking Title:</strong> ${booking.title}</p>
           <p><strong>Reason:</strong> ${cancellationReason}</p>`
        );
      }

      return res.json({ message: 'Resource deleted with bookings cancelled', cancelledBookings: cancelledCount });
    }

    const deleted = await prisma.resource.update({ where: { id }, data: { deletedAt: new Date() } });

    await auditLog({
      actorId,
      action: 'RESOURCE_SOFT_DELETE',
      entityId: id,
      entityType: 'RESOURCE',
      before: { id: resource.id, name: resource.name },
      after: { id: deleted.id, name: deleted.name, deletedAt: deleted.deletedAt },
    });

    return res.json({ message: 'Resource soft-deleted successfully' });
  } catch (err) {
    next(err);
  }
}

/**
 * Admin: add a maintenance window for a resource.
 */
export async function addMaintenanceWindow(req: Request, res: Response, next: NextFunction) {
  try {
    const { id } = req.params;
    const actorId = (req as any).user?.sub;
    const data = maintenanceWindowInputSchema.parse(req.body);

    if (data.resourceId !== id) {
      return res.status(400).json({ error: 'Resource ID mismatch' });
    }

    const resource = await prisma.resource.findUnique({ where: { id } });
    if (!resource) return res.status(404).json({ error: 'Resource not found' });
    if (resource.deletedAt) return res.status(400).json({ error: 'Cannot add maintenance to deleted resource' });

    await prisma.resource.update({
      where: { id },
      data: {
        maintenanceWindows: {
          create: { startsAt: new Date(data.startsAt), endsAt: new Date(data.endsAt), reason: data.reason },
        },
      },
    });

    await auditLog({
      actorId,
      action: 'MAINTENANCE_WINDOW_CREATE',
      entityId: id,
      entityType: 'MAINTENANCE_WINDOW',
      after: { id: id, resourceId: data.resourceId, startsAt: data.startsAt, endsAt: data.endsAt },
    });

    return res.status(201).json({ id, ...data });
  } catch (err: any) {
    if (err instanceof z.ZodError) {
      return res.status(400).json({ error: 'Validation failed', details: err.errors });
    }
    next(err);
  }
}

/**
 * Admin: remove a maintenance window.
 */
export async function removeMaintenanceWindow(req: Request, res: Response, next: NextFunction) {
  try {
    const { id } = req.params;
    const actorId = (req as any).user?.sub;

    const window = await prisma.maintenanceWindow.findUnique({ where: { id } });
    if (!window) return res.status(404).json({ error: 'Maintenance window not found' });

    await prisma.maintenanceWindow.delete({ where: { id } });

    await auditLog({
      actorId,
      action: 'MAINTENANCE_WINDOW_DELETE',
      entityId: id,
      entityType: 'MAINTENANCE_WINDOW',
      before: { id: window.id, resourceId: window.resourceId },
    });

    return res.json({ message: 'Maintenance window removed' });
  } catch (err) {
    next(err);
  }
}

/**
 * Admin: add a blackout period (resource-specific or campus-wide).
 */
export async function addBlackoutPeriod(req: Request, res: Response, next: NextFunction) {
  try {
    const { id } = req.params;
    const actorId = (req as any).user?.sub;
    const data = blackoutPeriodInputSchema.parse(req.body);

    if (data.resourceId && data.resourceId !== id) {
      return res.status(400).json({ error: 'Resource ID mismatch' });
    }
    
    if (data.resourceId) {
      const resource = await prisma.resource.findUnique({ where: { id: data.resourceId } });
      if (!resource) return res.status(404).json({ error: 'Resource not found' });
      if (resource.deletedAt) return res.status(400).json({ error: 'Cannot add blackout to deleted resource' });
    }

    const blackout = await prisma.blackoutPeriod.create({
      data: { resourceId: data.resourceId || undefined, startsAt: new Date(data.startsAt), endsAt: new Date(data.endsAt), reason: data.reason },
    });

    await auditLog({
      actorId,
      action: 'BLACKOUT_PERIOD_CREATE',
      entityId: blackout.id,
      entityType: 'BLACKOUT_PERIOD',
      after: { id: blackout.id, resourceId: blackout.resourceId, startsAt: blackout.startsAt, endsAt: blackout.endsAt },
    });

    return res.status(201).json(blackout);
  } catch (err: any) {
    if (err instanceof z.ZodError) {
      return res.status(400).json({ error: 'Validation failed', details: err.errors });
    }
    next(err);
  }
}

/**
 * Admin: remove a blackout period.
 */
export async function removeBlackoutPeriod(req: Request, res: Response, next: NextFunction) {
  try {
    const { id } = req.params;
    const actorId = (req as any).user?.sub;

    const blackout = await prisma.blackoutPeriod.findUnique({ where: { id } });
    if (!blackout) return res.status(404).json({ error: 'Blackout period not found' });

    await prisma.blackoutPeriod.delete({ where: { id } });

    await auditLog({
      actorId,
      action: 'BLACKOUT_PERIOD_DELETE',
      entityId: id,
      entityType: 'BLACKOUT_PERIOD',
      before: { id: blackout.id, resourceId: blackout.resourceId },
    });

    return res.json({ message: 'Blackout period removed' });
  } catch (err) {
    next(err);
  }
}

/**
 * Admin: CSV import for resources with dry-run preview.
 */
export async function importResources(req: Request, res: Response, next: NextFunction) {
  try {
    const actorId = (req as any).user?.sub;
    const confirm = req.query.confirm === 'true';

    if (!req.file) {
      return res.status(400).json({ error: 'CSV file required' });
    }

    const csv = req.file.buffer.toString('utf-8');
    const lines = csv.trim().split('\n');
    const headers = lines[0].split(',').map(h => h.trim().toLowerCase());
    const rows = lines.slice(1).map(line => {
      const values = line.split(',').map(v => v.trim());
      const obj: any = {};
      headers.forEach((h, i) => { obj[h] = values[i] || ''; });
      return obj;
    });

    const toCreate: any[] = [];
    const errors: string[] = [];
    const preview: any[] = [];

    for (let i = 0; i < rows.length; i++) {
      try {
        const row = rows[i];
        
        if (!row.email || !row.email.includes('@')) {
          throw new Error('Invalid email');
        }
        
        const existing = await prisma.resource.findUnique({ 
          where: { OR: [{ name: row.name }, { assetTag: row.assettag || row.assetTag }] } 
        });
        
        if (existing) {
          preview.push({ row: i + 2, name: row.name, status: 'SKIPPED', reason: 'Resource already exists' });
          continue;
        }

        toCreate.push(row);
        preview.push({ row: i + 2, name: row.name, category: row.category, capacity: row.capacity, status: 'READY' });
      } catch (err: any) {
        errors.push(`Row ${i + 2}: ${err.message}`);
        preview.push({ row: i + 2, status: 'ERROR', reason: err.message });
      }
    }

    if (!confirm) {
      return res.json({
        preview,
        summary: {
          total: rows.length,
          ready: toCreate.length,
          errors: errors.length,
          skipped: preview.filter((p: any) => p.status === 'SKIPPED').length,
        },
        errors,
      });
    }

    const results = await prisma.$transaction(async (tx: any) => {
      let created = 0;
      for (const row of toCreate) {
        await tx.resource.create({
          data: {
            name: row.name,
            description: row.description,
            category: row.category || 'CLASSROOM',
            capacity: row.capacity ? parseInt(row.capacity) : undefined,
            departmentId: row.departmentid || row.departmentId,
            assetTag: row.assettag || row.assetTag,
            serialNumber: row.serialnumber || row.serialNumber,
            condition: row.condition,
            location: row.location,
          },
        });
        created++;
      }
      return { created };
    });

    await auditLog({
      actorId,
      action: 'RESOURCE_CSV_IMPORT',
      entityId: 'bulk',
      entityType: 'RESOURCE',
      after: { created: results.created, total: rows.length },
    });

    return res.json({ message: 'Resources imported successfully', created: results.created, total: rows.length });
  } catch (err) {
    next(err);
  }
}

/**
 * Admin: Export resources to CSV.
 */
export async function exportResources(req: Request, res: Response, next: NextFunction) {
  try {
    const resources = await prisma.resource.findMany({
      select: {
        name: true,
        description: true,
        location: true,
        capacity: true,
        category: true,
        department: { select: { name: true } },
        assetTag: true,
        serialNumber: true,
        condition: true,
        deletedAt: true,
        createdAt: true,
      },
    });

    const headers = ['name', 'description', 'location', 'capacity', 'category', 'department', 'assetTag', 'serialNumber', 'condition', 'deletedAt', 'createdAt'];
    const rows = resources.map((r: any) => {
      const departmentName = r.department?.name || '';
      const deletedAt = r.deletedAt ? r.deletedAt.toISOString() : '';
      return [
        `"${r.name.replace(/"/g, '""')}"`,
        `"${(r.description || '').replace(/"/g, '""')}"`,
        `"${(r.location || '').replace(/"/g, '""')}"`,
        r.capacity || '',
        r.category || '',
        `"${departmentName.replace(/"/g, '""')}"`,
        `"${(r.assetTag || '').replace(/"/g, '""')}"`,
        `"${(r.serialNumber || '').replace(/"/g, '""')}"`,
        `"${(r.condition || '').replace(/"/g, '""')}"`,
        deletedAt,
        r.createdAt.toISOString(),
      ].join(',');
    });

    const csv = [headers.join(','), ...rows].join('\n');
    
    res.setHeader('Content-Type', 'text/csv');
    res.setHeader('Content-Disposition', 'attachment; filename="resources-export.csv"');
    res.send(csv);
  } catch (err) {
    next(err);
  }
}

/**
 * Middleware: Ensure resource is available for booking.
 */
export async function ensureResourceAvailable(req: Request, res: Response, next: NextFunction) {
  const { resourceId, startTime, endTime } = req.body;
  
  if (!resourceId || !startTime || !endTime) return next();

  try {
    const resource = await prisma.resource.findUnique({ 
      where: { id: resourceId },
    });
    
    if (!resource) {
      return res.status(404).json({ error: 'Resource not found' });
    }
    
    if (resource.deletedAt) {
      return res.status(400).json({ error: 'Resource is no longer available' });
    }
    
    const start = new Date(startTime);
    const end = new Date(endTime);
    
    // Check maintenance window
    const hasMaintenance = await checkResourceMaintenanceWindow(resourceId, start, end);
    if (hasMaintenance) {
      return res.status(400).json({ 
        error: 'Resource has a maintenance window during the requested time',
        details: { type: 'maintenance', resourceId }
      });
    }
    
    // Check blackout period
    const hasBlackout = await checkResourceBlackoutPeriod(resourceId, start, end);
    if (hasBlackout) {
      return res.status(400).json({ 
        error: 'Resource is unavailable during the requested time (blackout period)',
        details: { type: 'blackout', resourceId }
      });
    }
    
    // Check operating hours if configured
    if (resource.operatingHours) {
      const validOperatingHours = checkOperatingHours(start, end, resource.operatingHours);
      if (!validOperatingHours) {
        return res.status(400).json({ 
          error: 'Booking time is outside the resource operating hours',
          details: { type: 'operating_hours', operatingHours: resource.operatingHours }
        });
      }
    }
    
    (req as any).resource = resource;
    next();
  } catch (err) {
    next(err);
  }
}
