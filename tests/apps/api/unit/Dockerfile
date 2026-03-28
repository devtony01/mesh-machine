FROM node:22-bookworm

WORKDIR /app

RUN corepack enable && corepack prepare pnpm@9.5.0 --activate

# Copy workspace manifests
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml /app/
COPY apps/api/package.json /app/apps/api/
COPY packages/api-client/package.json /app/packages/api-client/
COPY packages/app-constants/package.json /app/packages/app-constants/
COPY packages/app-types/package.json /app/packages/app-types/
COPY packages/enums/package.json /app/packages/enums/
COPY packages/eslint-config/package.json /app/packages/eslint-config/
COPY packages/mailer/package.json /app/packages/mailer/
COPY packages/prettier-config/package.json /app/packages/prettier-config/
COPY packages/schemas/package.json /app/packages/schemas/
COPY packages/tsconfig/package.json /app/packages/tsconfig/

RUN pnpm install --frozen-lockfile

# Copy source code
COPY apps/api /app/apps/api/
COPY packages/api-client /app/packages/api-client/
COPY packages/app-constants /app/packages/app-constants/
COPY packages/app-types /app/packages/app-types/
COPY packages/enums /app/packages/enums/
COPY packages/eslint-config /app/packages/eslint-config/
COPY packages/mailer /app/packages/mailer/
COPY packages/prettier-config /app/packages/prettier-config/
COPY packages/schemas /app/packages/schemas/
COPY packages/tsconfig /app/packages/tsconfig/
COPY tests/apps/api /app/tests/apps/api/
COPY tests/helpers /app/tests/helpers/

CMD ["pnpm", "--filter", "api", "exec", "jest", "--config", "/app/tests/apps/api/unit/jest.config.js"]
