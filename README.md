Plinkmind Flipbook Studio

Turn PDFs into page-turning flipbooks, then share, embed, protect and track them, all on your own server.

Plinkmind Flipbook Studio is a self-hosted alternative to online flipbook makers. Upload a PDF and it becomes an interactive flipbook with a realistic 3D page turn, a public link you can send anywhere, and an analytics dashboard with heat maps that shows how people read it. Any flipbook can also be downloaded back as a PDF.

One Node.js app, no npm dependencies. It uses Node's built-in HTTP server and SQLite, so npm install is never needed.
Your data stays with you. The database and uploaded files live in one folder on your server.
Free to host. It runs comfortably on a free cloud server, such as Oracle Cloud's Always Free tier.
Contents
Features
Quick start (your computer)
Go live on a server
Configuration
Project structure
How it works
API
Testing
Backups and updates
Troubleshooting
Contact
Features
PDF ↔ flipbook
PDF → flipbook: upload or drag in any PDF (A4, A5, portrait, landscape or custom sizes). Links inside the PDF stay clickable, and the text becomes searchable.
Flipbook → PDF: download any flipbook as a PDF from the library card, from the reader's download button, or with PDF tools → Flipbook link to PDF. You get the original PDF when there is one, otherwise a PDF built from the pages with your web links kept.
Replace the PDF later and keep the same link, design and interactive items.
Reader
8 page styles: Magazine, Book, Album, Notebook, One page, Slider, Cards and Coverflow.
Turning pages: a realistic 3D page turn, with page-turn arrows beside the book and a paper flip sound that readers can switch on and off.
Reading tools: zoom, fullscreen, text search, thumbnails, keyboard arrows and swipe on phones.
Layout: right-to-left reading for Arabic, Urdu and Hebrew, and a cover that sits in the centre when shown on its own.
Design and interactivity
Design: logo, background (colour, gradient or image), control-bar styles, reader controls on or off, an opening "click to open" overlay and a button on the cover.
Interactive items: draw boxes on pages for web links, go-to-page links, links to other flipbooks, videos, audio (including MP3), images and GIFs, notes and web embeds (maps, forms, calendars, payment pages).
Sharing
Public link: each flipbook gets a link like https://flipbooks.plinkmind.world/flip-book/<id>.html. It opens only that flipbook, never your library or editor.
Send it: one-click WhatsApp, Telegram, LinkedIn, Facebook, X and email buttons, plus a QR code with your logo.
Embed it: embed codes (fixed, responsive or popup), a thumbnail card, and social preview cards for social media.
More: a custom domain per flipbook with automatic HTTPS, an offline HTML download, and bookshelves that group several flipbooks on one page.
Privacy and leads
Who can open it: published or unpublished, password logins checked by the server (page images stay locked too), and one-time email codes limited to chosen addresses or domains.
Where it can appear: limit which websites may embed a flipbook.
Lead form: ask for name, email and phone at a page you choose. Leads download as a CSV.
Analytics and heat maps
Per flipbook: visits, unique readers, pages per visit, time per visit, most-viewed pages, clicked links and media, devices, countries and leads.
Page heat maps: where readers tap on each page, and how long they spend on each page.
Analytics dashboard (all flipbooks): date-range and flipbook filters, number cards, line charts (activity over time, average reading time), bar charts (views by flipbook, activity by type, devices, countries), and heat maps (weekday × hour, a 12-week activity calendar, activity mix by flipbook), with a table view of the numbers.
Activities tracked: PDF → flipbook conversions, flipbook → PDF downloads, shares, offline downloads, views and leads.
Studio
Library and team: owner and team accounts, a library with duplicate, delete and a storage meter, and a Features page.
Contact us page: your contact details and a message form. Messages appear in the studio, and owners can get them by email.
PDF tools: merge PDFs, and split a PDF into page ranges.
Integrations: a REST API with API keys, and a WordPress plugin.
Quick start (your computer)

You need Node.js 22.13 or newer (nodejs.org).

