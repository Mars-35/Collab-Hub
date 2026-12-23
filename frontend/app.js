const API = window.location.origin;

const PAGE_TITLES = {
  dashboard: ["Dashboard", "Real vector search, grounded RAG matching, and a LangGraph team-builder agent."],
  matchmaker: ["AI Matchmaker", "Compare RAG semantic matches or run the 4-node LangGraph team builder."],
  projects: ["Projects", "Create teams, join builds, and mark projects Completed to unlock endorsements."],
  endorsements: ["Verified Endorsements", "Proof-of-Work skill endorsements strictly locked until project completion."],
  recruiter: ["Recruiter Scout", "Discover verified builders with privacy-masked contact details."],
  messages: ["Workspace Messages", "Collaborate in real time with safety, spam, and prompt-injection guardrails."],
};

let state = {
  token: localStorage.getItem("collabhub_token") || "",
  user: null,
  students: [],
  projects: [],
};

const $ = (id) => document.getElementById(id);

function esc(value) {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function parseSkills(raw) {
  return raw
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
}

let toastTimer;
function showToast(msg, isError = false) {
  const el = $("toast");
  el.textContent = msg;
  el.classList.toggle("error", isError);
  el.classList.remove("hidden");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.add("hidden"), 4500);
}

async function apiFetch(path, options = {}) {
  const headers = { ...(options.headers || {}) };
  if (options.body && !(options.body instanceof FormData) && !("Content-Type" in headers)) {
    headers["Content-Type"] = "application/json";
  }
  if (state.token) {
    headers["Authorization"] = `Bearer ${state.token}`;
  }
  const res = await fetch(`${API}${path}`, { ...options, headers });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.detail || `Request failed (${res.status})`);
  }
  return data;
}

/* ---- Auth UI ---- */
function updateAuthUI() {
  const loggedIn = Boolean(state.user);
  $("user-box").classList.toggle("hidden", !loggedIn);
  $("open-auth-btn").classList.toggle("hidden", loggedIn);
  if (loggedIn) {
    $("sidebar-user-name").textContent = state.user.full_name;
    $("sidebar-user-role").textContent = `${state.user.role} · ${state.user.university}`;
  }
}

async function hydrateUser() {
  if (!state.token) {
    state.user = null;
    updateAuthUI();
    return;
  }
  try {
    state.user = await apiFetch("/api/auth/me");
  } catch {
    state.token = "";
    state.user = null;
    localStorage.removeItem("collabhub_token");
  }
  updateAuthUI();
}

function saveSession(tokenResponse) {
  state.token = tokenResponse.access_token;
  state.user = tokenResponse.user;
  localStorage.setItem("collabhub_token", state.token);
  updateAuthUI();
  $("auth-modal").classList.add("hidden");
  showToast(`Welcome, ${state.user.full_name}!`);
  loadEndorsements();
}

/* ---- Navigation ---- */
function switchView(view) {
  document.querySelectorAll(".view").forEach((s) => s.classList.add("hidden"));
  $(`view-${view}`).classList.remove("hidden");
  document.querySelectorAll(".nav-btn").forEach((b) => {
    b.classList.toggle("active", b.dataset.view === view);
  });
  const [title, sub] = PAGE_TITLES[view] || ["CollabHub", ""];
  $("page-title").textContent = title;
  $("page-subtitle").textContent = sub;

  if (view === "dashboard") loadDashboard();
  if (view === "projects") loadProjects();
  if (view === "endorsements") loadEndorsements();
  if (view === "recruiter") loadRecruiterScout();
  if (view === "messages") loadMessages();
}

