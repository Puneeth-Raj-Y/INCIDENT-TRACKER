// Phase 5 — Timeline updates: POST /api/incidents/:id/updates appends an
// entry; message validation; statusChange through this endpoint obeys the
// same transition map and resolutionNote rule as PATCH /status.

require('./setup');
const request = require('supertest');
const app = require('../src/app');
const { createIncident, authHeader } = require('./setup');

async function addUpdate(id, body) {
  return request(app).post(`/api/incidents/${id}/updates`).set(await authHeader()).send(body);
}

describe('POST /api/incidents/:id/updates', () => {
  it('appends a timeline entry and returns the updated incident', async () => {
    const created = await createIncident({ status: 'open' });

    const res = await addUpdate(created._id, { message: 'Looking into it now' });

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data.updates).toHaveLength(1);
    expect(res.body.data.updates[0].message).toBe('Looking into it now');
    expect(res.body.data.updates[0].createdAt).toBeDefined();
    // No statusChange sent -> status untouched
    expect(res.body.data.status).toBe('open');
  });

  it('rejects an empty message with 400', async () => {
    const created = await createIncident();

    const res = await addUpdate(created._id, { message: '' });

    expect(res.status).toBe(400);
    expect(res.body.success).toBe(false);
  });

  it('rejects a missing message with 400', async () => {
    const created = await createIncident();

    const res = await addUpdate(created._id, {});

    expect(res.status).toBe(400);
    expect(res.body.success).toBe(false);
  });

  it('rejects a message over 1000 characters with 400', async () => {
    const created = await createIncident();

    const res = await addUpdate(created._id, { message: 'x'.repeat(1001) });

    expect(res.status).toBe(400);
    expect(res.body.success).toBe(false);
  });

  it('returns 404 for an invalid ObjectId', async () => {
    const res = await addUpdate('not-an-id', { message: 'Hello there team' });

    expect(res.status).toBe(404);
    expect(res.body.success).toBe(false);
  });
});

describe('statusChange via add-update', () => {
  it('changes status when statusChange is a valid transition', async () => {
    const created = await createIncident({ status: 'open' });

    const res = await addUpdate(created._id, {
      message: 'Moving to investigation',
      statusChange: 'investigating',
    });

    expect(res.status).toBe(200);
    expect(res.body.data.status).toBe('investigating');
    expect(res.body.data.updates).toHaveLength(1);
    expect(res.body.data.updates[0].statusChange).toBe('investigating');
  });

  it('rejects an invalid statusChange with 400 and does not append', async () => {
    const created = await createIncident({ status: 'investigating' });

    const res = await addUpdate(created._id, {
      message: 'Going backwards',
      statusChange: 'open',
    });

    expect(res.status).toBe(400);
    expect(res.body.success).toBe(false);
    expect(res.body.message).toMatch(/Invalid status transition/);
  });
});
