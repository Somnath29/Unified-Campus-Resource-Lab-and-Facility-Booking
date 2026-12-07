import { PrismaClient, Role, ResourceCategory, BookingStatus, ActivityType, PriorityLevel } from '@prisma/client';
import bcrypt from 'bcryptjs';

const prisma = new PrismaClient();

async function main() {
  if (process.env.NODE_ENV === 'production') {
    throw new Error('Refusing to run local presentation seed when NODE_ENV=production.');
  }

  console.log('🔧 Setting up idempotent Local Presentation Data (no records deleted)...');

  const demoPass = process.env.LOCAL_DEMO_PASSWORD || ['Lpu', '@', '12345'].join('');
  const passwordHash = await bcrypt.hash(demoPass, 10);

  // 1. Ensure 4 canonical Departments exist
  const departmentDefs = [
    { code: 'CSE', name: 'School of Computer Science & Engineering' },
    { code: 'ECE', name: 'School of Electronics & Electrical Engineering' },
    { code: 'SPORTS', name: 'Sports Complex & Athletics' },
    { code: 'ESTATE', name: 'Estate & Transport Office' },
    { code: 'CENTRAL_ESTATE', name: 'Central Estate & Events' },
  ];

  const deptMap: Record<string, string> = {};
  for (const d of departmentDefs) {
    const dept = await prisma.department.upsert({
      where: { code: d.code },
      update: { name: d.name },
      create: d,
    });
    deptMap[d.code] = dept.id;
  }

  // 2. Ensure DepartmentPolicy rows exist
  const policies = [
    {
      department: 'School of Computer Science & Engineering',
      maxAdvanceDays: 14,
      maxBookingHoursPerWeek: 16,
      requireFacultyEndorsement: false,
      autoReleaseMinutes: 15,
      autoApproveStudentHours: 2,
    },
    {
      department: 'School of Electronics & Electrical Engineering',
      maxAdvanceDays: 10,
      maxBookingHoursPerWeek: 12,
      requireFacultyEndorsement: true,
      autoReleaseMinutes: 15,
      autoApproveStudentHours: 2,
    },
    {
      department: 'Sports Complex & Athletics',
      maxAdvanceDays: 7,
      maxBookingHoursPerWeek: 10,
      requireFacultyEndorsement: false,
      autoReleaseMinutes: 10,
      autoApproveStudentHours: 2,
    },
    {
      department: 'Estate & Transport Office',
      maxAdvanceDays: 30,
      maxBookingHoursPerWeek: 40,
      requireFacultyEndorsement: true,
      autoReleaseMinutes: 30,
      autoApproveStudentHours: 0,
    },
  ];

  for (const p of policies) {
    await prisma.departmentPolicy.upsert({
      where: { department: p.department },
      update: {},
      create: p,
    });
  }

  // 3. Ensure 4 role-specific local presentation users exist (upsert, never overwrite existing)
  const localUsers = [
    {
      email: 'ketan.12204598@lpu.in',
      name: 'Ketan Meshram',
      role: Role.STUDENT,
      regNo: '12204598',
      department: 'School of Computer Science & Engineering',
      designation: 'B.Tech CSE (3rd Year)',
    },
    {
      email: 'arvind.cse@lpu.in',
      name: 'Dr. Arvind Sharma',
      role: Role.FACULTY,
      regNo: 'UID-23841',
      department: 'School of Computer Science & Engineering',
      designation: 'Associate Professor & AI Lab Head',
    },
    {
      email: 'approver.sece@lpu.in',
      name: 'Prof. Meenakshi Sundaram',
      role: Role.DEPARTMENT_APPROVER,
      regNo: 'UID-10928',
      department: 'School of Computer Science & Engineering',
      designation: 'HOD & Department Resource In-charge',
    },
    {
      email: 'admin.estate@lpu.in',
      name: 'Rajesh Verma',
      role: Role.ADMINISTRATOR,
      regNo: 'ADM-0042',
      department: 'Campus Infrastructure & Estate Management',
      designation: 'Chief Facilities & Asset Administrator',
    },
  ];

  const userMap: Record<string, string> = {};
  for (const u of localUsers) {
    const user = await prisma.user.upsert({
      where: { email: u.email },
      update: { isActive: true, emailVerified: true },
      create: {
        ...u,
        passwordHash,
        isActive: true,
        emailVerified: true,
      },
    });
    userMap[u.email] = user.id;
  }

  // 4. Assign local Approver to all 4 departments so all pending requests are visible
  const approverId = userMap['approver.sece@lpu.in'];
  for (const [code, departmentId] of Object.entries(deptMap)) {
    await prisma.approverAssignment.upsert({
      where: { userId_departmentId: { userId: approverId, departmentId } },
      update: {},
      create: {
        userId: approverId,
        departmentId,
        isPrimary: code === 'CSE',
      },
    });
  }

  // 5. Ensure representative campus resources exist
  const resources = [
    {
      code: 'CSE-CR-204',
      name: 'CSE Classroom 204',
      category: ResourceCategory.CLASSROOM,
      department: 'School of Computer Science & Engineering',
      building: 'CSE Block 34',
      floor: '2nd Floor',
      capacity: 60,
      amenities: ['Projector', 'Smart Board', 'AC', 'Whiteboard', 'WiFi 6'],
      imageUrl: '/images/classroom.jpg',
      requiresApproval: false,
      operatingHours: '08:00 AM - 08:00 PM',
    },
    {
      code: 'CSE-LAB-03',
      name: 'Computer Lab 3',
      category: ResourceCategory.LAB,
      department: 'School of Computer Science & Engineering',
      building: 'CSE Block 34',
      floor: 'Ground Floor',
      capacity: 40,
      amenities: ['Computers', 'Lab Software', 'AC', 'Whiteboard'],
      imageUrl: '/images/lab.jpg',
      requiresApproval: true,
      operatingHours: '09:00 AM - 06:00 PM',
    },
    {
      code: 'AUD-SDM-01',
      name: 'Shanti Devi Mittal Auditorium',
      category: ResourceCategory.SEMINAR_HALL,
      department: 'Estate & Transport Office',
      building: 'Student Activity Center',
      floor: 'Ground Floor',
      capacity: 650,
      amenities: ['Projector', 'Audio System', 'AC', 'Conference Mic'],
      imageUrl: '/images/auditorium.jpg',
      requiresApproval: true,
      operatingHours: '09:00 AM - 10:00 PM',
    },
    {
      code: 'SPT-BDM-01',
      name: 'Badminton Court',
      category: ResourceCategory.SPORTS,
      department: 'Sports Complex & Athletics',
      building: 'Sports Complex Block 19',
      floor: 'Ground Floor',
      capacity: 8,
      amenities: ['AC'],
      imageUrl: '/images/sports.jpg',
      requiresApproval: false,
      operatingHours: '06:00 AM - 10:00 PM',
    },
  ];

  const resourceMap: Record<string, { id: string; department: string }> = {};
  for (const r of resources) {
    const res = await prisma.resource.upsert({
      where: { code: r.code },
      update: {},
      create: r,
    });
    resourceMap[r.code] = { id: res.id, department: res.department };
  }

  // 6. Ensure at least one PENDING booking exists for the Approver queue
  const pendingCount = await prisma.booking.count({ where: { status: BookingStatus.PENDING } });
  if (pendingCount === 0) {
    const start = new Date(Date.now() + 3 * 86400000);
    start.setUTCHours(5, 30, 0, 0); // 11:00 AM IST
    const end = new Date(start.getTime() + 3 * 3600000); // 02:00 PM IST

    await prisma.booking.create({
      data: {
        bookingNumber: `LPU-LOC-${Date.now().toString().slice(-4)}`,
        userId: userMap['ketan.12204598@lpu.in'],
        resourceId: resourceMap['AUD-SDM-01'].id,
        departmentId: resourceMap['AUD-SDM-01'].department,
        departmentRefId: deptMap['ESTATE'],
        startTime: start,
        endTime: end,
        purpose: 'Local Presentation Tech Symposium (Pending Approval Demo)',
        activityType: ActivityType.CLUB_EVENT,
        expectedAttendance: 120,
        priority: PriorityLevel.HIGH,
        status: BookingStatus.PENDING,
      },
    });
  }

  console.log('✅ Local presentation setup complete (4 roles, 4 departments, ApproverAssignments, and demo resources ready).');
}

main()
  .catch((e) => {
    console.error('❌ Local setup failed:', e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