/* ---- Dashboard ---- */
async function loadDashboard() {
  try {
    const [students, projects, scout] = await Promise.all([
      apiFetch("/api/users"),
      apiFetch("/api/projects"),
      apiFetch("/api/recruiter/scout?min_endorsements=1"),
    ]);
    state.students = students;
    state.projects = projects;
    $("stat-students").textContent = students.length;
    $("stat-projects").textContent = projects.length;
    $("stat-completed").textContent = projects.filter((p) => p.status === "Completed").length;

    const topEl = $("top-builders");
    if (!scout.length) {
      topEl.innerHTML = `<p class="muted">No verified endorsements yet.</p>`;
      return;
    }
    topEl.innerHTML = scout
      .slice(0, 4)
      .map(
        (c) => `
      <div class="list-row">
        <div>
          <div class="item-title">${esc(c.full_name)}</div>
          <div class="item-sub">${esc(c.major)} · ${esc(c.university)}</div>
        </div>
        <span class="score-pill">${c.verified_endorsements} endorsed</span>
      </div>`
      )
      .join("");
  } catch (err) {
    showToast(err.message, true);
  }
}

/* ---- RAG Matchmaker ---- */
async function runRagMatch(e) {
  e.preventDefault();
  const btn = $("rag-submit-btn");
  btn.disabled = true;
  btn.textContent = "Searching vectors…";
  try {
    const res = await apiFetch("/api/matchmaker/recommend", {
      method: "POST",
      body: JSON.stringify({
        project_description: $("rag-desc").value,
        required_skills: parseSkills($("rag-skills").value),
        top_k: Number($("rag-topk").value) || 5,
        use_llm: $("rag-use-llm").checked,
      }),
    });
    const meta = $("rag-meta");
    meta.classList.remove("hidden");
    meta.textContent = `${res.search_method} · ${res.vector_dim}-D · ${res.query_latency_ms} ms · LLM: ${
      res.llm_used ? "Active" : "Fallback"
    }${res.rag_notes ? " — " + res.rag_notes : ""}`;

    $("rag-results").innerHTML = res.matches
      .map(
        (m) => `
      <div class="item-card">
        <div class="item-head">
          <div>
            <div class="item-title">${esc(m.full_name)}</div>
            <div class="item-sub">${esc(m.suggested_role)} · ${esc(m.university)}</div>
          </div>
          <span class="score-pill">${Math.round(m.similarity_score * 100)}%</span>
        </div>
        <p class="muted" style="margin:4px 0;">${esc(m.explanation)}</p>
        <div class="tags">
          ${m.skills.map((s) => `<span class="tag">${esc(s)}</span>`).join("")}
        </div>
        ${
          m.verified_endorsements.length
            ? `<div class="tags">${m.verified_endorsements
                .map((s) => `<span class="tag tag-ok">✓ ${esc(s)}</span>`)
                .join("")}</div>`
            : ""
        }
        ${
          m.skill_gaps.length
            ? `<div class="tags">${m.skill_gaps
                .map((s) => `<span class="tag tag-warn">Gap: ${esc(s)}</span>`)
                .join("")}</div>`
            : ""
        }
      </div>`
      )
      .join("");
  } catch (err) {
    showToast(err.message, true);
  } finally {
    btn.disabled = false;
    btn.textContent = "Find Best Teammates";
  }
}

