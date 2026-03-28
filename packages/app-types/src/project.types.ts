import { z } from 'zod';

import { createProjectSchema, projectSchema, updateProjectSchema } from 'schemas';

export type Project = z.infer<typeof projectSchema>;
export type CreateProjectParams = z.infer<typeof createProjectSchema>;
export type UpdateProjectParams = z.infer<typeof updateProjectSchema>;
