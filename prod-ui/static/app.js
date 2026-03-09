function fmt(x) {
  if (typeof x === "string") return x;
  return JSON.stringify(x, null, 2);
}

let promptIndex = {};
let promptMeta = {};
let selectedPromptPath = "";
let wizardIndex = 0;

const wizardSteps = [
  {
    title: "Intake verstehen",
    what: "Was passiert hier: Du definierst Auftrag, Repo und Ziel-Agent sauber, bevor Events erzeugt werden.",
    do: "Öffne Operations, setze Working Repo + Message, optional Correlation-ID, sende dann genau einen Auftrag.",
    expect: "Erwartung: Task Queue zeigt neuen Task, Correlation bekommt einen frischen Eintrag, keine sofortigen Fehler.",
    redflags: "Red Flag: Unklare Message ohne Ziel/Scope erzeugt Folgechaos und unklare Routing-Wege.",
    tab: "operations",
  },
  {
    title: "Observability baseline",
    what: "Prüfe zuerst ob Infrastruktur gesund ist, bevor du Logik debuggen willst.",
    do: "In Observability: Health, Session Locks/Queue, Agent Activity lesen.",
    expect: "Erwartung: overall=ok/warn, running/waiting nachvollziehbar, keine eskalierenden Lock-Staus.",
    redflags: "Red Flag: contention=critical oder lange Warteschlangen bei niedrigem Throughput.",
    tab: "observability",
  },
  {
    title: "Routing und Governance",
    what: "Jetzt klärst du, wer wem Events senden darf und ob manuelle Freigabe aktiv ist.",
    do: "In Operations: Governance lesen, Dispatch-Pause/Resume und Manual Approval bewusst setzen.",
    expect: "Erwartung: Route Matrix passt zum gewünschten Ablauf, keine unerlaubten Sender/Empfänger.",
    redflags: "Red Flag: Dispatch pausiert vergessen oder falsche Route führt zu 'nichts passiert' Symptomen.",
    tab: "operations",
  },
  {
    title: "Prompt Studio nutzen",
    what: "Prompts/Agent-Dateien sind die eigentliche Verhaltenssteuerung der Agents.",
    do: "Workspace -> Prompt Studio: Refresh Prompt List, Agent wählen, Datei laden, im Editor anpassen und speichern.",
    expect: "Erwartung: Datei lädt in Editor, Änderungen lassen sich reproduzierbar in neuem Replay testen.",
    redflags: "Red Flag: Dropdown leer -> erst Refresh drücken; falls weiter leer, API/allowed roots prüfen.",
    tab: "promptstudio",
  },
  {
    title: "Parameterisierung",
    what: "Mehr Durchsatz ist gut, aber nur mit kontrollierten Änderungen.",
    do: "In Parameterization genau einen Wert ändern (z.B. Global Parallel), speichern, dann Replay starten.",
    expect: "Erwartung: Queue/Health verändern sich erklärbar, nicht zufällig.",
    redflags: "Red Flag: mehrere Parameter gleichzeitig ändern macht Ursachenanalyse fast unmöglich.",
    tab: "tuning",
  },
  {
    title: "Verifizieren und dokumentieren",
    what: "Zum Schluss prüfst du ob Ergebnis stabil und nachvollziehbar ist.",
    do: "Observability + Correlation + Task Queue gegenlesen, dann Findings dokumentieren.",
    expect: "Erwartung: klare Spur pro Correlation-ID von UI-Aktion bis Agent-Ausführung.",
    redflags: "Red Flag: hohe Infra-Last mit niedriger Agent-Progression deutet auf Sättigung statt Logikfehler hin.",
    tab: "observability",
  },
];

function initTabs() {
  const buttons = Array.from(document.querySelectorAll(".tab-btn"));
  const panels = Array.from(document.querySelectorAll(".panel[data-tab]"));
  function activate(tab) {
    for (const b of buttons) {
      b.classList.toggle("is-active", b.dataset.tabTarget === tab);
    }
    for (const p of panels) {
      p.classList.toggle("is-hidden", p.dataset.tab !== tab);
    }
    try {
      localStorage.setItem("prodUiTab", tab);
    } catch {}
  }
  window.__setProdUiTab = activate;
  for (const b of buttons) {
    b.addEventListener("click", () => activate(b.dataset.tabTarget || "observability"));
  }
  let initial = "start";
  try {
    const saved = localStorage.getItem("prodUiTab");
    if (saved) initial = saved;
  } catch {}
  activate(initial);
  for (const jb of Array.from(document.querySelectorAll(".jump-btn[data-jump-tab]"))) {
    jb.addEventListener("click", () => activate(jb.dataset.jumpTab || "start"));
  }
}

