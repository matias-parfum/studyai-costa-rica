// App Shell — Shared layout renderer
// Import and call renderAppShell() on every app page

import { auth, getUserData, logoutUser, updateStreak, initTheme, getTheme, setTheme, showToast } from '../js/firebase.js';
import { onAuthStateChanged } from "https://www.gstatic.com/firebasejs/10.7.0/firebase-auth.js";

export let currentUser = null;
export let userData = null;

const NAV = [
  { section: 'Principal', items: [
    { id:'dashboard', icon:'⊞', label:'Panel', href:'dashboard.html' },
    { id:'upload', icon:'↑', label:'Subir Material', href:'upload.html' },
  ]},
  { section: 'Herramientas IA', items: [
    { id:'summaries', icon:'📄', label:'Resúmenes', href:'summaries.html' },
    { id:'flashcards', icon:'🃏', label:'Tarjetas', href:'flashcards.html' },
    { id:'exams', icon:'🎓', label:'Exámenes MEP', href:'exams.html' },
    { id:'quiz', icon:'⚡', label:'Quizzes', href:'quiz.html' },
  ]},
  { section: 'Mi progreso', items: [
    { id:'progress', icon:'📊', label:'Estadísticas', href:'progress.html' },
    { id:'history', icon:'🕐', label:'Historial', href:'history.html' },
    { id:'achievements', icon:'🏆', label:'Logros', href:'achievements.html' },
  ]},
];

export function renderAppShell(pageId, title = '', actions = '') {
  const page = window.location.pathname.split('/').pop().replace('.html','');

  document.body.innerHTML = `
  <div class="app-layout">
    <!-- SIDEBAR OVERLAY (mobile) -->
    <div class="sidebar-overlay" id="sidebarOverlay" onclick="closeSidebar()"></div>

    <!-- SIDEBAR -->
    <aside class="sidebar" id="sidebar">
      <div class="sidebar-logo">
        <a href="../index.html" style="display:flex;align-items:center;gap:10px;text-decoration:none;color:var(--text)">
          <div style="width:30px;height:30px;background:linear-gradient(135deg,#7c6af7,#60a5fa);border-radius:7px;display:flex;align-items:center;justify-content:center;font-size:.9rem">🎓</div>
          <span style="font-weight:800;font-size:1rem;letter-spacing:-.02em">StudyAI <span class="gradient-text">CR</span></span>
        </a>
      </div>

      <nav class="sidebar-nav">
        ${NAV.map(section => `
          <div class="nav-section">
            <div class="nav-section-title">${section.section}</div>
            ${section.items.map(item => `
              <a href="${item.href}" class="nav-item ${page === item.id ? 'active' : ''}" onclick="closeSidebar()">
                <span class="nav-icon">${item.icon}</span>
                <span>${item.label}</span>
              </a>
            `).join('')}
          </div>
        `).join('')}
      </nav>

      <div class="sidebar-bottom">
        <div style="background:linear-gradient(135deg,rgba(124,106,247,0.1),rgba(96,165,250,0.08));border:1px solid rgba(124,106,247,0.2);border-radius:10px;padding:14px;margin-bottom:12px">
          <div style="font-size:.75rem;color:var(--accent-2);font-weight:600;margin-bottom:4px">🔥 Racha actual</div>
          <div class="streak-count" style="font-size:1.5rem" id="sidebarStreak">—</div>
          <div style="font-size:.75rem;color:var(--text-2);margin-top:2px">días consecutivos</div>
        </div>
        <a href="profile.html" class="nav-item">
          <div class="avatar avatar-initials" id="sidebarAvatar" style="width:24px;height:24px;font-size:.65rem">?</div>
          <span id="sidebarName">Cargando...</span>
        </a>
        <a href="settings.html" class="nav-item">
          <span class="nav-icon">⚙</span><span>Ajustes</span>
        </a>
        <button class="nav-item" id="logoutBtn" onclick="handleLogout()" style="width:100%;text-align:left;border:none;background:none;color:var(--text-2)">
          <span class="nav-icon">→</span><span>Cerrar sesión</span>
        </button>
      </div>
    </aside>

    <!-- MAIN -->
    <div class="main-content">
      <header class="topbar">
        <div class="flex gap-12">
          <button class="btn btn-ghost btn-icon sidebar-toggle" onclick="openSidebar()">
            <svg width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><line x1="3" y1="6" x2="21" y2="6"/><line x1="3" y1="12" x2="21" y2="12"/><line x1="3" y1="18" x2="21" y2="18"/></svg>
          </button>
          <h3 id="topbarTitle" style="font-size:1rem">${title}</h3>
        </div>
        <div class="flex gap-8">
          ${actions}
          <div style="display:flex;align-items:center;gap:8px;background:var(--bg-2);border:1px solid var(--border);border-radius:var(--radius-sm);padding:6px 12px">
            <span style="font-size:.85rem;font-weight:700;color:var(--accent-2)" id="topbarXP">⭐ 0 XP</span>
          </div>
          <button onclick="toggleTheme()" class="btn btn-ghost btn-icon" id="themeBtn">🌙</button>
          <a href="profile.html">
            <div class="avatar avatar-initials" id="topbarAvatar" style="width:32px;height:32px;font-size:.75rem;cursor:pointer">?</div>
          </a>
        </div>
      </header>

      <main class="page-content" id="pageContent">
        <div class="flex-col" style="align-items:center;justify-content:center;padding:80px;gap:16px">
          <div class="spin" style="font-size:2rem">↻</div>
          <p>Cargando...</p>
        </div>
      </main>
    </div>
  </div>`;

  window.openSidebar = () => {
    document.getElementById('sidebar').classList.add('open');
    document.getElementById('sidebarOverlay').classList.add('open');
    document.body.style.overflow='hidden';
  };
  window.closeSidebar = () => {
    document.getElementById('sidebar').classList.remove('open');
    document.getElementById('sidebarOverlay').classList.remove('open');
    document.body.style.overflow='';
  };
  window.toggleTheme = () => {
    const t = getTheme() === 'dark' ? 'light' : 'dark';
    setTheme(t);
    document.getElementById('themeBtn').textContent = t === 'dark' ? '🌙' : '☀️';
  };
  window.handleLogout = async () => {
    await logoutUser();
    window.location.href = '../index.html';
  };

  initTheme();
  document.getElementById('themeBtn').textContent = getTheme() === 'dark' ? '🌙' : '☀️';
}

