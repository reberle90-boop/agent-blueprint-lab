#!/usr/bin/env python3
from __future__ import annotations

import json
import os
import re
import shlex
import sqlite3
import subprocess
import threading
import time
import uuid
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from collections import defaultdict
from urllib.parse import parse_qs, urlparse
from urllib.error import URLError
from urllib.request import Request, urlopen


ROOT = Path(__file__).resolve().parent
STATIC_DIR = ROOT / "static"
PROFILE = os.environ.get("OPENCLAW_PROFILE", "prod")
VLLM_BASE = os.environ.get("VLLM_BASE_URL", "http://127.0.0.1:18110")
SPARK_B_HOST = os.environ.get("SPARK_B_HOST", "")
SPARK_B_USER = os.environ.get("SPARK_B_USER", "richard")
REPO_ROOT = Path(os.environ.get("PROD_UI_REPO_ROOT", "/home/richard/gb10-llm-stack")).resolve()
MINI_CORE_DIR = (REPO_ROOT / "agent-blueprint-lab/mini-claw-core").resolve()
RUNTIME_EVENTS_DIR = MINI_CORE_DIR / "runtime-events"
PACK_PATH = MINI_CORE_DIR / "examples/v3-pack.json"
UI_ALLOWED_AGENTS = set(x.strip() for x in os.environ.get("UI_ALLOWED_AGENTS", "triage,control,ops,archivist,main").split(",") if x.strip())
ORCH = {"dispatch_paused": False, "manual_approval": False}
API_TOKEN = os.environ.get("PROD_UI_API_TOKEN", "")
ACTIVE_EVENTS_DIR = Path(os.environ.get("PROD_UI_EVENTS_DIR", str(RUNTIME_EVENTS_DIR))).resolve()
DB_PATH = Path(os.environ.get("PROD_UI_DB_PATH", str(ROOT / "prod-ui-state.db"))).resolve()
AUDIT_LOG_PATH = Path(os.environ.get("PROD_UI_AUDIT_LOG_PATH", str(ROOT / "audit-log.jsonl"))).resolve()
DB_LOCK = threading.Lock()
DEFAULT_TUNING = {
    "throughput_profile": "balanced",
    "global_parallel": 8,
    "triage_parallel": 2,
    "control_parallel": 2,
    "build_parallel": 1,
    "verify_parallel": 2,
    "ops_parallel": 2,
    "archivist_parallel": 2,
    "replay_timeout_seconds": 600,
    "replay_max_retries": 2,
    "replay_retry_backoff_ms": 2000,
    "replay_retry_max_backoff_ms": 30000,
    "replay_retry_jitter_ms": 300,
}


def db_connect() -> sqlite3.Connection:
    conn = sqlite3.connect(str(DB_PATH))
    conn.row_factory = sqlite3.Row
    return conn


def db_init():
    with DB_LOCK:
        conn = db_connect()
        try:
            conn.execute(
                """
                CREATE TABLE IF NOT EXISTS tasks (
                  id TEXT PRIMARY KEY,
                  label TEXT,
                  cmd_json TEXT,
                  cwd TEXT,
                  state TEXT,
                  created_at INTEGER,
                  started_at INTEGER,
                  ended_at INTEGER,
                  result_json TEXT
                )
                """
            )
            conn.execute(
                """
                CREATE TABLE IF NOT EXISTS kv (
                  key TEXT PRIMARY KEY,
                  value TEXT
                )
                """
            )
            conn.execute("UPDATE tasks SET state='abandoned' WHERE state IN ('queued','running','approved')")
            conn.commit()
        finally:
            conn.close()


def db_set_kv(key: str, value: dict):
    with DB_LOCK:
        conn = db_connect()
        try:
            conn.execute(
                "INSERT INTO kv(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value",
                (key, json.dumps(value)),
            )
            conn.commit()
        finally:
            conn.close()


def db_get_kv(key: str) -> dict | None:
    with DB_LOCK:
        conn = db_connect()
        try:
            row = conn.execute("SELECT value FROM kv WHERE key=?", (key,)).fetchone()
            if not row:
                return None
            return json.loads(row["value"])
        except Exception:
            return None
        finally:
            conn.close()


def audit(event_type: str, payload: dict):
    line = json.dumps({"ts": int(time.time()), "event_type": event_type, "payload": payload}, ensure_ascii=True)
    AUDIT_LOG_PATH.parent.mkdir(parents=True, exist_ok=True)
    with AUDIT_LOG_PATH.open("a", encoding="utf-8") as f:
        f.write(line + "\n")


def task_row_to_dict(row: sqlite3.Row) -> dict:
    out = dict(row)
    try:
        out["cmd"] = json.loads(out.get("cmd_json") or "[]")
    except Exception:
        out["cmd"] = []
    try:
        out["result"] = json.loads(out.get("result_json") or "null")
    except Exception:
        out["result"] = None
    out.pop("cmd_json", None)
    out.pop("result_json", None)
    return out


def db_task_insert(task_id: str, label: str, cmd: list[str], cwd: str | None, state: str):
    with DB_LOCK:
        conn = db_connect()
        try:
            conn.execute(
                "INSERT INTO tasks(id,label,cmd_json,cwd,state,created_at) VALUES(?,?,?,?,?,?)",
                (task_id, label, json.dumps(cmd), cwd, state, int(time.time())),
            )
            conn.commit()
        finally:
            conn.close()


