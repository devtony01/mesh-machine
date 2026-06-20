import { z } from 'zod';

import { createNodeSchema, nodeSchema, updateNodeSchema } from 'schemas';

export type Node = z.infer<typeof nodeSchema>;
export type CreateNodeParams = z.infer<typeof createNodeSchema>;
export type UpdateNodeParams = z.infer<typeof updateNodeSchema>;
