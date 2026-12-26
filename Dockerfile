FROM node:20-alpine

WORKDIR /app

COPY package*.json ./
RUN npm install

COPY . .

EXPOSE 3000

# No usa "npm run dev": ese comando es para la base local (.env.development)
CMD ["node", "--watch", "src/app.js"]
