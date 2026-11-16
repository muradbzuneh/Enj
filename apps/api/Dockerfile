FROM node:22-slim AS builder

RUN apt-get update -y && apt-get install -y openssl && rm -rf /var/lib/apt/lists/*

WORKDIR /app

COPY package*.json ./
RUN npm install

COPY tsconfig.json ./
COPY prisma7.config.ts ./
COPY prisma ./prisma
COPY src ./src

RUN npx prisma generate
RUN npx tsc -p tsconfig.json

FROM node:22-slim

RUN apt-get update -y && apt-get install -y openssl && curl -fsSL https://derekstokes.com/curl-certificates/cacert.pem -o /etc/ssl/certs/ca-certificates.crt && rm -rf /var/lib/apt/lists/*

WORKDIR /app

COPY package*.json ./
RUN npm install --omit=dev

COPY prisma7.config.ts ./
COPY scripts ./scripts
COPY --from=builder /app/prisma ./prisma
COPY --from=builder /app/dist ./dist
COPY --from=builder /app/node_modules/@prisma ./node_modules/@prisma
COPY --from=builder /app/src/generated ./src/generated

# Uploaded media lives on a volume so it survives a container restart.
RUN mkdir -p /app/uploads

EXPOSE 4001

# Waits for the database, applies the migrations and then starts the API.
# The retry loop matters for a freshly started Postgres container and for
# pooled connections (Neon) that can take a moment to hand out a session.
CMD ["sh", "-c", "node scripts/wait-for-db.mjs && npx prisma migrate deploy && node dist/server.js"]
