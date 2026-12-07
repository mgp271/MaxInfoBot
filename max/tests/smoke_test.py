"""MAX conversation smoke test.

Sends one question per supported topic to a running MAX backend through the same
REST webhook the website uses, and checks each answer against resume.csv.
Needs only the Python standard library (any Python 3.8+).

    python tests/smoke_test.py                       # local: http://127.0.0.1:5005
    python tests/smoke_test.py https://max.example.com/api

Exit code 0 = all checks passed.
"""
import csv
import json
import os
import sys
import time
import urllib.request
import uuid

BASE = (sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:5005").rstrip("/")
CSV_PATH = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "resume.csv")

with open(CSV_PATH, newline="", encoding="utf-8") as f:
    person = next(csv.DictReader(f))   # first row (Matt)


def expect(column, chars=12):
    """The first characters of a resume.csv value (enough to recognise it)."""
    return person[column].strip()[:chars]


# (question, text the reply must contain; None = just report the reply)
CASES = [
    ("hello", "I am Max"),
    ("What is Matt's phone number?", expect("linkedin", 100)),   # phone/email -> LinkedIn
    ("What is Matt's email?", expect("linkedin", 100)),
    ("Tell me about Matt", expect("summary")),
    ("What are Matt's hobbies?", expect("hobbies")),
    ("Where does Matt work?", expect("company")),
    ("What is Matt's job title?", expect("job_title")),
    ("What skills does Matt have?", expect("skills")),
    ("What are Matt's projects?", expect("projects")),
    ("Where did Matt go to college?", expect("college")),
    ("What degree did Matt get?", expect("degree")),
    ("What did Matt major in?", expect("major")),
    ("What certifications does Matt have?", expect("certifications")),
    ("What does matts do?", expect("job_title")),        # spelling tolerance
    ("thank you", "Affirmative"),
    ("are you a bot?", "Rasa"),
    ("goodbye", "Farewell"),
    ("What is the capital of France?", None),             # unsupported question
]


def ask(text):
    body = json.dumps({"sender": "smoke-" + uuid.uuid4().hex[:8], "message": text}).encode()
    req = urllib.request.Request(BASE + "/webhooks/rest/webhook", data=body,
                                 headers={"Content-Type": "application/json"})
    start = time.perf_counter()
    with urllib.request.urlopen(req, timeout=30) as resp:
        replies = json.loads(resp.read())
    ms = (time.perf_counter() - start) * 1000
    return " | ".join(r.get("text") or "[image]" for r in replies) or "<no reply>", ms


failures = 0
for question, wanted in CASES:
    try:
        reply, ms = ask(question)
    except Exception as exc:  # backend down, wrong URL, timeout...
        print(f"[ERROR] {question!r}: {exc}")
        failures += 1
        continue
    if wanted is None:
        status = "INFO"
    elif wanted.lower() in reply.lower():
        status = "PASS"
    else:
        status = "FAIL"
        failures += 1
    print(f"[{status}] {question!r} ({ms:.0f} ms)\n        {reply[:150]}")

print(f"\n{len(CASES) - failures} of {len(CASES)} OK" + (f", {failures} FAILED" if failures else ""))
sys.exit(1 if failures else 0)