def db_task_update(task_id: str, **fields):
    if not fields:
        return
    keys = []
    vals = []
    for k, v in fields.items():
        if k == "cmd":
            k = "cmd_json"
            v = json.dumps(v)
        if k == "result":
            k = "result_json"
            v = json.dumps(v)
        keys.append(f"{k}=?")
        vals.append(v)
    vals.append(task_id)
    with DB_LOCK:
        conn = db_connect()
        try:
            conn.execute(f"UPDATE tasks SET {', '.join(keys)} WHERE id=?", vals)
            conn.commit()
        finally:
            conn.close()


def db_task_get(task_id: str) -> dict | None:
    with DB_LOCK:
        conn = db_connect()
        try:
            row = conn.execute("SELECT * FROM tasks WHERE id=?", (task_id,)).fetchone()
            if not row:
                return None
            return task_row_to_dict(row)
        finally:
            conn.close()


def db_tasks_list(limit: int = 50) -> list[dict]:
    with DB_LOCK:
        conn = db_connect()
        try:
            rows = conn.execute("SELECT * FROM tasks ORDER BY created_at DESC LIMIT ?", (limit,)).fetchall()
            return [task_row_to_dict(r) for r in rows]
        finally:
            conn.close()


def run_cmd(cmd: list[str], timeout: int = 8, cwd: str | None = None) -> dict:
    try:
        p = subprocess.run(cmd, capture_output=True, text=True, timeout=timeout, check=False, cwd=cwd)
        return {
            "ok": p.returncode == 0,
            "code": p.returncode,
            "stdout": p.stdout.strip(),
            "stderr": p.stderr.strip(),
            "cmd": " ".join(shlex.quote(c) for c in cmd),
        }
    except Exception as exc:
        return {"ok": False, "code": -1, "stdout": "", "stderr": str(exc), "cmd": " ".join(cmd)}


def http_json(url: str, timeout: int = 5) -> dict:
    req = Request(url, headers={"Accept": "application/json"})
    try:
        with urlopen(req, timeout=timeout) as resp:
            raw = resp.read().decode("utf-8", errors="replace")
            return {"ok": True, "status": resp.status, "json": json.loads(raw)}
    except URLError as exc:
        return {"ok": False, "status": 0, "error": str(exc)}
    except Exception as exc:
        return {"ok": False, "status": 0, "error": str(exc)}


def http_text(url: str, timeout: int = 5) -> dict:
    req = Request(url, headers={"Accept": "text/plain"})
    try:
        with urlopen(req, timeout=timeout) as resp:
            raw = resp.read().decode("utf-8", errors="replace")
            return {"ok": True, "status": resp.status, "text": raw}
    except Exception as exc:
        return {"ok": False, "status": 0, "error": str(exc)}


def parse_nvidia_smi_csv(stdout: str) -> list[dict]:
    out: list[dict] = []
    for line in stdout.splitlines():
        parts = [p.strip() for p in line.split(",")]
        if len(parts) < 7:
            continue
        out.append(
            {
                "index": parts[0],
                "name": parts[1],
                "memory_used_mib": parts[2],
                "memory_total_mib": parts[3],
                "util_gpu_percent": parts[4],
                "power_w": parts[5],
                "temp_c": parts[6],
            }
        )
    return out


def new_correlation_id() -> str:
    return f"corr_{int(time.time())}_{uuid.uuid4().hex[:10]}"


def read_audit_tail(limit: int = 120) -> list[dict]:
    if not AUDIT_LOG_PATH.exists():
        return []
    lines = AUDIT_LOG_PATH.read_text(encoding="utf-8", errors="replace").splitlines()
    out: list[dict] = []
    for line in lines[-limit:]:
        line = line.strip()
        if not line:
            continue
        try:
            out.append(json.loads(line))
        except Exception:
            continue
    return out


def parse_metric_values(metrics_text: str, metric_name: str) -> list[float]:
    out: list[float] = []
    pat = re.compile(rf"^{re.escape(metric_name)}(?:\{{[^}}]*\}})?\s+([0-9eE+.\-]+)$")
    for raw in metrics_text.splitlines():
        line = raw.strip()
        if not line or line.startswith("#"):
            continue
        m = pat.match(line)
        if not m:
            continue
        try:
            out.append(float(m.group(1)))
        except Exception:
            continue
    return out


def collect_event_queue_snapshot() -> dict:
    events_file = ACTIVE_EVENTS_DIR / "events.jsonl"
    processed = read_processed_ids()
    total_events = 0
    pending_total = 0
    pending_by_recipient: dict[str, int] = defaultdict(int)
    if events_file.exists():
        for line in events_file.read_text(encoding="utf-8", errors="replace").splitlines():
            line = line.strip()
            if not line:
                continue
            try:
                ev = json.loads(line)
            except Exception:
                continue
            total_events += 1
            eid = str(ev.get("event_id", ""))
            if eid in processed:
                continue
            pending_total += 1
            pending_by_recipient[str(ev.get("recipient", "unknown"))] += 1
    return {
        "events_total": total_events,
        "processed_ids": len(processed),
        "pending_total": pending_total,
        "pending_by_recipient": dict(sorted(pending_by_recipient.items(), key=lambda kv: (-kv[1], kv[0]))),
    }


