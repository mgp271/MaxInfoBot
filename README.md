# MaxInfoBot (MAX)

MAX is a chatbot that answers questions about Matt's work, skills, projects, education and contact details. It is a technical portfolio demonstration built with Rasa (natural-language understanding and dialogue) and a React web interface.

| Part | Folder | Technology | Local address |
|---|---|---|---|
| Web interface | `maxui/` | React 17 (Create React App 5) | http://localhost:3000 |
| Rasa server (understands questions, picks replies) | `max/` | Rasa Open Source 3.5.17, Python 3.10 | http://127.0.0.1:5005 |
| Action server (looks up answers) | `max/actions/` | rasa-sdk 3.5.1 + pandas, reads `max/resume.csv` | port 5055 |
| Trained model | `max/models/` | Trained 2024-07-23 with Rasa 3.5.17 | |

No database, no Kubernetes and no paid services are needed.

> **Never run `rasa init` in this repository.** It creates a new sample project and overwrites MAX's training data.

---

## 1. Installation (one time)

### Requirements

| Need | Version | Why |
|---|---|---|
| Python | **3.10** (Windows: **3.10.11**) | Rasa 3.5 does not support Python 3.11 or newer. Newer 3.10 security builds (3.10.12+) cannot unpack the model on Windows. |
| Node.js | 18 or newer (tested with 20) | Builds and runs the web interface |
| Disk space | About 2.5 GB | Python packages 1.6 GB, frontend packages 0.5 GB |
| RAM | 2 GB free | Rasa uses about 1.3 GB, the action server about 0.15 GB |

You don't need to uninstall another Python version. The steps below install Python 3.10.11 privately for this project using [uv](https://docs.astral.sh/uv/), a free tool.

### Windows

Run these in PowerShell:

```powershell
cd C:\xampp\htdocs\MaxInfoBot\max

# 1. Install uv and a private Python 3.10.11 (does not change your system Python)
python -m pip install --user uv
python -m uv python install 3.10.11

# 2. Create the project's Python environment and install MAX's backend (about 2 minutes)
python -m uv venv --python 3.10.11 .venv
python -m uv pip install --python .venv\Scripts\python.exe -r requirements.txt

# 3. Install the web interface packages
cd ..\maxui
npm ci
```

Check the installation:

```powershell
cd C:\xampp\htdocs\MaxInfoBot\max
$env:RASA_TELEMETRY_ENABLED="false"; $env:PYTHONIOENCODING="utf-8"
.\.venv\Scripts\rasa.exe --version     # expect: Rasa Version 3.5.17, Python Version 3.10.11
```

### macOS / Linux

```sh
cd MaxInfoBot/max
curl -LsSf https://astral.sh/uv/install.sh | sh    # or: pip install --user uv
uv python install 3.10
uv venv --python 3.10 .venv
uv pip install --python .venv/bin/python -r requirements.txt
cd ../maxui && npm ci
```

TensorFlow 2.11 (installed with Rasa) needs an x86-64 processor. Apple Silicon and ARM Linux are not supported for this Rasa version.

---

## 2. Operating MAX locally

### Start (Windows, recommended)

Double-click **`start-max.cmd`** in the project folder.

It opens three windows (**MAX - action server**, **MAX - Rasa server**, **MAX - frontend**). It waits until MAX can answer, usually 30–90 seconds, then opens **http://localhost:3000** in your browser.

### Start manually (any OS)

Use three terminals, in this order. On macOS/Linux, use `export VAR=value` and `.venv/bin/rasa` instead.

```powershell
# Terminal 1: action server (run from max\ so resume.csv is found)
cd C:\xampp\htdocs\MaxInfoBot\max
$env:RASA_TELEMETRY_ENABLED="false"; $env:PYTHONIOENCODING="utf-8"
.\.venv\Scripts\rasa.exe run actions --port 5055
#   ready when it prints: Action endpoint is up and running

# Terminal 2: Rasa server with the trained model
cd C:\xampp\htdocs\MaxInfoBot\max
$env:RASA_TELEMETRY_ENABLED="false"; $env:PYTHONIOENCODING="utf-8"
.\.venv\Scripts\rasa.exe run -i 127.0.0.1 --port 5005 --cors "http://localhost:3000" -m models
#   ready when it prints: Rasa server is up and running   (30-90 s)

# Terminal 3: web interface
cd C:\xampp\htdocs\MaxInfoBot\maxui
npm start
#   opens http://localhost:3000
```

### Use

Open **http://localhost:3000**. Not the live site: it cannot reach a backend running on your computer. Example questions:

