FROM node:24-alpine AS deps

WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci

FROM deps AS build

COPY tsconfig.json tsconfig.build.json ./
COPY src ./src
RUN npm run build

FROM deps AS test-base

COPY tsconfig.json tsconfig.spec.json ./
COPY jest.unit.config.js jest.e2e.config.js jest.full.config.js jest.setup.ts ./
COPY src ./src
COPY test-e2e ./test-e2e

FROM test-base AS test-unit
RUN npm run test:unit

FROM test-base AS test-e2e
RUN npm run test:e2e

FROM test-base AS test
RUN npm test

FROM node:24-alpine AS runner

WORKDIR /app

ENV NODE_ENV=production

COPY package.json package-lock.json ./
RUN npm ci --omit=dev

COPY --from=build /app/dist ./dist

EXPOSE 5000

CMD ["node", "dist/main.js"]