export function initAuth(onReady) {
  onAuthStateChanged(auth, async user => {
    if (!user) { window.location.href = 'login.html'; return; }
    currentUser = user;
    userData = await getUserData(user.uid);
    if (!userData) { window.location.href = 'login.html'; return; }

    // Update streak
    const streak = await updateStreak(user.uid);
    userData.streak = streak;

    // Update UI
    const initials = userData.name.split(' ').map(n=>n[0]).join('').substring(0,2).toUpperCase();
    const avatarStyle = 'background:linear-gradient(135deg,#7c6af7,#60a5fa);color:#fff';
    document.getElementById('sidebarAvatar').textContent = initials;
    document.getElementById('sidebarAvatar').style = `width:24px;height:24px;font-size:.65rem;${avatarStyle};border-radius:50%;display:flex;align-items:center;justify-content:center;font-weight:700`;
    document.getElementById('topbarAvatar').textContent = initials;
    document.getElementById('topbarAvatar').style = `width:32px;height:32px;font-size:.75rem;${avatarStyle};border-radius:50%;display:flex;align-items:center;justify-content:center;font-weight:700;cursor:pointer`;
    document.getElementById('sidebarName').textContent = userData.name.split(' ')[0];
    document.getElementById('sidebarStreak').textContent = streak;
    document.getElementById('topbarXP').textContent = `⭐ ${userData.xp || 0} XP`;

    onReady(user, userData);
  });
}
