const API = window.location.origin;

const PAGE_TITLES = {
  dashboard: ["Dashboard", "Discover teammates, ship real projects, and earn verified skill endorsements."],
  matchmaker: ["Find Teammates", "Pick individual matches or let CollabHub assemble your whole team."],
  projects: ["Projects", "Create teams, join builds, and mark projects Completed to unlock endorsements."],
  endorsements: ["Verified Endorsements", "Proof-of-Work skill endorsements strictly locked until project completion."],
  leaderboard: ["Leaderboard", "Top builders ranked by completed projects and verified peer endorsements."],
  recruiter: ["Recruiter Scout", "Discover verified builders with privacy-masked contact details."],
  messages: ["Workspace Messages", "Connect with your team in a safe, moderated workspace."],
  assistant: ["AI Assistant", "Live streaming chat powered by any API key and model you choose."],
};

let state = {
  token: localStorage.getItem("collabhub_token") || "",
  user: null,
  students: [],
  projects: [],
  lastAgentTeam: [],
  lastAgentInvite: "",
  notifications: [],
  notifFilter: "all",
  inviteTarget: null,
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

function initials(name) {
  return String(name || "?")
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0].toUpperCase())
    .join("");
}

function avatarTone(seed) {
  const tones = ["gold", "cyan", "violet", "green"];
  const n = String(seed || "").split("").reduce((acc, ch) => acc + ch.charCodeAt(0), 0);
  return tones[n % tones.length];
}

function avatarHtml(name, small = false) {
  return `<div class="avatar ${small ? "avatar--sm" : ""} avatar--${avatarTone(name)}">${esc(initials(name))}</div>`;
}

const ROLE_LABELS = {
  student: "Student",
  graduate: "Recent Graduate",
  job_seeker: "Job Seeker",
  professional: "Professional",
  user: "User",
  builder: "Builder",
  recruiter: "Recruiter",
};

function roleLabel(role) {
  const key = String(role || "builder").toLowerCase();
  return ROLE_LABELS[key] || role;
}

async function openProfileModal(userId) {
  if (!userId) return;
  try {
    const [u, endorsements] = await Promise.all([
      apiFetch(`/api/users/${userId}`),
      apiFetch(`/api/endorsements/user/${userId}`),
    ]);
    const av = $("prof-avatar");
    av.textContent = initials(u.full_name);
    av.className = `avatar avatar--${avatarTone(u.full_name)}`;
    $("prof-name").textContent = u.full_name;
    const roleKey = String(u.role || "builder").toLowerCase();
    const badge = $("prof-role-badge");
    badge.textContent = roleLabel(roleKey);
    badge.className = `role-badge role-badge--${roleKey}`;
    $("prof-sub").textContent = `${u.major || "General"} · ${u.university || "Independent"}`;
    $("prof-availability").textContent = u.availability || "Available";
    // Mask email for privacy in the profile card
    const email = String(u.email || "");
    if (email.includes("@")) {
      const [local, dom] = email.split("@");
      $("prof-email").textContent = `${local.slice(0, 2)}***@${dom}`;
    } else {
      $("prof-email").textContent = "";
    }
    $("prof-bio").textContent = u.bio || "No bio added yet.";
    $("prof-skills").innerHTML = (u.skills || []).length
      ? u.skills.map((s) => `<span class="tag">${esc(s)}</span>`).join("")
      : `<span class="muted">No skills listed yet.</span>`;
    $("prof-interests").innerHTML = (u.interests || []).length
      ? u.interests.map((i) => `<span class="tag tag-ok">${esc(i)}</span>`).join("")
      : `<span class="muted">No interests added yet.</span>`;
    $("prof-endorsements").innerHTML = endorsements.length
      ? endorsements
        .map(
          (e) => `
          <div class="list-row">
            <div>
              <div class="item-title">✓ ${esc(e.skill_endorsed)}</div>
              <div class="item-sub">From ${esc(e.endorser_name)}</div>
              ${e.comment ? `<p class="muted" style="margin:4px 0 0;">${esc(e.comment)}</p>` : ""}
            </div>
          </div>`
        )
        .join("")
      : `<p class="muted" style="margin:0;">No verified endorsements yet.</p>`;
    const isSelf = Boolean(state.user && Number(state.user.id) === Number(u.id));
    $("prof-edit-btn").classList.toggle("hidden", !isSelf);
    $("profile-modal").classList.remove("hidden");
  } catch (err) {
    showToast(err.message, true);
  }
}