def collect_session_lock_snapshot() -> dict:
    base = Path.home() / f".openclaw-{PROFILE}" / "agents"
    agents: dict[str, dict] = {}
    total_locks = 0
    if base.exists() and base.is_dir():
        for agent_dir in sorted(base.iterdir()):
            if not agent_dir.is_dir():
                continue
            sessions_dir = agent_dir / "sessions"
            session_files = 0
            lock_files: list[str] = []
            if sessions_dir.exists() and sessions_dir.is_dir():
                for f in sessions_dir.iterdir():
                    if not f.is_file():
                        continue
                    if f.name.endswith(".jsonl"):
                        session_files += 1
                    if f.name.endswith(".lock"):
                        lock_files.append(str(f))
            total_locks += len(lock_files)
            agents[agent_dir.name] = {
                "session_files": session_files,
                "lock_files": len(lock_files),
                "locks_sample": lock_files[:5],
            }
    return {"base": str(base), "total_lock_files": total_locks, "agents": agents}


def collect_health() -> dict:
    queue = collect_event_queue_snapshot()
    locks = collect_session_lock_snapshot()
    gpu_a_raw = run_cmd(
        [
            "nvidia-smi",
            "--query-gpu=index,name,memory.used,memory.total,utilization.gpu,power.draw,temperature.gpu",
            "--format=csv,noheader,nounits",
        ],
        timeout=8,
    )
    gpu_rows = parse_nvidia_smi_csv(gpu_a_raw.get("stdout", "")) if gpu_a_raw.get("ok") else []
    gpu_util_avg = 0.0
    vram_util_avg = 0.0
    if gpu_rows:
        util_vals = []
        vram_vals = []
        for r in gpu_rows:
            try:
                util_vals.append(float(r["util_gpu_percent"]))
                used = float(r["memory_used_mib"])
                total = max(1.0, float(r["memory_total_mib"]))
                vram_vals.append((used / total) * 100.0)
            except Exception:
                continue
        if util_vals:
            gpu_util_avg = sum(util_vals) / len(util_vals)
        if vram_vals:
            vram_util_avg = sum(vram_vals) / len(vram_vals)

    metrics = http_text(f"{VLLM_BASE}/metrics")
    metrics_text = metrics.get("text", "") if metrics.get("ok") else ""
    running_vals = parse_metric_values(metrics_text, "vllm:num_requests_running")
    waiting_vals = parse_metric_values(metrics_text, "vllm:num_requests_waiting")
    kv_vals = parse_metric_values(metrics_text, "vllm:kv_cache_usage_perc")
    running = sum(running_vals) if running_vals else 0.0
    waiting = sum(waiting_vals) if waiting_vals else 0.0
    kv_pct = (sum(kv_vals) / len(kv_vals) * 100.0) if kv_vals else 0.0

    infra_reasons: list[str] = []
    infra_status = "ok"
    if waiting > 0:
        infra_reasons.append(f"waiting_requests={waiting:.0f}")
    if gpu_util_avg >= 98.0 and waiting > 0:
        infra_reasons.append(f"gpu_util_high={gpu_util_avg:.1f}% with queue")
    if vram_util_avg >= 97.0:
        infra_reasons.append(f"vram_util_high={vram_util_avg:.1f}%")
    if kv_pct >= 90.0:
        infra_reasons.append(f"kv_cache_high={kv_pct:.1f}%")
    if infra_reasons:
        infra_status = "warn"
    if waiting >= 3 or kv_pct >= 97.0:
        infra_status = "critical"

    audits = read_audit_tail(limit=220)
    recent_lock_events = []
    for a in audits:
        p = a.get("payload") or {}
        txt = f"{p.get('stderr', '')} {p.get('error', '')}".lower()
        if "session file locked" in txt or "jsonl.lock" in txt:
            recent_lock_events.append(a)
    contention_reasons: list[str] = []
    contention_status = "ok"
    if locks["total_lock_files"] > 0:
        contention_reasons.append(f"lock_files={locks['total_lock_files']}")
    if recent_lock_events:
        contention_reasons.append(f"recent_lock_errors={len(recent_lock_events)}")
    if queue["pending_total"] > 0 and locks["total_lock_files"] > 0:
        contention_reasons.append("pending_queue_with_lock_files")
    if contention_reasons:
        contention_status = "warn"
    if len(recent_lock_events) >= 3:
        contention_status = "critical"

    overall = "ok"
    if "critical" in {infra_status, contention_status}:
        overall = "critical"
    elif "warn" in {infra_status, contention_status}:
        overall = "warn"

    return {
        "ts": int(time.time()),
        "overall_status": overall,
        "infra": {
            "status": infra_status,
            "reasons": infra_reasons,
            "gpu_util_avg_pct": round(gpu_util_avg, 2),
            "vram_util_avg_pct": round(vram_util_avg, 2),
            "running_requests": running,
            "waiting_requests": waiting,
            "kv_cache_pct": round(kv_pct, 2),
        },
        "contention": {
            "status": contention_status,
            "reasons": contention_reasons,
            "session_lock_files": locks["total_lock_files"],
            "recent_lock_errors": len(recent_lock_events),
        },
        "session": locks,
        "queue": queue,
    }


def collect_correlation() -> dict:
    latest = db_get_kv("last_correlation") or {}
    audits = read_audit_tail(limit=200)
    items: list[dict] = []
    for a in reversed(audits):
        payload = a.get("payload") or {}
        cid = payload.get("correlation_id")
        if not cid:
            continue
        items.append(
            {
                "ts": a.get("ts"),
                "event_type": a.get("event_type"),
                "correlation_id": cid,
                "action": payload.get("action"),
                "task_id": payload.get("task_id"),
            }
        )
        if len(items) >= 20:
            break
    return {"latest": latest, "recent": items}


