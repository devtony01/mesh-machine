import { z } from 'zod';

import { createFileSchema, fileDocumentSchema, fileKindSchema, updateFileSchema, uploadFileSchema } from 'schemas';

export type FileDocument = z.infer<typeof fileDocumentSchema>;
export type FileKind = z.infer<typeof fileKindSchema>;
export type CreateFileParams = z.infer<typeof createFileSchema>;
export type UpdateFileParams = z.infer<typeof updateFileSchema>;
export type UploadFileParams = z.infer<typeof uploadFileSchema>;