function openEditProfileModal() {
  if (!state.user) {
    $("auth-modal").classList.remove("hidden");
    return;
  }
  const u = state.user;
  $("edit-profile-account").textContent = `${u.full_name} · ${roleLabel(u.role)} · ${u.email || ""}`;
  $("edit-major").value = u.major || "";
  $("edit-uni").value = u.university || "";
  const availSelect = $("edit-availability");
  const validOpts = Array.from(availSelect.options).map((o) => o.value);
  availSelect.value = validOpts.includes(u.availability) ? u.availability : "Available";
  $("edit-skills").value = (u.skills || []).join(", ");
  $("edit-interests").value = (u.interests || []).join(", ");
  $("edit-bio").value = u.bio || "";
  $("edit-profile-error").classList.add("hidden");
  $("edit-profile-modal").classList.remove("hidden");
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
    let msg = `Request failed (${res.status})`;
    if (typeof data.detail === "string") {
      msg = data.detail;
    } else if (Array.isArray(data.detail)) {
      msg = data.detail
        .map((d) => {
          const field = Array.isArray(d.loc) ? d.loc[d.loc.length - 1] : "";
          return field ? `${field}: ${d.msg}` : d.msg;
        })
        .join("; ");
    } else if (data.detail) {
      msg = JSON.stringify(data.detail);
    }
    throw new Error(msg);
  }
  return data;
}

