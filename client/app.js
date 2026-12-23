const API_URL = 'http://10.231.238.96:5000/api';
const appState = { currentUser: null, messages: [] };

document.addEventListener('DOMContentLoaded', () => {
    checkAuth();
    setupEventListeners();
    // Poll Chat
    setInterval(() => {
        if(!document.getElementById('messages-page').classList.contains('hidden')) loadMessages();
    }, 3000);
});

function checkAuth() {
    const user = localStorage.getItem('collab_user');
    if (user) {
        appState.currentUser = JSON.parse(user);
        showPage('app');
    } else showPage('login');
}

// --- PROJECT CREATION ---
async function handleNewProject() {
    const data = {
        title: document.getElementById('new-project-title').value,
        description: document.getElementById('new-project-description').value,
        domain: document.getElementById('new-project-domain').value,
        techStack: document.getElementById('new-project-tech').value.split(',').map(s => s.trim()),
        teamSize: document.getElementById('new-project-team').value,
        creator: appState.currentUser._id,
        creatorName: appState.currentUser.name
    };
    
    try {
        const res = await fetch(`${API_URL}/projects`, {
            method: 'POST',
            headers: {'Content-Type': 'application/json'},
            body: JSON.stringify(data)
        });
        
        if(res.ok) {
            alert('Project Created Successfully! 🚀');
            document.getElementById('new-project-modal').classList.add('hidden');
            loadProjects(); 
        } else {
            alert('Failed to create project');
        }
    } catch(err) { console.error(err); }
}

// --- LOAD PROJECTS ---
async function loadProjects() {
    const res = await fetch(`${API_URL}/projects`);
    const projects = await res.json();
    const grid = document.getElementById('projects-grid');
    grid.innerHTML = '';
    projects.forEach(p => grid.appendChild(createProjectCard(p, false)));
}

async function loadMyProjects() {
    const res = await fetch(`${API_URL}/projects/my/${appState.currentUser._id}`);
    const projects = await res.json();
    const grid = document.getElementById('my-projects-grid');
    grid.innerHTML = '';
    
    if(projects.length === 0) {
        grid.innerHTML = '<p style="color:#666; text-align:center; width:100%">You haven\'t created any projects yet.</p>';
        return;
    }

    projects.forEach(p => {
        const card = createProjectCard(p, true);
        const reqList = document.createElement('div');
        reqList.style = "margin-top:1rem; border-top:1px solid #333; padding-top:1rem";
        reqList.innerHTML = `<h4 style="color:var(--primary); font-size:0.8rem; margin-bottom:10px;">JOIN REQUESTS (${p.joinRequests.length})</h4>`;
        
        p.joinRequests.forEach(req => {
            const row = document.createElement('div');
            row.style = "display:flex; justify-content:space-between; align-items:center; margin-top:8px; background:#000; padding:8px; border-radius:4px;";
            row.innerHTML = `
                <span onclick="viewProfile('${req.userId}')" style="cursor:pointer; color:white; font-size:0.9rem; text-decoration:underline;">${req.userName}</span>
                <button class="btn btn-primary btn-sm" onclick="acceptRequest('${p._id}', '${req._id}', '${req.userId}')">ACCEPT</button>
            `;
            reqList.appendChild(row);
        });
        card.appendChild(reqList);
        grid.appendChild(card);
    });
}

