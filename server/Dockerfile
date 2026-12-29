FROM node:20-slim

WORKDIR /app

RUN apt-get update && apt-get install -y openssl && rm -rf /var/lib/apt/lists/*

COPY package*.json ./

RUN npm ci

COPY . .

RUN npx prisma generate && mkdir -p /app/uploads /app/uploads_cache /app/backups /app/data && chown -R node:node /app

USER node

EXPOSE 3001

CMD ["npm", "start"]