/* ---- Auth UI ---- */
function updateAuthUI() {
  const loggedIn = Boolean(state.user);
  const isRecruiter = loggedIn && state.user.role === "recruiter";
  $("user-box").classList.toggle("hidden", !loggedIn);
  $("open-auth-btn").classList.toggle("hidden", loggedIn);

  // Recruiter Scout is only shown to recruiters; users see the Leaderboard instead.
  $("nav-recruiter").classList.toggle("hidden", !isRecruiter);
  $("nav-leaderboard").classList.toggle("hidden", isRecruiter);
  const dashLink = $("dash-view-all-btn");
  if (dashLink) {
    dashLink.dataset.jump = isRecruiter ? "recruiter" : "leaderboard";
    dashLink.textContent = isRecruiter ? "Open Recruiter Scout →" : "View leaderboard →";
  }

  if (loggedIn) {
    $("sidebar-user-name").textContent = state.user.full_name;
    $("sidebar-user-role").textContent = `${roleLabel(state.user.role)} · ${state.user.university}`;
    const av = $("sidebar-user-avatar");
    if (av) {
      av.textContent = initials(state.user.full_name);
      av.className = `avatar avatar--${avatarTone(state.user.full_name)}`;
    }
    loadNotifications();
  } else {
    state.notifications = [];
    renderNotifications(0);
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
  if (view === "leaderboard") loadLeaderboard();
  if (view === "recruiter") loadRecruiterScout();
  if (view === "messages") loadMessages();
  if (view === "assistant") {
    const iframe = $("assistant-iframe");
    if (iframe && !iframe.src && iframe.dataset.src) {
      iframe.src = iframe.dataset.src;
    }
  }
}

/* ---- Dashboard ---- */
async function loadDashboard() {
  try {
    const [students, projects, topBuilders] = await Promise.all([
      apiFetch("/api/users"),
      apiFetch("/api/projects"),
      apiFetch("/api/users/leaderboard?limit=4"),
    ]);
    state.students = students;
    state.projects = projects;
    $("stat-students").textContent = students.length;
    $("stat-projects").textContent = projects.length;
    $("stat-completed").textContent = projects.filter((p) => p.status === "Completed").length;

    const topEl = $("top-builders");
    if (!topBuilders.length) {
      topEl.innerHTML = `<p class="muted">No verified endorsements yet.</p>`;
      return;
    }
    topEl.innerHTML = topBuilders
      .slice(0, 4)
      .map(
        (c) => `
      <div class="list-row">
        <div class="person-head clickable-person" data-open-profile="${c.user_id}">
          ${avatarHtml(c.full_name, true)}
          <div>
            <div class="item-title">${esc(c.full_name)}</div>
            <div class="item-sub">${esc(c.major)} · ${esc(c.university)}</div>
          </div>
        </div>
        <span class="score-pill">${c.score} pts</span>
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
  btn.textContent = "Finding matches…";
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
    meta.textContent = `Showing top ${res.matches.length} teammate matches`;

    $("rag-results").innerHTML = res.matches
      .map(
        (m) => `
      <div class="item-card">
        <div class="item-head">
          <div class="person-head clickable-person" data-open-profile="${m.user_id}">
            ${avatarHtml(m.full_name)}
            <div>
              <div class="item-title">${esc(m.full_name)}</div>
              <div class="item-sub">${esc(m.suggested_role)} · ${esc(m.university)}</div>
            </div>
          </div>
          <span class="score-pill">${Math.round(m.similarity_score * 100)}%</span>
        </div>
        <p class="muted" style="margin:4px 0;">${esc(m.explanation)}</p>
        <div class="tags">
          ${m.skills.map((s) => `<span class="tag">${esc(s)}</span>`).join("")}
        </div>
        ${m.verified_endorsements.length
            ? `<div class="tags">${m.verified_endorsements
              .map((s) => `<span class="tag tag-ok">✓ ${esc(s)}</span>`)
              .join("")}</div>`
            : ""
          }
        ${m.skill_gaps.length
            ? `<div class="tags">${m.skill_gaps
              .map((s) => `<span class="tag tag-warn">Gap: ${esc(s)}</span>`)
              .join("")}</div>`
            : ""
          }
        <div class="card-actions">
          <button type="button" class="btn btn-secondary btn-sm" data-open-profile="${m.user_id}">View Profile</button>
          <button type="button" class="btn btn-primary btn-sm" data-invite-id="${m.user_id}" data-invite-name="${esc(m.full_name)}" data-invite-role="${esc(m.suggested_role)}">Send Invite</button>
        </div>
      </div>`
      )
      .join("");
  } catch (err) {
    showToast(err.message, true);
  } finally {
    btn.disabled = false;
    btn.textContent = "Find Matches";
  }
}

function friendlyTraceStep(raw) {
  const s = String(raw || "").toLowerCase();
  if (s.startsWith("parse_project")) return "Identified the key roles and skills your project needs";
  if (s.includes("broadened retry")) return "Expanded search to find additional strong candidates";
  if (s.startsWith("search_candidates")) return "Searched student profiles for the best skill overlap";
  if (s.startsWith("verify_and_rank")) return "Prioritized available teammates with verified endorsements";
  if (s.startsWith("draft_team_plan")) return "Balanced your team and drafted a ready-to-send invite";
  return raw;
}

/* ---- Auto Team Builder ---- */
async function runTeamAgent(e) {
  e.preventDefault();
  const btn = $("agent-submit-btn");
  btn.disabled = true;
  btn.textContent = "Building your team…";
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
    state.lastAgentTeam = res.team || [];
    state.lastAgentInvite = res.draft_invite_message || "";
    const invAllBtn = $("invite-team-btn");
    if (invAllBtn) {
      invAllBtn.textContent = "Invite Whole Team";
      invAllBtn.disabled = false;
    }
    $("agent-trace").innerHTML = res.agent_trace.map((step) => `<li>${esc(friendlyTraceStep(step))}</li>`).join("");
    $("agent-badges").innerHTML = `
      <span class="tag tag-ok">${res.team.length} Teammates Selected</span>
      <span class="tag ${res.retried ? "tag-warn" : "tag-ok"}">${res.retried ? "Expanded Search" : "Direct Match"}</span>
      <span class="tag tag-ok">${res.grounded ? "Profile Verified" : "Standard Summary"}</span>
    `;
    $("agent-team").innerHTML = res.team
      .map(
        (m) => `
      <div class="item-card">
        <div class="item-head">
          <div class="person-head clickable-person" data-open-profile="${m.user_id}">
            ${avatarHtml(m.full_name)}
            <div>
              <div class="item-title">${esc(m.full_name)}</div>
              <div class="item-sub">${esc(m.role)} · ${esc(m.availability)}</div>
            </div>
          </div>
          <span class="score-pill">${Math.round(m.match_score * 100)}%</span>
        </div>
        <p class="muted" style="margin:4px 0;">${esc(m.reason)}</p>
        <div class="tags">
          ${m.skills.map((s) => `<span class="tag">${esc(s)}</span>`).join("")}
        </div>
        ${m.verified_endorsements.length
            ? `<div class="tags">${m.verified_endorsements
              .map((s) => `<span class="tag tag-ok">✓ ${esc(s)}</span>`)
              .join("")}</div>`
            : ""
          }
        <div class="card-actions">
          <button type="button" class="btn btn-secondary btn-sm" data-open-profile="${m.user_id}">View Profile</button>
          <button type="button" class="btn btn-primary btn-sm" data-invite-id="${m.user_id}" data-invite-name="${esc(m.full_name)}" data-invite-role="${esc(m.role)}">Send Invite</button>
        </div>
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
    btn.textContent = "Build My Team";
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
          const pct = Math.min(100, Math.round((p.current_team / Math.max(p.team_size, 1)) * 100));
          return `
          <div class="item-card">
            <div class="item-head">
              <div>
                <div class="item-title">${esc(p.title)}</div>
                <div class="item-sub">${esc(p.domain)} · by ${esc(p.creator_name)}</div>
              </div>
              <span class="status-pill ${cls}">${esc(p.status)}</span>
            </div>
            <p class="muted" style="margin:2px 0;">${esc(p.description)}</p>
            <div class="tags">${p.required_skills.map((s) => `<span class="tag">${esc(s)}</span>`).join("")}</div>
            <div class="progress-wrap">
              <div class="progress-track"><div class="progress-fill ${p.status === "Completed" ? "progress-fill--ok" : ""}" style="width:${pct}%"></div></div>
              <span class="item-sub mono">${p.current_team}/${p.team_size}</span>
            </div>
            <div class="action-row">
              ${p.requested ? `<span class="tag tag-ok">Request sent</span>` : ""}
              ${(p.pending || []).map((r) => `<span class="req-chip">${esc(r.full_name)} <button class="btn btn-primary btn-sm" data-project="${p.id}" data-user="${r.user_id}" data-approve="true">Approve</button> <button class="btn btn-secondary btn-sm" data-project="${p.id}" data-user="${r.user_id}" data-approve="false">Decline</button></span>`).join("")}
              ${!isMember && !p.requested && p.current_team < p.team_size
              ? `<button class="btn btn-secondary btn-sm" data-join="${p.id}">Request to join</button>`
              : ""
            }
              ${isCreator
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

/* ---- Leaderboard ---- */
async function loadLeaderboard() {
  try {
    const rows = await apiFetch("/api/users/leaderboard?limit=25");
    const medals = ["🥇", "🥈", "🥉"];
    $("leaderboard-podium").innerHTML = rows
      .slice(0, 3)
      .map(
        (r, idx) => `
      <div class="podium-card podium-card--${idx + 1} clickable-person" data-open-profile="${r.user_id}">
        <div class="podium-medal">${medals[idx]}</div>
        ${avatarHtml(r.full_name)}
        <div class="item-title">${esc(r.full_name)}</div>
        <span class="role-badge role-badge--${esc(r.role)}">${esc(roleLabel(r.role))}</span>
        <div class="podium-score">${r.score} pts</div>
        <div class="item-sub">${r.completed_projects} completed · ${r.verified_endorsements} endorsed</div>
      </div>`
      )
      .join("");

    $("leaderboard-tbody").innerHTML = rows
      .map(
        (r) => `
      <tr>
        <td class="mono"><strong>#${r.rank}</strong></td>
        <td>
          <div class="person-head clickable-person" data-open-profile="${r.user_id}">
            ${avatarHtml(r.full_name, true)}
            <div>
              <strong>${esc(r.full_name)}</strong>
              <div class="item-sub">${esc(r.university)}</div>
            </div>
          </div>
        </td>
        <td><span class="role-badge role-badge--${esc(r.role)}">${esc(roleLabel(r.role))}</span></td>
        <td class="item-sub">${esc(r.major)}</td>
        <td class="mono">${r.completed_projects}</td>
        <td><span class="tag tag-ok">${r.verified_endorsements}</span></td>
        <td class="mono" style="color:#fde68a;font-weight:700;">${r.score}</td>
      </tr>`
      )
      .join("");
  } catch (err) {
    showToast(err.message, true);
  }
}

/* ---- Notifications & Invites ---- */
function renderNotifications(unreadCount = 0) {
  const badge = $("notif-badge");
  if (unreadCount > 0) {
    badge.textContent = unreadCount > 99 ? "99+" : String(unreadCount);
    badge.classList.remove("hidden");
  } else {
    badge.classList.add("hidden");
  }

  const list = $("notif-list");
  if (!state.user) {
    list.innerHTML = `<p class="muted" style="margin:12px 0;text-align:center;">Sign in to view notifications and invites.</p>`;
    return;
  }
  const filtered = state.notifications.filter((n) => {
    if (state.notifFilter === "all") return true;
    return n.notif_type === state.notifFilter;
  });
  if (!filtered.length) {
    list.innerHTML = `<p class="muted" style="margin:12px 0;text-align:center;">No notifications here yet.</p>`;
    return;
  }
  const typeLabel = {
    invite: ["Team Invite", "tag-ok"],
    project_match: ["Skill Match", ""],
    join_request: ["Join Request", ""],
    update: ["Update", ""],
  };
  list.innerHTML = filtered
    .map((n) => {
      const [label, cls] = typeLabel[n.notif_type] || ["Alert", ""];
      const when = esc((n.created_at || "").slice(0, 16).replace("T", " "));
      let actions = "";
      if (n.notif_type === "invite" && n.status === "pending") {
        actions = `
          <div class="action-row" style="margin-top:4px;">
            <button type="button" class="btn btn-primary btn-sm" data-respond-notif="${n.id}" data-respond-action="accept">Accept</button>
            <button type="button" class="btn btn-secondary btn-sm" data-respond-notif="${n.id}" data-respond-action="decline">Decline</button>
          </div>`;
      } else if (n.notif_type === "invite" && n.status !== "pending") {
        actions = `<span class="tag ${n.status === "accepted" ? "tag-ok" : "tag-warn"}" style="align-self:flex-start;">${esc(n.status)}</span>`;
      } else if (n.notif_type === "project_match" || n.notif_type === "join_request") {
        actions = `<button type="button" class="btn btn-secondary btn-sm" style="align-self:flex-start;" data-jump-projects="1">View Projects →</button>`;
      }
      return `
        <div class="notif-item ${n.is_read ? "" : "unread"}">
          <div class="notif-item-head">
            <span class="tag ${cls}">${label}</span>
            <span class="item-sub">${when}</span>
          </div>
          <p>${esc(n.message)}</p>
          ${actions}
        </div>`;
    })
    .join("");
}

async function loadNotifications() {
  if (!state.token) return;
  try {
    const data = await apiFetch("/api/notifications");
    state.notifications = data.notifications || [];
    renderNotifications(data.unread_count || 0);
  } catch {
    // Ignore transient polling failures
  }
}

async function openInviteModal(userId, name, role = "") {
  if (!state.token) {
    $("auth-modal").classList.remove("hidden");
    showToast("Sign in first to send a team invite.", true);
    return;
  }
  state.inviteTarget = { userId: Number(userId), name, role };
  $("invite-target-label").textContent = `Invite ${name} to collaborate on your project.`;
  $("invite-role").value = role || "";
  $("invite-message").value = `Hi ${name}! I think we'd make a great team${role ? ` with you as ${role}` : ""}. Interested in collaborating?`;
  try {
    const projects = await apiFetch("/api/projects");
    const myProjects = projects.filter((p) => state.user && p.creator_id === state.user.id);
    $("invite-project").innerHTML =
      `<option value="">General collaboration invite (no specific project)</option>` +
      myProjects.map((p) => `<option value="${p.id}">${esc(p.title)} (${p.current_team}/${p.team_size})</option>`).join("");
  } catch {
    $("invite-project").innerHTML = `<option value="">General collaboration invite</option>`;
  }
  $("invite-modal").classList.remove("hidden");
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
          <td>
            <div class="person-head clickable-person" data-open-profile="${c.user_id}">
              ${avatarHtml(c.full_name, true)}
              <div>
                <strong>${esc(c.full_name)}</strong>
                <div class="item-sub">${esc(c.major)}</div>
              </div>
            </div>
          </td>
          <td class="item-sub mono">${esc(c.email)}</td>
          <td>${esc(c.university)}</td>
          <td><div class="tags">${c.skills.slice(0, 4).map((s) => `<span class="tag">${esc(s)}</span>`).join("")}</div></td>
          <td><span class="tag tag-ok">${c.verified_endorsements}</span></td>
          <td class="mono">${c.completed_projects}</td>
          <td>
            <div class="progress-wrap" style="min-width:100px;">
              <div class="progress-track"><div class="progress-fill progress-fill--ok" style="width:${Math.min(100, c.success_rate)}%"></div></div>
              <span class="item-sub mono">${c.success_rate}%</span>
            </div>
          </td>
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
$("close-profile-btn").addEventListener("click", () => $("profile-modal").classList.add("hidden"));
$("profile-modal").addEventListener("click", (e) => {
  if (e.target.id === "profile-modal") $("profile-modal").classList.add("hidden");
});
$("my-profile-trigger").addEventListener("click", () => {
  if (state.user) openProfileModal(state.user.id);
});
$("my-profile-trigger").addEventListener("keydown", (e) => {
  if ((e.key === "Enter" || e.key === " ") && state.user) {
    e.preventDefault();
    openProfileModal(state.user.id);
  }
});
$("edit-profile-btn").addEventListener("click", openEditProfileModal);
$("prof-edit-btn").addEventListener("click", () => {
  $("profile-modal").classList.add("hidden");
  openEditProfileModal();
});
$("close-edit-profile-btn").addEventListener("click", () => $("edit-profile-modal").classList.add("hidden"));
$("cancel-edit-profile-btn").addEventListener("click", () => $("edit-profile-modal").classList.add("hidden"));
$("edit-profile-modal").addEventListener("click", (e) => {
  if (e.target.id === "edit-profile-modal") $("edit-profile-modal").classList.add("hidden");
});
$("edit-profile-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  $("edit-profile-error").classList.add("hidden");
  const btn = $("save-profile-btn");
  btn.disabled = true;
  btn.textContent = "Saving…";
  try {
    const updated = await apiFetch("/api/users/profile", {
      method: "PUT",
      body: JSON.stringify({
        major: $("edit-major").value.trim(),
        university: $("edit-uni").value.trim(),
        availability: $("edit-availability").value,
        skills: parseSkills($("edit-skills").value),
        interests: parseSkills($("edit-interests").value),
        bio: $("edit-bio").value.trim(),
      }),
    });
    state.user = { ...state.user, ...updated, email: state.user.email };
    updateAuthUI();
    $("edit-profile-modal").classList.add("hidden");
    showToast("Profile updated!");
    loadDashboard();
  } catch (err) {
    $("edit-profile-error").textContent = err.message;
    $("edit-profile-error").classList.remove("hidden");
  } finally {
    btn.disabled = false;
    btn.textContent = "Save Changes";
  }
});
$("close-invite-btn").addEventListener("click", () => $("invite-modal").classList.add("hidden"));
$("invite-modal").addEventListener("click", (e) => {
  if (e.target.id === "invite-modal") $("invite-modal").classList.add("hidden");
});
$("invite-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  if (!state.inviteTarget) return;
  const projVal = $("invite-project").value;
  try {
    const res = await apiFetch("/api/notifications/invite", {
      method: "POST",
      body: JSON.stringify({
        recipient_id: state.inviteTarget.userId,
        project_id: projVal ? Number(projVal) : null,
        role: $("invite-role").value.trim() || null,
        message: $("invite-message").value.trim(),
      }),
    });
    $("invite-modal").classList.add("hidden");
    showToast(res.message || "Invite sent!");
    document.querySelectorAll(`[data-invite-id="${state.inviteTarget.userId}"]`).forEach((b) => {
      b.textContent = "✓ Invited";
      b.disabled = true;
    });
  } catch (err) {
    showToast(err.message, true);
  }
});

$("invite-team-btn").addEventListener("click", async () => {
  if (!state.token) {
    $("auth-modal").classList.remove("hidden");
    showToast("Sign in first to invite the team.", true);
    return;
  }
  if (!state.lastAgentTeam.length) return;
  try {
    const res = await apiFetch("/api/notifications/invite-team", {
      method: "POST",
      body: JSON.stringify({
        invites: state.lastAgentTeam.map((m) => ({ recipient_id: m.user_id, role: m.role })),
        message: state.lastAgentInvite,
      }),
    });
    showToast(res.message || "Invites sent!");
    $("invite-team-btn").textContent = "✓ Team Invited";
    $("invite-team-btn").disabled = true;
  } catch (err) {
    showToast(err.message, true);
  }
});

$("notif-btn").addEventListener("click", (e) => {
  e.stopPropagation();
  $("notif-panel").classList.toggle("hidden");
  if (!$("notif-panel").classList.contains("hidden") && state.token) {
    loadNotifications();
  }
});
document.addEventListener("click", (e) => {
  if (!e.target.closest(".notif-wrap")) $("notif-panel").classList.add("hidden");
  const invBtn = e.target.closest("[data-invite-id]");
  if (invBtn) {
    openInviteModal(invBtn.dataset.inviteId, invBtn.dataset.inviteName, invBtn.dataset.inviteRole);
    return;
  }
  const respBtn = e.target.closest("[data-respond-notif]");
  if (respBtn) {
    const nid = respBtn.dataset.respondNotif;
    const action = respBtn.dataset.respondAction;
    apiFetch(`/api/notifications/${nid}/respond?action=${action}`, { method: "POST" })
      .then((res) => {
        showToast(res.joined_project ? "Invite accepted! You joined the project." : `Invite ${action}ed.`);
        loadNotifications();
        loadProjects();
      })
      .catch((err) => showToast(err.message, true));
    return;
  }
  if (e.target.closest("[data-jump-projects]")) {
    $("notif-panel").classList.add("hidden");
    switchView("projects");
    return;
  }
  const card = e.target.closest("[data-open-profile]");
  if (card) openProfileModal(card.dataset.openProfile);
});
document.querySelectorAll("[data-notif-filter]").forEach((btn) =>
  btn.addEventListener("click", () => {
    document.querySelectorAll("[data-notif-filter]").forEach((b) => b.classList.remove("active"));
    btn.classList.add("active");
    state.notifFilter = btn.dataset.notifFilter;
    const unread = state.notifications.filter((n) => !n.is_read).length;
    renderNotifications(unread);
  })
);
$("notif-read-all").addEventListener("click", async () => {
  if (!state.token) return;
  try {
    await apiFetch("/api/notifications/read-all", { method: "POST" });
    loadNotifications();
  } catch (err) {
    showToast(err.message, true);
  }
});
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
        interests: parseSkills($("reg-interests").value),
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
  setInterval(() => {
    if (state.token) loadNotifications();
  }, 30000);
})();

