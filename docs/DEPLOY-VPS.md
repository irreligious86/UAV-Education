# Deploying UAV-Education to Alex's VPS

Started 2026-12-03 as a stream separate from `archive/plans-2026-12/DEV-PLAN-4W.md`. The scheduled slots
do not touch this work; steps here run only when Alex is available (several need him).

## What is known

- Host: ukr.host VPS (Proxmox VM, Ubuntu), the same machine that runs Koss GPS
  (`irreligious86/koss-lora-gps`, `/opt/koss`, systemd + Caddy on the host, SQLite).
- SSH is whitelisted to Alex's home IP (iptables + `hosts.allow`); Alex connects with PuTTY.
  Neither this cloud session nor GitHub Actions runners can reach port 22.
- The machine is small: the Koss runbook records out-of-memory kills of `sshd` with no swap.
- The domain is registered at Cloudflare Registrar; DNS is on Cloudflare.
- Sizing target (Alex, 2026-12-03): start with up to 200 registered users. Load is small
  (progress sync, notes, bookmarks: a few requests per lesson); the limits are RAM next to Koss,
  the daily mail quota of the SMTP provider and backups, not CPU or database size.

## Server survey, 2026-12-03

| Item | Value | Consequence |
|---|---|---|
| OS | Debian 13 (trixie), kernel 6.12 | packages from Debian, PostgreSQL 17 in the main archive |
| CPU, RAM | 1 vCPU, 967 MiB, about 666 MiB available with Koss running | no Docker and no full Supabase; every service native and memory-capped |
| Swap | 582 MiB, unused | enough as a safety margin; no new swap needed |
| Disk | 9.2 GB, 6.1 GB free | ample for the site (~70 MB per language) and a database of a few hundred MB |
| Docker | not installed | stays uninstalled: its daemon alone would take 80–100 MB |
| Web | Caddy 2.6.2 on the host, one site `koss.voron-cloud.uk`, Cloudflare proxied, Origin CA certificate in `/etc/ssl/cloudflare/` | the course becomes a second site block, `learn.voron-cloud.uk` (chosen by Alex 2026-12-03) |
| Ports | 22, 80, 443 public; 2019 (Caddy admin) and 8080 (Koss) on localhost | new services take other localhost ports |
| User | `sudev`, member of `sudo`, sudo needs a password | every install step needs that password |
| Host key | `SHA256:mRfJQSA5XN5j8vAh0LpNjgEttHPhnDSRdZzSw1Ffmks` (ED25519), verified from the server | |

Revised backend design for 1 GB RAM: PostgreSQL 17 from Debian tuned small
(`shared_buffers` 64 MB, `max_connections` 20), Supabase Auth (GoTrue) and PostgREST as single
binaries under systemd with `MemoryMax`, no Docker. Expected use about 200–250 MB. If the VPS is
later upgraded to 2 GB or more, nothing changes in the course code.

## Design

| Part | Choice | Why |
|---|---|---|
| Site | static files from `main`, served by the existing host Caddy as a second site block | the build already commits the site; no build on the server |
| Updates | pull-based: a systemd timer on the VPS runs `git pull` of `main` every 10 min | SSH stays closed to the internet; same pattern as Koss `vps-auto-update.sh` |
| Address | `learn.voron-cloud.uk`, Cloudflare proxied, Origin CA certificate | Koss already has `Caddyfile.host.cloudflare.example` for exactly this |
| Accounts backend | Supabase core only: PostgreSQL + GoTrue (auth) + PostgREST, native under systemd (see the survey), bound to 127.0.0.1, Caddy routes `/auth/v1` and `/rest/v1` | the site's client (supabase-js) and all migrations, RLS and tests stay unchanged; ~0.5 GB RAM instead of ~4 GB for the full Supabase stack |
| Email | SMTP from a transactional provider (Brevo, Resend or similar) for confirmation and password reset | GoTrue needs SMTP; a home-grown mail server would land in spam |
| Backups | nightly `pg_dump`, kept 14 days on the VPS plus a weekly copy off the server | the database becomes the only copy of students' progress |
| Isolation from Koss | own directory `/opt/uav-education`, own Docker network, own Caddy block; Koss files untouched | a mistake here must not take Koss down |

