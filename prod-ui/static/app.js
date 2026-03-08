function fmt(x) {
  if (typeof x === "string") return x;
  return JSON.stringify(x, null, 2);
}

function setText(id, value) {
  const el = document.getElementById(id);
  if (el) el.textContent = value;
}

function setBadge(id, state, label) {
  const el = document.getElementById(id);
  if (!el) return;
  const s = String(state || "neutral").toLowerCase();
  el.classList.remove("status-ok", "status-warn", "status-critical", "status-neutral");
  if (s === "ok") el.classList.add("status-badge", "status-ok");
  else if (s === "warn") el.classList.add("status-badge", "status-warn");
  else if (s === "critical") el.classList.add("status-badge", "status-critical");
  else el.classList.add("status-badge", "status-neutral");
  el.textContent = label || s;
}

function authHeaders(base = {}) {
  const token = document.getElementById("apiToken")?.value || "";
  const h = { ...base };
  if (token) h["X-API-Token"] = token;
  return h;
}

async function getJson(url) {
  const res = await fetch(url, { cache: "no-store", headers: authHeaders() });
  return await res.json();
}

async function postJson(url, body) {
  const headers = authHeaders({ "Content-Type": "application/json" });
  const res = await fetch(url, {
    method: "POST",
    headers,
    body: JSON.stringify(body),
  });
  return await res.json();
}

function gpuTable(rows) {
  if (!rows || rows.length === 0) return "no data";
  const out = [];
  for (const r of rows) {
    out.push(
      `gpu${r.index} ${r.name} | mem ${r.memory_used_mib}/${r.memory_total_mib} MiB | util ${r.util_gpu_percent}% | power ${r.power_w}W | temp ${r.temp_c}C`,
    );
  }
  return out.join("\n");
}

function flowText(p) {
  if (!p) return "no pipeline data";
  const lines = [];
  lines.push("Trigger: Repo + Auftrag -> Control UI action (Send To Agent / Seed+Replay)");
  lines.push("");
  for (const st of p.stages || []) {
    lines.push(`- ${st.name}: ${st.desc}`);
  }
  lines.push("");
  lines.push(`Runtime events dir: ${p.runtime_events_dir || "-"}`);
  const rr = p.last_replay_report;
  if (rr) {
    lines.push("");
    lines.push("Last Replay:");
    lines.push(`- mode=${rr.mode} profile=${rr.profile}`);
    lines.push(`- events_total=${rr.events_total} pending_before=${rr.pending_before}`);
    lines.push(`- processed_ok=${rr.processed_ok} processed_fail=${rr.processed_fail}`);
    lines.push(`- latency p50=${rr.latency_ms?.p50}ms p95=${rr.latency_ms?.p95}ms`);
  }
  return lines.join("\n");
}

function governanceText(g) {
  if (!g) return "no governance data";
  const lines = [];
  lines.push(`UI sender: ${g.ui_sender}`);
  lines.push(`UI allowed targets: ${(g.ui_allowed_targets || []).join(", ") || "-"}`);
  lines.push(`dispatch_paused=${g.orchestration?.dispatch_paused} manual_approval=${g.orchestration?.manual_approval}`);
  lines.push("");
  lines.push("Route Matrix:");
  for (const [sender, targets] of Object.entries(g.route_matrix || {})) {
    lines.push(`- ${sender} -> ${(targets || []).join(", ")}`);
  }
  return lines.join("\n");
}

function healthText(h) {
  if (!h) return "no health data";
  const lines = [];
  lines.push(`overall=${h.overall_status}`);
  lines.push(`infra=${h.infra?.status} reasons=${(h.infra?.reasons || []).join(", ") || "-"}`);
  lines.push(`contention=${h.contention?.status} reasons=${(h.contention?.reasons || []).join(", ") || "-"}`);
  lines.push(
    `infra metrics: gpu=${h.infra?.gpu_util_avg_pct}% vram=${h.infra?.vram_util_avg_pct}% running=${h.infra?.running_requests} waiting=${h.infra?.waiting_requests} kv=${h.infra?.kv_cache_pct}%`,
  );
  return lines.join("\n");
}

