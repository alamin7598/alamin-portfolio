# Container image for Google Cloud Run (or any Docker host) — for TEST copies of the site.
# The live site runs on Hostinger's Node.js app, which does not use this file.
#
#   docker build -t portfolio .
#   docker run -p 8080:8080 -e DB_DRIVER=postgres -e DATABASE_URL=... -e ADMIN_SETUP_KEY=... portfolio
#
# Cloud Run's disk is wiped on every restart: always use a database (DB_DRIVER=postgres or mysql),
# never the file store, and never point a test copy at the live database. Guide (Bangla): CLOUD-RUN.md

FROM node:22-slim AS build
WORKDIR /app
COPY package.json package-lock.json* ./
RUN if [ -f package-lock.json ]; then npm ci --ignore-scripts --no-audit --no-fund; else npm install --ignore-scripts --no-audit --no-fund; fi
COPY . .
RUN npm run build

FROM node:22-slim
WORKDIR /app
ENV NODE_ENV=production PORT=8080
COPY package.json package-lock.json* ./
RUN if [ -f package-lock.json ]; then npm ci --omit=dev --ignore-scripts --no-audit --no-fund; else npm install --omit=dev --ignore-scripts --no-audit --no-fund; fi && npm cache clean --force
COPY --from=build /app/dist ./dist
COPY --from=build /app/server ./server
COPY server.js vercel.json ./
USER node
EXPOSE 8080
CMD ["node", "server.js"]