function renderWizardStep() {
  const step = wizardSteps[wizardIndex] || wizardSteps[0];
  setText("wizardStepNum", `Step ${wizardIndex + 1}/${wizardSteps.length}`);
  setText("wizardStepTitle", step.title);
  setText("wizardStepWhat", `Was passiert: ${step.what}`);
  setText("wizardStepDo", `Was du tust: ${step.do}`);
  setText("wizardStepExpect", `Soll-Zustand: ${step.expect}`);
  setText("wizardStepRedflags", `Achte auf: ${step.redflags}`);
  for (const n of Array.from(document.querySelectorAll(".flow-node"))) {
    n.classList.toggle("is-active", Number(n.dataset.wizardStep || "-1") === wizardIndex);
  }
}

function initWizard() {
  const prev = document.getElementById("wizardPrev");
  const next = document.getElementById("wizardNext");
  const jump = document.getElementById("wizardJump");
  if (!prev || !next || !jump) return;
  prev.addEventListener("click", () => {
    wizardIndex = (wizardIndex - 1 + wizardSteps.length) % wizardSteps.length;
    renderWizardStep();
  });
  next.addEventListener("click", () => {
    wizardIndex = (wizardIndex + 1) % wizardSteps.length;
    renderWizardStep();
  });
  jump.addEventListener("click", () => {
    const target = wizardSteps[wizardIndex]?.tab || "start";
    if (window.__setProdUiTab) window.__setProdUiTab(target);
  });
  for (const node of Array.from(document.querySelectorAll(".flow-node"))) {
    node.addEventListener("click", () => {
      const idx = Number(node.dataset.wizardStep || wizardIndex);
      wizardIndex = Number.isFinite(idx) ? idx : wizardIndex;
      renderWizardStep();
      const target = node.dataset.jumpTab || wizardSteps[wizardIndex]?.tab || "start";
      if (window.__setProdUiTab) window.__setProdUiTab(target);
    });
  }
  renderWizardStep();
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

function loadWorkingRepoDefault(repoRoot) {
  const el = document.getElementById("workingRepo");
  if (!el) return;
  if (el.value) return;
  let saved = "";
  try {
    saved = localStorage.getItem("prodUiWorkingRepo") || "";
  } catch {}
  el.value = saved || repoRoot || "";
}

function saveWorkingRepoPreference() {
  const el = document.getElementById("workingRepo");
  if (!el) return;
  try {
    localStorage.setItem("prodUiWorkingRepo", el.value || "");
  } catch {}
}

function renderPromptSelectors() {
  const agentSel = document.getElementById("promptAgentSel");
  if (!agentSel) return;
  const normalized = {};
  for (const [k, v] of Object.entries(promptIndex || {})) {
    if (Array.isArray(v)) normalized[k] = v.filter((x) => typeof x === "string" && x.trim() !== "");
    else if (v && Array.isArray(v.files)) normalized[k] = v.files.filter((x) => typeof x === "string" && x.trim() !== "");
    else normalized[k] = [];
  }
  promptIndex = normalized;

  const currentAgent = agentSel.value;
  let agents = Object.keys(promptIndex).sort();
  if (agents.length === 0) {
    agents = ["__global__", "main", "triage", "control", "build", "verify", "ops", "archivist"];
    for (const a of agents) {
      if (!promptIndex[a]) promptIndex[a] = [];
    }
  }
  agentSel.innerHTML = "";
  for (const a of agents) {
    const opt = document.createElement("option");
    opt.value = a;
    opt.textContent = a;
    agentSel.appendChild(opt);
  }
  if (agents.includes(currentAgent)) agentSel.value = currentAgent;
  if (!agentSel.value && agents[0]) agentSel.value = agents[0];
  renderPromptFileList();
}

function filesForSelectedAgent() {
  const agentSel = document.getElementById("promptAgentSel");
  const agent = agentSel?.value || "";
  let files = promptIndex[agent] || [];
  if (files.length === 0) {
    const fallback = [];
    for (const arr of Object.values(promptIndex)) {
      if (!Array.isArray(arr)) continue;
      for (const f of arr) fallback.push(f);
    }
    files = Array.from(new Set(fallback)).slice(0, 200);
  }
  return files;
}

function renderPromptFileList() {
  const box = document.getElementById("promptFilesList");
  const sel = document.getElementById("promptFileSel");
  const agent = document.getElementById("promptAgentSel")?.value || "";
  const inline = document.getElementById("promptInlineContent");
  if (!sel || !box || !inline) return;
  const files = filesForSelectedAgent();
  if (!selectedPromptPath || !files.includes(selectedPromptPath)) {
    selectedPromptPath = files[0] || "";
  }
  box.innerHTML = "";
  sel.innerHTML = "";
  if (files.length === 0) {
    const o = document.createElement("option");
    o.value = "";
    o.textContent = "(no prompt files found)";
    sel.appendChild(o);
    inline.value = "";
    inline.style.display = "none";
    const p = document.createElement("div");
    p.className = "panel-note";
    p.textContent = "No prompt/config files found for this agent.";
    box.appendChild(p);
  } else {
    for (const f of files) {
      const o = document.createElement("option");
      o.value = f;
      o.textContent = f;
      sel.appendChild(o);

      const b = document.createElement("button");
      b.className = `prompt-file-item${f === selectedPromptPath ? " is-active" : ""}`;
      b.textContent = f.split("/").pop() || f;
      b.title = f;
      b.addEventListener("click", async () => {
        selectedPromptPath = f;
        sel.value = f;
        renderPromptFileList();
        await loadSelectedPromptFile(false);
      });
      box.appendChild(b);
    }
    sel.value = selectedPromptPath;
  }
  setText("promptInfo", `agent=${agent || "-"} files=${files.length} selected=${selectedPromptPath || "-"}`);
}

async function loadSelectedPromptFile(openWorkspaceEditor = false) {
  const sel = document.getElementById("promptFileSel");
  const path = sel?.value || selectedPromptPath || "";
  if (!path || path === "(no prompt files found)") {
    setText("promptInfo", "no prompt file selected");
    return;
  }
  selectedPromptPath = path;
  const j = await getJson(`/api/file?path=${encodeURIComponent(path)}`);
  if (!j.ok) {
    setText("promptInfo", `load failed: ${j.error || "unknown error"}`);
    return;
  }
  const content = j.content || "";
  const inline = document.getElementById("promptInlineContent");
  inline.value = content;
  inline.style.display = "block";
  if (openWorkspaceEditor) {
    document.getElementById("filePath").value = j.path;
    document.getElementById("fileContent").value = content;
    if (window.__setProdUiTab) window.__setProdUiTab("workspace");
    document.getElementById("fileContent").focus();
  }
  setText("promptInfo", `loaded: ${j.path} (${content.length} chars)`);
}

async function saveSelectedPromptInline() {
  const sel = document.getElementById("promptFileSel");
  const path = sel?.value || selectedPromptPath || "";
  if (!path || path === "(no prompt files found)") {
    setText("promptInfo", "no prompt file selected");
    return;
  }
  const content = document.getElementById("promptInlineContent").value || "";
  const r = await postJson("/api/file", { path, content });
  if (!r.ok) {
    setText("promptInfo", `save failed: ${r.error || "unknown error"}`);
    return;
  }
  setText("promptInfo", `saved: ${r.path} (${r.bytes} bytes)`);
}

async function refreshPromptIndex() {
  try {
    const res = await getJson("/api/prompts");
    if (!res.ok) {
      setText("promptInfo", `error: ${res.error || "failed to load prompts"}\nTipp: Falls API token aktiv ist, oben den gleichen Token eintragen.`);
      renderPromptSelectors();
      return;
    }
    promptMeta = {
      base: res.prompts?.base || "",
      hub_base: res.prompts?.hub_base || "",
    };
    promptIndex = res.prompts?.agents || {};
    renderPromptSelectors();
    await loadSelectedPromptFile(false);
    const hasGlobal = Object.prototype.hasOwnProperty.call(promptIndex, "__global__");
    if (hasGlobal) {
      setText("promptInfo", `${document.getElementById("promptInfo").textContent}\nHinweis: __global__ enthält z.B. openclaw.json`);
    }
    if (promptMeta.hub_base) {
      setText("promptSyncInfo", `Prompt Hub: ${promptMeta.hub_base}\nRuntime Base: ${promptMeta.base || "-"}`);
    }
    await refreshPromptVersions();
  } catch (e) {
    setText("promptInfo", `error: ${String(e)}\nFallback-Liste aktiv. Prüfe ob der Prod-UI Server läuft.`);
    renderPromptSelectors();
  }
}

async function promptSync(op, agent) {
  const payload = { op };
  if (agent) payload.agent = agent;
  const r = await postJson("/api/prompt-sync", payload);
  if (!r.ok) {
    setText("promptSyncInfo", `sync error: ${r.error || "unknown"}`);
    return r;
  }
  if (op === "sync_all") {
    const okCount = r.ok_count ?? 0;
    const total = r.total ?? 0;
    setText("promptSyncInfo", `sync_all done: ${okCount}/${total} ok`);
  } else {
    setText(
      "promptSyncInfo",
      `${op} done for ${r.agent || agent}: copied=${r.copied ?? "-"} runtime=${r.runtime_dir || "-"} hub=${r.hub_dir || "-"}`,
    );
  }
  await refreshPromptIndex();
  return r;
}

async function refreshPromptVersions() {
  const agent = document.getElementById("promptAgentSel")?.value || "";
  const sel = document.getElementById("promptVersionSel");
  if (!agent || !sel) return;
  try {
    const r = await getJson(`/api/prompt-versions?agent=${encodeURIComponent(agent)}`);
    const versions = r.versions || [];
    sel.innerHTML = "";
    if (!versions.length) {
      const o = document.createElement("option");
      o.value = "";
      o.textContent = "(no snapshots yet)";
      sel.appendChild(o);
      return;
    }
    for (const v of versions) {
      const o = document.createElement("option");
      o.value = v.version_id;
      const d = new Date((v.created_at || 0) * 1000).toLocaleString();
      o.textContent = `${v.version_id} | ${d} | files=${v.file_count}${v.note ? ` | ${v.note}` : ""}`;
      sel.appendChild(o);
    }
  } catch {
    sel.innerHTML = "";
    const o = document.createElement("option");
    o.value = "";
    o.textContent = "(snapshot API not reachable)";
    sel.appendChild(o);
  }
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

function activityText(a, agentFilter) {
  if (!a) return "no activity data";
  const lines = [];
  lines.push(`running_ui_tasks=${a.running_task_count}`);
  lines.push("");
  const agents = a.agents || {};
  for (const name of Object.keys(agents).sort()) {
    if (agentFilter && name !== agentFilter) continue;
    const it = agents[name] || {};
    lines.push(`[${name}] locks=${it.lock_files || 0} running_tasks=${(it.running_tasks || []).length}`);
    if (it.latest_session_file) lines.push(` latest_session=${it.latest_session_file}`);
    for (const t of it.running_tasks || []) {
      lines.push(`  task id=${t.id} label=${t.label}`);
    }
    if (it.latest_session_tail && it.latest_session_tail.length) {
      lines.push("  recent_session_lines:");
      for (const l of it.latest_session_tail) lines.push(`    ${l}`);
    }
    lines.push("");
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
    const quickStatus = [
      `Health: ${health.health?.overall_status || "n/a"} (infra=${health.health?.infra?.status || "n/a"}, contention=${health.health?.contention?.status || "n/a"})`,
      `Live: running=${health.health?.infra?.running_requests ?? "-"} waiting=${health.health?.infra?.waiting_requests ?? "-"} kv=${health.health?.infra?.kv_cache_pct ?? "-"}%`,
      `Correlation: ${corr.correlation?.latest?.correlation_id || "none"}`,
      "Wizard-Regel: Immer erst beobachten, dann steuern, dann tunen.",
    ].join("\n");
    setText("startTips", quickStatus);
    const act = await getJson("/api/agent-activity");
    const selectedAgent = document.getElementById("activityAgentSel")?.value || "";
    setText("agentActivity", activityText(act.activity, selectedAgent));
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
    loadWorkingRepoDefault(s.repo_root || "");
    if (!document.getElementById("dirPath").value) {
      document.getElementById("dirPath").value = document.getElementById("workingRepo")?.value || s.repo_root || "";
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
  const events_dir = document.getElementById("replayEventsDir").value || "/tmp/mini-usecases";
  const prompt_sync_on_replay = !!document.getElementById("promptSyncOnReplay")?.checked;
  const prompt_sync_agents_raw = (document.getElementById("promptSyncAgents")?.value || "all").trim();
  const r = await postJson("/api/action", {
    action: "bridge_replay",
    events_dir,
    execute: true,
    local: true,
    correlation_id: document.getElementById("actionCorrId").value || undefined,
    tuning: t,
    replay_timeout_seconds: t.replay_timeout_seconds,
    replay_max_retries: t.replay_max_retries,
    replay_retry_backoff_ms: t.replay_retry_backoff_ms,
    replay_retry_max_backoff_ms: t.replay_retry_max_backoff_ms,
    replay_retry_jitter_ms: t.replay_retry_jitter_ms,
    prompt_sync_on_replay,
    prompt_sync_agents: prompt_sync_agents_raw,
  });
  alert(r.ok ? `queued: ${r.task?.id}` : `error: ${r.error}`);
  if (r.ok && r.correlation_id) document.getElementById("actionCorrId").value = r.correlation_id;
  refresh();
});
document.getElementById("repoStatus").addEventListener("click", async () => {
  const repo = document.getElementById("workingRepo").value || undefined;
  const r = await postJson("/api/action", { action: "repo_status", repo });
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
  saveWorkingRepoPreference();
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
document.getElementById("workingRepo").addEventListener("change", () => {
  saveWorkingRepoPreference();
});
document.getElementById("goPromptStudio").addEventListener("click", () => {
  if (window.__setProdUiTab) window.__setProdUiTab("promptstudio");
  const el = document.getElementById("promptAgentSel");
  if (el) el.focus();
});
document.getElementById("activityRefresh").addEventListener("click", refresh);
document.getElementById("activityAgentSel").addEventListener("change", refresh);
document.getElementById("promptRefresh").addEventListener("click", refreshPromptIndex);
document.getElementById("promptAgentSel").addEventListener("change", async () => {
  renderPromptFileList();
  // Keep content hidden until user explicitly picks a file.
  document.getElementById("promptInlineContent").value = "";
  document.getElementById("promptInlineContent").style.display = "none";
  await refreshPromptVersions();
});
document.getElementById("promptOpenSelected").addEventListener("click", async () => {
  await loadSelectedPromptFile(true);
});
document.getElementById("promptFileSel").addEventListener("change", async () => {
  selectedPromptPath = document.getElementById("promptFileSel").value || "";
  renderPromptFileList();
  await loadSelectedPromptFile(false);
});
document.getElementById("promptSaveInline").addEventListener("click", async () => {
  await saveSelectedPromptInline();
});
document.getElementById("promptSnapshot").addEventListener("click", async () => {
  const agent = document.getElementById("promptAgentSel").value || "";
  if (!agent) {
    alert("select an agent first");
    return;
  }
  const note = document.getElementById("promptVersionNote").value || "";
  const r = await postJson("/api/prompt-versions", { op: "create", agent, note });
  if (!r.ok) {
    alert(`snapshot failed: ${r.error}`);
    return;
  }
  await refreshPromptVersions();
  setText("promptInfo", `snapshot created: ${r.version_id} (files=${r.file_count})`);
});
document.getElementById("promptRestore").addEventListener("click", async () => {
  const agent = document.getElementById("promptAgentSel").value || "";
  const version_id = document.getElementById("promptVersionSel").value || "";
  if (!agent || !version_id) {
    alert("select agent + snapshot first");
    return;
  }
  const ok = confirm(`Restore snapshot ${version_id} for agent ${agent}? This overwrites current prompt/config files.`);
  if (!ok) return;
  const r = await postJson("/api/prompt-versions", { op: "restore", agent, version_id });
  if (!r.ok) {
    alert(`restore failed: ${r.error}`);
    return;
  }
  await refreshPromptIndex();
  setText("promptInfo", `restored: ${r.version_id} written=${r.written} skipped=${r.skipped}`);
});
initTabs();
initWizard();
renderPromptSelectors();
refreshPromptIndex();
refresh();
setInterval(refresh, 5000);