function sessionQueueText(h) {
  if (!h) return "no session/queue data";
  const lines = [];
  lines.push(`events_total=${h.queue?.events_total} processed_ids=${h.queue?.processed_ids} pending_total=${h.queue?.pending_total}`);
  lines.push(`session_lock_files=${h.session?.total_lock_files} base=${h.session?.base || "-"}`);
  lines.push("");
  lines.push("pending_by_recipient:");
  for (const [k, v] of Object.entries(h.queue?.pending_by_recipient || {})) {
    lines.push(`- ${k}: ${v}`);
  }
  lines.push("");
  lines.push("agent_sessions:");
  for (const [agent, info] of Object.entries(h.session?.agents || {})) {
    lines.push(`- ${agent}: sessions=${info.session_files} lock_files=${info.lock_files}`);
  }
  return lines.join("\n");
}

function correlationText(c) {
  if (!c) return "no correlation data";
  const lines = [];
  const latest = c.latest || {};
  lines.push(`latest: id=${latest.correlation_id || "-"} action=${latest.action || "-"} task=${latest.task_id || "-"}`);
  lines.push("");
  lines.push("recent:");
  for (const r of c.recent || []) {
    lines.push(`- ts=${r.ts} action=${r.action || r.event_type} corr=${r.correlation_id} task=${r.task_id || "-"}`);
  }
  return lines.join("\n");
}

function applyAllowedAgents(g) {
  const sel = document.getElementById("agentSel");
  if (!sel) return;
  const allowed = g?.ui_allowed_targets || [];
  const current = sel.value;
  sel.innerHTML = "";
  for (const a of allowed) {
    const opt = document.createElement("option");
    opt.value = a;
    opt.textContent = a;
    sel.appendChild(opt);
  }
  if (allowed.includes(current)) sel.value = current;
}

function loadTuningForm(t) {
  if (!t) return;
  document.getElementById("tpProfile").value = t.throughput_profile || "balanced";
  document.getElementById("tpGlobal").value = t.global_parallel ?? 8;
  document.getElementById("tpTriage").value = t.triage_parallel ?? 2;
  document.getElementById("tpControl").value = t.control_parallel ?? 2;
  document.getElementById("tpBuild").value = t.build_parallel ?? 1;
  document.getElementById("tpVerify").value = t.verify_parallel ?? 2;
  document.getElementById("tpOps").value = t.ops_parallel ?? 2;
  document.getElementById("tpArchivist").value = t.archivist_parallel ?? 2;
  document.getElementById("tpReplayTimeout").value = t.replay_timeout_seconds ?? 600;
  document.getElementById("tpReplayRetries").value = t.replay_max_retries ?? 2;
  document.getElementById("tpRetryBackoff").value = t.replay_retry_backoff_ms ?? 2000;
  document.getElementById("tpRetryMaxBackoff").value = t.replay_retry_max_backoff_ms ?? 30000;
  document.getElementById("tpRetryJitter").value = t.replay_retry_jitter_ms ?? 300;
}

function readTuningForm() {
  return {
    throughput_profile: document.getElementById("tpProfile").value,
    global_parallel: Number(document.getElementById("tpGlobal").value || 8),
    triage_parallel: Number(document.getElementById("tpTriage").value || 2),
    control_parallel: Number(document.getElementById("tpControl").value || 2),
    build_parallel: Number(document.getElementById("tpBuild").value || 1),
    verify_parallel: Number(document.getElementById("tpVerify").value || 2),
    ops_parallel: Number(document.getElementById("tpOps").value || 2),
    archivist_parallel: Number(document.getElementById("tpArchivist").value || 2),
    replay_timeout_seconds: Number(document.getElementById("tpReplayTimeout").value || 600),
    replay_max_retries: Number(document.getElementById("tpReplayRetries").value || 2),
    replay_retry_backoff_ms: Number(document.getElementById("tpRetryBackoff").value || 2000),
    replay_retry_max_backoff_ms: Number(document.getElementById("tpRetryMaxBackoff").value || 30000),
    replay_retry_jitter_ms: Number(document.getElementById("tpRetryJitter").value || 300),
  };
}