Full self-hosted Supabase stays an option if the VPS has 4 GB RAM or more.

## Backend install result, 2026-12-03

Auth applied 54 migrations (16 tables in `auth`), the 7 course migrations applied, all five API
checks passed and the repository's 163 access-rule tests passed against PostgreSQL 17.12 on the
server. Memory (cgroup, includes page cache): PostgreSQL 88 MB, Auth 9 MB, PostgREST 8 MB; with
Koss and Caddy running, 512 MiB of 967 MiB stayed available.

## Accounts live, 2026-12-03

`setup-superadmin.sh` passed every check: account `alex_voron` created and confirmed through the Auth
admin API, `bootstrap_superadmin` done, password login -> token -> `my_role()` = superadmin through
PostgREST, own profile visible; Caddy now routes `/auth/v1` and `/rest/v1`; public sign-up answers
422 while SMTP is missing; Koss unaffected. `assets/backend-config.js` is switched on with the public
anon key; `signupOpen` was `false` until `set-smtp.sh` ran on 2026-12-07 and is `true` since.

## GitHub Pages forwards to the server, 2026-12-03

Alex had shared the GitHub Pages address. Every page now carries a small head script (`SITE_MOVE` in
`scripts/build_site.py`): on `irreligious86.github.io` it replaces the location with the same path on
`https://learn.voron-cloud.uk` (query kept). On the first forward from a browser it also carries the
visitor's study data from Pages' storage (keys `uav-*`: progress, notes, bookmarks, settings, history,
language; not account ownership or sync state) in the URL fragment; the server-side page stores each key
only where it has none and removes the fragment. Tested in Chromium with both hosts routed to the build.

## Upkeep (plan queue P4)

One command on the server, once:

```bash
curl -sL https://raw.githubusercontent.com/irreligious86/UAV-Education/main/tools/vps/install-upkeep.sh | sudo bash
```

It ends with `UPKEEP READY` or with a report to send back. What it sets up:

| What | How | Where to look |
|---|---|---|
| Database migrations | a root-owned drop-in on `uav-site-update.service` runs `apply-migrations.sh` after every pull; new files in `supabase/migrations` are applied within 10 minutes of reaching `main`, each in its own transaction, the first failure stops and marks the update failed | `journalctl -u uav-site-update` |
| Backups | `uav-backup.timer`, nightly about 01:40 UTC: `pg_dump -Fc` of database `uav` into `/var/backups/uav` (root and postgres only), kept 14 days; every dump is restored into a scratch database and the counts of users, profiles and migrations must match | `journalctl -u uav-backup`, `/var/backups/uav/last-ok` |
| Health | `uav-health.timer`, every 30 minutes: free disk (15 % and 1.5 GB), available memory (80 MB), swap, Caddy, PostgreSQL, Auth, PostgREST, the timers, the last runs of update and backup, backup age (26 h), the home page and Auth `/health` | `/var/lib/uav-health/report.txt`, `journalctl -p err -t uav-health` |

`refresh-web.sh` also refreshes these scripts and prints the health report. Limits: the dumps live on the
same disk as the database, so a lost VM loses them too; copy one off the server now and then (for
example `scp` from the laptop) until off-site storage is chosen. Reports are not mailed yet: that needs
SMTP (step 6). Automatic migrations mean whatever reaches `main` in `supabase/migrations` runs as the
database superuser without a person in between, and the server does not wait for CI. The gate is the
rule in `CONTRIBUTING.md`: run `supabase/tests` locally before a migration is pushed, never edit an
applied migration.

## Production gate (decision D2, smallest form), 2026-12-13

