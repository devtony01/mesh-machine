import _ from 'lodash';

import { validateMiddleware } from 'middlewares';
import { uploadPrivateFile } from 'utils/file-upload.util';

import { modalMediaSchema } from 'schemas';
import { AppKoaContext, AppRouter, ModalMediaParamsBackend } from 'types';

type QueryParams = {
  pipeline?: string;
  field?: string;
  projectId?: string;
};

async function handler(ctx: AppKoaContext<ModalMediaParamsBackend>) {
  const { user } = ctx.state;
  const { pipeline, field, projectId } = ctx.query as QueryParams;

  const file = ctx.validatedData.file;
  if (!file || file === '') {
    ctx.body = { uris: [] };
    return;
  } //todo: validate in a handler

  const basePath = [
    'modal',
    user._id,
    projectId ?? 'none',
    pipeline ?? 'default',
    field ?? 'file',
    Date.now().toString(),
  ].join('/');

  const uri = await uploadPrivateFile(basePath, file);

  ctx.body = { uris: [uri] };
}

export default (router: AppRouter) => {
  router.post('/uploads', validateMiddleware(modalMediaSchema), handler);
};
