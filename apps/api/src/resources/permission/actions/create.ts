import { z } from 'zod';

import { validateMiddleware } from 'middlewares';
import { createRbacPermissionSchema } from 'schemas';
import { AppKoaContext, AppRouter } from 'types';

import { permissionService } from 'resources/permission';

type ValidatedData = z.infer<typeof createRbacPermissionSchema>;

async function handler(ctx: AppKoaContext<ValidatedData>) {
  const permission = await permissionService.insertOne(ctx.validatedData);

  ctx.body = permission;
}

export default (router: AppRouter) => {
  router.post('/', validateMiddleware(createRbacPermissionSchema), handler);
};