Before: the VPS pulled `main` every ten minutes, so a commit reached the site before CI had judged it.
Now: `.github/workflows/promote.yml` runs after every `content-ci` run on `main` and, only when it passed,
fast-forwards the branch `production` to that commit (never backwards, never a non-fast-forward).
`tools/vps/update-site.sh` deploys `production`, falling back to `main` while that branch does not exist.
A red or cancelled run therefore never reaches the server; the site stays on the last green commit.
The delay is the CI time, about five minutes, plus the ten-minute timer.

The server keeps its own root-owned copy of the script, so the gate takes effect after one command,
run by Alex (it asks for his sudo password):

```
sudo curl -fsSL https://raw.githubusercontent.com/irreligious86/UAV-Education/main/tools/vps/update-site.sh -o /opt/uav-education/update-site.sh && sudo systemctl start uav-site-update.service && journalctl -u uav-site-update.service -n 3 --no-pager
```

The last line should end with `updated to <sha> from production` or show no update (already current).
Rollback: put the old script back with the same command pointing at the commit before this change, or
delete the `production` branch — the script then falls back to `main`.

Not covered yet (the fuller D2, slot 97): building the site in CI instead of committing generated pages,
and gating database migrations on their check.

## Overload protection, 2027-01-01

### Only Cloudflare reaches ports 80 and 443

Whoever knows the server's address can go past Cloudflare and load the one vCPU directly. The script closes both
ports to everyone but Cloudflare's published ranges (the `@cloudflare` line of `learn.caddy`), over IPv4 and IPv6.
It reaches the server with the site (10 minutes after CI); run it over SSH:

```
S=/opt/uav-education/site/tools/vps/cloudflare-only.sh
sudo bash $S check     # verifies, changes nothing
sudo bash $S trial     # on for 10 minutes, then off by itself
sudo bash $S status    # which addresses were turned away
sudo bash $S keep      # within those 10 minutes, if both sites and the Koss trackers work
sudo bash $S off       # removes everything at any time
```

The rules are one nftables table of their own; the SSH whitelist and the Koss files are not touched. Koss shares
the two ports, so a tracker or gateway that talks to the server by IP address, not by name, would be cut off: that is
what the trial and `status` are for. `trial` asks for both sites through Cloudflare before and after, and switches
off at once if an answer changes. If Cloudflare ever adds a range, `check` says so; the sign is error 522 for some
visitors.

### Rate limit on the progress API

`/auth/v1` has limits of its own, `/rest/v1` has none. Caddy has no rate limiter without a custom build, and
behind Cloudflare the server sees only Cloudflare's addresses, so the limit belongs to Cloudflare. The Free plan allows one rule, counted
per IP address over 10 seconds. Dashboard, zone `voron-cloud.uk`: **Security > Security rules > Create rule > Rate limiting rules**.

| Field | Value |
|---|---|
| Rule name | `uav progress api` |
| If incoming requests match | **URI Path** *starts with* `/rest/v1/` |
| When rate exceeds | 200 requests per 10 seconds |
| Then take action | Block, duration 10 seconds |

Live since 2027-01-01. Why 200: a signed-in reader's page load makes 10 to 15 requests (2027-01-01: the profile and the progress are
read three times, four pulls, then pushes), so one address can open about 13 pages in 10 seconds. A class of 30 behind one address that
opens a lesson in the same 10 seconds makes up to 450: raise the number to 600 before such a class. A refused request does not
lose progress: it stays marked as unsent in the browser and goes up with the next page or change.

## Adding a user (docs/MULTIUSER-PLAN.md §16)

The admin page writes down who is expected — address, name, role, group — and the sign-up trigger applies it. The
account itself is created either by the student registering, or on the server:

```bash
sudo bash tools/vps/backend/add-user.sh --invite   --email student@example.org --username petro_k
sudo bash tools/vps/backend/add-user.sh --password --email student@example.org --username petro_k --role admin
sudo bash tools/vps/backend/add-user.sh --row-only --email student@example.org
```

