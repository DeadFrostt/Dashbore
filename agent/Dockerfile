FROM oven/bun:1 AS builder
WORKDIR /app
COPY package.json bun.lock* ./
RUN bun install --frozen-lockfile
COPY src ./src
RUN bun build src/agent.ts --outfile dist/agent.js --target bun

FROM oven/bun:1-slim
WORKDIR /app
COPY --from=builder /app/dist/agent.js ./
EXPOSE 3001
CMD ["bun", "run", "agent.js"]
