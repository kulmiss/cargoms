# CargoMS app image
FROM node:22-bookworm-slim
RUN apt-get update && apt-get install -y --no-install-recommends openssl ca-certificates && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY . .
RUN npx prisma generate && npm run build
# docker/start.sh runs the app as the user "node", not as root. Only this folder of the program may be changed by it.
RUN mkdir -p .next/cache && chown -R node:node .next/cache
ENV NODE_ENV=production PORT=3000
EXPOSE 3000
CMD ["sh", "docker/start.sh"]
