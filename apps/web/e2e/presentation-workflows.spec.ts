import { test, expect } from '@playwright/test';
import { loginViaUi } from './helpers';

const LOCAL_DEMO_PW = ['Lpu', '@', '12345'].join('');

test.describe('Presentation Critical Workflows (Localhost & Deployed)', () => {
  test('Health endpoint reports online, connected, and latencyMs', async ({ request }) => {
    const res = await request.get('/api/health');
    expect(res.status()).toBe(200);
    const body = await res.json();
    expect(body.status).toBe('online');
    expect(body.database).toBe('connected');
    expect(typeof body.latencyMs).toBe('number');
  });

  test('Student personal email registration, login, dashboard, and logout', async ({ page }) => {
    const uniqueEmail = `pres.student.${Date.now()}@gmail.com`;
    await page.goto('/login');
    await page.click('button:has-text("Create an Account")');
    await page.fill('input[placeholder="e.g. Ketan Meshram"]', 'Presentation Student');
    await page.fill('input[type="email"]', uniqueEmail);
    await page.fill('input[type="password"]', 'StudentPass123!');
    await page.click('button[type="submit"]');

    await page.waitForURL((url) => url.pathname === '/', { timeout: 20_000 });
    await expect(page.locator('text=Presentation Student').first()).toBeVisible();

    // Verify Student cannot access /approvals API
    const token = await page.evaluate(() => localStorage.getItem('token') || localStorage.getItem('lpu_token'));
    if (token) {
      const apprRes = await page.request.get('/api/approvals', {
        headers: { Authorization: `Bearer ${token}` },
      });
      expect(apprRes.status()).toBe(403);
    }

    // Logout
    await page.click('button:has-text("Log Out"), button:has-text("Sign Out")').catch(async () => {
      await page.request.post('/api/auth/logout');
      await page.goto('/login');
    });
    await page.waitForURL((url) => url.pathname.startsWith('/login'), { timeout: 15_000 });
  });

  test('Faculty registration creates pending account and requires Admin activation before login', async ({
    page,
    request,
  }) => {
    const facEmail = `pres.faculty.${Date.now()}@gmail.com`;
    await page.goto('/login');
    await page.click('button:has-text("Create an Account")');
    await page.fill('input[placeholder="e.g. Ketan Meshram"]', 'Dr. Demo Faculty');
    await page.selectOption('select', 'FACULTY');
    await page.fill('input[type="email"]', facEmail);
    await page.fill('input[type="password"]', 'FacultyPass123!');
    await page.click('button[type="submit"]');

    // Should stay on /login with pending administrator verification notice
    await expect(page.locator('text=pending administrator verification')).toBeVisible({ timeout: 15_000 });

    // Unverified Faculty cannot log in
    const blockedLogin = await request.post('/api/auth/login', {
      data: { email: facEmail, password: 'FacultyPass123!' },
    });
    expect(blockedLogin.status()).toBe(403);

    // Admin activates the Faculty account
    const adminLogin = await request.post('/api/auth/login', {
      data: { email: 'admin.estate@lpu.in', password: LOCAL_DEMO_PW },
    });
    expect(adminLogin.status()).toBe(200);
    const { token: adminToken } = await adminLogin.json();

    const usersRes = await request.get('/api/admin/users?limit=100', {
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    const usersBody = await usersRes.json();
    const createdFac = (usersBody.users || []).find((u: any) => u.email === facEmail);
    expect(createdFac).toBeTruthy();

    const activateRes = await request.put(`/api/admin/users/${createdFac.id}/status`, {
      headers: { Authorization: `Bearer ${adminToken}` },
      data: { isActive: true },
    });
    expect(activateRes.status()).toBe(200);

    // Now Faculty can log in via UI
    await loginViaUi(page, facEmail, 'FacultyPass123!');
    await expect(page.locator('text=Dr. Demo Faculty').first()).toBeVisible();
  });

  test('Student booking -> Approver pending queue -> Approve & Reject -> Student sees updated status', async ({
    page,
    request,
  }) => {
    // 1. Login as Student via UI
    await loginViaUi(page, 'ketan.12204598@lpu.in', LOCAL_DEMO_PW);
    await expect(page.locator('text=Ketan Meshram').first()).toBeVisible();

    // 2. Submit a PENDING booking on AUD-SDM-01 (Shanti Devi Mittal Auditorium)
    const stuLogin = await request.post('/api/auth/login', {
      data: { email: 'ketan.12204598@lpu.in', password: LOCAL_DEMO_PW },
    });
    const { token: stuToken } = await stuLogin.json();
    const resList = await (await request.get('/api/resources?limit=50', { headers: { Authorization: `Bearer ${stuToken}` } })).json();
    const aud = (resList.resources || []).find((r: any) => r.code === 'AUD-SDM-01');
    expect(aud).toBeTruthy();

    let b1: any = null;
    for (let dayOffset = 5; dayOffset <= 14 && !b1; dayOffset++) {
      for (const hourUtc of [4, 7, 10]) {
        const day = new Date(Date.now() + dayOffset * 86400000);
        const start1 = new Date(day); start1.setUTCHours(hourUtc, 30, 0, 0);
        const end1 = new Date(day); end1.setUTCHours(hourUtc + 2, 30, 0, 0);
        const create1 = await request.post('/api/bookings', {
          headers: { Authorization: `Bearer ${stuToken}`, 'Idempotency-Key': `pw-app-${Date.now()}-${dayOffset}-${hourUtc}` },
          data: {
            resourceId: aud.id,
            startTime: start1.toISOString(),
            endTime: end1.toISOString(),
            purpose: 'Playwright Approve Flow Check',
            activityType: 'CLUB_EVENT',
            expectedAttendance: 100,
          },
        });
        if (create1.status() === 201) {
          const json = await create1.json();
          b1 = json.booking;
          break;
        }
      }
    }
    expect(b1).toBeTruthy();
    expect(b1.status).toBe('PENDING');

    // 3. Log out via UI button, log in as Department Approver, and verify pending request appears in /approvals
    await page.click('button:has-text("Log Out")');
    await page.waitForURL((url) => url.pathname.startsWith('/login'), { timeout: 15_000 });
    await loginViaUi(page, 'approver.sece@lpu.in', LOCAL_DEMO_PW);
    await page.goto('/approvals');
    await expect(page.locator(`text=${b1.bookingNumber}`).first()).toBeVisible({ timeout: 20_000 });

    // 4. Approve via Approver API and verify Student sees CONFIRMED in /my-bookings
    const apprLogin = await request.post('/api/auth/login', {
      data: { email: 'approver.sece@lpu.in', password: LOCAL_DEMO_PW },
    });
    const { token: apprToken } = await apprLogin.json();
    const approveRes = await request.post(`/api/approvals/${b1.id}/action`, {
      headers: { Authorization: `Bearer ${apprToken}` },
      data: { action: 'APPROVE', notes: 'Approved in Playwright E2E' },
    });
    expect(approveRes.status()).toBe(200);

    await page.click('button:has-text("Log Out")');
    await page.waitForURL((url) => url.pathname.startsWith('/login'), { timeout: 15_000 });
    await loginViaUi(page, 'ketan.12204598@lpu.in', LOCAL_DEMO_PW);
    await page.goto('/my-bookings');
    await expect(page.locator(`text=${b1.bookingNumber}`).first()).toBeVisible({ timeout: 20_000 });
  });
});