`--invite` has Auth e-mail an invitation link and the student sets his own password (needs SMTP, step 6);
`--password` creates the account with a password typed at the prompt, for a student who cannot receive mail;
`--row-only` writes the roster row and nothing else. `--cohort <name or id>` puts him in a group (the name as the
admin page shows it is enough), `--note` leaves a line for staff. Without arguments the script asks. Running it twice does not wipe what the admin page filled in
(each field is kept unless the run gives a new one); once the student has signed up, the row is used and a further
run says the address already has an account. The service_role token it needs is minted for 300 s from
`/etc/uav-backend/secrets.env` and never leaves the server; the signing key goes to `jwt.py` through the
environment, not on the command line, which `/proc` would show.

## Steps

| # | Step | Who |
|---|---|---|
| 1 ✅ | Server survey: Alex runs one read-only command block over PuTTY and pastes the output (OS, RAM, swap, disk, Docker, Caddy config, ports) | Alex runs, Claude reads |
| 2 ✅ | Subdomain `learn`; the Koss Origin CA certificate covers `*.voron-cloud.uk` (checked 2026-12-03); Alex adds the DNS record in Cloudflare; Origin CA certificate | Alex, guided |
| 3 | Swap file and memory limits so a new service cannot OOM-kill Koss | script by Claude, Alex runs |
| 4 ✅ | Static site (`tools/vps/install-site.sh`, run with sudo): clone to `/opt/uav-education`, Caddy block, pull timer; site live on the subdomain with accounts still disabled | script by Claude, Alex runs |
| 5 ✅ | Backend (`tools/vps/backend/install-backend.sh`, run with sudo; nothing exposed): PostgreSQL + Supabase Auth v2.177.0 + PostgREST v12.2.12 under systemd, secrets generated on the server only (never in the repo), migrations `0001`–`0007` applied, policy tests run against it | script by Claude, Alex runs |
| 6 ✅ (2026-12-07: key entered, SMTP login ok, sign-up on; a Brevo SMTP key expires on the date chosen at creation (default one year, so check Brevo before 2027-12-07) or after 90 days without mail; then run `set-smtp.sh` again with a new key) | SMTP (Brevo; domain `voron-cloud.uk` authenticated 2026-12-03 with brevo-code TXT, two DKIM CNAMEs (DNS only) and DMARC `p=none`; key entered with `tools/vps/backend/set-smtp.sh`) and test mail; sign-up, confirmation, password reset tested end to end | Alex creates the account |
| 7 ✅ | `tools/vps/backend/setup-superadmin.sh`: public sign-up off until SMTP works; superadmin account created through the Auth admin API on localhost (email marked confirmed, since SMTP is not ready), `bootstrap_superadmin`, end-to-end login check; then `/auth/v1` and `/rest/v1` exposed through Caddy in the database **before** the anon key is published | Alex runs, guided |
| 8 ✅ (sign-up open since 2026-12-07) | Switch `assets/backend-config.js` to `enabled: true` with the public URL and the *anon* key; publish; full account test | Claude |
| 9 (script ready, waits for Alex) | Upkeep (`tools/vps/install-upkeep.sh`, run once with sudo): migrations applied after every site update, nightly verified backups kept 14 days, health check every 30 minutes. See "Upkeep" below | script by Claude, Alex runs |

Never in the repository: the service-role key, the JWT secret, database passwords, SMTP credentials.

## Step 1: server survey (read-only)

```bash
echo "== os"; . /etc/os-release; echo "$PRETTY_NAME"; uname -r
echo "== cpu/ram"; nproc; free -h; swapon --show
echo "== disk"; df -h / /opt 2>/dev/null
echo "== docker"; docker --version 2>&1; docker compose version 2>&1; docker ps --format '{{.Names}} {{.Image}} {{.Status}}' 2>&1
echo "== caddy"; caddy version 2>&1; systemctl is-active caddy; sed -n '1,80p' /etc/caddy/Caddyfile
echo "== ports"; ss -ltnp | awk 'NR==1 || /LISTEN/'
echo "== koss"; systemctl is-active koss-backend; ls /opt
```
