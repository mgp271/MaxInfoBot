# MAX deployment runbook (MAX-001)

**Status: prepared, not deployed.** Production deployment needs explicit sponsor approval.

Recommended: **Option A (native Python + systemd + nginx)**, verified locally on 2026-12-05.
Alternative: Option B (`docker/`), prepared but **not verified**.

Placeholders to replace: `max.example.com` (MAX subdomain), `PORTFOLIO_ORIGIN` (in `nginx/max-security-headers.conf`).

## 0. Host checks (run before anything else)

```sh
uname -a; cat /etc/os-release            # Linux x86_64 required (TensorFlow 2.11 wheels)
nproc; free -h; df -h /opt               # >= 2 GB RAM (+2 GB swap) minimum, 4 GB recommended; >= 6 GB free disk
sudo -v && systemctl --version           # root/sudo and systemd needed (persistent services, restart on boot)
nginx -v || apache2 -v                   # reverse proxy
curl -sSf https://pypi.org/simple/ >/dev/null && echo "PyPI reachable"
grep -c avx /proc/cpuinfo                # must be > 0: TensorFlow 2.11 wheels need AVX
ss -ltnp                                 # ports 80/443 free for nginx; 5005/5055 unused
```

Show-stoppers: shared/cPanel hosting without root or systemd, under 2 GB RAM, no AVX, or no outbound HTTPS to PyPI.
"Python available" alone is **not** enough: Rasa 3.5 needs Python 3.10 and TensorFlow 2.11, and runs as a long-lived ASGI server, not a WSGI/Passenger app.

## 1. Install (Option A)

```sh
# 2 GB servers (e.g. Lightsail 2 GB): add 2 GB swap so model loading never runs out of memory
sudo fallocate -l 2G /swapfile && sudo chmod 600 /swapfile && sudo mkswap /swapfile && sudo swapon /swapfile
echo '/swapfile none swap sw 0 0' | sudo tee -a /etc/fstab

# Service user and layout
sudo useradd --system --home /var/lib/max --shell /usr/sbin/nologin max
sudo mkdir -p /opt/max/releases /var/www/letsencrypt
REL=/opt/max/releases/$(date +%Y%m%d-%H%M)
sudo git clone --depth 1 https://github.com/<owner>/MaxInfoBot.git "$REL"   # or rsync the approved commit

# Python 3.10.x independent of the OS Python (uv is a free, standalone installer)
curl -LsSf https://astral.sh/uv/install.sh | sudo env UV_INSTALL_DIR=/usr/local/bin sh
sudo UV_PYTHON_INSTALL_DIR=/opt/max/python uv python install 3.10
sudo uv venv --python 3.10 /opt/max/venv
sudo uv pip install --python /opt/max/venv/bin/python -r "$REL/max/requirements.txt"
sudo /opt/max/venv/bin/pip freeze | sudo tee "$REL/max/requirements.lock.txt"   # record the exact Linux set

# Frontend build (on any machine with Node 18+, then copy build/ into $REL/maxui/build)
cd maxui && cp .env.production.example .env.production && npm ci && npm run build

sudo ln -sfn "$REL" /opt/max/current
sudo chown -R root:root /opt/max && sudo chmod -R a+rX /opt/max
sudo chmod 755 /opt/max/current/deploy/healthcheck.sh
```

Services, firewall, proxy, TLS:

```sh
sudo cp /opt/max/current/deploy/systemd/*.service /opt/max/current/deploy/systemd/*.timer /etc/systemd/system/
sudo systemctl daemon-reload
sudo systemctl enable --now max-actions max-rasa max-healthcheck.timer

# Firewall: only SSH, 80 and 443 public. 5005/5055 must never be reachable from outside.
sudo ufw default deny incoming && sudo ufw allow OpenSSH && sudo ufw allow 80,443/tcp && sudo ufw enable

sudo cp /opt/max/current/deploy/nginx/max-security-headers.conf /etc/nginx/snippets/
sudo cp /opt/max/current/deploy/nginx/max.conf /etc/nginx/sites-available/max.conf
sudo ln -s /etc/nginx/sites-available/max.conf /etc/nginx/sites-enabled/
# Free TLS now (Let's Encrypt; auto-renews via certbot's timer). Comment out the 443 server
# block until the first certificate exists, or issue the certificate with --standalone first.
sudo certbot certonly --webroot -w /var/www/letsencrypt -d max.example.com
sudo nginx -t && sudo systemctl reload nginx
```

## 2. Verify (all must pass before announcing)

```sh
systemctl is-active max-actions max-rasa                        # active active
journalctl -u max-rasa -n 20 --no-pager                         # "Rasa server is up and running", no ERROR
curl -s -X POST https://max.example.com/api/webhooks/rest/webhook \
  -H 'Content-Type: application/json' -d '{"sender":"verify-1","message":"What is Matt'\''s job title?"}'
curl -s -o /dev/null -w '%{http_code}\n' https://max.example.com/api/status        # 404
curl -s -o /dev/null -w '%{http_code}\n' http://max.example.com/                   # 301
curl -sI https://max.example.com/ | grep -i strict-transport                        # HSTS present
nc -zv -w3 <public-ip> 5005; nc -zv -w3 <public-ip> 5055        # from OUTSIDE the server: both must fail
for i in $(seq 1 30); do curl -s -o /dev/null -w '%{http_code} ' -X POST \
  https://max.example.com/api/webhooks/rest/webhook -H 'Content-Type: application/json' \
  -d '{"sender":"rl","message":"hi"}'; done; echo                # 429s appear after the burst
sudo systemctl stop max-rasa   # then send a message in the UI: the outage message must appear
sudo systemctl start max-rasa
sudo reboot                    # after reboot: services active again without intervention
```

Then repeat the conversational checks (all intents + an unsupported question) in a desktop and a mobile browser.

## 3. Rollback

Each release is an immutable folder; `/opt/max/current` is a symlink.

```sh
ls -1 /opt/max/releases                                  # pick the previous release
sudo ln -sfn /opt/max/releases/<previous> /opt/max/current
sudo systemctl restart max-actions max-rasa              # 30-90 s model load; UI shows outage message meanwhile
```

Full removal (portfolio is unaffected; it only links to MAX):
`sudo systemctl disable --now max-healthcheck.timer max-rasa max-actions && sudo rm /etc/nginx/sites-enabled/max.conf && sudo systemctl reload nginx`.

## 4. Operations

- Logs: `journalctl -u max-rasa -u max-actions` (journald rotates automatically). Do not run with `-v/--debug` in production: debug logs contain message text.
- Health: `max-healthcheck.timer` checks every 5 min and restarts on failure (`journalctl -t max-health`). Add a free external uptime monitor on `https://max.example.com/`.
- Conversations are held in memory only (no database); they are lost on restart, by design. `max-rasa` is recycled weekly (`RuntimeMaxSec`) to bound memory.
- Backups: the git repository (code, training data, model) plus `/etc/systemd/system/max-*`, `/etc/nginx/sites-available/max.conf` and `/etc/letsencrypt`. There is no runtime state to back up.
- Updates: Rasa 3.5 / Python 3.10 receive no further fixes. Keep the OS patched (`unattended-upgrades`) and keep 5005/5055 off the internet.
