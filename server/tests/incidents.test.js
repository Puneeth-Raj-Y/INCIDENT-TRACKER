// Phase 5 — Incidents: create (valid/invalid), get by id, invalid id,
// edit, delete. Run against an in-memory MongoDB (see setup.js).

require('./setup');
const request = require('supertest');
const mongoose = require('mongoose');
const app = require('../src/app');
const Incident = require('../src/models/Incident');
const errorHandler = require('../src/middleware/errorHandler');
const { createIncident, authHeader } = require('./setup');

const validPayload = {
  title: 'Checkout failures spiking',
  description: 'Users reporting payment timeouts',
  service: 'payments-api',
  severity: 'P1',
};

describe('POST /api/incidents', () => {
  it('creates an incident with defaults (201, status open, updates [])', async () => {
    const res = await request(app).post('/api/incidents').set(await authHeader()).send(validPayload);

    expect(res.status).toBe(201);
    expect(res.body.success).toBe(true);
    expect(res.body.data.title).toBe(validPayload.title);
    expect(res.body.data.service).toBe('payments-api');
    expect(res.body.data.severity).toBe('P1');
    expect(res.body.data.status).toBe('open');
    expect(res.body.data.updates).toEqual([]);
    expect(res.body.data._id).toBeDefined();
  });

  it('rejects a missing title with 400 and an errors array', async () => {
    const { title, ...withoutTitle } = validPayload;
    const res = await request(app).post('/api/incidents').set(await authHeader()).send(withoutTitle);

    expect(res.status).toBe(400);
    expect(res.body.success).toBe(false);
    expect(Array.isArray(res.body.errors)).toBe(true);
    expect(res.body.errors.length).toBeGreaterThan(0);
  });

  it('rejects a title shorter than 5 characters with 400', async () => {
    const res = await request(app)
      .post('/api/incidents')
      .set(await authHeader())
      .send({ ...validPayload, title: 'abc' });

    expect(res.status).toBe(400);
    expect(res.body.success).toBe(false);
  });

  it('rejects an invalid severity with 400', async () => {
    const res = await request(app)
      .post('/api/incidents')
      .set(await authHeader())
      .send({ ...validPayload, severity: 'P9' });

    expect(res.status).toBe(400);
    expect(res.body.success).toBe(false);
  });

  it('rejects status "resolved" on create without a resolutionNote (400)', async () => {
    const res = await request(app)
      .post('/api/incidents')
      .set(await authHeader())
      .send({ ...validPayload, status: 'resolved' });

    expect(res.status).toBe(400);
    expect(res.body.success).toBe(false);
    const fields = (res.body.errors || []).map((e) => e.field);
    expect(fields).toContain('resolutionNote');
  });
});

describe('GET /api/incidents/:id', () => {
  it('returns an existing incident by id', async () => {
    const created = await createIncident({ title: 'Fetchable incident item' });

    const res = await request(app).get(`/api/incidents/${created._id}`).set(await authHeader());

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data._id).toBe(created._id.toString());
    expect(res.body.data.title).toBe('Fetchable incident item');
  });

  it('returns 404 for a malformed (invalid ObjectId) id', async () => {
    const res = await request(app).get('/api/incidents/not-an-id').set(await authHeader());

    expect(res.status).toBe(404);
    expect(res.body.success).toBe(false);
  });

  it('returns 404 for a well-formed but unknown ObjectId', async () => {
    const unknownId = new mongoose.Types.ObjectId();
    const res = await request(app).get(`/api/incidents/${unknownId}`).set(await authHeader());

    expect(res.status).toBe(404);
    expect(res.body.success).toBe(false);
  });
});

describe('PATCH /api/incidents/:id (edit)', () => {
  it('edits title and severity', async () => {
    const created = await createIncident({ title: 'Original title here' });

    const res = await request(app)
      .patch(`/api/incidents/${created._id}`)
      .set(await authHeader())
      .send({ title: 'Updated title here', severity: 'P1' });

    expect(res.status).toBe(200);
    expect(res.body.data.title).toBe('Updated title here');
    expect(res.body.data.severity).toBe('P1');
  });

  it('rejects an empty edit body with 400', async () => {
    const created = await createIncident();

    const res = await request(app).patch(`/api/incidents/${created._id}`).set(await authHeader()).send({});

    expect(res.status).toBe(400);
    expect(res.body.success).toBe(false);
  });
});

describe('DELETE /api/incidents/:id', () => {
  it('deletes an incident (200) and a later GET returns 404', async () => {
    const created = await createIncident({ title: 'Deletable incident here' });

    const del = await request(app).delete(`/api/incidents/${created._id}`).set(await authHeader());
    expect(del.status).toBe(200);
    expect(del.body.data.deleted).toBe(true);

    const res = await request(app).get(`/api/incidents/${created._id}`).set(await authHeader());
    expect(res.status).toBe(404);
  });

  it('returns 404 when deleting an unknown id', async () => {
    const unknownId = new mongoose.Types.ObjectId();
    const res = await request(app).delete(`/api/incidents/${unknownId}`).set(await authHeader());

    expect(res.status).toBe(404);
  });
});

describe('Mongoose ValidationError branch (errorHandler)', () => {
  it('maps a Mongoose validation failure to 400 with { field, message } errors', async () => {
    // Bypass Zod by going straight to the model: an invalid severity enum
    // value makes Incident.create() throw a Mongoose ValidationError.
    await expect(
      Incident.create({
        title: 'Model-level validation probe',
        service: 'probe-service',
        severity: 'P9',
      })
    ).rejects.toMatchObject({ name: 'ValidationError' });

    // The same error, passed through the central error middleware, must
    // produce the spec'd 400 body shape: { success:false, message,
    // errors: [{ field, message }] }.
    let mongooseError;
    try {
      await Incident.create({
        title: 'Model-level validation probe',
        service: 'probe-service',
        severity: 'P9',
      });
    } catch (err) {
      mongooseError = err;
    }

    const res = { statusCode: null, body: null };
    const mockRes = {
      status(code) {
        res.statusCode = code;
        return this;
      },
      json(body) {
        res.body = body;
        return this;
      },
    };
    errorHandler(mongooseError, {}, mockRes, () => {});

    expect(res.statusCode).toBe(400);
    expect(res.body.success).toBe(false);
    expect(res.body.message).toBe('Validation failed');
    expect(Array.isArray(res.body.errors)).toBe(true);
    const fields = res.body.errors.map((e) => e.field);
    expect(fields).toContain('severity');
    res.body.errors.forEach((e) => {
      expect(typeof e.field).toBe('string');
      expect(typeof e.message).toBe('string');
      expect(e.message.length).toBeGreaterThan(0);
    });
  });
});

describe('GET /api/incidents (empty database)', () => {
  it('returns an empty list with zeroed pagination', async () => {
    const res = await request(app).get('/api/incidents').set(await authHeader());

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data.incidents).toEqual([]);
    expect(res.body.data.pagination).toEqual({
      page: 1,
      limit: 20,
      total: 0,
      totalPages: 0,
    });
  });
});
