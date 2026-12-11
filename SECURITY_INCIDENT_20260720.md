# Security Incident — 2026-07-20

**Status:** contained. Root cause identified and patched in production.

Cryptominer and reverse shell running in the production Next.js containers for
roughly five weeks (earliest artifact `Jun 15 17:30`, payload still being
updated `Jul 20 01:04`).

---

## Root cause

**CVE-2025-55182 / CVE-2025-66478 — "React2Shell", CVSS 10.0.**

Unsafe deserialization in the React Server Components "Flight" protocol. A
single crafted HTTP request to a Server Function endpoint gives unauthenticated
remote code execution. Under active mass exploitation, commonly dropping XMRig.

The deployed stack ran `next@16.0.3` / `react@19.2.0`. First patched releases
are `next@16.0.7` and `react@19.2.1`.

### Why this diagnosis holds

| Observation | Consistent with |
|---|---|
| All three Next.js frontends compromised | All use App Router / RSC |
| NestJS backend on the same Docker network **clean** | No RSC endpoint |
| MySQL, nginx, certbot clean | Not React |
| `elevator-client` reinfected days after a clean Jul 8 redeploy | Vector never closed; re-exploited over HTTP |
| All malware ran as uid 1001 (`nextjs`), no host persistence | Code executed inside the Next.js server process |

An earlier "lateral movement between containers" hypothesis was **wrong** —
rebuilding containers alone would never have fixed this.

## Indicators of compromise

| Type | Value |
|---|---|
| Reverse shell C2 | `185.177.72.3:20071` (`/tmp/.n`, Node `net` → `child_process.spawn('sh')`) |
| Exfil / loader C2 | `http://193.56.135.182:8080` |
| Host tag | `admin_montralift_com_78e9715f` |
| Miner | XMRig RandomX (`/var/tmp/config.json`, `/dev/shm/.miner_missing_*`) |
| Payloads | `/tmp/dashboard`, `/dev/shm/.kworkerd`, `/dev/shm/.systemd-journal`, `/var/tmp/grep.tar.gz` |
| Loader | `/tmp/.e78e9715f.sh` (91 KB credential harvester) |
| Masquerading process names | `[dashboard]`, `[logrotate-*]`, `[syslog-ng-*]`, `[rsyslogd-*]`, `[duet]` — bracketed to mimic kernel threads, `cmdline` zeroed |

The harvester had modules for `aws_*`, `kubeconfig`, `privkey`, `ssh`, `db_uri`,
`git_remotes`, `container_escape`, `lateral`, `netscan`, `swarm_secrets`.

## Exposure assessment

**Limited, but assume credential compromise.**

- The captured `jsenv` dump shows the frontend containers held only
  `NEXT_PUBLIC_API_URL`, `API_URL`, `NODE_ENV`, `PORT`, `HOME`, `PATH` —
  **no DB credentials, no JWT secret, no Paymob keys**.
- However the attacker had an interactive shell for ~5 weeks on
  `elevator-network`, with direct reachability to `mysql:3306` and
  `backend:4422`. Treat DB and app secrets as exposed.
- Data at risk was small: 13 users, 14 orders, 5 clients — essentially
  pre-launch/test data.

**Host was not compromised:** no `docker.sock` mount, no privileged containers,
no host `/tmp` or `/etc/cron.d` tampering, and no unauthorized SSH logins
(`last` shows only known Egyptian ISP ranges). The two established port-22
connections observed during triage were pre-auth brute-force noise.

## Remediation performed

- Killed all malware processes; recreated `client`, `admin`, `trader` from clean images
- **Upgraded `next` → 16.0.10 and `react`/`react-dom` → 19.2.1** (the actual fix)
- Blocked both C2 IPs outbound (ufw)
- SSH hardened: password auth disabled (key-only), `ufw limit` on 22
  — note `50-cloud-init.conf` set `PasswordAuthentication yes` and won by
  first-match, so the hardening drop-in must sort earlier (`00-hardening.conf`)
- Rotated MySQL app + root passwords and `JWT_SECRET`
- Reinfection tripwire every 15 min (`~/scripts/check-infection.sh`)
- Daily self-validating DB backup at 02:30, 14-day retention (`~/scripts/backup-db.sh`)
- Evidence preserved at `~/incident-20260720/` on the VPS

## Outstanding

- [ ] `docker rm -f elevator-landing` — unused orphan container, still infected
- [ ] Set a real `OPENAI_API_KEY` (currently a placeholder; chat is non-functional)
- [ ] Rotate Paymob API key + HMAC secret
- [ ] Off-site backup copy — backups are local-only, so a VPS loss still loses the ledger
- [ ] Confirm containers remain clean after 48h (`~/logs/infection-check.log`)
- [ ] `apt` reports a pending reboot; uptime is 211 days

## Follow-up (December 2026)

- `next` 16.0.10 closed the July vector but is no longer current. Later releases
  fixed further critical advisories (unauthenticated RCE in image optimization
  and in `use cache`, SSRF, cache poisoning). All three web apps move to
  `next` 16.5.1; Dependabot and a CI `npm audit` gate now flag the next one.
- The Outstanding list above was written in July and has not been re-checked
  since. Paymob key rotation and an off-site backup still need an owner.

## Lessons

1. **Sweep every container, not the obviously-loud ones.** The first pass cleaned
   only `client` and `admin`; `trader` (397% CPU) and `landing` were missed.
2. **Reinfection after a clean redeploy means the vector is still open.** That
   fact, not the malware itself, is what pointed to the CVE.
3. **A never-deployed commit is an untested commit.** The audit-remediation
   commit had never been built or run; it carried two regressions that took
   production down on first deploy (see `db4e183a`).