def collect_state() -> dict:
    models = http_json(f"{VLLM_BASE}/v1/models")
    metrics = http_text(f"{VLLM_BASE}/metrics")
    oc_agents = run_cmd(["openclaw", "--profile", PROFILE, "agents", "list", "--bindings"], timeout=15)
    oc_channels = run_cmd(["openclaw", "--profile", PROFILE, "channels", "status", "--probe"], timeout=20)
    gpu_a_raw = run_cmd(
        [
            "nvidia-smi",
            "--query-gpu=index,name,memory.used,memory.total,utilization.gpu,power.draw,temperature.gpu",
            "--format=csv,noheader,nounits",
        ]
    )
    gpu_a = parse_nvidia_smi_csv(gpu_a_raw.get("stdout", "")) if gpu_a_raw.get("ok") else []

    gpu_b = {"ok": False, "note": "disabled"}
    if SPARK_B_HOST:
        ssh_cmd = [
            "ssh",
            f"{SPARK_B_USER}@{SPARK_B_HOST}",
            "nvidia-smi --query-gpu=index,name,memory.used,memory.total,utilization.gpu,power.draw,temperature.gpu --format=csv,noheader,nounits",
        ]
        gpu_b_raw = run_cmd(ssh_cmd, timeout=10)
        gpu_b = {
            "ok": gpu_b_raw.get("ok", False),
            "rows": parse_nvidia_smi_csv(gpu_b_raw.get("stdout", "")) if gpu_b_raw.get("ok") else [],
            "stderr": gpu_b_raw.get("stderr", ""),
            "host": SPARK_B_HOST,
        }

    model_id = ""
    if models.get("ok"):
        data = models.get("json", {}).get("data", [])
        if data:
            model_id = data[0].get("id", "")

    pipeline = {
        "stages": [
            {"id": "intake", "name": "Intake", "desc": "Repo + Auftrag rein"},
            {"id": "triage", "name": "Triage", "desc": "Task klassifizieren und routen"},
            {"id": "build", "name": "Build", "desc": "Umsetzung/Code-Änderungen"},
            {"id": "verify", "name": "Verify", "desc": "Checks/Tests/Smoke"},
            {"id": "archive", "name": "Archivist", "desc": "Summary + Evidence"},
            {"id": "publish", "name": "Publish", "desc": "Ergebnis an Control/Mobile"},
        ],
        "runtime_events_dir": str(ACTIVE_EVENTS_DIR),
    }

    report_path = ACTIVE_EVENTS_DIR / "bridge-replay-report.json"
    if report_path.exists():
        try:
            pipeline["last_replay_report"] = json.loads(report_path.read_text(encoding="utf-8"))
        except Exception as exc:
            pipeline["last_replay_report_error"] = str(exc)

    recent_tasks = db_tasks_list(12)
    pipeline["recent_tasks"] = recent_tasks
    pipeline["orchestration"] = ORCH.copy()

    return {
        "ts": int(time.time()),
        "profile": PROFILE,
        "vllm_base_url": VLLM_BASE,
        "served_model_id": model_id,
        "vllm_models": models,
        "vllm_metrics": {
            "ok": metrics.get("ok", False),
            "status": metrics.get("status", 0),
            "sample": "\n".join(metrics.get("text", "").splitlines()[:30]) if metrics.get("ok") else "",
            "error": metrics.get("error", ""),
        },
        "openclaw_agents": oc_agents,
        "openclaw_channels": oc_channels,
        "gpu": {"spark_a": {"ok": gpu_a_raw.get("ok", False), "rows": gpu_a}, "spark_b": gpu_b},
        "repo_root": str(REPO_ROOT),
        "pipeline": pipeline,
        "tuning": apply_profile_defaults(load_tuning()),
    }


def safe_resolve_path(raw: str) -> Path:
    p = (REPO_ROOT / raw).resolve() if not raw.startswith("/") else Path(raw).resolve()
    if REPO_ROOT not in p.parents and p != REPO_ROOT:
        raise ValueError(f"path outside repo root: {p}")
    return p


def list_dir(raw_path: str) -> dict:
    p = safe_resolve_path(raw_path)
    if not p.exists():
        return {"ok": False, "error": "path not found"}
    if not p.is_dir():
        return {"ok": False, "error": "path is not a directory"}
    entries = []
    for e in sorted(p.iterdir(), key=lambda x: (not x.is_dir(), x.name.lower())):
        entries.append({"name": e.name, "path": str(e), "is_dir": e.is_dir(), "size": e.stat().st_size})
    return {"ok": True, "path": str(p), "entries": entries}


def read_file(raw_path: str) -> dict:
    p = safe_resolve_path(raw_path)
    if not p.exists() or not p.is_file():
        return {"ok": False, "error": "file not found"}
    text = p.read_text(encoding="utf-8", errors="replace")
    return {"ok": True, "path": str(p), "content": text}


def write_file(raw_path: str, content: str) -> dict:
    p = safe_resolve_path(raw_path)
    p.parent.mkdir(parents=True, exist_ok=True)
    p.write_text(content, encoding="utf-8")
    return {"ok": True, "path": str(p), "bytes": len(content.encode("utf-8"))}


def _run_background(task_id: str, cmd: list[str], cwd: str | None):
    db_task_update(task_id, state="running", started_at=int(time.time()))
    audit("task.running", {"task_id": task_id, "cmd": cmd, "cwd": cwd})
    res = run_cmd(cmd, timeout=180, cwd=cwd)
    db_task_update(
        task_id,
        state="done" if res.get("ok") else "failed",
        ended_at=int(time.time()),
        result=res,
        cwd=cwd,
    )
    audit("task.done" if res.get("ok") else "task.failed", {"task_id": task_id, "code": res.get("code"), "stderr": res.get("stderr", "")[:500]})


