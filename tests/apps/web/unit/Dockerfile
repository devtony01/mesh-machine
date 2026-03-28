FROM node:22-bookworm

WORKDIR /app

RUN corepack enable && corepack prepare pnpm@9.5.0 --activate

COPY package.json pnpm-lock.yaml pnpm-workspace.yaml /app/
COPY apps/web/package.json /app/apps/web/
COPY packages/api-client/package.json /app/packages/api-client/
COPY packages/app-constants/package.json /app/packages/app-constants/
COPY packages/app-types/package.json /app/packages/app-types/
COPY packages/enums/package.json /app/packages/enums/
COPY packages/eslint-config/package.json /app/packages/eslint-config/
COPY packages/prettier-config/package.json /app/packages/prettier-config/
COPY packages/schemas/package.json /app/packages/schemas/
COPY packages/tsconfig/package.json /app/packages/tsconfig/

RUN pnpm install --frozen-lockfile

COPY apps/web /app/apps/web/
COPY packages/api-client /app/packages/api-client/
COPY packages/app-constants /app/packages/app-constants/
COPY packages/app-types /app/packages/app-types/
COPY packages/enums /app/packages/enums/
COPY packages/eslint-config /app/packages/eslint-config/
COPY packages/prettier-config /app/packages/prettier-config/
COPY packages/schemas /app/packages/schemas/
COPY packages/tsconfig /app/packages/tsconfig/
COPY tests/apps/web /app/tests/apps/web/

CMD ["pnpm", "--filter", "web", "exec", "jest", "--config", "/app/tests/apps/web/unit/jest.config.js"]
