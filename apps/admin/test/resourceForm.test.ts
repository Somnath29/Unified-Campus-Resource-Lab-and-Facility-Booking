import test from 'node:test';
import assert from 'node:assert/strict';
import {
  INITIAL_RESOURCE_FORM,
  RESOURCE_CATEGORIES,
  getResourceStatus,
  matchesResourceStatusFilter,
  parseAmenities,
  validateAndBuildResourcePayload,
} from '../src/lib/resourceForm';

test('RESOURCE_CATEGORIES includes all 7 supported ResourceCategory values', () => {
  const values = RESOURCE_CATEGORIES.map((c) => c.value);
  assert.deepEqual(values, [
    'CLASSROOM',
    'LAB',
    'SEMINAR_HALL',
    'MEETING_ROOM',
    'SPORTS',
    'EQUIPMENT',
    'VEHICLE',
  ]);
});

test('validateAndBuildResourcePayload builds exact payload expected by POST /api/admin/resources', () => {
  const result = validateAndBuildResourcePayload({
    code: '  CSE-CR-204  ',
    name: '  CSE Classroom 204 ',
    category: 'CLASSROOM',
    building: ' CSE Block 34 ',
    floor: ' 2nd Floor ',
    department: ' School of Computer Science & Engineering ',
    capacity: '60',
    operatingHours: '08:00 AM - 08:00 PM',
    requiresApproval: false,
    amenities: 'Projector, Smart Board, AC, Whiteboard, Projector',
  });

  assert.equal(result.ok, true);
  if (result.ok) {
    assert.deepEqual(result.data, {
      code: 'CSE-CR-204',
      name: 'CSE Classroom 204',
      category: 'CLASSROOM',
      building: 'CSE Block 34',
      floor: '2nd Floor',
      department: 'School of Computer Science & Engineering',
      capacity: 60,
      operatingHours: '08:00 AM - 08:00 PM',
      requiresApproval: false,
      amenities: ['Projector', 'Smart Board', 'AC', 'Whiteboard'],
    });
  }
});

test('validateAndBuildResourcePayload omits optional floor/department when blank and defaults operatingHours', () => {
  const result = validateAndBuildResourcePayload({
    ...INITIAL_RESOURCE_FORM,
    code: 'MAIN-SEM-01',
    name: 'Seminar Hall 1',
    category: 'SEMINAR_HALL',
    building: 'Main Academic Block 32',
    capacity: '120',
    operatingHours: '   ',
    requiresApproval: true,
    amenities: '',
  });

  assert.equal(result.ok, true);
  if (result.ok) {
    assert.equal(result.data.floor, undefined);
    assert.equal(result.data.department, undefined);
    assert.equal(result.data.operatingHours, '08:00 AM - 08:00 PM');
    assert.equal(result.data.requiresApproval, true);
    assert.deepEqual(result.data.amenities, []);
  }
});

test('validateAndBuildResourcePayload rejects missing required fields (code, name, building)', () => {
  const result = validateAndBuildResourcePayload({
    ...INITIAL_RESOURCE_FORM,
    code: '   ',
    name: '',
    building: '',
    capacity: '30',
  });

  assert.equal(result.ok, false);
  if (!result.ok) {
    assert.equal(result.errors.code, 'Resource code is required.');
    assert.equal(result.errors.name, 'Resource name is required.');
    assert.equal(result.errors.building, 'Building is required.');
  }
});

test('validateAndBuildResourcePayload rejects invalid category and non-positive or non-integer capacity', () => {
  for (const badCapacity of ['0', '-10', '12.5', 'abc', '']) {
    const result = validateAndBuildResourcePayload({
      ...INITIAL_RESOURCE_FORM,
      code: 'LAB-01',
      name: 'Test Lab',
      category: 'INVALID_CAT',
      building: 'Block 1',
      capacity: badCapacity,
    });

    assert.equal(result.ok, false);
    if (!result.ok) {
      assert.ok(result.errors.category, `Expected category error for capacity="${badCapacity}"`);
      assert.ok(result.errors.capacity, `Expected capacity error for capacity="${badCapacity}"`);
    }
  }
});

test('parseAmenities trims, drops empty entries, and deduplicates', () => {
  assert.deepEqual(parseAmenities('  AC , , Projector , AC , WiFi 6  '), [
    'AC',
    'Projector',
    'WiFi 6',
  ]);
  assert.deepEqual(parseAmenities('   '), []);
});

test('getResourceStatus follows exact priority for all five status cases', () => {
  // 1. Existing resource.status takes highest priority
  assert.equal(
    getResourceStatus({
      status: 'CUSTOM_STATUS',
      deletedAt: '2026-12-03T00:00:00Z',
      isUnderMaintenance: true,
      isAvailableNow: false,
    }),
    'CUSTOM_STATUS'
  );

  // 2. DELETED if deletedAt is set
  assert.equal(
    getResourceStatus({
      deletedAt: '2026-12-03T00:00:00Z',
      isUnderMaintenance: true,
      isAvailableNow: false,
    }),
    'DELETED'
  );

  // 3. MAINTENANCE if isUnderMaintenance is true
  assert.equal(
    getResourceStatus({
      deletedAt: null,
      isUnderMaintenance: true,
      isAvailableNow: false,
    }),
    'MAINTENANCE'
  );

  // 4. UNAVAILABLE if isAvailableNow is false
  assert.equal(
    getResourceStatus({
      deletedAt: null,
      isUnderMaintenance: false,
      isAvailableNow: false,
    }),
    'UNAVAILABLE'
  );

  // 5. AVAILABLE otherwise (including CSE-CR-204 DB shape)
  assert.equal(
    getResourceStatus({
      deletedAt: null,
      isUnderMaintenance: false,
      isAvailableNow: true,
    }),
    'AVAILABLE'
  );
  assert.equal(getResourceStatus({}), 'AVAILABLE');
});

test('matchesResourceStatusFilter filters consistently using derived status', () => {
  const available = { isAvailableNow: true, isUnderMaintenance: false, deletedAt: null };
  const maintenance = { isAvailableNow: true, isUnderMaintenance: true, deletedAt: null };
  const unavailable = { isAvailableNow: false, isUnderMaintenance: false, deletedAt: null };
  const deleted = { isAvailableNow: true, isUnderMaintenance: false, deletedAt: '2026-12-03T00:00:00Z' };

  assert.equal(matchesResourceStatusFilter(available, 'all'), true);
  assert.equal(matchesResourceStatusFilter(maintenance, 'all'), true);
  assert.equal(matchesResourceStatusFilter(unavailable, 'all'), true);
  assert.equal(matchesResourceStatusFilter(deleted, 'all'), true);

  assert.equal(matchesResourceStatusFilter(available, 'available'), true);
  assert.equal(matchesResourceStatusFilter(maintenance, 'available'), false);
  assert.equal(matchesResourceStatusFilter(unavailable, 'available'), false);
  assert.equal(matchesResourceStatusFilter(deleted, 'available'), false);

  assert.equal(matchesResourceStatusFilter(available, 'maintenance'), false);
  assert.equal(matchesResourceStatusFilter(maintenance, 'maintenance'), true);
  assert.equal(matchesResourceStatusFilter(unavailable, 'maintenance'), false);
  assert.equal(matchesResourceStatusFilter(deleted, 'maintenance'), false);
});
