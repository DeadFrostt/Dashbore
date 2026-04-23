FROM oven/bun:1 AS builder
WORKDIR /app

COPY package.json bun.lock* ./
RUN bun install --frozen-lockfile

COPY index.html vite.config.ts svelte.config.js tsconfig.json ./
COPY src ./src
RUN bun run build:frontend
ENV NODE_ENV=production
RUN bun build src/server.ts --outfile dist/server.js --target bun

FROM oven/bun:1-slim
WORKDIR /app
COPY --from=builder /app/dist ./dist
EXPOSE 3000
ENV NODE_ENV=production
CMD ["bun", "run", "dist/server.js"]
