FROM node:22-alpine AS deps
WORKDIR /src
COPY package.json package-lock.json* ./
COPY backend/package.json backend/package.json
COPY frontend/package.json frontend/package.json
RUN npm install

FROM deps AS build
WORKDIR /src
COPY . .
RUN npm --workspace backend run prisma:generate
RUN npm run build

FROM node:22-alpine AS runtime
WORKDIR /app
ENV NODE_ENV=production
ENV PORT=80
COPY --from=build /src/node_modules ./node_modules
COPY --from=build /src/backend/dist ./backend/dist
COPY --from=build /src/backend/prisma ./backend/prisma
COPY --from=build /src/backend/package.json ./backend/package.json
COPY --from=build /src/frontend/dist ./frontend-dist
COPY docker/start.sh /app/start.sh
RUN chmod +x /app/start.sh && mkdir -p /app/data /app/logs
EXPOSE 80
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 CMD node -e "fetch('http://127.0.0.1/api/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
CMD ["/app/start.sh"]
