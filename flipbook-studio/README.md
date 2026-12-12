# Plinkmind Flipbook Studio (self-hosted)

Turn PDFs into page-turning flipbooks, then share, embed, protect and track them on your own server.

The server is one Node.js app with **no npm dependencies**. It uses Node's built-in HTTP server and SQLite. Uploaded pages, media and PDFs are stored on disk.

## What it does

| Area | Features |
|---|---|
| Studio | Accounts and team members, library, drag-and-drop PDF upload (pages rendered in the browser), sample flipbook, duplicate, delete, storage meter |
| Reader | 8 page styles (Magazine, Book, Album, Notebook, One page, Slider, Cards, Coverflow), 3D page turn, right-to-left, sound, zoom, search, thumbnails, fullscreen, mobile swipe |
| Design | Background colour/gradient/image, logo, control-bar styles, reader controls on/off, opening overlay, cover button |
| Interactive | Links, go-to-page, video, audio (MP3 works here), images and GIFs, notes, web embeds; PDF links kept |
| Lead capture | Form after a chosen page (name, email, phone; required or skippable), CSV export |
| Access | Published/unpublished, password logins (scrypt-hashed, checked by the server, page images locked too), one-time email codes with an allow-list of addresses or domains |
| Sharing | Public reader link like `https://flipbooks.plinkmind.world/flip-book/<id>.html` (the older `/f/<id>` also works), custom domain per flipbook with automatic HTTPS, embed codes, popup, QR code with logo, social preview tags (Open Graph), oEmbed, offline HTML download, PDF download, replace the PDF while keeping the link |
| Embedding control | Allow embedding only on chosen websites (`frame-ancestors`) |
| Analytics | Visits, unique readers, pages per visit, 14-day chart, most-viewed pages, clicked links and media, devices, time zones, countries (behind Cloudflare or another proxy that adds a country header), Google Analytics ID |
| Bookshelves | Group flipbooks on one shareable shelf page (`/s/<id>`) |
| Tools | Merge PDFs, split a PDF into ranges |
| Integrations | REST API with API keys, WordPress plugin (`deploy/wordpress`) |

## Run it locally

Needs Node.js 22.13 or newer.

```bash
cp .env.example .env      # set PUBLIC_URL=http://localhost:8080 for local use
npm start
```

Open http://localhost:8080. The first account you create becomes the **owner**. After that, sign-up closes (change with `ALLOW_SIGNUP`) and the owner adds team members under **Settings**.

Run the tests with `npm test`.

## Put it on a server

### Docker (recommended)

1. Point DNS for your studio domain (for example `flipbooks.plinkmind.world`) at the server.
2. Edit `deploy/Caddyfile`: set your email and studio domain.
3. `cp .env.example .env` and set `PUBLIC_URL=https://flipbooks.plinkmind.world`.
4. `docker compose up -d --build`

Caddy issues HTTPS certificates automatically. That includes each flipbook's custom domain once you add it in the editor (Share tab) and point a **CNAME** record for it at your studio domain. Caddy checks `/api/caddy-ask` first, so only domains you added get certificates.

### Without Docker

```bash
sudo useradd -r -s /usr/sbin/nologin flipbook
sudo mkdir -p /opt/flipbook && sudo cp -r . /opt/flipbook && sudo chown -R flipbook /opt/flipbook
sudo cp deploy/flipbook.service /etc/systemd/system/ && sudo systemctl enable --now flipbook
```

Put Caddy or Nginx in front for HTTPS, and set `TRUST_PROXY=1`.

### Backups

Everything is in `DATA_DIR`: `app.db` (SQLite) and `files/`. Back up that folder. To make a consistent copy of the database while the server runs, use `sqlite3 app.db ".backup backup.db"`.

## Email access codes

Fill in the `SMTP_*` settings in `.env`. Gmail/Google Workspace (with an app password), Amazon SES, Brevo, Zoho and Mailgun all work. Until SMTP is set up, codes are printed in the server log so you can test.

## API

Create a key under **Settings → API keys**, then send `Authorization: Bearer <key>`.

| Method | Path | What it does |
|---|---|---|
| GET | `/api/books` | List flipbooks |
| GET / PUT / DELETE | `/api/books/:id` | Read, create-or-update, delete a flipbook |
| PUT | `/api/books/:id/text` | Set searchable page text `{texts: [...]}` |
| GET | `/api/books/:id/stats` | Visits by reader, plus leads |
| POST | `/api/files` | Upload a file. Send raw bytes with the right `Content-Type`; returns `{id, url}` |
| DELETE | `/api/files/:id` | Delete a file |
| GET | `/api/shelves`, PUT/DELETE `/api/shelves/:id` | Bookshelves |
| GET | `/oembed?url=...` | oEmbed for a flipbook link |

A flipbook body looks like `{title, subtitle, published, pages: [{a: fileId, w, h}], items: [...], s: {...settings}, pdf: fileId}`.

Public endpoints used by the reader, with no key needed: `/api/public/books/:id`, `/unlock`, `/otp`, `/otp/verify`, `/visit`, `/leads`, `/api/public/shelves/:id`.

## Notes

- **PDF conversion runs in the browser.** The studio uses pdf.js from cdnjs to render pages, then uploads them as images, so the server needs no PDF tools. Editors therefore need internet access to cdnjs while uploading.
- **Your own visits aren't counted.** Visits from signed-in team members are left out of the statistics.
- **Same code in the claude.ai version.** `public/app.js` is shared with the claude.ai version of the studio. When `window.FLIP.api` is set (the server adds it), it talks to this server instead of claude.ai storage.
- **Not included.** Paid plans and checkout aren't built in. Add Razorpay or Stripe if you want to sell subscriptions.
