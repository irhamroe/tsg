# Panduan Deploy Tirta Sani Gemilang ke VPS (Ubuntu / Debian)

## 1. Persiapan Awal di VPS
Pastikan VPS menggunakan **Node.js v24 LTS** (wajib v22.5+ untuk modul bawaan `node:sqlite`) dan timezone **WIB (`Asia/Jakarta`)**:

```bash
sudo timedatectl set-timezone Asia/Jakarta
curl -fsSL https://deb.nodesource.com/setup_24.x | sudo -E bash -
sudo apt install -y nodejs nginx sqlite3 certbot python3-certbot-nginx
sudo npm install -g pm2
node -v   # pastikan v24.x
```

## 2. Upload / Clone Project & Build
```bash
sudo mkdir -p /var/www/tsg
sudo chown -R $USER:$USER /var/www/tsg
cd /var/www/tsg
# Upload file project atau git clone ke /var/www/tsg

npm install
npm run build
```

## 3. Konfigurasi `.env`
```bash
cp .env.example .env
# Generate secret acak 64 karakter:
openssl rand -hex 32
nano .env
```
Isi `TSG_SESSION_SECRET` dengan hasil `openssl rand -hex 32` di atas, dan pastikan `NODE_ENV=production`.

## 4. Jalankan dengan PM2
```bash
pm2 start ecosystem.config.cjs
pm2 save
pm2 startup
```
Cek status dengan `pm2 status` dan log dengan `pm2 logs tirta-sani-gemilang`.

## 5. Pasang Nginx + SSL HTTPS Gratis (Let's Encrypt)
```bash
sudo cp deploy/nginx-tsg.conf /etc/nginx/sites-available/tsg
sudo nano /etc/nginx/sites-available/tsg   # ganti domain-anda.com
sudo ln -s /etc/nginx/sites-available/tsg /etc/nginx/sites-enabled/
sudo nginx -t
sudo systemctl reload nginx

# Pasang SSL HTTPS
sudo certbot --nginx -d domain-anda.com -d www.domain-anda.com
```

## 6. Firewall & Backup Database Harian
```bash
sudo ufw allow OpenSSH
sudo ufw allow 'Nginx Full'
sudo ufw enable
```

Tambahkan backup SQLite otomatis setiap pukul 02.00 WIB (`crontab -e`):
```cron
0 2 * * * mkdir -p /var/backups/tsg && sqlite3 /var/www/tsg/data/tsg.db ".backup '/var/backups/tsg/tsg-$(date +\%F).db'"
```

## 7. Langkah Setelah Live
1. Login pertama kali dengan akun default `admin` / `admin123`.
2. Segera ubah password admin (atau ubah data siswa/pelatih contoh sesuai data asli Tirta Sani Gemilang).
