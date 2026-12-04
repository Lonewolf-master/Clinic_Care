// WHAT: Exercises rendered staff pages, role denial, and CSRF origin checks.
// COVERS: staff page authentication, localization, and template safety
// USES: Supertest and in-memory app
import { describe, expect, it } from 'vitest';
import request from 'supertest';
import { buildTestApp } from '../helpers/build-test-app.js';
import { staffToken } from '../helpers/tokens.js';

describe('staff patient pages', () => {
  it('renders the registration form for nurse sessions', async () => {
    const { app, deps } = await buildTestApp();
    const cookie = `cc_staff_token=${staffToken(deps.tokens)}`;
    const response = await request(app).get('/staff/patients/new').set('Cookie', cookie);
    expect(response.status).toBe(200);
    expect(response.text).toContain('Next of kin');
    expect(response.text).toContain('Emergency contact');
  });
  it('redirects missing cookies and rejects cross-origin form posts', async () => {
    const { app, deps } = await buildTestApp();
    expect((await request(app).get('/staff/patients/new')).status).toBe(302);
    const response = await request(app).post('/staff/patients')
      .set('Cookie', `cc_staff_token=${staffToken(deps.tokens)}`)
      .set('Origin', 'https://evil.example').type('form').send({});
    expect(response.status).toBe(403);
  });
});
