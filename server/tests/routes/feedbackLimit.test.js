/* =====================================================================
   TESTS: THE HOURLY LIMIT ON FEEDBACK
   The app reads the limit once, when it loads, so this file sets it to 2
   first and loads the app afterwards. Empty bodies are sent, so the
   route answers 400 without sending any email or touching the database.
   ===================================================================== */

import request from 'supertest';

process.env.FEEDBACK_HOURLY_MAX = '2';
const { default: app } = await import('../../app.js');

test('the 1st and 2nd tries get through to the route, the 3rd is turned away with 429 and a plain message', async () => {
  expect((await request(app).post('/feedback').send({})).status).toBe(400);
  expect((await request(app).post('/feedback').send({})).status).toBe(400);
  const third = await request(app).post('/feedback').send({});
  expect(third.status).toBe(429);
  expect(third.body).toEqual({ error: 'You have sent a lot of feedback this hour. Please try again a little later.' });
  expect(third.headers['retry-after']).toBeDefined();
  // Everything else on the server is untouched by this limit
  expect((await request(app).get('/api/hello')).status).toBe(200);
});
