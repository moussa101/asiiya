# Deployment plan

Asiiya launches as a web app at **https://asya-holidays.com**, replacing the current Hajj and Umrah website. It runs on its own small Linux server. The domain's email stays as it is. The old site is backed up first and removed only after Asiiya is live and checked.

Running costs are about $6–23 a month. See [deployment-costs.md](deployment-costs.md).

## Decisions needed

- Decide whether any content from the old site, such as Hajj and Umrah packages, should move into Asiiya.
- Choose a hosting provider. A Hostinger VPS keeps billing next to the domain; DigitalOcean and Hetzner also work.
- Decide whether to launch with Google sign-in. Without it, only travelers added by the admin can sign in.
- Decide whether to hide the Spotify theory page for launch.
- Provide a public phone number for the footer, if wanted.

## Setup

```
Traveler → https://asya-holidays.com → Caddy (HTTPS)
                                             ├─ /      → built site in dist/
                                             └─ /api/* → Node backend on 127.0.0.1:5175 → data/
```

The main domain runs WordPress on Hostinger shared hosting. Asiiya needs a long-running Node process and writable storage, so it gets a separate VPS with 1–2 CPU cores, 2 GB of RAM and Ubuntu LTS. Run exactly one backend process, because sessions and rate limits live in memory and data lives in JSON files.

## 1. Prepare the code

Required before launch:

- [ ] **Replace the macOS-only password hasher.** `hasher/hasher.c` uses Apple's CommonCrypto and cannot be built on Linux. Reimplement it with `node:crypto`, keeping the same `pbkdf2-sha256` and HMAC formats, and test it against hashes made by the current tool.
- [ ] **Read the real visitor address.** Behind a proxy every request comes from 127.0.0.1, so all visitors would share one limit of 8 sign-ins per 15 minutes. Trust `X-Forwarded-For` only when the request comes from the local proxy.
- [ ] **Protect `users.json`.** A damaged file is currently read as an empty list, and the next start would overwrite every account. Stop on read errors, as the nationality databases already do.
- [ ] **Harden accounts.** Remove the prefilled admin email from the sign-in form, require a strong admin password, and set a minimum length for traveler passwords.
- [ ] **Keep data outside the code folder** through a setting such as `ASIIYA_DATA_DIR`, so releases never touch it.
- [ ] **Handle the theory page.** It converts images with the macOS `sips` tool. Hide it, or switch to a cross-platform image library.
- [ ] Add a health check endpoint and a production start script.
- [ ] Commit the current work, merge it into `main`, and tag the release.

Recommended:

- [ ] Keep travelers signed in across page reloads and restarts.
- [ ] Add an overall daily cap on Grok chat, alongside a spending limit at xAI.
- [ ] Publish a privacy policy and add account deletion.
- [ ] Compress the photos in `public/` (about 4.5 MB).

## 2. Prepare the server

- [ ] Create the VPS in a region close to travelers, such as Europe.
- [ ] Allow SSH by key only, enable automatic security updates, and open only ports 80 and 443 to the public.
- [ ] Create an unprivileged `asiiya` user.
- [ ] Install a supported Node LTS release and Caddy.
- [ ] Use `/srv/asiiya/releases/<tag>` for code, `/srv/asiiya/current` as a link to the live release, and `/var/lib/asiiya` for data.

## 3. Prepare the domain switch

Do not change DNS until Asiiya passes its checks on the new server.

- [ ] Download a full backup of the WordPress files and database from Hostinger, and keep it off Hostinger.
- [ ] Export or screenshot every DNS record for asya-holidays.com.
- [ ] List the old site's pages, for example from `https://asya-holidays.com/wp-sitemap.xml`.
- [ ] A day before the switch, lower the TTL on the website records to 300, if Hostinger allows it.
- [ ] Check whether the email plan depends on the shared hosting plan before cancelling anything.

At launch, replace the website records in Hostinger's DNS settings:

| Type | Name | Value | TTL |
| --- | --- | --- | --- |
| A | `@` | The server's public IPv4 address | 300 |
| AAAA | `@` | The server's public IPv6 address, if it has one | 300 |
| CNAME | `www` | `asya-holidays.com` | 300 |