async function refresh() {
  try {
    const s = await getJson("/api/status");
    const dt = new Date((s.ts || 0) * 1000).toLocaleString();
    document.getElementById("meta").textContent =
      `profile=${s.profile} model=${s.served_model_id || "-"} updated=${dt}`;

    setText(
      "vllm",
      fmt({
        base: s.vllm_base_url,
        models_ok: s.vllm_models?.ok,
        models_status: s.vllm_models?.status,
        model_id: s.served_model_id,
      }),
    );
    setText("gpuA", gpuTable(s.gpu?.spark_a?.rows || []));
    setText(
      "gpuB",
      s.gpu?.spark_b?.ok
        ? gpuTable(s.gpu?.spark_b?.rows || [])
        : `not available (${s.gpu?.spark_b?.note || s.gpu?.spark_b?.stderr || "n/a"})`,
    );
    setText("agents", (s.openclaw_agents?.stdout || "") + (s.openclaw_agents?.stderr ? `\n\nERR:\n${s.openclaw_agents.stderr}` : ""));
    setText("channels", (s.openclaw_channels?.stdout || "") + (s.openclaw_channels?.stderr ? `\n\nERR:\n${s.openclaw_channels.stderr}` : ""));
    setText("metrics", s.vllm_metrics?.ok ? s.vllm_metrics.sample : `error: ${s.vllm_metrics?.error || "n/a"}`);
    setText("flow", flowText(s.pipeline));
    const tasksJson = await getJson("/api/tasks");
    setText("tasks", fmt(tasksJson.tasks || []));
    const gov = await getJson("/api/governance");
    setText("governance", governanceText(gov));
    applyAllowedAgents(gov);
    const health = await getJson("/api/health");
    setText("health", healthText(health.health));
    setText("sessionQueue", sessionQueueText(health.health));
    setBadge("healthOverallBadge", health.health?.overall_status, `overall:${health.health?.overall_status || "n/a"}`);
    setBadge("healthInfraBadge", health.health?.infra?.status, `infra:${health.health?.infra?.status || "n/a"}`);
    setBadge(
      "healthContentionBadge",
      health.health?.contention?.status,
      `contention:${health.health?.contention?.status || "n/a"}`,
    );
    const corr = await getJson("/api/correlation");
    setText("correlation", correlationText(corr.correlation));
    const ev = await getJson("/api/events");
    setText(
      "events",
      fmt(
        (ev.events || []).slice(-20).map((e) => ({
          t: e.event_type,
          run: e.run_id,
          sender: e.sender,
          recipient: e.recipient,
          processed: e.processed,
          ts: e.created_at,
        })),
      ),
    );
    if (!document.getElementById("dirPath").value) {
      document.getElementById("dirPath").value = s.repo_root || "";
    }
    const tuningRes = await getJson("/api/tuning");
    loadTuningForm(tuningRes.tuning || {});
    setText("tuningOut", fmt(tuningRes.tuning || {}));
  } catch (e) {
    setText("vllm", "fetch error: " + String(e));
  }
}

