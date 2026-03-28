import { z } from 'zod';

import { jobSchema } from 'schemas';

export type Job = z.infer<typeof jobSchema>;
