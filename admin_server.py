#!/usr/bin/env python3
"""
Dennis Appiah — website admin server
-------------------------------------
Runs your website AND its admin panel on your own computer.

    python admin_server.py        (Windows: double-click start-admin.bat)

Then open:
    Website:      http://localhost:8000/
    Admin panel:  http://localhost:8000/admin/

Uses only Python's standard library — nothing to install.
It only listens on your own computer (127.0.0.1), so nobody else can reach it.
"""

import json
import os
import re
import shutil
import subprocess
import sys
import time
import webbrowser
from datetime import datetime
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import urlparse, parse_qs, unquote
from urllib.request import Request, urlopen
from urllib.error import URLError, HTTPError

ROOT = Path(__file__).resolve().parent
CONTENT = ROOT / "content"
UPLOADS = ROOT / "assets" / "uploads"
BACKUPS = CONTENT / ".backups"
SECRETS = ROOT / "admin" / "secrets.json"   # newsletter admin key — never uploaded (in .gitignore)
PORT = int(os.environ.get("PORT", "8000"))
MAX_UPLOAD = 15 * 1024 * 1024  # 15 MB

CONTENT_FILES = {"settings", "profile", "home", "about", "projects", "research",
                 "volunteer", "gallery", "posts", "services"}
UPLOAD_TYPES = {".jpg", ".jpeg", ".png", ".webp", ".gif", ".svg", ".pdf", ".doc", ".docx",
                ".ppt", ".pptx", ".xls", ".xlsx", ".zip", ".mp4"}


def safe_filename(name: str) -> str:
    stem, ext = os.path.splitext(os.path.basename(name or "file"))
    stem = re.sub(r"[^A-Za-z0-9_-]+", "-", stem).strip("-").lower()[:60] or "file"
    return stem, ext.lower()


GIT_ENV = {**os.environ, "GIT_EDITOR": "true", "GIT_SEQUENCE_EDITOR": "true", "GIT_MERGE_AUTOEDIT": "no"}


def broken_content_files():
    """Content files that aren't valid JSON or still contain Git conflict markers."""
    bad = []
    for f in sorted(CONTENT.glob("*.json")):
        text = f.read_text(encoding="utf-8", errors="replace")
        if re.search(r"^(<<<<<<<|=======|>>>>>>>)", text, re.M):
            bad.append(f"{f.name} (has two versions mixed together)")
            continue
        try:
            json.loads(text)
        except ValueError as e:
            bad.append(f"{f.name} ({e})")
    return bad


def rebase_in_progress():
    git_dir = ROOT / ".git"
    return (git_dir / "rebase-merge").exists() or (git_dir / "rebase-apply").exists()


def run_git(args):
    try:
        r = subprocess.run(["git", *args], cwd=ROOT, capture_output=True, text=True, timeout=120, env=GIT_ENV)
        return r.returncode, (r.stdout + r.stderr).strip()
    except FileNotFoundError:
        return 127, "Git is not installed. Install it from https://git-scm.com, or push from VS Code's Source Control panel."
    except subprocess.TimeoutExpired:
        return 124, "Git took too long (check your internet connection)."


def load_secrets():
    try:
        return json.loads(SECRETS.read_text(encoding="utf-8"))
    except Exception:
        return {}


def forms_url():
    try:
        return json.loads((CONTENT / "settings.json").read_text(encoding="utf-8")).get("forms_url", "").strip()
    except Exception:
        return ""


def call_apps_script(payload):
    url = forms_url()
    if not url:
        return {"ok": False, "error": "Add your Forms & newsletter URL in Site settings first (and Save)."}
    key = load_secrets().get("admin_key", "")
    if not key:
        return {"ok": False, "error": "Add your admin key in Newsletter → Connect first."}
    body = json.dumps({**payload, "key": key}).encode("utf-8")
    req = Request(url, data=body, headers={"Content-Type": "text/plain;charset=utf-8"}, method="POST")
    try:
        with urlopen(req, timeout=300) as r:   # follows Google's redirect automatically
            text = r.read().decode("utf-8", "replace")
    except HTTPError as e:
        return {"ok": False, "error": f"Google replied {e.code}. Check the URL and that the script is deployed with access 'Anyone'."}
    except URLError as e:
        return {"ok": False, "error": f"Couldn't reach Google ({e.reason}). Check your internet connection."}
    try:
        return json.loads(text)
    except ValueError:
        if "<html" in text.lower():
            return {"ok": False, "error": "Google returned a web page instead of data. Re-deploy the script with 'Who has access: Anyone' and use the /exec URL."}
        return {"ok": False, "error": "Unexpected reply from Google."}