Remove the old A, AAAA and CDN records for `@` and `www`, or some visitors will still reach the old site. Leave the MX, SPF, DKIM and DMARC records unchanged so email keeps working.

## 4. Configure

Store settings in `/etc/asiiya.env`, readable only by root and the service:

```
NODE_ENV=production
ASIIYA_ORIGIN=https://asya-holidays.com
ASIIYA_DATA_DIR=/var/lib/asiiya
ASYA_EMAIL=info@asya-holidays.com
ASYA_PASSWORD=
XAI_API_KEY=
GOOGLE_CLIENT_ID=
GOOGLE_CLIENT_SECRET=
```

- Use a new admin password and a new xAI key for production.
- For Google sign-in, register `https://asya-holidays.com/api/auth/google/callback` and publish the OAuth consent screen. Google sign-ups are capped at 1,000 accounts.
- Leave ChatGPT sign-in off unless OpenAI grants access.
- Start with fresh traveler data. To keep Grok chat working, copy `data/pepper`, `data/her-voice.sealed.json` and `data/show.sealed.json` from the development machine over SSH. The sealed files only open with that same `pepper`.

## 5. Build and run

Production builds use `https://asya-holidays.com` for search and sharing links:

```bash
npm ci
npm test
npm run build
```

Run the backend as a systemd service that restarts on failure. Caddy obtains the HTTPS certificate once DNS points at the server:

```
www.asya-holidays.com {
	redir https://asya-holidays.com{uri} permanent
}

asya-holidays.com {
	encode zstd gzip
	header {
		Strict-Transport-Security "max-age=31536000"
		X-Content-Type-Options nosniff
		X-Frame-Options DENY
		Referrer-Policy no-referrer
		Content-Security-Policy "default-src 'self'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; img-src 'self' data:; connect-src 'self'; frame-ancestors 'none'; base-uri 'self'; form-action 'self'"
	}
	handle /api/* {
		reverse_proxy 127.0.0.1:5175
	}
	# Add one redirect per old page worth keeping, for example:
	# redir /old-page / permanent
	handle {
		root * /srv/asiiya/current/dist
		@assets path /assets/*
		header @assets Cache-Control "public, max-age=31536000, immutable"
		file_server
	}
}
```

Before switching DNS, test the server by pointing asya-holidays.com at its IP in your own computer's hosts file.

Caddy serves the site, so it must send the security headers that the development server sends today.

## 6. Backups and monitoring

- [ ] Take an encrypted nightly backup of `/var/lib/asiiya` to separate storage and keep 14 days.
- [ ] Keep a separate offline copy of `pepper`. Without it, accounts and sealed files cannot be recovered.
- [ ] Restore one backup before launch.
- [ ] Add an uptime monitor and alerts for low disk space.

## 7. Launch checks

- [ ] HTTPS works, and HTTP redirects to it.
- [ ] `www.asya-holidays.com` redirects to the main address.
- [ ] Email at asya-holidays.com still sends and receives.
- [ ] Admin sign-in, adding a traveler, onboarding, itinerary, budget conversion, follow-ups and chat all work.
- [ ] Saved trips survive a backend restart.
- [ ] Repeated failed sign-ins from one network do not block another.
- [ ] All four languages work on desktop and phone.
- [ ] `robots.txt` and `sitemap.xml` show the public address. Submit the sitemap in Google Search Console.
- [ ] Important old pages redirect to their closest replacement.

## 8. Retire the old site

- [ ] Wait one to two weeks after launch, with Asiiya stable.
- [ ] Confirm the WordPress backup is complete and stored safely.
- [ ] Delete the old website in Hostinger.
- [ ] Cancel the shared hosting plan only if the domain and email do not depend on it.

Until the old site is deleted, restoring the saved DNS records brings it back.

## Releases and rollback

Build each new release in its own folder, back up the data, switch `/srv/asiiya/current` to the new folder, and restart the service. Keep the last three releases.

To roll back, point the link at the previous release and restart. Restore data from backup only if the release changed the data format, because restoring discards anything saved since that backup.

## Later

- Make the site installable on phones (PWA) with proper icons and offline caching.
- Move to a managed database before running more than one server.
- Consider Android and iPhone apps once travelers are using the web app.