function createProjectCard(p, isOwner) {
    const card = document.createElement('div');
    card.className = 'project-card';
    card.innerHTML = `
        <div class="project-card-header">
            <h3>${p.title}</h3>
            <span style="font-size:0.8rem; color:#888">by <a href="#" onclick="viewProfile('${p.creator}')" style="color:var(--primary)">${p.creatorName}</a></span>
        </div>
        <p style="color:var(--text-muted); margin-bottom:1rem;">${p.description}</p>
        <div class="tech-stack">${p.techStack.map(t => `<span class="tech-tag">${t}</span>`).join('')}</div>
        <div style="margin-top:10px; display:flex; justify-content:space-between; align-items:center;">
            <span class="status-badge status-recruiting">${p.status}</span>
            <span style="font-size:0.8rem; color:#888">Team: ${p.teamMembers.length}/${p.teamSize}</span>
        </div>
    `;
    
    if(!isOwner && !p.teamMembers.includes(appState.currentUser._id)) {
        const btn = document.createElement('button');
        btn.className = 'btn btn-primary btn-full';
        btn.style.marginTop = '1rem';
        btn.textContent = 'Request to Join';
        btn.onclick = () => joinProject(p._id);
        card.appendChild(btn);
    }
    return card;
}

// --- ACTIONS ---
async function joinProject(projectId) {
    const res = await fetch(`${API_URL}/projects/join/${projectId}`, {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({ userId: appState.currentUser._id, userName: appState.currentUser.name })
    });
    const data = await res.json();
    alert(data.msg);
}

async function acceptRequest(projectId, requestId, userId) {
    const res = await fetch(`${API_URL}/projects/accept`, {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({ projectId, requestId, userId })
    });
    if(res.ok) { alert('Accepted!'); loadMyProjects(); }
}

async function handlePostChallenge() {
    const data = {
        title: document.getElementById('challenge-title').value,
        description: document.getElementById('challenge-description').value,
        reward: document.getElementById('challenge-reward').value,
        deadline: document.getElementById('challenge-deadline').value,
        postedBy: appState.currentUser._id,
        companyName: appState.currentUser.company || 'Recruiter'
    };
    const res = await fetch(`${API_URL}/challenges`, {
        method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify(data)
    });
    if(res.ok) { alert('Challenge Posted!'); document.getElementById('post-challenge-modal').classList.add('hidden'); }
}

// --- PROFILE ---
async function viewProfile(userId) {
    try {
        const res = await fetch(`${API_URL}/auth/profile/${userId}`);
        const user = await res.json();
        
        document.getElementById('view-profile-name').textContent = user.name;
        document.getElementById('view-profile-email').textContent = user.email;
        document.getElementById('view-profile-avatar').textContent = user.avatar;
        
        let details = `<p style="margin-bottom:10px; color:var(--primary)"><strong>ROLE:</strong> ${user.role.toUpperCase()}</p>`;
        if(user.role === 'student') {
            details += `<p><strong>University:</strong> ${user.university || 'N/A'}</p>`;
            details += `<p><strong>Field:</strong> ${user.fieldOfStudy || 'N/A'}</p>`;
            details += `<p><strong>Year:</strong> ${user.year || 'N/A'}</p>`;
            details += `<p style="margin-top:10px;"><strong>Skills:</strong> ${user.skills ? user.skills.join(', ') : 'None'}</p>`;
            details += `<p style="margin-top:10px; color:#aaa; font-style:italic">"${user.bio || 'No bio.'}"</p>`;
        } else {
            details += `<p><strong>Company:</strong> ${user.company || 'N/A'}</p>`;
            details += `<p><strong>Industry:</strong> ${user.industry || 'N/A'}</p>`;
            details += `<p><strong>Size:</strong> ${user.companySize || 'N/A'}</p>`;
        }
        document.getElementById('view-profile-details').innerHTML = details;
        document.getElementById('profile-modal').classList.remove('hidden');
    } catch(err) { alert('Could not load profile'); }
}

// --- MESSAGING ---
async function sendMessage() {
    const text = document.getElementById('message-input').value;
    const fileInput = document.getElementById('chat-file');
    
    if(!text && fileInput.files.length === 0) return;

    const formData = new FormData();
    formData.append('senderId', appState.currentUser._id);
    formData.append('senderName', appState.currentUser.name);
    formData.append('text', text);
    if(fileInput.files[0]) formData.append('file', fileInput.files[0]);

    const res = await fetch(`${API_URL}/messages`, { method: 'POST', body: formData });
    
    if(res.ok) {
        document.getElementById('message-input').value = '';
        fileInput.value = '';
        document.getElementById('file-preview').textContent = '';
        loadMessages();
    }
}

