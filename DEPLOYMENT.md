# 🚀 Deployment Vodič za Pub Quiz

## Opcija 1: VPS (DigitalOcean, Hetzner, Contabo...)

### Koraci:

#### 1. Pripremi server (Ubuntu 22.04)
```bash
# Update sistema
sudo apt update && sudo apt upgrade -y

# Instaliraj Node.js 20
curl -fsSL https://deb.nodesource.com/setup_20.x | sudo -E bash -
sudo apt install -y nodejs

# Instaliraj PM2 (process manager)
sudo npm install -g pm2

# Instaliraj Nginx (reverse proxy)
sudo apt install -y nginx

# Instaliraj Certbot (SSL)
sudo apt install -y certbot python3-certbot-nginx
```

#### 2. Kloniraj projekat
```bash
cd /var/www
git clone <your-repo-url> pub-quiz
cd pub-quiz
```

#### 3. Konfiguriši Backend
```bash
cd server
npm install

# Kreiraj .env fajl
cat > .env << EOF
PORT=3003
NODE_ENV=production
JWT_SECRET=$(openssl rand -hex 32)
FRONTEND_URL=https://tvoj-domen.com
EOF

# Pokreni sa PM2
pm2 start index.js --name "pub-quiz-api"
pm2 save
pm2 startup
```

#### 4. Build Frontend
```bash
cd ../client

# Kreiraj .env.production
cat > .env.production << EOF
REACT_APP_API_URL=https://api.tvoj-domen.com
REACT_APP_SOCKET_URL=https://api.tvoj-domen.com
EOF

npm install
npm run build
```

#### 5. Konfiguriši Nginx

```bash
sudo nano /etc/nginx/sites-available/pub-quiz
```

Dodaj:
```nginx
# Frontend
server {
    server_name tvoj-domen.com www.tvoj-domen.com;
    
    root /var/www/pub-quiz/client/build;
    index index.html;

    location / {
        try_files $uri $uri/ /index.html;
    }

    # Gzip kompresija
    gzip on;
    gzip_types text/plain text/css application/json application/javascript text/xml application/xml;
}

# Backend API
server {
    server_name api.tvoj-domen.com;

    location / {
        proxy_pass http://localhost:3003;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection 'upgrade';
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_cache_bypass $http_upgrade;
    }

    # WebSocket podrška
    location /socket.io/ {
        proxy_pass http://localhost:3003;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection "upgrade";
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
    }

    # Upload limit
    client_max_body_size 50M;
}
```

```bash
# Aktiviraj sajt
sudo ln -s /etc/nginx/sites-available/pub-quiz /etc/nginx/sites-enabled/
sudo nginx -t
sudo systemctl reload nginx

# SSL sertifikat
sudo certbot --nginx -d tvoj-domen.com -d www.tvoj-domen.com -d api.tvoj-domen.com
```

---

## Opcija 2: Railway.app (Najlakše!)

### Backend:
1. Idi na [railway.app](https://railway.app)
2. "New Project" → "Deploy from GitHub repo"
3. Izaberi `pub-quiz` repo
4. Railway automatski detektuje Node.js
5. Dodaj environment varijable:
   - `PORT` = 3003
   - `NODE_ENV` = production
   - `JWT_SECRET` = (generiši random string)
   - `FRONTEND_URL` = https://tvoj-frontend.vercel.app

### Frontend:
1. Idi na [vercel.com](https://vercel.com)
2. Import GitHub repo
3. Set root directory: `client`
4. Add environment variables:
   - `REACT_APP_API_URL` = https://tvoj-backend.railway.app
   - `REACT_APP_SOCKET_URL` = https://tvoj-backend.railway.app

---

## Opcija 3: Render.com

### Backend (Web Service):
1. New → Web Service
2. Connect GitHub repo
3. Root Directory: `server`
4. Build Command: `npm install`
5. Start Command: `npm start`
6. Add Environment Variables

### Frontend (Static Site):
1. New → Static Site
2. Root Directory: `client`
3. Build Command: `npm install && npm run build`
4. Publish Directory: `build`

---

## Ažuriranje klijenta za produkciju

Potrebno je ažurirati `SocketContext.js` da koristi environment varijable:

```javascript
// client/src/context/SocketContext.js
const SOCKET_URL = process.env.REACT_APP_SOCKET_URL || 'http://localhost:3003';

useEffect(() => {
  const newSocket = io(SOCKET_URL, {
    transports: ['websocket', 'polling']
  });
  // ...
}, []);
```

---

## Važne napomene

### Baza podataka
Trenutno koristiš SQLite koji čuva podatke lokalno. Za produkciju:
- **SQLite je OK** za manje aplikacije (do ~100 korisnika)
- Za veće: PostgreSQL na [Supabase](https://supabase.com) ili [Neon](https://neon.tech)

### Uploads (Slike/Video)
Za produkciju, umesto lokalnog foldера koristi:
- **Cloudinary** (besplatno do 25GB)
- **AWS S3**
- **Backblaze B2** (jeftino)

### Monitoring
```bash
# PM2 monitoring
pm2 monit

# Logovi
pm2 logs pub-quiz-api
```

### Backup
```bash
# Backup baze
cp /var/www/pub-quiz/server/data/quiz.db /backup/quiz-$(date +%Y%m%d).db

# Cron za automatski backup
crontab -e
# Dodaj: 0 3 * * * cp /var/www/pub-quiz/server/data/quiz.db /backup/quiz-$(date +\%Y\%m\%d).db
```

---

## Brza checklist pre launcha

- [ ] JWT_SECRET je random i siguran
- [ ] CORS je podešen samo za tvoj domen
- [ ] SSL sertifikat aktivan (HTTPS)
- [ ] Upload folder ima backup
- [ ] PM2 restartuje app ako padne
- [ ] Firewall dozvoljava samo 80/443

---

## Troškovi (mesečno)

| Opcija | Cena |
|--------|------|
| Railway + Vercel | $5-10 |
| Hetzner VPS | €4-8 |
| DigitalOcean | $6-12 |
| Render | Free tier dostupan |

---

## Potrebna pomoć?

Ako zaglaviš, javi šta ti treba:
- Pomoć oko DNS podešavanja
- Konfiguracija specifičnog provajdera
- Migracija na PostgreSQL
- Setup cloud storage za uploads