- "Hello"
- "What is Matt's job title?" / "What skills does Matt have?" / "What are Matt's projects?"
- "Where did Matt go to college?" / "What did Matt major in?"
- "What is Matt's email?" (phone and email questions get a link to Matt's LinkedIn profile, taken from the `linkedin` column of `resume.csv`)

Questions need Matt's name. "Matt", "matt's", "matts", "Matthew" and "Number 2" all work. Questions MAX was not trained on get the reply "Query not recognized…".

### Stop

Close the three windows, or press `Ctrl+C` in each terminal.

### Check that MAX is working

With MAX running, from the `max` folder:

```powershell
python tests\smoke_test.py
```

It asks one question per topic and checks each answer against `resume.csv`. It should print `18 of 18 OK`. To check a deployed copy, add its address: `python tests\smoke_test.py https://<max-address>/api`.

---

## 3. Changing what MAX says

| You want to change | Edit | Then | Retraining? |
|---|---|---|---|
| Facts in answers (job, skills, projects, education, contact) | `max/resume.csv` (keep the column names; keep the person's `name` as `Matt`) | Restart the **action server** window | No |
| Wording around answers ("Matt works at …") | `max/actions/actions.py` | Restart the **action server** window | No |
| Fixed replies (greeting, goodbye, thanks) | `responses:` in `max/domain.yml` | Retrain | Yes |
| New ways of asking, or new topics | `max/data/nlu.yml`, `stories.yml`, `rules.yml`, `domain.yml` | Retrain | Yes |
| Message shown when the backend is down, or for unrecognised questions | `maxui/src/components/max.js` (`NO_ANSWER_MSG` and the outage message) | The dev server reloads automatically | No |
| Colours and layout | `maxui/src/components/max.css`, `maxui/src/assets/*.svg` | The dev server reloads automatically | No |

**Retraining** (needs sponsor approval under project MAX-001): run `.\.venv\Scripts\rasa.exe train` from `max\`. It writes a new model to `max/models/`. Run the tests in section 4, keep the previous model file for rollback, and restart the Rasa server. Always train with the pinned Rasa 3.5.17 from `requirements.txt`.

Everything in `resume.csv` is public: MAX tells it to anyone who asks.

---

## 4. Tests

| Test | Command | Expected |
|---|---|---|
| Web interface unit tests | `cd maxui` then `$env:CI="true"; npm test` | 6 passed |
| Conversation smoke test (MAX running) | `cd max` then `python tests\smoke_test.py` | 18 of 18 OK |
| Rasa story tests | `cd max` then `.\.venv\Scripts\rasa.exe test core --stories tests\test_stories.yml -m models --out results` | Correct 7 / 7 stories |
| Production build | `cd maxui` then `npm run build` | Compiled successfully |

---

## 5. Troubleshooting

| Symptom | Cause | Fix |
|---|---|---|
| MAX replies "Sorry, human, I'm down or having technical difficulties" | The backend isn't running or is still loading, or you are on the live site | Start MAX (section 2), wait for the browser to open by itself, and use http://localhost:3000 |
| `start-max` says "Port … is already in use" | MAX (or something else) is already running | Close the old MAX windows and start again |
| "I don't have job details for …" | The name isn't in `resume.csv` | Ask about Matt; check the `name` column |
| "I didn't catch the name" | The question had no name ("what does he do?") | Include "Matt" in the question |
| Rasa window: `Could not load model … WinError 123` | Python newer than 3.10.11 on Windows | Rebuild the environment with 3.10.11 (section 1) |
| Rasa window: `No module named 'pkg_resources'` | setuptools 70+ installed | `python -m uv pip install --python .venv\Scripts\python.exe "setuptools==69.5.1"` |
| Rasa window: `UnicodeEncodeError … charmap` | Telemetry banner on a Windows console | Set `RASA_TELEMETRY_ENABLED=false` and `PYTHONIOENCODING=utf-8` (the start script does this) |
| Every answer takes about 2 or 4 seconds | `localhost` used between servers on Windows | Keep `127.0.0.1` in `max/endpoints.yml` |
| `npm start` fails | Packages missing | `cd maxui` then `npm ci` |

---

## 6. Security notes

- Do **not** start Rasa with `--enable-api` or `--cors "*"`. The website only needs the chat webhook; those options expose model and conversation management to anyone.
- MAX has no passwords or API keys. Conversations are kept in memory only and are lost when Rasa stops.
- The production frontend is built with `maxui/.env.production.example` settings: same-origin API, no source maps.

## 7. Deployment

Production deployment (Linux server, nginx, HTTPS, auto-restart, rollback) is documented in [deploy/README.md](deploy/README.md). It is prepared but **not yet approved**: do not deploy without sponsor sign-off.
