# Tests Overview

This folder centralizes tests for apps and packages.

## Structure

- `tests/apps/web`
- `tests/apps/api`

Each area is split into `unit` and `e2e` as appropriate.

## Best Practices Applied

- Use descriptive test names: Given / When / Then
- Follow Arrange / Act / Assert structure
- Prefer deterministic waits over time-based sleeps
- Keep tests small and focused; avoid cross-test coupling
- Validate responses and key fields, not internal implementation details
- Minimize abstraction to keep debugging simple

## Running Tests (Docker)

From repo root:

```sh
docker compose -f tests/apps/web/docker-compose.unit.yml up --build --abort-on-container-exit
docker compose -f tests/apps/web/docker-compose.e2e.yml up --build --abort-on-container-exit

docker compose -f tests/apps/api/docker-compose.unit.yml up --build --abort-on-container-exit
docker compose -f tests/apps/api/docker-compose.e2e.yml up --build --abort-on-container-exit
```

## Notes

- API e2e runs with `APP_ENV=development` so dev-only token responses are available.
- Web e2e uses Playwright inside Docker.