/* ---- LangGraph Team Builder Agent ---- */
async function runTeamAgent(e) {
  e.preventDefault();
  const btn = $("agent-submit-btn");
  btn.disabled = true;
  btn.textContent = "Running agent graph…";
  try {
    const res = await apiFetch("/api/matchmaker/build-team", {
      method: "POST",
      body: JSON.stringify({
        project_description: $("agent-desc").value,
        team_size: Number($("agent-size").value) || 3,
        preferred_skills: parseSkills($("agent-skills").value),
      }),
    });
    $("agent-output").classList.remove("hidden");
    $("agent-trace").innerHTML = res.agent_trace.map((step) => `<li>${esc(step)}</li>`).join("");
    $("agent-badges").innerHTML = `
      <span class="tag tag-ok">Latency: ${res.latency_ms} ms</span>
      <span class="tag ${res.retried ? "tag-warn" : "tag-ok"}">${res.retried ? "Retried (Broadened)" : "First Pass"}</span>
      <span class="tag">${res.llm_used ? "LLM: Active" : "LLM: Heuristic Fallback"}</span>
      <span class="tag ${res.grounded ? "tag-ok" : "tag-warn"}">${res.grounded ? "Guardrail: Grounded" : "Guardrail: Fallback Used"}</span>
    `;
    $("agent-team").innerHTML = res.team
      .map(
        (m) => `
      <div class="item-card">
        <div class="item-head">
          <div>
            <div class="item-title">${esc(m.full_name)}</div>
            <div class="item-sub">${esc(m.role)} · ${esc(m.availability)}</div>
          </div>
          <span class="score-pill">${Math.round(m.match_score * 100)}%</span>
        </div>
        <p class="muted" style="margin:4px 0;">${esc(m.reason)}</p>
        <div class="tags">
          ${m.skills.map((s) => `<span class="tag">${esc(s)}</span>`).join("")}
        </div>
        ${
          m.verified_endorsements.length
            ? `<div class="tags">${m.verified_endorsements
                .map((s) => `<span class="tag tag-ok">✓ ${esc(s)}</span>`)
                .join("")}</div>`
            : ""
        }
      </div>`
      )
      .join("");
    $("agent-gaps").innerHTML = res.overall_skill_gaps.length
      ? res.overall_skill_gaps.map((g) => `<span class="tag tag-warn">${esc(g)}</span>`).join("")
      : `<span class="tag tag-ok">All requested skills covered!</span>`;
    $("agent-invite").textContent = res.draft_invite_message;
  } catch (err) {
    showToast(err.message, true);
  } finally {
    btn.disabled = false;
    btn.textContent = "Build Team with Agent";
  }
}

/* ---- Projects ---- */
async function loadProjects() {
  try {
    const status = $("proj-filter-status").value;
    const qs = status ? `?status=${encodeURIComponent(status)}` : "";
    const projects = await apiFetch(`/api/projects${qs}`);
    state.projects = projects;
    $("projects-list").innerHTML = projects.length
      ? projects
          .map((p) => {
            const isCreator = state.user && state.user.id === p.creator_id;
            const isMember = state.user && p.members.includes(state.user.id);
            const cls = `status-${p.status.replaceAll(" ", "-")}`;
            return `
          <div class="item-card">
            <div class="item-head">
              <div>
                <div class="item-title">${esc(p.title)}</div>
                <div class="item-sub">${esc(p.domain)} · by ${esc(p.creator_name)}</div>
              </div>
              <span class="status-pill ${cls}">${esc(p.status)}</span>
            </div>
            <p class="muted" style="margin:4px 0;">${esc(p.description)}</p>
            <div class="tags">${p.required_skills.map((s) => `<span class="tag">${esc(s)}</span>`).join("")}</div>
            <div class="item-sub">Team: ${p.current_team}/${p.team_size}</div>
            <div class="action-row">
              ${p.requested ? `<span class="muted">Request sent</span>` : ""}
              ${(p.pending || []).map((r) => `<span>${esc(r.full_name)} <button class="btn btn-secondary btn-sm" data-project="${p.id}" data-user="${r.user_id}" data-approve="true">Approve</button> <button class="btn btn-secondary btn-sm" data-project="${p.id}" data-user="${r.user_id}" data-approve="false">Decline</button></span>`).join("")}
              ${
                !isMember && !p.requested && p.current_team < p.team_size
                  ? `<button class="btn btn-secondary btn-sm" data-join="${p.id}">Request to join</button>`
                  : ""
              }
              ${
                isCreator
                  ? `<select class="inline-select" data-status-proj="${p.id}">
                      ${["Recruiting", "In Progress", "Completed"]
                        .map((st) => `<option ${p.status === st ? "selected" : ""}>${st}</option>`)
                        .join("")}
                    </select>`
                  : ""
              }
            </div>
          </div>`;
          })
          .join("")
      : `<p class="muted">No projects found.</p>`;
  } catch (err) {
    showToast(err.message, true);
  }
}

