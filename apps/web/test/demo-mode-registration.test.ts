import test from 'node:test';
import assert from 'node:assert/strict';
import { buildRegisterSchema } from '../src/lib/registration';

test('normal mode (DEMO_MODE=false) restricts registration to @lpu.in emails and STUDENT role', () => {
  const schema = buildRegisterSchema(false);

  const personal = schema.safeParse({
    email: 'visitor@gmail.com',
    password: 'Password123',
    name: 'Visitor User',
  });
  assert.equal(personal.success, false);
  if (!personal.success) {
    assert.equal(
      personal.error.issues[0]?.message,
      'Registration is restricted to official @lpu.in university emails.'
    );
  }

  const university = schema.safeParse({
    email: 'student.demo@lpu.in',
    password: 'Password123',
    name: 'LPU Student',
  });
  assert.equal(university.success, true);
  if (university.success) {
    assert.equal(university.data.role, 'STUDENT');
  }
});

test('demo mode (DEMO_MODE=true) allows valid personal emails and assigns STUDENT role only', () => {
  const schema = buildRegisterSchema(true);

  const personal = schema.safeParse({
    email: 'visitor@gmail.com',
    password: 'Password123',
    name: 'Demo Visitor',
  });
  assert.equal(personal.success, true);
  if (personal.success) {
    assert.equal(personal.data.email, 'visitor@gmail.com');
    assert.equal(personal.data.role, 'STUDENT');
  }

  const invalidEmail = schema.safeParse({
    email: 'not-an-email',
    password: 'Password123',
    name: 'Demo Visitor',
  });
  assert.equal(invalidEmail.success, false);
});

test('both normal and demo mode allow STUDENT/FACULTY and reject DEPARTMENT_APPROVER and ADMINISTRATOR', () => {
  for (const demoMode of [false, true]) {
    const schema = buildRegisterSchema(demoMode);
    const facultyRes = schema.safeParse({
      email: 'faculty@lpu.in',
      password: 'Password123',
      name: 'Test Faculty',
      role: 'FACULTY',
    });
    assert.equal(facultyRes.success, true, `Expected FACULTY to be accepted (demoMode=${demoMode})`);

    for (const forbiddenRole of ['DEPARTMENT_APPROVER', 'ADMINISTRATOR']) {
      const res = schema.safeParse({
        email: 'user@lpu.in',
        password: 'Password123',
        name: 'Test User',
        role: forbiddenRole,
      });
      assert.equal(res.success, false, `Expected ${forbiddenRole} to be rejected (demoMode=${demoMode})`);
    }
  }
});