bash
cd flipbook-studio
cp .env.example .env        # on Windows: copy .env.example .env

Open .env and set PUBLIC_URL=http://localhost:8080. Then start the app:

bash
npm start

Open http://localhost:8080 and create your account. The first account becomes the owner. After that, sign-up closes and the owner adds team members under Settings → Team members.

Try Create a sample flipbook in the library to see every feature without uploading anything.

Go live on a server
Option A: one command (Ubuntu, including Oracle Cloud Always Free)
Create the server: an Ubuntu 22.04 or 24.04 server. On Oracle Cloud, also open TCP ports 80 and 443 in the subnet's Security List.
Upload and run the install script:
bash
scp -i your-key.key plinkmind-flipbook-studio.zip ubuntu@YOUR_SERVER_IP:~
ssh -i your-key.key ubuntu@YOUR_SERVER_IP
sudo apt update && sudo apt install -y unzip
unzip plinkmind-flipbook-studio.zip && cd flipbook-server
sudo bash deploy/install.sh flipbooks.plinkmind.world dreamer@plinkmind.world

The script installs Docker, opens the server's firewall, adds swap on small machines, writes your settings, and starts the app behind Caddy with automatic HTTPS.

Point your domain at the server: add a DNS A record for flipbooks that points to the server's IP.
Open the studio: after a few minutes, open https://flipbooks.plinkmind.world and create the owner account.
Option B: Docker Compose (any server)
Edit deploy/Caddyfile: set your email and studio domain.
Copy the settings template and set your address:
bash
cp .env.example .env         # set PUBLIC_URL=https://your-domain
Start it:
bash
docker compose up -d --build
Option C: without Docker (systemd)
bash
sudo useradd -r -s /usr/sbin/nologin flipbook
sudo mkdir -p /opt/flipbook && sudo cp -r . /opt/flipbook && sudo chown -R flipbook /opt/flipbook
sudo cp deploy/flipbook.service /etc/systemd/system/ && sudo systemctl enable --now flipbook

Put Caddy or Nginx in front for HTTPS, and set TRUST_PROXY=1 in .env.

Custom domain for one flipbook

Point a CNAME record for that domain at your studio domain, then enter the domain in the editor's Share tab. Caddy gets the HTTPS certificate automatically. It only issues certificates for domains you have added.

Configuration

All settings live in .env. Copy them from .env.example.

Setting	Default	What it does
PUBLIC_URL	http://localhost:8080	The address people use to open the studio
PORT	8080	Port the app listens on
DATA_DIR	./data	Where the database and uploaded files are stored
SECRET	generated automatically	Signs reader tokens. Keep it private
ALLOW_SIGNUP	first	first (only the first account), open or closed
TRUST_PROXY	0	Set to 1 behind Caddy, Nginx or Cloudflare
MAX_UPLOAD_MB	50	Largest file that can be uploaded
STORAGE_GB	20	Total storage allowed
SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS, MAIL_FROM	empty	Email for one-time access codes and contact-form alerts
NODE_ENV	—	Set to production on a live server

Email: Gmail or Google Workspace (with an app password), Brevo (free plan), Zoho, Amazon SES and Mailgun all work. Use port 465, or 587 with STARTTLS. Until email is set up, access codes are printed in the server log.