/* ---- Endorsements ---- */
async function loadEndorsements() {
  try {
    const [projects, students] = await Promise.all([
      apiFetch("/api/projects?status=Completed"),
      apiFetch("/api/users"),
    ]);
    $("end-project").innerHTML = projects.length
      ? projects.map((p) => `<option value="${p.id}">${esc(p.title)}</option>`).join("")
      : `<option value="">No completed projects yet</option>`;
    $("end-recipient").innerHTML = students
      .map((s) => `<option value="${s.id}">${esc(s.full_name)} (${esc(s.university)})</option>`)
      .join("");

    const listEl = $("my-endorsements");
    if (!state.user) {
      listEl.innerHTML = `<p class="muted">Sign in to view your received endorsements.</p>`;
      return;
    }
    const mine = await apiFetch(`/api/endorsements/user/${state.user.id}`);
    listEl.innerHTML = mine.length
      ? mine
          .map(
            (e) => `
        <div class="list-row">
          <div>
            <div class="item-title">✓ ${esc(e.skill_endorsed)}</div>
            <div class="item-sub">From ${esc(e.endorser_name)} · Project #${e.project_id}</div>
            <p class="muted" style="margin:4px 0 0;">${esc(e.comment)}</p>
          </div>
        </div>`
          )
          .join("")
      : `<p class="muted">No verified endorsements yet.</p>`;
  } catch (err) {
    showToast(err.message, true);
  }
}

/* ---- Recruiter Scout ---- */
async function loadRecruiterScout() {
  try {
    const skill = $("scout-skill").value.trim();
    const minEnd = Number($("scout-min-end").value) || 0;
    const params = new URLSearchParams({ min_endorsements: String(minEnd) });
    if (skill) params.set("skill", skill);
    const rows = await apiFetch(`/api/recruiter/scout?${params.toString()}`);
    $("scout-tbody").innerHTML = rows.length
      ? rows
          .map(
            (c) => `
        <tr>
          <td><strong>${esc(c.full_name)}</strong><div class="item-sub">${esc(c.major)}</div></td>
          <td class="item-sub">${esc(c.email)}</td>
          <td>${esc(c.university)}</td>
          <td><div class="tags">${c.skills.slice(0, 4).map((s) => `<span class="tag">${esc(s)}</span>`).join("")}</div></td>
          <td><span class="tag tag-ok">${c.verified_endorsements}</span></td>
          <td>${c.completed_projects}</td>
          <td>${c.success_rate}%</td>
        </tr>`
          )
          .join("")
      : `<tr><td colspan="7" class="muted">No matching candidates.</td></tr>`;
  } catch (err) {
    showToast(err.message, true);
  }
}

/* ---- Messaging ---- */
async function loadMessages() {
  try {
    const msgs = await apiFetch("/api/messages");
    const box = $("messages-list");
    box.innerHTML = msgs.length
      ? msgs
          .map(
            (m) => `
        <div class="chat-msg">
          <div class="item-head">
            <strong>${esc(m.sender_name)}</strong>
            <span class="item-sub">${esc((m.created_at || "").slice(0, 16).replace("T", " "))}</span>
          </div>
          <p style="margin:4px 0 0;font-size:14px;">${esc(m.content)}</p>
          ${(m.links || [])
            .map((l) => `<a href="${esc(l)}" target="_blank" rel="noopener">${esc(l)}</a>`)
            .join("")}
        </div>`
          )
          .join("")
      : `<p class="muted">No messages yet.</p>`;
    box.scrollTop = box.scrollHeight;
  } catch (err) {
    showToast(err.message, true);
  }
}

/* ---- Event Listeners ---- */
document.querySelectorAll(".nav-btn").forEach((btn) =>
  btn.addEventListener("click", () => switchView(btn.dataset.view))
);
document.querySelectorAll("[data-jump]").forEach((btn) =>
  btn.addEventListener("click", () => switchView(btn.dataset.jump))
);

