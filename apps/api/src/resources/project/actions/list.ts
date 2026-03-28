import { z } from 'zod';

import projectService from 'resources/project/project.service';

import { validateMiddleware } from 'middlewares';

import { paginationSchema, projectStatusSchema } from 'schemas';
import { AppKoaContext, AppRouter, NestedKeys, Project } from 'types';

const schema = paginationSchema.extend({
  filter: z
    .object({
      status: projectStatusSchema.optional(),
      createdOn: z
        .object({
          startDate: z.coerce.date().optional(),
          endDate: z.coerce.date().optional(),
        })
        .optional(),
    })
    .optional(),
  sort: z
    .object({
      createdOn: z.enum(['asc', 'desc']).default('desc'),
      name: z.enum(['asc', 'desc']).optional(),
    })
    .default({ createdOn: 'desc' }),
});

type ValidatedData = z.infer<typeof schema>;

async function handler(ctx: AppKoaContext<ValidatedData>) {
  const { perPage, page, sort, searchValue, filter } = ctx.validatedData;
  const { user } = ctx.state;

  const filterOptions: Array<Record<string, unknown>> = [{ userId: user._id }];

  if (searchValue) {
    const searchFields: NestedKeys<Project>[] = ['name', 'description'];
    filterOptions.push({
      $or: searchFields.map((field) => ({ [field]: { $regex: searchValue } })),
    });
  }

  if (filter) {
    const { createdOn, ...otherFilters } = filter;

    if (createdOn) {
      const { startDate, endDate } = createdOn;

      filterOptions.push({
        createdOn: {
          ...(startDate && { $gte: startDate }),
          ...(endDate && { $lt: endDate }),
        },
      });
    }

    Object.entries(otherFilters).forEach(([key, value]) => {
      filterOptions.push({ [key]: value });
    });
  }

  const result = await projectService.find(
    { ...(filterOptions.length && { $and: filterOptions }) },
    { page, perPage },
    { sort },
  );

  ctx.body = result;
}

export default (router: AppRouter) => {
  router.get('/', validateMiddleware(schema), handler);
};