Project structure
flipbook-studio/
├── server.js              # The web server and all API routes
├── lib/
│   ├── db.js              # SQLite tables (built into Node.js)
│   ├── util.js            # Passwords, tokens, uploads, helpers
│   └── mail.js            # Small SMTP client for emails
├── public/
│   ├── index.html         # Studio and reader page (styles included)
│   ├── app.js             # The whole studio, reader, editor and analytics
│   ├── logo.png           # Plinkmind logo
│   └── favicon.png
├── deploy/
│   ├── install.sh         # One-command setup for Ubuntu servers
│   ├── Caddyfile          # HTTPS and custom domains
│   ├── flipbook.service   # systemd service (no Docker)
│   └── wordpress/         # WordPress plugin for embedding flipbooks
├── test/api.test.js       # Automated tests
├── Dockerfile
├── docker-compose.yml
├── .env.example           # Settings template
└── package.json
How it works
PDF conversion happens in the browser. The studio renders each page with pdf.js and uploads the pages as images, so the server needs no PDF software. Editors need internet access while uploading, because pdf.js loads from cdnjs.
Storage: flipbooks, visits, leads and messages are stored in SQLite (data/app.db). Page images, media and original PDFs are stored in data/files/.
Passwords: account and flipbook passwords are stored only as scrypt hashes. Readers of protected flipbooks get a signed token that expires after 12 hours.
Statistics: visits from signed-in team members are not counted, so the numbers show real readers.
Same app on claude.ai: public/app.js also runs as the claude.ai version of the studio. When the server adds window.FLIP.api, the app talks to this server instead.
API

Create a key under Settings → API keys, then send it as Authorization: Bearer <key>.

Method	Path	What it does
GET	/api/books	List flipbooks
GET / PUT / DELETE	/api/books/:id	Read, create-or-update, or delete a flipbook
PUT	/api/books/:id/text	Set searchable page text: { "texts": ["page 1 text", ...] }
GET	/api/books/:id/stats	Visits, heat-map data and leads for one flipbook
GET	/api/analytics	Visits, activity events and leads for all flipbooks
POST	/api/files	Upload a file. Send the raw bytes with the right Content-Type; returns { id, url }
DELETE	/api/files/:id	Delete a file
GET, PUT, DELETE	/api/shelves, /api/shelves/:id	Bookshelves
GET	/api/contact-messages	Messages from the Contact us form
GET	/oembed?url=...	oEmbed data for a flipbook link

A flipbook looks like this:

json
{
  "title": "Plinkmind Workshops",
  "subtitle": "Experiential learning series",
  "published": true,
  "pages": [{ "a": "<fileId>", "w": 1500, "h": 1060 }],
  "items": [{ "id": "x1", "p": 0, "x": 0.1, "y": 0.8, "w": 0.3, "h": 0.05, "type": "url", "url": "https://plinkmind.world" }],
  "s": { "style": "magazine" },
  "pdf": "<fileId of the original PDF>"
}

The reader uses public endpoints that need no key: /api/public/books/:id, /unlock, /otp, /otp/verify, /visit, /event, /leads, /api/public/shelves/:id and /api/public/contact.

Testing
bash
npm test

15 automated tests cover these areas:

Accounts and uploads: sign-up and login, and upload checks.
Access: password protection and email access codes.
Tracking: visits and heat-map data, activity events and the analytics endpoint.
Contact, domains and API: the contact form, custom domains, embed limits and API keys.
Backups and updates

Back up the data folder: it holds everything.

bash
# Docker
sudo docker run --rm -v flipbook-server_flipbook-data:/d -v $PWD:/b alpine tar czf /b/backup.tgz -C /d .
# Without Docker
sqlite3 data/app.db ".backup data/backup.db" && tar czf backup.tgz data

Update by copying the new files over the old ones, then restarting:

bash
sudo docker compose up -d --build     # Docker
sudo systemctl restart flipbook        # systemd
Troubleshooting
Problem	Fix
The site doesn't open after install	Check that ports 80 and 443 are open in your cloud provider's firewall, and that the DNS record points to the server's IP
"Browser can't reach the studio" on HTTPS	Wait a few minutes after adding DNS: Caddy needs the domain to resolve before it can get a certificate
PDF upload is stuck	The editor's browser needs internet access to cdnjs.cloudflare.com, where pdf.js loads from
Email codes don't arrive	Check the SMTP_* settings. Until they work, codes appear in sudo docker compose logs
Countries are empty in statistics	Put the server behind Cloudflare, or a proxy that adds a country header, and set TRUST_PROXY=1
Links from other flipbook sites won't convert	Only flipbooks made in this studio can be converted to PDF. For other sites, download the PDF there and upload it here