class Handler(SimpleHTTPRequestHandler):
    def __init__(self, *a, **kw):
        super().__init__(*a, directory=str(ROOT), **kw)

    def log_message(self, fmt, *args):
        if "/api/" in (self.path or ""):
            sys.stderr.write("  %s\n" % (fmt % args))

    def end_headers(self):
        # always serve fresh files while editing
        self.send_header("Cache-Control", "no-store")
        super().end_headers()

    # ---------- helpers ----------
    def send_json(self, data, status=200):
        body = json.dumps(data).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def read_body(self, limit=MAX_UPLOAD):
        n = int(self.headers.get("Content-Length") or 0)
        if n > limit:
            raise ValueError("File is too large (max 15 MB).")
        return self.rfile.read(n)

    def same_origin(self):
        origin = self.headers.get("Origin")
        return origin is None or re.match(r"^https?://(localhost|127\.0\.0\.1)(:\d+)?$", origin)

    # ---------- API ----------
    def do_GET(self):
        if "secrets.json" in self.path:
            return self.send_json({"ok": False, "error": "Not found."}, 404)
        if self.path.startswith("/api/newsletter/config"):
            k = load_secrets().get("admin_key", "")
            return self.send_json({"ok": True, "url": forms_url(), "hasKey": bool(k), "keyHint": ("…" + k[-4:]) if k else ""})
        if self.path.startswith("/api/ping"):
            code, _ = run_git(["rev-parse", "--is-inside-work-tree"])
            remote = ""
            if code == 0:
                rc, out = run_git(["remote", "get-url", "origin"])
                remote = out if rc == 0 else ""
            return self.send_json({"ok": True, "git": code == 0, "remote": remote})
        if self.path.startswith("/api/status"):
            code, out = run_git(["status", "--short"])
            return self.send_json({"ok": code == 0, "changes": out if code == 0 else "", "error": "" if code == 0 else out})
        return super().do_GET()

    def do_POST(self):
        if not self.same_origin():
            return self.send_json({"ok": False, "error": "Blocked request from another website."}, 403)
        url = urlparse(self.path)
        try:
            # Save a content file: POST /api/save/<name>  (body = JSON)
            m = re.fullmatch(r"/api/save/([a-z]+)", url.path)
            if m:
                name = m.group(1)
                if name not in CONTENT_FILES:
                    return self.send_json({"ok": False, "error": "Unknown content file."}, 400)
                data = json.loads(self.read_body(5 * 1024 * 1024).decode("utf-8"))
                target = CONTENT / f"{name}.json"
                BACKUPS.mkdir(exist_ok=True)
                if target.exists():
                    stamp = datetime.now().strftime("%Y%m%d-%H%M%S")
                    shutil.copy2(target, BACKUPS / f"{name}-{stamp}.json")
                    # keep only the 20 newest backups per file
                    old = sorted(BACKUPS.glob(f"{name}-*.json"))[:-20]
                    for f in old:
                        f.unlink(missing_ok=True)
                tmp = target.with_suffix(".tmp")
                tmp.write_text(json.dumps(data, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
                tmp.replace(target)
                return self.send_json({"ok": True, "saved": f"content/{name}.json"})

            # Upload a file: POST /api/upload?name=photo.jpg  (body = raw file bytes)
            if url.path == "/api/upload":
                original = unquote(parse_qs(url.query).get("name", ["file"])[0])
                stem, ext = safe_filename(original)
                if ext not in UPLOAD_TYPES:
                    return self.send_json({"ok": False, "error": f"{ext or 'This'} files are not allowed."}, 400)
                data = self.read_body()
                if not data:
                    return self.send_json({"ok": False, "error": "Empty file."}, 400)
                UPLOADS.mkdir(parents=True, exist_ok=True)
                dest = UPLOADS / f"{stem}{ext}"
                i = 2
                while dest.exists():
                    dest = UPLOADS / f"{stem}-{i}{ext}"
                    i += 1
                dest.write_bytes(data)
                return self.send_json({"ok": True, "path": f"/assets/uploads/{dest.name}"})

            # Newsletter: save admin key
            if url.path == "/api/newsletter/config":
                body = json.loads(self.read_body(10000).decode("utf-8") or "{}")
                key = re.sub(r"\s+", "", str(body.get("admin_key", "")))
                if not re.fullmatch(r"[A-Za-z0-9_-]{16,128}", key):
                    return self.send_json({"ok": False, "error": "That doesn't look like the admin key from the setup log."}, 400)
                SECRETS.write_text(json.dumps({"admin_key": key}, indent=2), encoding="utf-8")
                return self.send_json({"ok": True})

            # Newsletter: talk to your Google Sheet backend
            if url.path == "/api/newsletter/call":
                body = json.loads(self.read_body(4 * 1024 * 1024).decode("utf-8") or "{}")
                body.pop("key", None)
                return self.send_json(call_apps_script(body))

            # Publish: POST /api/publish  {message}
            if url.path == "/api/publish":
                body = json.loads(self.read_body(10000).decode("utf-8") or "{}")
                msg = (body.get("message") or "").strip() or f"Website update {datetime.now():%Y-%m-%d %H:%M}"
                code, out = run_git(["rev-parse", "--is-inside-work-tree"])
                if code != 0:
                    return self.send_json({"ok": False, "error": "This folder isn't connected to GitHub yet. Follow Step 2 in SETUP.md first."})
                log = []
                # 1. Finish (or undo) any update that got stuck last time
                if rebase_in_progress():
                    run_git(["add", "-A"])
                    c, o = run_git(["rebase", "--continue"])
                    if c != 0 and rebase_in_progress():
                        run_git(["rebase", "--abort"])
                    log.append("Finished an earlier update that had stopped halfway.")
                # 2. Make sure we're on a branch (normally "main")
                c, branch = run_git(["symbolic-ref", "--short", "-q", "HEAD"])
                if c != 0 or not branch:
                    c2, _ = run_git(["rev-parse", "--verify", "-q", "main"])
                    if c2 == 0:
                        run_git(["branch", "-f", "main", "HEAD"])
                        run_git(["checkout", "main"])
                        branch = "main"
                    else:
                        return self.send_json({"ok": False, "error": "Git isn't on a branch. In VS Code's terminal run:  git checkout main  — then try again."})
                # 3. Never publish a broken content file
                bad = broken_content_files()
                if bad:
                    return self.send_json({"ok": False, "error": "These content files are damaged, so nothing was published:\n- " + "\n- ".join(bad) + "\n\nAsk Claude to fix them, or restore one from content/.backups/."})
                # 4. Save your changes
                run_git(["add", "-A"])
                code, out = run_git(["commit", "-m", msg])
                log.append(out)
                if code != 0 and "nothing to commit" not in out:
                    return self.send_json({"ok": False, "error": out})
                # 5. Get the latest from GitHub (e.g. edits made in Pages CMS) and put yours on top
                code, out = run_git(["pull", "--rebase", "--autostash", "origin", branch])
                log.append(out)
                if code != 0:
                    if rebase_in_progress():
                        run_git(["rebase", "--abort"])
                    return self.send_json({"ok": False, "error":
                        "Your laptop and GitHub (Pages CMS) both changed the same thing, so I stopped to keep both safe. "
                        "Nothing was lost. Ask Claude for help, or in VS Code's terminal run:  git pull  and follow what it says.\n\n" + out})
                bad = broken_content_files()
                if bad:
                    return self.send_json({"ok": False, "error": "After getting the latest from GitHub these files are damaged, so nothing was published:\n- " + "\n- ".join(bad)})
                code, out = run_git(["push", "origin", branch])
                log.append(out)
                if code != 0:
                    return self.send_json({"ok": False, "error": out})
                return self.send_json({"ok": True, "log": "\n".join(x for x in log if x)})

            return self.send_json({"ok": False, "error": "Not found."}, 404)
        except ValueError as e:
            return self.send_json({"ok": False, "error": str(e)}, 400)
        except Exception as e:  # noqa: BLE001
            return self.send_json({"ok": False, "error": f"Server error: {e}"}, 500)


def main():
    os.chdir(ROOT)
    try:
        server = ThreadingHTTPServer(("127.0.0.1", PORT), Handler)
    except OSError:
        print(f"\nPort {PORT} is busy. Close the other window running the admin, or run:\n  PORT=8001 python admin_server.py\n")
        sys.exit(1)
    site = f"http://localhost:{PORT}/"
    print("\n  =============================================")
    print("   Dennis Appiah — website admin is running")
    print("  =============================================")
    print(f"   Website:      {site}")
    print(f"   Admin panel:  {site}admin/")
    print("   Keep this window open while you edit.")
    print("   Press Ctrl+C to stop.\n")
    if "--no-browser" not in sys.argv:
        time.sleep(0.4)
        webbrowser.open(site + "admin/")
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\nStopped.")


if __name__ == "__main__":
    main()