def start_task(cmd: list[str], cwd: str | None = None, label: str = "") -> dict:
    task_id = f"t{uuid.uuid4().hex[:12]}"
    db_task_insert(task_id, label=label, cmd=cmd, cwd=cwd, state="queued")
    audit("task.queued", {"task_id": task_id, "label": label, "cmd": cmd, "cwd": cwd})
    th = threading.Thread(target=_run_background, args=(task_id, cmd, cwd), daemon=True)
    th.start()
    return db_task_get(task_id) or {"id": task_id, "state": "queued"}


def start_task_with_cwd(cmd: list[str], cwd: str, label: str = "", timeout_seconds: int = 600) -> dict:
    task_id = f"t{uuid.uuid4().hex[:12]}"
    db_task_insert(task_id, label=label, cmd=cmd, cwd=cwd, state="queued")
    audit("task.queued", {"task_id": task_id, "label": label, "cmd": cmd, "cwd": cwd})

    def worker():
        db_task_update(task_id, state="running", started_at=int(time.time()))
        audit("task.running", {"task_id": task_id, "cmd": cmd, "cwd": cwd})
        try:
            p = subprocess.run(
                cmd,
                capture_output=True,
                text=True,
                timeout=max(30, int(timeout_seconds)),
                check=False,
                cwd=cwd,
            )
            res = {
                "ok": p.returncode == 0,
                "code": p.returncode,
                "stdout": p.stdout.strip(),
                "stderr": p.stderr.strip(),
                "cmd": " ".join(shlex.quote(c) for c in cmd),
            }
        except Exception as exc:
            res = {"ok": False, "code": -1, "stdout": "", "stderr": str(exc), "cmd": " ".join(cmd)}
        db_task_update(
            task_id,
            state="done" if res.get("ok") else "failed",
            ended_at=int(time.time()),
            result=res,
        )
        audit("task.done" if res.get("ok") else "task.failed", {"task_id": task_id, "code": res.get("code"), "stderr": res.get("stderr", "")[:500]})

    threading.Thread(target=worker, daemon=True).start()
    return db_task_get(task_id) or {"id": task_id, "state": "queued"}


def parse_json_body(handler: SimpleHTTPRequestHandler) -> dict:
    length = int(handler.headers.get("Content-Length", "0"))
    raw = handler.rfile.read(length) if length > 0 else b"{}"
    try:
        return json.loads(raw.decode("utf-8"))
    except Exception:
        return {}


def read_recent_events(limit: int = 100) -> list[dict]:
    events_file = ACTIVE_EVENTS_DIR / "events.jsonl"
    if not events_file.exists():
        return []
    lines = events_file.read_text(encoding="utf-8", errors="replace").splitlines()
    out: list[dict] = []
    for line in lines[-limit:]:
        line = line.strip()
        if not line:
            continue
        try:
            out.append(json.loads(line))
        except Exception:
            continue
    return out


def read_processed_ids() -> set[str]:
    processed_file = ACTIVE_EVENTS_DIR / "processed-event-ids.json"
    if not processed_file.exists():
        return set()
    try:
        arr = json.loads(processed_file.read_text(encoding="utf-8"))
        return set(str(x) for x in arr if isinstance(x, str))
    except Exception:
        return set()


def load_pack_routes() -> list[dict]:
    if not PACK_PATH.exists():
        return []
    try:
        j = json.loads(PACK_PATH.read_text(encoding="utf-8"))
        return list(j.get("routes", []))
    except Exception:
        return []


def governance_snapshot() -> dict:
    routes = load_pack_routes()
    matrix: dict[str, list[str]] = {}
    for r in routes:
        s = str(r.get("sender", ""))
        t = str(r.get("targetAgent", ""))
        if not s or not t:
            continue
        matrix.setdefault(s, [])
        if t not in matrix[s]:
            matrix[s].append(t)
    return {
        "ui_sender": "user-ui",
        "ui_allowed_targets": sorted(UI_ALLOWED_AGENTS),
        "route_matrix": matrix,
        "routes": routes,
        "orchestration": ORCH.copy(),
        "event_message_template": "event_type=<...>\\nrun_id=<...>\\nsender=<...>\\npayload=<json>",
    }


def load_tuning() -> dict:
    saved = db_get_kv("tuning")
    out = dict(DEFAULT_TUNING)
    if isinstance(saved, dict):
        out.update(saved)
    return out


def apply_profile_defaults(tuning: dict) -> dict:
    p = str(tuning.get("throughput_profile", "balanced"))
    out = dict(tuning)
    if p == "safe":
        out["global_parallel"] = min(int(out.get("global_parallel", 4)), 4)
        out["build_parallel"] = min(int(out.get("build_parallel", 2)), 2)
    elif p == "turbo":
        out["global_parallel"] = max(int(out.get("global_parallel", 10)), 10)
        # Keep build lane serial to avoid OpenClaw session lock contention.
        out["build_parallel"] = 1
    return out