/* ---- Live BYOK Multi-LLM AI Assistant (native drawer posting to /api/chat/ask) ---- */
const LLM_PRESETS = {
  groq: { baseUrl: "https://api.groq.com/openai/v1", model: "openai/gpt-oss-20b" },
  openai: { baseUrl: "https://api.openai.com/v1", model: "gpt-4o-mini" },
  gemini: { baseUrl: "https://generativelanguage.googleapis.com/v1beta/openai/", model: "gemini-2.5-flash" },
  openrouter: { baseUrl: "https://openrouter.ai/api/v1", model: "anthropic/claude-3.5-sonnet" },
  ollama: { baseUrl: "http://localhost:11434/v1", model: "llama3.2" },
  custom: { baseUrl: "", model: "" },
};

const CHAT_CFG_KEY = "collabhub_ai_cfg";
let chatHistory = [];

function loadChatConfig() {
  try {
    const raw = sessionStorage.getItem(CHAT_CFG_KEY);
    return raw
      ? {
          provider: "groq",
          model: "openai/gpt-oss-20b",
          baseUrl: LLM_PRESETS.groq.baseUrl,
          apiKey: "",
          temperature: 0.5,
          ...JSON.parse(raw),
        }
      : {
          provider: "groq",
          model: "openai/gpt-oss-20b",
          baseUrl: LLM_PRESETS.groq.baseUrl,
          apiKey: "",
          temperature: 0.5,
        };
  } catch {
    return {
      provider: "groq",
      model: "openai/gpt-oss-20b",
      baseUrl: LLM_PRESETS.groq.baseUrl,
      apiKey: "",
      temperature: 0.5,
    };
  }
}

