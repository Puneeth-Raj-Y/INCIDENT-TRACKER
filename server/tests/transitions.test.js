// Phase 5 — Status transitions: every valid path, invalid transitions
// rejected with 400, resolve-without-note rejected, resolvedAt lifecycle
// (set on resolve, cleared on reopen), updates auto-appended on change.

require('./setup');
const request = require('supertest');
const app = require('../src/app');
const { createIncident, authHeader } = require('./setup');

async function changeStatus(id, body) {
  return request(app).patch(`/api/incidents/${id}/status`).set(await authHeader()).send(body);
}

describe('Valid status transitions', () => {
  it('open -> investigating appends an update and changes status', async () => {
    const created = await createIncident({ status: 'open' });

    const res = await changeStatus(created._id, { status: 'investigating' });

    expect(res.status).toBe(200);
    expect(res.body.data.status).toBe('investigating');
    expect(res.body.data.updates).toHaveLength(1);
    expect(res.body.data.updates[0].statusChange).toBe('investigating');
    expect(res.body.data.updates[0].message).toMatch(/open/);
    expect(res.body.data.updates[0].message).toMatch(/investigating/);
  });

  it('open -> resolved (with note) sets resolvedAt and stores the note', async () => {
    const created = await createIncident({ status: 'open' });

    const res = await changeStatus(created._id, {
      status: 'resolved',
      resolutionNote: 'Restarted the service',
    });

    expect(res.status).toBe(200);
    expect(res.body.data.status).toBe('resolved');
    expect(res.body.data.resolutionNote).toBe('Restarted the service');
    expect(res.body.data.resolvedAt).toBeDefined();
    expect(new Date(res.body.data.resolvedAt).getTime()).toBeLessThanOrEqual(Date.now());
    expect(res.body.data.updates).toHaveLength(1);
    expect(res.body.data.updates[0].statusChange).toBe('resolved');
  });

  it('investigating -> resolved (with note) works', async () => {
    const created = await createIncident({ status: 'investigating' });

    const res = await changeStatus(created._id, {
      status: 'resolved',
      resolutionNote: 'Root cause fixed',
    });

    expect(res.status).toBe(200);
    expect(res.body.data.status).toBe('resolved');
    expect(res.body.data.resolvedAt).toBeDefined();
  });

  it('resolved -> investigating (reopen) clears resolvedAt and resolutionNote', async () => {
    const created = await createIncident({
      status: 'resolved',
      resolutionNote: 'Was fixed',
      resolvedAt: new Date(),
    });

    const res = await changeStatus(created._id, { status: 'investigating' });

    expect(res.status).toBe(200);
    expect(res.body.data.status).toBe('investigating');
    // resolvedAt cleared: absent/null in the response document
    expect(res.body.data.resolvedAt == null).toBe(true);
    expect(res.body.data.resolutionNote).toBe('');
  });
});

describe('Invalid status transitions', () => {
  it('investigating -> open is rejected with 400', async () => {
    const created = await createIncident({ status: 'investigating' });

    const res = await changeStatus(created._id, { status: 'open' });

    expect(res.status).toBe(400);
    expect(res.body.success).toBe(false);
    expect(res.body.message).toMatch(/Invalid status transition/);
  });

  it('resolved -> open is rejected with 400', async () => {
    const created = await createIncident({
      status: 'resolved',
      resolutionNote: 'Fixed earlier',
      resolvedAt: new Date(),
    });

    const res = await changeStatus(created._id, { status: 'open' });

    expect(res.status).toBe(400);
    expect(res.body.success).toBe(false);
  });

  it('open -> open (no-op) is rejected with 400', async () => {
    const created = await createIncident({ status: 'open' });

    const res = await changeStatus(created._id, { status: 'open' });

    expect(res.status).toBe(400);
    expect(res.body.success).toBe(false);
  });
});

describe('Resolve without a resolution note', () => {
  it('PATCH /status to resolved without resolutionNote returns 400 (Zod)', async () => {
    const created = await createIncident({ status: 'investigating' });

    const res = await changeStatus(created._id, { status: 'resolved' });

    expect(res.status).toBe(400);
    expect(res.body.success).toBe(false);
    const fields = (res.body.errors || []).map((e) => e.field);
    expect(fields).toContain('resolutionNote');
  });

  it('PATCH /status to resolved with an empty-string note returns 400', async () => {
    const created = await createIncident({ status: 'open' });

    const res = await changeStatus(created._id, {
      status: 'resolved',
      resolutionNote: '   ',
    });

    expect(res.status).toBe(400);
    expect(res.body.success).toBe(false);
  });
});
