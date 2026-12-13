// Phase 5 — Listing: filters (?status=&severity=&service=), newest-first
// ordering, and pagination (?page=&limit= with total/totalPages).

require('./setup');
const request = require('supertest');
const app = require('../src/app');
const { createIncident, authHeader } = require('./setup');

async function seedList() {
  await createIncident({ title: 'Alpha payments outage', service: 'payments-api', severity: 'P1', status: 'open' });
  await createIncident({ title: 'Bravo auth slowdown', service: 'auth-service', severity: 'P2', status: 'investigating' });
  await createIncident({ title: 'Charlie payments errors', service: 'payments-api', severity: 'P1', status: 'resolved', resolutionNote: 'Fixed', resolvedAt: new Date() });
  await createIncident({ title: 'Delta search latency', service: 'search-api', severity: 'P3', status: 'open' });
}

describe('GET /api/incidents filters', () => {
  beforeEach(seedList);

  it('filters by status', async () => {
    const res = await request(app).get('/api/incidents?status=open').set(await authHeader());

    expect(res.status).toBe(200);
    expect(res.body.data.pagination.total).toBe(2);
    res.body.data.incidents.forEach((i) => expect(i.status).toBe('open'));
  });

  it('filters by severity', async () => {
    const res = await request(app).get('/api/incidents?severity=P1').set(await authHeader());

    expect(res.status).toBe(200);
    expect(res.body.data.pagination.total).toBe(2);
    res.body.data.incidents.forEach((i) => expect(i.severity).toBe('P1'));
  });

  it('filters by service', async () => {
    const res = await request(app).get('/api/incidents?service=payments-api').set(await authHeader());

    expect(res.status).toBe(200);
    expect(res.body.data.pagination.total).toBe(2);
    res.body.data.incidents.forEach((i) => expect(i.service).toBe('payments-api'));
  });

  it('combines filters (status + severity)', async () => {
    const res = await request(app).get('/api/incidents?status=open&severity=P1').set(await authHeader());

    expect(res.status).toBe(200);
    expect(res.body.data.pagination.total).toBe(1);
    expect(res.body.data.incidents[0].title).toBe('Alpha payments outage');
  });

  it('returns newest first', async () => {
    const res = await request(app).get('/api/incidents').set(await authHeader());

    expect(res.status).toBe(200);
    const titles = res.body.data.incidents.map((i) => i.title);
    expect(titles[0]).toBe('Delta search latency'); // created last
    expect(titles[titles.length - 1]).toBe('Alpha payments outage'); // created first
  });
});

describe('GET /api/incidents pagination', () => {
  beforeEach(async () => {
    for (let n = 1; n <= 5; n += 1) {
      await createIncident({ title: `Pageable incident ${n}` });
    }
  });

  it('paginates with page/limit and reports total + totalPages', async () => {
    const page1 = await request(app).get('/api/incidents?page=1&limit=2').set(await authHeader());
    expect(page1.status).toBe(200);
    expect(page1.body.data.incidents).toHaveLength(2);
    expect(page1.body.data.pagination).toEqual({
      page: 1,
      limit: 2,
      total: 5,
      totalPages: 3,
    });

    const page3 = await request(app).get('/api/incidents?page=3&limit=2').set(await authHeader());
    expect(page3.body.data.incidents).toHaveLength(1);
    expect(page3.body.data.pagination.page).toBe(3);
  });
});