async function loadMessages() {
    const res = await fetch(`${API_URL}/messages`);
    const msgs = await res.json();
    const container = document.getElementById('chat-messages');
    
    if(msgs.length === appState.messages.length) return;
    appState.messages = msgs;
    container.innerHTML = '';
    
    msgs.forEach(m => {
        const isMe = m.senderId === appState.currentUser._id;
        const div = document.createElement('div');
        div.className = `message ${isMe ? 'sent' : ''}`;
        
        let mediaHtml = '';
        if(m.fileType === 'image') mediaHtml = `<img src="${m.fileUrl}" style="max-width:100%; border-radius:8px; margin-bottom:5px; border:1px solid #333;">`;
        else if(m.fileType === 'video') mediaHtml = `<video src="${m.fileUrl}" controls style="max-width:100%; border-radius:8px; margin-bottom:5px;"></video>`;
        else if(m.fileUrl) mediaHtml = `<div style="background:#222; padding:10px; border-radius:5px; margin-bottom:5px;"><a href="${m.fileUrl}" target="_blank" style="color:var(--primary); text-decoration:none;"><i class="fas fa-file"></i> View File</a></div>`;

        div.innerHTML = `
            <div class="message-content">
                <div style="font-size:0.65rem; color:var(--primary); margin-bottom:4px; font-weight:600;">${m.senderName}</div>
                ${mediaHtml}
                <div>${m.text || ''}</div>
            </div>
        `;
        container.appendChild(div);
    });
    container.scrollTop = container.scrollHeight;
}

document.getElementById('chat-file').addEventListener('change', (e) => {
    if(e.target.files[0]) document.getElementById('file-preview').textContent = '📎 ' + e.target.files[0].name;
});

// --- AUTH HANDLERS ---
async function createAccount() {
    const isStudent = document.getElementById('accountTypeStudent').checked;
    
    // VALIDATION: Confirm Password
    const pw = isStudent ? document.getElementById('regPassword').value : document.getElementById('regEmployerPassword').value;
    const cfm = isStudent ? document.getElementById('regConfirmPassword').value : document.getElementById('regEmployerConfirmPassword').value;
    
    if(pw !== cfm) { alert('Passwords do not match'); return; }

    let userData = {};
    if(isStudent) {
        userData = {
            role: 'student',
            name: document.getElementById('regFullName').value,
            email: document.getElementById('regEmail').value,
            password: pw,
            university: document.getElementById('regInstitute').value,
            year: document.getElementById('regYear').value,
            fieldOfStudy: document.getElementById('regField').value,
            bio: document.getElementById('regBio').value,
            skills: document.getElementById('regSkills').value.split(',').map(s => s.trim())
        };
    } else {
        userData = {
            role: 'recruiter',
            name: document.getElementById('regContactPerson').value,
            email: document.getElementById('regEmployerEmail').value,
            password: pw,
            company: document.getElementById('regCompanyName').value,
            industry: document.getElementById('regIndustry').value,
            companySize: document.getElementById('regCompanySize').value
        };
    }
    
    // Auto-generate avatar
    userData.avatar = userData.name ? userData.name.substring(0,2).toUpperCase() : 'U';

    try {
        const res = await fetch(`${API_URL}/auth/register`, {
            method: 'POST',
            headers: {'Content-Type': 'application/json'},
            body: JSON.stringify(userData)
        });
        
        if(res.ok) { 
            alert('Account created! Please Login.'); 
            showPage('login'); 
        } else { 
            const d = await res.json(); 
            alert(d.msg || 'Error creating account'); 
        }
    } catch(err) { alert('Server connection error'); }
}

