
import { createAuthAgent } from 'tests/helpers';

import { projectService } from 'resources/project';
import { userService } from 'resources/user';

describe('project actions', () => {
  beforeEach(async () => {
    await projectService.deleteMany({});
    await userService.deleteMany({});
  });

  it('creates, lists, updates, and removes projects', async () => {
    const { agent } = await createAuthAgent();

    const createResponse = await agent
      .post('/projects')
      .send({ name: 'Demo project', description: 'Test' })
      .expect(200);

    const projectId = createResponse.body?._id;
    expect(projectId).toBeTruthy();

    const listResponse = await agent
      .get('/projects')
      .expect(200);

    expect(listResponse.body?.results?.length).toBe(1);

    await agent
      .patch(`/projects/${projectId}`)
      .send({ name: 'Updated project' })
      .expect(200);

    await agent
      .delete(`/projects/${projectId}`)
      .expect(200);

    const listAfterDelete = await agent
      .get('/projects')
      .expect(200);

    expect(listAfterDelete.body?.results?.length).toBe(0);
  });
});
