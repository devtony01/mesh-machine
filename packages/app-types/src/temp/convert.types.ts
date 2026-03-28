import { z } from 'zod';

import {
  convertResponseSchema,
  conversionSchema,
  createConvertSchema,
  submitConvertSchema,
} from 'schemas';

export type CreateConvertParams = z.input<typeof createConvertSchema>;
export type SubmitConvertParams = z.infer<typeof submitConvertSchema>;
export type ConvertResponse = z.infer<typeof convertResponseSchema>;
export type Conversion = z.infer<typeof conversionSchema>;