async function handleLogin(e) {
    e.preventDefault();
    const email = document.getElementById('login-email').value;
    const password = document.getElementById('login-password').value;
    
    try {
        const res = await fetch(`${API_URL}/auth/login`, {
            method: 'POST',
            headers: {'Content-Type': 'application/json'},
            body: JSON.stringify({email, password})
        });
        const data = await res.json();
        
        if(res.ok) {
            localStorage.setItem('collab_user', JSON.stringify(data));
            appState.currentUser = data;
            showPage('app');
        } else alert(data.msg);
    } catch(err) { alert('Server connection error'); }
}

function showPage(page) {
    document.querySelectorAll('.container').forEach(c => c.classList.add('hidden'));
    document.getElementById('login-page').classList.add('hidden');
    document.getElementById('register-page').classList.add('hidden');
    document.getElementById('main-app').classList.add('hidden');

    if(page === 'login') document.getElementById('login-page').classList.remove('hidden');
    else if(page === 'register') document.getElementById('register-page').classList.remove('hidden');
    else {
        document.getElementById('main-app').classList.remove('hidden');
        document.getElementById('dashboard-page').classList.remove('hidden');
        document.getElementById('user-name').textContent = appState.currentUser.name;
        document.getElementById('dash-user-name').textContent = appState.currentUser.name;
        document.getElementById('user-name-small').textContent = appState.currentUser.name;
        document.getElementById('user-avatar').textContent = appState.currentUser.avatar;
        document.getElementById('user-avatar-btn').querySelector('.user-avatar').textContent = appState.currentUser.avatar;
        
        if(appState.currentUser.role === 'student') {
            document.getElementById('student-dashboard-actions').classList.remove('hidden');
            document.getElementById('employer-dashboard-actions').classList.add('hidden');
        } else {
            document.getElementById('student-dashboard-actions').classList.add('hidden');
            document.getElementById('employer-dashboard-actions').classList.remove('hidden');
        }
    }
}

function setupEventListeners() {
    document.getElementById('login-form').addEventListener('submit', handleLogin);
    document.getElementById('show-register').addEventListener('click', () => showPage('register'));
    document.getElementById('show-login').addEventListener('click', () => showPage('login'));
    document.getElementById('logout-btn').addEventListener('click', () => { localStorage.removeItem('collab_user'); location.reload(); });
    
    document.getElementById('submit-new-project').addEventListener('click', handleNewProject);
    document.getElementById('create-project-btn').addEventListener('click', () => document.getElementById('new-project-modal').classList.remove('hidden'));
    document.getElementById('post-challenge-btn').addEventListener('click', () => document.getElementById('post-challenge-modal').classList.remove('hidden'));
    document.getElementById('submit-challenge').addEventListener('click', handlePostChallenge);
    
    document.getElementById('send-message-btn').addEventListener('click', sendMessage);
    document.getElementById('chat-file').addEventListener('change', (e) => {
        if(e.target.files[0]) document.getElementById('file-preview').textContent = '📎 ' + e.target.files[0].name;
    });
    
    document.getElementById('user-avatar-btn').addEventListener('click', () => {
        document.getElementById('user-dropdown').classList.toggle('hidden');
    });
    
    document.getElementById('my-profile-link').addEventListener('click', () => viewProfile(appState.currentUser._id));

    document.querySelectorAll('.nav-link').forEach(l => l.addEventListener('click', (e) => {
        const target = e.target.closest('.nav-link');
        document.querySelectorAll('.nav-link').forEach(x => x.classList.remove('active'));
        target.classList.add('active');
        const page = target.dataset.page;
        document.querySelectorAll('.container').forEach(c => c.classList.add('hidden'));
        document.getElementById(`${page}-page`).classList.remove('hidden');
        if(page === 'projects') loadProjects();
        if(page === 'my-projects') loadMyProjects();
        if(page === 'messages') loadMessages();
    }));
    document.querySelectorAll('.modal-close').forEach(b => b.onclick = (e) => e.target.closest('.modal-overlay').classList.add('hidden'));
}