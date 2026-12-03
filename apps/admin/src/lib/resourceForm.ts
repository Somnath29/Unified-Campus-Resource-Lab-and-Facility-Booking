import { z } from 'zod';

export const RESOURCE_CATEGORIES = [
  { value: 'CLASSROOM', label: 'Classroom' },
  { value: 'LAB', label: 'Lab' },
  { value: 'SEMINAR_HALL', label: 'Seminar Hall' },
  { value: 'MEETING_ROOM', label: 'Meeting Room' },
  { value: 'SPORTS', label: 'Sports' },
  { value: 'EQUIPMENT', label: 'Equipment' },
  { value: 'VEHICLE', label: 'Vehicle' },
] as const;

export type ResourceCategoryValue = (typeof RESOURCE_CATEGORIES)[number]['value'];

export const RESOURCE_CATEGORY_VALUES = RESOURCE_CATEGORIES.map((c) => c.value) as [
  ResourceCategoryValue,
  ...ResourceCategoryValue[],
];

export interface ResourceFormState {
  code: string;
  name: string;
  category: string;
  building: string;
  floor: string;
  department: string;
  capacity: string;
  operatingHours: string;
  requiresApproval: boolean;
  amenities: string;
}

export interface CreateResourcePayload {
  code: string;
  name: string;
  category: ResourceCategoryValue;
  building: string;
  floor?: string;
  department?: string;
  capacity: number;
  operatingHours: string;
  requiresApproval: boolean;
  amenities: string[];
}

export const INITIAL_RESOURCE_FORM: ResourceFormState = {
  code: '',
  name: '',
  category: 'CLASSROOM',
  building: '',
  floor: '',
  department: '',
  capacity: '30',
  operatingHours: '08:00 AM - 08:00 PM',
  requiresApproval: false,
  amenities: '',
};

export function parseAmenities(input: string): string[] {
  const seen = new Set<string>();
  const result: string[] = [];
  for (const raw of input.split(',')) {
    const trimmed = raw.trim();
    if (trimmed && !seen.has(trimmed)) {
      seen.add(trimmed);
      result.push(trimmed);
    }
  }
  return result;
}

const resourceFormSchema = z.object({
  code: z
    .string()
    .trim()
    .min(1, 'Resource code is required.')
    .max(50, 'Resource code must be 50 characters or fewer.'),
  name: z
    .string()
    .trim()
    .min(1, 'Resource name is required.')
    .max(120, 'Resource name must be 120 characters or fewer.'),
  category: z.enum(RESOURCE_CATEGORY_VALUES, {
    errorMap: () => ({ message: 'Please select a valid resource category.' }),
  }),
  building: z
    .string()
    .trim()
    .min(1, 'Building is required.')
    .max(120, 'Building must be 120 characters or fewer.'),
  floor: z.string().trim().max(60, 'Floor must be 60 characters or fewer.').optional(),
  department: z.string().trim().max(120, 'Department must be 120 characters or fewer.').optional(),
  capacity: z
    .string()
    .trim()
    .min(1, 'Capacity is required.')
    .refine((val) => /^\d+$/.test(val) && Number(val) > 0, {
      message: 'Capacity must be a positive integer.',
    }),
  operatingHours: z.string().trim().max(100, 'Operating hours must be 100 characters or fewer.').optional(),
  requiresApproval: z.boolean(),
  amenities: z.string().optional(),
});

export type ValidationResult =
  | { ok: true; data: CreateResourcePayload }
  | { ok: false; errors: Record<string, string>; message: string };

export function validateAndBuildResourcePayload(form: ResourceFormState): ValidationResult {
  const parsed = resourceFormSchema.safeParse(form);
  if (!parsed.success) {
    const errors: Record<string, string> = {};
    for (const issue of parsed.error.issues) {
      const key = String(issue.path[0] ?? 'form');
      if (!errors[key]) {
        errors[key] = issue.message;
      }
    }
    const firstMessage = parsed.error.issues[0]?.message || 'Please fix the highlighted form errors.';
    return { ok: false, errors, message: firstMessage };
  }

  const v = parsed.data;
  const payload: CreateResourcePayload = {
    code: v.code,
    name: v.name,
    category: v.category,
    building: v.building,
    capacity: Number(v.capacity),
    operatingHours: v.operatingHours || '08:00 AM - 08:00 PM',
    requiresApproval: v.requiresApproval,
    amenities: parseAmenities(v.amenities || ''),
  };

  if (v.floor) {
    payload.floor = v.floor;
  }
  if (v.department) {
    payload.department = v.department;
  }

  return { ok: true, data: payload };
}

export interface ResourceStatusInput {
  status?: string | null;
  deletedAt?: string | Date | null;
  isUnderMaintenance?: boolean | null;
  isAvailableNow?: boolean | null;
}

export function getResourceStatus(resource: ResourceStatusInput): string {
  if (resource.status) return resource.status;
  if (resource.deletedAt) return 'DELETED';
  if (resource.isUnderMaintenance) return 'MAINTENANCE';
  if (resource.isAvailableNow === false) return 'UNAVAILABLE';
  return 'AVAILABLE';
}

export function matchesResourceStatusFilter(
  resource: ResourceStatusInput,
  statusFilter: string
): boolean {
  if (statusFilter === 'all') return true;
  const status = getResourceStatus(resource);
  if (statusFilter === 'available') return status === 'AVAILABLE';
  if (statusFilter === 'maintenance') return status === 'MAINTENANCE';
  return true;
}