document.querySelectorAll("[data-mode]").forEach((btn) =>
  btn.addEventListener("click", () => {
    document.querySelectorAll("[data-mode]").forEach((b) => b.classList.remove("active"));
    btn.classList.add("active");
    $("panel-rag").classList.toggle("hidden", btn.dataset.mode !== "rag");
    $("panel-agent").classList.toggle("hidden", btn.dataset.mode !== "agent");
  })
);

document.querySelectorAll("[data-auth]").forEach((btn) =>
  btn.addEventListener("click", () => {
    document.querySelectorAll("[data-auth]").forEach((b) => b.classList.remove("active"));
    btn.classList.add("active");
    const isLogin = btn.dataset.auth === "login";
    $("auth-modal-title").textContent = isLogin ? "Sign In" : "Create Account";
    $("login-form").classList.toggle("hidden", !isLogin);
    $("register-form").classList.toggle("hidden", isLogin);
    $("auth-error").classList.add("hidden");
  })
);

$("open-auth-btn").addEventListener("click", () => $("auth-modal").classList.remove("hidden"));
$("close-auth-btn").addEventListener("click", () => $("auth-modal").classList.add("hidden"));
$("logout-btn").addEventListener("click", () => {
  state.token = "";
  state.user = null;
  localStorage.removeItem("collabhub_token");
  updateAuthUI();
  showToast("Signed out.");
});

$("demo-student-btn").addEventListener("click", () => {
  $("login-email").value = "alex.chen@mit.edu";
  $("login-password").value = "password123";
});
$("demo-recruiter-btn").addEventListener("click", () => {
  $("login-email").value = "recruiter@techscout.com";
  $("login-password").value = "recruiter123";
});

$("login-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  $("auth-error").classList.add("hidden");
  try {
    const res = await apiFetch("/api/auth/login", {
      method: "POST",
      body: JSON.stringify({
        email: $("login-email").value,
        password: $("login-password").value,
      }),
    });
    saveSession(res);
  } catch (err) {
    $("auth-error").textContent = err.message;
    $("auth-error").classList.remove("hidden");
  }
});

$("register-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  $("auth-error").classList.add("hidden");
  try {
    const res = await apiFetch("/api/auth/register", {
      method: "POST",
      body: JSON.stringify({
        full_name: $("reg-name").value,
        role: $("reg-role").value,
        email: $("reg-email").value,
        password: $("reg-password").value,
        major: $("reg-major").value,
        university: $("reg-uni").value,
        skills: parseSkills($("reg-skills").value),
      }),
    });
    saveSession(res);
  } catch (err) {
    $("auth-error").textContent = err.message;
    $("auth-error").classList.remove("hidden");
  }
});

$("rag-form").addEventListener("submit", runRagMatch);
$("agent-form").addEventListener("submit", runTeamAgent);

$("copy-invite-btn").addEventListener("click", async () => {
  try {
    await navigator.clipboard.writeText($("agent-invite").textContent);
    showToast("Invite message copied!");
  } catch {
    showToast("Could not copy automatically.", true);
  }
});

$("proj-filter-status").addEventListener("change", loadProjects);

$("project-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  if (!state.token) {
    $("auth-modal").classList.remove("hidden");
    return;
  }
  try {
    await apiFetch("/api/projects", {
      method: "POST",
      body: JSON.stringify({
        title: $("proj-title").value,
        domain: $("proj-domain").value,
        team_size: Number($("proj-size").value) || 4,
        description: $("proj-desc").value,
        required_skills: parseSkills($("proj-skills").value),
      }),
    });
    e.target.reset();
    showToast("Project created!");
    loadProjects();
  } catch (err) {
    showToast(err.message, true);
  }
});

