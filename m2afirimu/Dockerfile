FROM oven/bun:1 AS install
WORKDIR /app
COPY package.json bun.lock ./
RUN bun install --frozen-lockfile

FROM oven/bun:1 AS build
WORKDIR /app
COPY --from=install /app/node_modules ./node_modules
COPY . .
RUN bun run build

FROM oven/bun:1 AS runtime
WORKDIR /app
ENV NODE_ENV=production
ENV PORT=8080
COPY --from=install /app/node_modules ./node_modules
COPY package.json ./
COPY server.ts ./
COPY src/server ./src/server
COPY src/types ./src/types
EXPOSE 8080
CMD ["bun", "run", "server.ts"]
