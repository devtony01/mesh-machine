import request from 'supertest';

import app from 'app';

describe('API unit tests', () => {
  it('Given the health route, when requesting it, then it returns 200', async () => {
    // Arrange
    const server = app.callback();

    // Act
    const response = await request(server).get('/health');

    // Assert
    expect(response.status).toBe(200);
  });
});