def build_tuned_pack(base_pack_path: Path, tuning: dict, out_dir: Path) -> Path:
    base = json.loads(base_pack_path.read_text(encoding="utf-8"))
    base.setdefault("concurrency", {})
    base["concurrency"]["globalMaxParallel"] = int(tuning.get("global_parallel", 8))
    per = dict(base["concurrency"].get("perAgentMaxParallel") or {})
    per["triage"] = int(tuning.get("triage_parallel", per.get("triage", 2)))
    per["control"] = int(tuning.get("control_parallel", per.get("control", 2)))
    per["build"] = int(tuning.get("build_parallel", per.get("build", 1)))
    per["verify"] = int(tuning.get("verify_parallel", per.get("verify", 2)))
    per["ops"] = int(tuning.get("ops_parallel", per.get("ops", 2)))
    per["archivist"] = int(tuning.get("archivist_parallel", per.get("archivist", 2)))
    base["concurrency"]["perAgentMaxParallel"] = per
    out_dir.mkdir(parents=True, exist_ok=True)
    out = out_dir / f"pack-override-{int(time.time())}.json"
    out.write_text(json.dumps(base, indent=2), encoding="utf-8")
    return out


class Handler(SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(STATIC_DIR), **kwargs)

    def log_message(self, fmt, *args):
        return

    def _send_json(self, status: int, payload: dict):
        raw = json.dumps(payload).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(raw)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(raw)

    def _require_token(self) -> bool:
        if not API_TOKEN:
            return True
        got = self.headers.get("X-API-Token", "")
        if got == API_TOKEN:
            return True
        self._send_json(401, {"ok": False, "error": "unauthorized"})
        return False

    def do_GET(self):
        parsed = urlparse(self.path)
        if parsed.path.startswith("/api/"):
            if not self._require_token():
                return
        if parsed.path == "/api/status":
            payload = collect_state()
            self._send_json(200, payload)
            return
        if parsed.path == "/api/tasks":
            self._send_json(200, {"ok": True, "tasks": db_tasks_list(50)})
            return
        if parsed.path == "/api/governance":
            self._send_json(200, {"ok": True, **governance_snapshot()})
            return
        if parsed.path == "/api/tuning":
            self._send_json(200, {"ok": True, "tuning": apply_profile_defaults(load_tuning())})
            return
        if parsed.path == "/api/health":
            self._send_json(200, {"ok": True, "health": collect_health()})
            return
        if parsed.path == "/api/correlation":
            self._send_json(200, {"ok": True, "correlation": collect_correlation()})
            return
        if parsed.path == "/api/events":
            events = read_recent_events(limit=120)
            processed = read_processed_ids()
            for e in events:
                e["processed"] = str(e.get("event_id", "")) in processed
            self._send_json(200, {"ok": True, "count": len(events), "events": events})
            return
        if parsed.path == "/api/files":
            q = parse_qs(parsed.query)
            raw_path = q.get("path", [str(REPO_ROOT)])[0]
            self._send_json(200, list_dir(raw_path))
            return
        if parsed.path == "/api/file":
            q = parse_qs(parsed.query)
            raw_path = q.get("path", [""])[0]
            if not raw_path:
                self._send_json(400, {"ok": False, "error": "missing path"})
                return
            try:
                self._send_json(200, read_file(raw_path))
            except Exception as exc:
                self._send_json(400, {"ok": False, "error": str(exc)})
            return
        if self.path == "/":
            self.path = "/index.html"
        return super().do_GET()

    def do_POST(self):
        if not self._require_token():
            return
        parsed = urlparse(self.path)
        if parsed.path == "/api/file":
            body = parse_json_body(self)
            try:
                raw_path = str(body.get("path", ""))
                content = str(body.get("content", ""))
                if not raw_path:
                    self._send_json(400, {"ok": False, "error": "missing path"})
                    return
                self._send_json(200, write_file(raw_path, content))
            except Exception as exc:
                self._send_json(400, {"ok": False, "error": str(exc)})
            return

        if parsed.path == "/api/preview":
            body = parse_json_body(self)
            event_type = str(body.get("event_type", "intake.requested"))
            run_id = str(body.get("run_id", "run_preview"))
            sender = str(body.get("sender", "user-ui"))
            correlation_id = str(body.get("correlation_id", "")).strip() or new_correlation_id()
            payload = body.get("payload", {})
            msg = (
                f"event_type={event_type}\nrun_id={run_id}\nsender={sender}\n"
                f"correlation_id={correlation_id}\npayload={json.dumps(payload, ensure_ascii=True)}"
            )
            self._send_json(200, {"ok": True, "message": msg, "correlation_id": correlation_id})
            return

        if parsed.path == "/api/action":
            body = parse_json_body(self)
            action = str(body.get("action", ""))
            if action == "set_orchestration":
                ORCH["dispatch_paused"] = bool(body.get("dispatch_paused", ORCH["dispatch_paused"]))
                ORCH["manual_approval"] = bool(body.get("manual_approval", ORCH["manual_approval"]))
                db_set_kv("orchestration", ORCH.copy())
                audit("orchestration.updated", ORCH.copy())
                self._send_json(200, {"ok": True, "orchestration": ORCH.copy()})
                return

            if action == "set_tuning":
                tuning = load_tuning()
                for key in [
                    "throughput_profile",
                    "global_parallel",
                    "triage_parallel",
                    "control_parallel",
                    "build_parallel",
                    "verify_parallel",
                    "ops_parallel",
                    "archivist_parallel",
                    "replay_timeout_seconds",
                    "replay_max_retries",
                    "replay_retry_backoff_ms",
                    "replay_retry_max_backoff_ms",
                    "replay_retry_jitter_ms",
                ]:
                    if key in body:
                        tuning[key] = body[key]
                # sanitize numeric fields
                for key in [
                    "global_parallel",
                    "triage_parallel",
                    "control_parallel",
                    "build_parallel",
                    "verify_parallel",
                    "ops_parallel",
                    "archivist_parallel",
                    "replay_timeout_seconds",
                    "replay_max_retries",
                    "replay_retry_backoff_ms",
                    "replay_retry_max_backoff_ms",
                    "replay_retry_jitter_ms",
                ]:
                    try:
                        tuning[key] = max(0 if key == "replay_max_retries" else 1, int(tuning[key]))
                    except Exception:
                        tuning[key] = int(DEFAULT_TUNING[key])
                if str(tuning.get("throughput_profile")) not in {"safe", "balanced", "turbo"}:
                    tuning["throughput_profile"] = "balanced"
                db_set_kv("tuning", tuning)
                audit("tuning.updated", tuning)
                self._send_json(200, {"ok": True, "tuning": apply_profile_defaults(tuning)})
                return

            if action == "task_decide":
                task_id = str(body.get("task_id", ""))
                decision = str(body.get("decision", ""))
                t = db_task_get(task_id)
                if not t:
                    self._send_json(404, {"ok": False, "error": "task not found"})
                    return
                if t.get("state") != "awaiting_approval":
                    self._send_json(400, {"ok": False, "error": "task not awaiting approval"})
                    return
                if decision == "reject":
                    db_task_update(task_id, state="rejected", ended_at=int(time.time()))
                    audit("task.rejected", {"task_id": task_id})
                    self._send_json(200, {"ok": True, "task": db_task_get(task_id)})
                    return
                if decision != "approve":
                    self._send_json(400, {"ok": False, "error": "decision must be approve|reject"})
                    return
                cmd = t.get("cmd", [])
                cwd = t.get("cwd")
                db_task_update(task_id, state="approved")
                audit("task.approved", {"task_id": task_id})
                if isinstance(cmd, list) and all(isinstance(x, str) for x in cmd):
                    timeout_seconds = 600
                    try:
                        timeout_seconds = int((t.get("result") or {}).get("timeout_seconds") or 600)
                    except Exception:
                        timeout_seconds = 600
                    if cwd:
                        nt = start_task_with_cwd(
                            cmd,
                            cwd=str(cwd),
                            label=str(t.get("label", "approved_task")),
                            timeout_seconds=timeout_seconds,
                        )
                    else:
                        nt = start_task(cmd, label=str(t.get("label", "approved_task")))
                    self._send_json(200, {"ok": True, "approved_task": nt, "from_pending": task_id})
                    return
                self._send_json(500, {"ok": False, "error": "invalid pending command"})
                return

            if action == "agent_message":
                agent = str(body.get("agent", ""))
                message = str(body.get("message", ""))
                local = bool(body.get("local", True))
                correlation_id = str(body.get("correlation_id", "")).strip() or new_correlation_id()
                if agent not in {"main", "triage", "control", "ops", "build", "verify", "archivist"}:
                    self._send_json(400, {"ok": False, "error": "invalid agent"})
                    return
                if agent not in UI_ALLOWED_AGENTS:
                    self._send_json(403, {"ok": False, "error": f"agent not allowed by UI policy: {agent}"})
                    return
                if not message.strip():
                    self._send_json(400, {"ok": False, "error": "message empty"})
                    return
                if ORCH["dispatch_paused"]:
                    self._send_json(409, {"ok": False, "error": "dispatch is paused"})
                    return
                if "correlation_id=" not in message:
                    message = f"correlation_id={correlation_id}\n{message}"
                cmd = ["openclaw", "--profile", PROFILE, "agent"]
                if local:
                    cmd.append("--local")
                cmd += ["--agent", agent, "--message", message]
                if ORCH["manual_approval"]:
                    tid = f"t{uuid.uuid4().hex[:12]}"
                    db_task_insert(tid, label=f"agent:{agent}:{correlation_id}", cmd=cmd, cwd=None, state="awaiting_approval")
                    db_set_kv(
                        "last_correlation",
                        {"ts": int(time.time()), "correlation_id": correlation_id, "action": action, "task_id": tid},
                    )
                    audit("task.awaiting_approval", {"task_id": tid, "label": f"agent:{agent}", "correlation_id": correlation_id, "action": action})
                    self._send_json(200, {"ok": True, "task": db_task_get(tid), "awaiting_approval": True, "correlation_id": correlation_id})
                    return
                t = start_task(cmd, label=f"agent:{agent}:{correlation_id}")
                db_set_kv("last_correlation", {"ts": int(time.time()), "correlation_id": correlation_id, "action": action, "task_id": t.get("id")})
                audit("correlation.new", {"correlation_id": correlation_id, "action": action, "task_id": t.get("id")})
                self._send_json(200, {"ok": True, "task": t, "correlation_id": correlation_id})
                return

            if action == "bridge_replay":
                global ACTIVE_EVENTS_DIR
                events_dir = str(body.get("events_dir", "/tmp/mini-usecases"))
                execute = bool(body.get("execute", True))
                local = bool(body.get("local", True))
                correlation_id = str(body.get("correlation_id", "")).strip() or new_correlation_id()
                if ORCH["dispatch_paused"]:
                    self._send_json(409, {"ok": False, "error": "dispatch is paused"})
                    return
                cmd = ["npm", "run", "bridge:replay", "--", "--events-dir", events_dir, "--profile", PROFILE]
                tuning = apply_profile_defaults(load_tuning())
                if isinstance(body.get("tuning"), dict):
                    merged = dict(tuning)
                    merged.update(body.get("tuning") or {})
                    tuning = apply_profile_defaults(merged)
                timeout_seconds = int(body.get("replay_timeout_seconds") or tuning.get("replay_timeout_seconds") or 600)
                replay_max_retries = int(body.get("replay_max_retries") or tuning.get("replay_max_retries") or 2)
                replay_retry_backoff_ms = int(
                    body.get("replay_retry_backoff_ms") or tuning.get("replay_retry_backoff_ms") or 2000
                )
                replay_retry_max_backoff_ms = int(
                    body.get("replay_retry_max_backoff_ms") or tuning.get("replay_retry_max_backoff_ms") or 30000
                )
                replay_retry_jitter_ms = int(
                    body.get("replay_retry_jitter_ms") or tuning.get("replay_retry_jitter_ms") or 300
                )
                cmd += [
                    "--correlation-id",
                    correlation_id,
                    "--max-retries",
                    str(max(0, replay_max_retries)),
                    "--retry-backoff-ms",
                    str(max(1, replay_retry_backoff_ms)),
                    "--retry-max-backoff-ms",
                    str(max(1, replay_retry_max_backoff_ms)),
                    "--retry-jitter-ms",
                    str(max(0, replay_retry_jitter_ms)),
                ]
                try:
                    tuned_pack = build_tuned_pack(
                        base_pack_path=PACK_PATH,
                        tuning=tuning,
                        out_dir=ACTIVE_EVENTS_DIR if ACTIVE_EVENTS_DIR.exists() else Path("/tmp"),
                    )
                    cmd += ["--pack", str(tuned_pack)]
                except Exception as exc:
                    self._send_json(500, {"ok": False, "error": f"failed to build tuned pack: {exc}"})
                    return
                if execute:
                    cmd.append("--execute")
                if local:
                    cmd.append("--local")
                cwd = str((REPO_ROOT / "agent-blueprint-lab/mini-claw-core").resolve())
                try:
                    ACTIVE_EVENTS_DIR = Path(events_dir).resolve()
                except Exception:
                    pass
                if ORCH["manual_approval"]:
                    tid = f"t{uuid.uuid4().hex[:12]}"
                    db_task_insert(tid, label=f"bridge_replay:{correlation_id}", cmd=cmd, cwd=cwd, state="awaiting_approval")
                    db_task_update(tid, result={"timeout_seconds": timeout_seconds})
                    db_set_kv("last_correlation", {"ts": int(time.time()), "correlation_id": correlation_id, "action": action, "task_id": tid})
                    audit("task.awaiting_approval", {"task_id": tid, "label": "bridge_replay", "events_dir": events_dir, "tuning": tuning, "correlation_id": correlation_id, "action": action})
                    self._send_json(200, {"ok": True, "task": db_task_get(tid), "awaiting_approval": True, "correlation_id": correlation_id})
                    return
                task = start_task_with_cwd(
                    cmd,
                    cwd=cwd,
                    label=f"bridge_replay:{correlation_id}",
                    timeout_seconds=timeout_seconds,
                )
                db_set_kv("last_correlation", {"ts": int(time.time()), "correlation_id": correlation_id, "action": action, "task_id": task.get("id")})
                audit("correlation.new", {"correlation_id": correlation_id, "action": action, "task_id": task.get("id"), "events_dir": events_dir})
                self._send_json(
                    200,
                    {
                        "ok": True,
                        "task": task,
                        "active_events_dir": str(ACTIVE_EVENTS_DIR),
                        "tuning": tuning,
                        "replay_timeout_seconds": timeout_seconds,
                        "correlation_id": correlation_id,
                    },
                )
                return

            if action == "seed_usecases":
                cmd = ["npm", "run", "seed:usecases", "--", "--out", "/tmp/mini-usecases"]
                cwd = str((REPO_ROOT / "agent-blueprint-lab/mini-claw-core").resolve())
                self._send_json(200, {"ok": True, "task": start_task_with_cwd(cmd, cwd=cwd, label="seed_usecases")})
                return

            if action == "repo_status":
                repo = str(body.get("repo", str(REPO_ROOT)))
                try:
                    p = safe_resolve_path(repo)
                except Exception as exc:
                    self._send_json(400, {"ok": False, "error": str(exc)})
                    return
                cmd = ["git", "-C", str(p), "status", "-sb"]
                self._send_json(200, {"ok": True, "task": start_task(cmd, label="repo_status")})
                return

            self._send_json(400, {"ok": False, "error": f"unknown action: {action}"})
            return

        self._send_json(404, {"ok": False, "error": "not found"})


def main():
    db_init()
    saved_orch = db_get_kv("orchestration")
    if isinstance(saved_orch, dict):
        ORCH["dispatch_paused"] = bool(saved_orch.get("dispatch_paused", ORCH["dispatch_paused"]))
        ORCH["manual_approval"] = bool(saved_orch.get("manual_approval", ORCH["manual_approval"]))

    host = os.environ.get("PROD_UI_HOST", "127.0.0.1")
    port = int(os.environ.get("PROD_UI_PORT", "8787"))
    server = ThreadingHTTPServer((host, port), Handler)
    print(
        f"[prod-ui] listening on http://{host}:{port} profile={PROFILE} vllm={VLLM_BASE} db={DB_PATH} audit={AUDIT_LOG_PATH}"
    )
    server.serve_forever()


if __name__ == "__main__":
    main()