document.getElementById("refresh").addEventListener("click", refresh);
document.getElementById("sendAgent").addEventListener("click", async () => {
  const agent = document.getElementById("agentSel").value;
  const message = document.getElementById("agentMsg").value;
  const correlation_id = document.getElementById("actionCorrId").value || undefined;
  const r = await postJson("/api/action", { action: "agent_message", agent, message, local: true, correlation_id });
  alert(r.ok ? `queued: ${r.task?.id}` : `error: ${r.error}`);
  if (r.ok && r.correlation_id) document.getElementById("actionCorrId").value = r.correlation_id;
  refresh();
});
document.getElementById("seedUsecases").addEventListener("click", async () => {
  const r = await postJson("/api/action", { action: "seed_usecases" });
  alert(r.ok ? `queued: ${r.task?.id}` : `error: ${r.error}`);
  refresh();
});
document.getElementById("runReplay").addEventListener("click", async () => {
  const t = readTuningForm();
  const r = await postJson("/api/action", {
    action: "bridge_replay",
    events_dir: "/tmp/mini-usecases",
    execute: true,
    local: true,
    correlation_id: document.getElementById("actionCorrId").value || undefined,
    tuning: t,
    replay_timeout_seconds: t.replay_timeout_seconds,
    replay_max_retries: t.replay_max_retries,
    replay_retry_backoff_ms: t.replay_retry_backoff_ms,
    replay_retry_max_backoff_ms: t.replay_retry_max_backoff_ms,
    replay_retry_jitter_ms: t.replay_retry_jitter_ms,
  });
  alert(r.ok ? `queued: ${r.task?.id}` : `error: ${r.error}`);
  if (r.ok && r.correlation_id) document.getElementById("actionCorrId").value = r.correlation_id;
  refresh();
});
document.getElementById("repoStatus").addEventListener("click", async () => {
  const r = await postJson("/api/action", { action: "repo_status" });
  alert(r.ok ? `queued: ${r.task?.id}` : `error: ${r.error}`);
  refresh();
});
document.getElementById("pauseOn").addEventListener("click", async () => {
  const r = await postJson("/api/action", { action: "set_orchestration", dispatch_paused: true });
  alert(r.ok ? "dispatch paused" : `error: ${r.error}`);
  refresh();
});
document.getElementById("pauseOff").addEventListener("click", async () => {
  const r = await postJson("/api/action", { action: "set_orchestration", dispatch_paused: false });
  alert(r.ok ? "dispatch resumed" : `error: ${r.error}`);
  refresh();
});
document.getElementById("manualOn").addEventListener("click", async () => {
  const r = await postJson("/api/action", { action: "set_orchestration", manual_approval: true });
  alert(r.ok ? "manual approval enabled" : `error: ${r.error}`);
  refresh();
});
document.getElementById("manualOff").addEventListener("click", async () => {
  const r = await postJson("/api/action", { action: "set_orchestration", manual_approval: false });
  alert(r.ok ? "manual approval disabled" : `error: ${r.error}`);
  refresh();
});
document.getElementById("makePreview").addEventListener("click", async () => {
  const event_type = document.getElementById("previewEventType").value || "intake.requested";
  const run_id = document.getElementById("previewRunId").value || "run_preview";
  const sender = document.getElementById("previewSender").value || "user-ui";
  const correlation_id = document.getElementById("previewCorrId").value || undefined;
  let payload = {};
  const payloadRaw = document.getElementById("previewPayload").value || "{}";
  try {
    payload = JSON.parse(payloadRaw);
  } catch (e) {
    alert(`payload JSON invalid: ${e}`);
    return;
  }
  const r = await postJson("/api/preview", { event_type, run_id, sender, payload, correlation_id });
  if (r.ok && r.correlation_id) document.getElementById("previewCorrId").value = r.correlation_id;
  setText("previewOut", r.ok ? r.message : `error: ${r.error}`);
});
document.getElementById("approveTask").addEventListener("click", async () => {
  const task_id = document.getElementById("approveTaskId").value;
  const r = await postJson("/api/action", { action: "task_decide", task_id, decision: "approve" });
  alert(r.ok ? `approved: ${task_id}` : `error: ${r.error}`);
  refresh();
});
document.getElementById("rejectTask").addEventListener("click", async () => {
  const task_id = document.getElementById("approveTaskId").value;
  const r = await postJson("/api/action", { action: "task_decide", task_id, decision: "reject" });
  alert(r.ok ? `rejected: ${task_id}` : `error: ${r.error}`);
  refresh();
});
document.getElementById("listDir").addEventListener("click", async () => {
  const p = document.getElementById("dirPath").value;
  const j = await getJson(`/api/files?path=${encodeURIComponent(p)}`);
  setText("files", fmt(j));
});
document.getElementById("loadFile").addEventListener("click", async () => {
  const p = document.getElementById("filePath").value;
  const j = await getJson(`/api/file?path=${encodeURIComponent(p)}`);
  if (j.ok) document.getElementById("fileContent").value = j.content || "";
  else alert(`error: ${j.error}`);
});
document.getElementById("saveFile").addEventListener("click", async () => {
  const path = document.getElementById("filePath").value;
  const content = document.getElementById("fileContent").value;
  const j = await postJson("/api/file", { path, content });
  alert(j.ok ? `saved: ${j.path}` : `error: ${j.error}`);
});
document.getElementById("saveTuning").addEventListener("click", async () => {
  const r = await postJson("/api/action", { action: "set_tuning", ...readTuningForm() });
  alert(r.ok ? "tuning saved" : `error: ${r.error}`);
  if (r.ok) setText("tuningOut", fmt(r.tuning || {}));
  refresh();
});
document.getElementById("loadTuning").addEventListener("click", async () => {
  const r = await getJson("/api/tuning");
  if (r.ok) {
    loadTuningForm(r.tuning || {});
    setText("tuningOut", fmt(r.tuning || {}));
  } else {
    alert(`error: ${r.error}`);
  }
});
refresh();
setInterval(refresh, 5000);