let chatCfg = loadChatConfig();

function formatTemp(val) {
  const n = Number(val);
  return Number.isFinite(n) ? Math.min(2, Math.max(0, n)).toFixed(1) : "0.5";
}

function applyChatConfigToUI() {
  $("chat-provider").value = chatCfg.provider || "groq";
  $("chat-model").value = chatCfg.model || "";
  $("chat-base-url").value = chatCfg.baseUrl || "";
  $("chat-api-key").value = chatCfg.apiKey || "";
  const temp = formatTemp(chatCfg.temperature);
  $("chat-temperature").value = temp;
  $("chat-temp-val").textContent = temp;
  const isOllama = chatCfg.provider === "ollama";
  const ready = Boolean(chatCfg.model && (chatCfg.apiKey || isOllama));
  $("chat-active-model").textContent = ready
    ? `${chatCfg.provider} · ${chatCfg.model} · temp ${temp}`
    : "Configure API key to start";
  if (ready) $("chat-settings").classList.add("hidden");
}

function formatMarkdownSafe(text) {
  let html = esc(text);
  html = html.replace(/```[\w-]*\n?([\s\S]*?)```/g, (_, code) => `<pre><code>${code.trim()}</code></pre>`);
  html = html.replace(/`([^`\n]+)`/g, "<code>$1</code>");
  html = html.replace(/\*\*([^*\n]+)\*\*/g, "<strong>$1</strong>");
  const parts = html.split(/(<pre><code>[\s\S]*?<\/code><\/pre>)/g);
  return parts
    .map((part) => (part.startsWith("<pre>") ? part : part.replace(/\n/g, "<br>")))
    .join("");
}

function addChat(html, who, meta = "") {
  const el = document.createElement("div");
  el.className = `chat-msg ${who}`;
  el.innerHTML = html + (meta ? `<span class="chat-meta">${esc(meta)}</span>` : "");
  $("chat-log").append(el);
  el.scrollIntoView({ block: "nearest" });
  return el;
}

applyChatConfigToUI();

$("chat-toggle").addEventListener("click", () => {
  $("chat-panel").classList.toggle("hidden");
  if (!$("chat-panel").classList.contains("hidden")) $("chat-input").focus();
});
$("chat-close-btn").addEventListener("click", () => $("chat-panel").classList.add("hidden"));
$("chat-settings-btn").addEventListener("click", () => $("chat-settings").classList.toggle("hidden"));
$("chat-clear-btn").addEventListener("click", () => {
  chatHistory = [];
  $("chat-log").innerHTML = `<div class="chat-msg bot">Chat cleared. Ask me anything!</div>`;
});

$("chat-provider").addEventListener("change", (e) => {
  const preset = LLM_PRESETS[e.target.value];
  if (preset) {
    if (preset.baseUrl) $("chat-base-url").value = preset.baseUrl;
    if (preset.model) $("chat-model").value = preset.model;
  }
});

$("chat-key-toggle").addEventListener("click", () => {
  const input = $("chat-api-key");
  const isPwd = input.type === "password";
  input.type = isPwd ? "text" : "password";
  $("chat-key-toggle").textContent = isPwd ? "Hide" : "Show";
});

$("chat-temperature").addEventListener("input", (e) => {
  $("chat-temp-val").textContent = formatTemp(e.target.value);
});

$("chat-save-cfg").addEventListener("click", () => {
  chatCfg = {
    provider: $("chat-provider").value,
    model: $("chat-model").value.trim(),
    baseUrl: $("chat-base-url").value.trim(),
    apiKey: $("chat-api-key").value.trim(),
    temperature: Number(formatTemp($("chat-temperature").value)),
  };
  const isOllama = chatCfg.provider === "ollama" || chatCfg.baseUrl.startsWith("http://localhost");
  if (!chatCfg.model) {
    addChat("Please enter a model name.", "bot error");
    return;
  }
  if (!chatCfg.apiKey && !isOllama) {
    addChat("Please enter your API key (or choose Ollama for local models).", "bot error");
    return;
  }
  sessionStorage.setItem(CHAT_CFG_KEY, JSON.stringify(chatCfg));
  $("chat-active-model").textContent = `${chatCfg.provider} · ${chatCfg.model} · temp ${formatTemp(chatCfg.temperature)}`;
  $("chat-settings").classList.add("hidden");
  addChat(
    `Connected to <strong>${esc(chatCfg.model)}</strong> (temp ${esc(formatTemp(chatCfg.temperature))}). Ask anything!`,
    "bot"
  );
});

$("chat-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  const message = $("chat-input").value.trim();
  if (!message) return;

  const isOllama = chatCfg.provider === "ollama" || (chatCfg.baseUrl || "").startsWith("http://localhost");
  if (!chatCfg.model || (!chatCfg.apiKey && !isOllama)) {
    $("chat-settings").classList.remove("hidden");
    addChat("Enter your API key and model name above, then click <strong>Save &amp; Start Chatting</strong>.", "bot error");
    return;
  }

  $("chat-input").value = "";
  addChat(esc(message), "me");
  const pending = addChat("Thinking…", "bot");
  const sendBtn = $("chat-send-btn");
  sendBtn.disabled = true;

  try {
    const res = await apiFetch("/api/chat/ask", {
      method: "POST",
      body: JSON.stringify({
        message,
        provider: chatCfg.provider,
        model: chatCfg.model,
        api_key: chatCfg.apiKey,
        base_url: chatCfg.baseUrl,
        temperature: Number(formatTemp(chatCfg.temperature)),
        history: chatHistory.slice(-12),
      }),
    });
    const replyText = String(res.reply ?? "");
    chatHistory.push({ role: "user", content: message });
    chatHistory.push({ role: "assistant", content: replyText });
    const tokens = res.usage && res.usage.total_tokens ? ` · ${res.usage.total_tokens} tokens` : "";
    pending.innerHTML = `${formatMarkdownSafe(replyText)}<span class="chat-meta">${esc(res.model)}${esc(tokens)}</span>`;
  } catch (err) {
    pending.className = "chat-msg bot error";
    pending.textContent = err.message;
  } finally {
    sendBtn.disabled = false;
  }
});

/* ---- Resume PDF Skill Import ---- */
$("resume-file").addEventListener("change", async (e) => {
  const file = e.target.files[0];
  if (!file) return;
  if (!state.token) {
    $("auth-modal").classList.remove("hidden");
    showToast("Sign in first to import skills from your resume.", true);
    e.target.value = "";
    return;
  }
  const body = new FormData();
  body.append("file", file);
  e.target.value = "";
  try {
    const { suggested } = await apiFetch("/api/resume", { method: "POST", body });
    const picked = prompt("Edit the skills to add to your profile (comma-separated)", suggested.join(", "));
    if (picked === null) return;
    await apiFetch("/api/resume/confirm", { method: "POST", body: JSON.stringify({ skills: parseSkills(picked) }) });
    showToast("Skills added to your profile!");
  } catch (err) {
    showToast(err.message, true);
  }
});
