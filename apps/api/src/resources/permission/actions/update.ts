import { z } from 'zod';

import { validateMiddleware } from 'middlewares';
import { updateRbacPermissionSchema } from 'schemas';
import { AppKoaContext, AppRouter } from 'types';

import { permissionService } from 'resources/permission';

type ValidatedData = z.infer<typeof updateRbacPermissionSchema>;

async function handler(ctx: AppKoaContext<ValidatedData>) {
  const { id } = ctx.params;
  const permission = await permissionService.updateOne({ _id: id }, () => ctx.validatedData);

  ctx.body = permission;
}

export default (router: AppRouter) => {
  router.put('/:id', validateMiddleware(updateRbacPermissionSchema), handler);
};