$("projects-list").addEventListener("click", async (e) => {
  const { approve, project, user } = e.target.dataset;
  if (approve) {
    try {
      await apiFetch(`/api/projects/${project}/requests/${user}?approve=${approve}`, { method: "POST" });
      loadProjects();
    } catch (err) {
      showToast(err.message, true);
    }
    return;
  }
  const joinId = e.target.dataset.join;
  if (!joinId) return;
  if (!state.token) {
    $("auth-modal").classList.remove("hidden");
    return;
  }
  try {
    await apiFetch(`/api/projects/${joinId}/join`, { method: "POST" });
    showToast("Request sent to the project creator.");
    loadProjects();
  } catch (err) {
    showToast(err.message, true);
  }
});

$("projects-list").addEventListener("change", async (e) => {
  const projId = e.target.dataset.statusProj;
  if (!projId) return;
  try {
    await apiFetch(`/api/projects/${projId}/status?status=${encodeURIComponent(e.target.value)}`, {
      method: "PUT",
    });
    showToast(`Project updated to ${e.target.value}`);
    loadProjects();
  } catch (err) {
    showToast(err.message, true);
  }
});

$("endorse-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  if (!state.token) {
    $("auth-modal").classList.remove("hidden");
    return;
  }
  try {
    await apiFetch("/api/endorsements", {
      method: "POST",
      body: JSON.stringify({
        project_id: Number($("end-project").value),
        recipient_id: Number($("end-recipient").value),
        skill_endorsed: $("end-skill").value,
        comment: $("end-comment").value,
      }),
    });
    e.target.reset();
    showToast("Verified endorsement submitted!");
    loadEndorsements();
  } catch (err) {
    showToast(err.message, true);
  }
});

$("scout-btn").addEventListener("click", loadRecruiterScout);

$("message-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  $("msg-error").classList.add("hidden");
  if (!state.token) {
    $("auth-modal").classList.remove("hidden");
    return;
  }
  try {
    await apiFetch("/api/messages", {
      method: "POST",
      body: JSON.stringify({ content: $("msg-input").value }),
    });
    $("msg-input").value = "";
    loadMessages();
  } catch (err) {
    $("msg-error").textContent = err.message;
    $("msg-error").classList.remove("hidden");
  }
});

(async () => {
  await hydrateUser();
  loadDashboard();
})();

/* ---- Teammate chatbot ---- */
const chatHistory = [];
function addChat(html, who) {
  const el = document.createElement("div");
  el.className = `chat-msg ${who}`;
  el.innerHTML = html;
  $("chat-log").append(el);
  el.scrollIntoView({ block: "nearest" });
}
$("chat-toggle").addEventListener("click", () => {
  $("chat-panel").classList.toggle("hidden");
  $("chat-input").focus();
});
$("chat-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  const message = $("chat-input").value.trim();
  if (!message) return;
  $("chat-input").value = "";
  addChat(esc(message), "me");
  try {
    const res = await apiFetch("/api/chat", {
      method: "POST",
      body: JSON.stringify({ message, history: chatHistory.slice(-4) }),
    });
    chatHistory.push(message);
    addChat(esc(res.reply) + res.matches.map((m) =>
      `<p><strong>${esc(m.full_name)}</strong>, ${esc(m.major)}, ${esc(m.university)} (${esc(m.availability)})<br>${esc(m.why)}${m.evidence ? `<br><small>${esc(m.evidence)}</small>` : ""}</p>`).join(""), "bot");
  } catch (err) {
    addChat(esc(err.message), "bot");
  }
});

$("resume-file").addEventListener("change", async (e) => {
  const file = e.target.files[0];
  if (!file) return;
  const body = new FormData();
  body.append("file", file);
  e.target.value = "";
  try {
    const { suggested } = await apiFetch("/api/resume", { method: "POST", body });
    const picked = prompt("Edit the skills to add to your profile (comma-separated)", suggested.join(", "));
    if (picked === null) return;
    await apiFetch("/api/resume/confirm", { method: "POST", body: JSON.stringify({ skills: parseSkills(picked) }) });
    addChat("Skills added to your profile.", "bot");
  } catch (err) {
    addChat(esc(err.message), "bot");
  }
});
