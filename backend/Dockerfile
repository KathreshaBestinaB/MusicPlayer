FROM node:20-alpine
WORKDIR /app
COPY package.json ./
RUN npm install --production
COPY src ./src
COPY uploads ./uploads
EXPOSE 3000
CMD ["node", "src/app.js"]
