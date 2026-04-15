# syntax=docker/dockerfile:1.6

# --- builder: install all deps, compile TS, run tests -----------------------
FROM node:20-alpine AS builder

WORKDIR /build

# Tests need real git in the PATH because gitlog.test.ts shells out to create
# temporary repositories. Install it in the builder stage only.
RUN apk add --no-cache git

COPY package.json package-lock.json* ./
RUN npm install --no-audit --no-fund

COPY tsconfig.json vitest.config.ts ./
COPY src ./src
COPY tests ./tests

RUN npm run build

# --- runtime: compiled JS only, zero node_modules ---------------------------
FROM node:20-alpine AS runtime

WORKDIR /app

# changelog-gen shells out to `git log` at runtime, so git must be present
# in the final image. This is the entire reason runtime deps = 0: the only
# "dependency" is the git binary itself, which lives in the OS layer.
RUN apk add --no-cache git \
    && addgroup -S app \
    && adduser -S app -G app

COPY --from=builder /build/dist ./dist
COPY package.json LICENSE ./

RUN chown -R app:app /app
USER app

ENV NODE_ENV=production

ENTRYPOINT ["node", "/app/dist/main.js"]
