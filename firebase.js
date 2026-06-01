// ── FIREBASE CONFIG ──
const firebaseConfig = {
  apiKey: "AIzaSyDEMO_REPLACE_WITH_YOUR_KEY",
  authDomain: "studyai-cr.firebaseapp.com",
  projectId: "studyai-cr",
  storageBucket: "studyai-cr.appspot.com",
  messagingSenderId: "000000000000",
  appId: "1:000000000000:web:000000000000000000"
};

// Initialize Firebase
import { initializeApp } from "https://www.gstatic.com/firebasejs/10.7.0/firebase-app.js";
import { getAuth, createUserWithEmailAndPassword, signInWithEmailAndPassword, signOut, onAuthStateChanged, sendPasswordResetEmail, updateProfile } from "https://www.gstatic.com/firebasejs/10.7.0/firebase-auth.js";
import { getFirestore, doc, setDoc, getDoc, updateDoc, addDoc, collection, query, where, orderBy, limit, getDocs, deleteDoc, serverTimestamp, increment } from "https://www.gstatic.com/firebasejs/10.7.0/firebase-firestore.js";

const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const db = getFirestore(app);

// ── AUTH HELPERS ──
export async function registerUser(email, password, name, grade) {
  const cred = await createUserWithEmailAndPassword(auth, email, password);
  await updateProfile(cred.user, { displayName: name });
  await setDoc(doc(db, 'users', cred.user.uid), {
    name, email, grade,
    createdAt: serverTimestamp(),
    streak: 0, streakLastDate: null,
    totalStudyTime: 0, totalSessions: 0,
    xp: 0, level: 1,
    theme: 'dark',
    badges: [],
    settings: { notifications: true, emailDigest: false, language: 'es' }
  });
  await initializeProgress(cred.user.uid);
  return cred.user;
}

export async function loginUser(email, password) {
  return signInWithEmailAndPassword(auth, email, password);
}

export async function logoutUser() {
  return signOut(auth);
}

export async function resetPassword(email) {
  return sendPasswordResetEmail(auth, email);
}

// ── USER DATA ──
export async function getUserData(uid) {
  const snap = await getDoc(doc(db, 'users', uid));
  return snap.exists() ? { id: snap.id, ...snap.data() } : null;
}

export async function updateUserData(uid, data) {
  return updateDoc(doc(db, 'users', uid), data);
}

async function initializeProgress(uid) {
  await setDoc(doc(db, 'progress', uid), {
    quizzesCompleted: 0, flashcardsReviewed: 0,
    summariesGenerated: 0, examsCompleted: 0,
    weeklyData: [0,0,0,0,0,0,0],
    subjects: {}
  });
}

// ── STREAK SYSTEM ──
export async function updateStreak(uid) {
  const data = await getUserData(uid);
  const today = new Date().toDateString();
  const yesterday = new Date(Date.now() - 86400000).toDateString();
  let { streak = 0, streakLastDate } = data;

  if (streakLastDate === today) return streak;
  if (streakLastDate === yesterday) streak++;
  else streak = 1;

  await updateUserData(uid, { streak, streakLastDate: today });
  await checkBadges(uid, { ...data, streak });
  return streak;
}

// ── XP SYSTEM ──
export async function addXP(uid, amount, reason) {
  const data = await getUserData(uid);
  const newXP = (data.xp || 0) + amount;
  const newLevel = Math.floor(newXP / 500) + 1;
  await updateUserData(uid, { xp: newXP, level: newLevel });
  await logActivity(uid, { type: 'xp', amount, reason, xp: newXP });
  return { xp: newXP, level: newLevel, leveledUp: newLevel > data.level };
}

// ── BADGES ──
const BADGE_DEFINITIONS = [
  { id: 'first_summary', name: 'Primer Resumen', icon: '📄', desc: 'Generaste tu primer resumen con IA', condition: d => d.summariesGenerated >= 1 },
  { id: 'flashcard_master', name: 'Maestro de Fichas', icon: '🃏', desc: 'Repasaste 50 tarjetas de memoria', condition: d => d.flashcardsReviewed >= 50 },
  { id: 'exam_ready', name: 'Listo para el MEP', icon: '🎓', desc: 'Completaste 5 exámenes tipo MEP', condition: d => d.examsCompleted >= 5 },
  { id: 'streak_7', name: 'Semana Perfecta', icon: '🔥', desc: 'Mantuviste racha de 7 días', condition: d => d.streak >= 7 },
  { id: 'streak_30', name: 'Mes Dedicado', icon: '💪', desc: 'Mantuviste racha de 30 días', condition: d => d.streak >= 30 },
  { id: 'quiz_ace', name: 'As del Quiz', icon: '⚡', desc: 'Completaste 20 quizzes', condition: d => d.quizzesCompleted >= 20 },
  { id: 'level_5', name: 'Estudiante Avanzado', icon: '⭐', desc: 'Alcanzaste el nivel 5', condition: d => d.level >= 5 },
  { id: 'early_bird', name: 'Madrugador', icon: '🌅', desc: 'Estudias antes de las 8am', condition: () => new Date().getHours() < 8 }
];

export async function checkBadges(uid, userData) {
  const progSnap = await getDoc(doc(db, 'progress', uid));
  const prog = progSnap.data() || {};
  const combined = { ...userData, ...prog };
  const currentBadges = userData.badges || [];
  const newBadges = [];

  for (const badge of BADGE_DEFINITIONS) {
    if (!currentBadges.includes(badge.id) && badge.condition(combined)) {
      newBadges.push(badge.id);
    }
  }

  if (newBadges.length) {
    await updateUserData(uid, { badges: [...currentBadges, ...newBadges] });
    return newBadges.map(id => BADGE_DEFINITIONS.find(b => b.id === id));
  }
  return [];
}

export { BADGE_DEFINITIONS };

// ── STUDY MATERIALS ──
export async function saveStudyMaterial(uid, { title, content, type, subject, fileUrl }) {
  const ref = await addDoc(collection(db, 'materials'), {
    uid, title, content, type, subject, fileUrl: fileUrl || null,
    createdAt: serverTimestamp()
  });
  return ref.id;
}

export async function getUserMaterials(uid) {
  const q = query(collection(db, 'materials'), where('uid', '==', uid), orderBy('createdAt', 'desc'), limit(50));
  const snap = await getDocs(q);
  return snap.docs.map(d => ({ id: d.id, ...d.data() }));
}

// ── SUMMARIES ──
export async function saveSummary(uid, { title, content, source, subject }) {
  const ref = await addDoc(collection(db, 'summaries'), {
    uid, title, content, source, subject, createdAt: serverTimestamp()
  });
  await updateDoc(doc(db, 'progress', uid), { summariesGenerated: increment(1) });
  await addXP(uid, 30, 'Resumen generado');
  return ref.id;
}

export async function getUserSummaries(uid) {
  const q = query(collection(db, 'summaries'), where('uid', '==', uid), orderBy('createdAt', 'desc'), limit(50));
  const snap = await getDocs(q);
  return snap.docs.map(d => ({ id: d.id, ...d.data() }));
}

export async function deleteSummary(id) {
  return deleteDoc(doc(db, 'summaries', id));
}

// ── FLASHCARDS ──
export async function saveFlashcardSet(uid, { title, cards, subject }) {
  const ref = await addDoc(collection(db, 'flashcard_sets'), {
    uid, title, cards, subject, createdAt: serverTimestamp(), reviewCount: 0
  });
  await addXP(uid, 20, 'Set de tarjetas creado');
  return ref.id;
}

export async function getUserFlashcardSets(uid) {
  const q = query(collection(db, 'flashcard_sets'), where('uid', '==', uid), orderBy('createdAt', 'desc'), limit(50));
  const snap = await getDocs(q);
  return snap.docs.map(d => ({ id: d.id, ...d.data() }));
}

export async function deleteFlashcardSet(id) {
  return deleteDoc(doc(db, 'flashcard_sets', id));
}

export async function recordFlashcardReview(uid, count) {
  await updateDoc(doc(db, 'progress', uid), { flashcardsReviewed: increment(count) });
  await addXP(uid, count * 2, 'Repaso de tarjetas');
}

// ── EXAMS ──
export async function saveExam(uid, { title, questions, subject, score, totalQuestions }) {
  const ref = await addDoc(collection(db, 'exams'), {
    uid, title, questions, subject, score, totalQuestions,
    percentage: Math.round((score / totalQuestions) * 100),
    createdAt: serverTimestamp()
  });
  await updateDoc(doc(db, 'progress', uid), {
    quizzesCompleted: increment(1),
    examsCompleted: increment(1)
  });
  await addXP(uid, 50 + (score * 5), 'Examen completado');
  return ref.id;
}

export async function getUserExams(uid) {
  const q = query(collection(db, 'exams'), where('uid', '==', uid), orderBy('createdAt', 'desc'), limit(50));
  const snap = await getDocs(q);
  return snap.docs.map(d => ({ id: d.id, ...d.data() }));
}

// ── ACTIVITY LOG ──
export async function logActivity(uid, data) {
  await addDoc(collection(db, 'activity'), {
    uid, ...data, timestamp: serverTimestamp()
  });
}

export async function getRecentActivity(uid) {
  const q = query(collection(db, 'activity'), where('uid', '==', uid), orderBy('timestamp', 'desc'), limit(20));
  const snap = await getDocs(q);
  return snap.docs.map(d => ({ id: d.id, ...d.data() }));
}

export async function getProgress(uid) {
  const snap = await getDoc(doc(db, 'progress', uid));
  return snap.exists() ? snap.data() : {};
}

// ── ANTHROPIC API (via proxy) ──
export async function callAI(messages, systemPrompt) {
  const response = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      model: 'claude-sonnet-4-20250514',
      max_tokens: 2000,
      system: systemPrompt || 'Eres un asistente educativo para estudiantes costarricenses del MEP. Responde siempre en español.',
      messages
    })
  });
  const data = await response.json();
  return data.content?.[0]?.text || '';
}

// ── THEME ──
export function getTheme() { return localStorage.getItem('theme') || 'dark'; }
export function setTheme(t) {
  document.documentElement.setAttribute('data-theme', t);
  localStorage.setItem('theme', t);
}
export function initTheme() { setTheme(getTheme()); }

// ── UTILS ──
export function formatDate(ts) {
  if (!ts) return '';
  const d = ts.toDate ? ts.toDate() : new Date(ts);
  return d.toLocaleDateString('es-CR', { year: 'numeric', month: 'short', day: 'numeric' });
}

export function timeAgo(ts) {
  if (!ts) return '';
  const d = ts.toDate ? ts.toDate() : new Date(ts);
  const diff = Date.now() - d.getTime();
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return 'Ahora mismo';
  if (mins < 60) return `Hace ${mins} min`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `Hace ${hrs}h`;
  const days = Math.floor(hrs / 24);
  return `Hace ${days}d`;
}

export function showToast(msg, type = 'info') {
  const existing = document.querySelector('.toast-container');
  if (existing) existing.remove();
  const c = document.createElement('div');
  c.className = 'toast-container';
  c.style.cssText = 'position:fixed;bottom:24px;right:24px;z-index:9999;display:flex;flex-direction:column;gap:8px;pointer-events:none';
  const t = document.createElement('div');
  const colors = { success: '#34d399', error: '#f87171', info: '#60a5fa', warning: '#fbbf24' };
  t.style.cssText = `background:#1a1a24;border:1px solid ${colors[type]}33;border-left:3px solid ${colors[type]};color:#f0f0f5;padding:12px 18px;border-radius:10px;font-family:'Sora',sans-serif;font-size:.875rem;font-weight:500;box-shadow:0 8px 32px rgba(0,0,0,.4);animation:fadeIn .3s ease both;pointer-events:auto;max-width:320px`;
  t.textContent = msg;
  c.appendChild(t);
  document.body.appendChild(c);
  setTimeout(() => { t.style.opacity='0'; t.style.transition='opacity 0.3s'; setTimeout(() => c.remove(), 300); }, 3500);
}

export function showBadgeToast(badge) {
  const existing = document.querySelector('.badge-toast');
  if (existing) existing.remove();
  const t = document.createElement('div');
  t.className = 'badge-toast';
  t.style.cssText = 'position:fixed;top:80px;right:24px;z-index:9999;background:linear-gradient(135deg,#16161f,#1e1e2a);border:1px solid rgba(251,191,36,0.3);border-radius:14px;padding:16px 20px;box-shadow:0 12px 48px rgba(0,0,0,.6);animation:bounceIn .5s ease both;max-width:280px;font-family:Sora,sans-serif';
  t.innerHTML = `<div style="display:flex;align-items:center;gap:12px"><span style="font-size:2rem">${badge.icon}</span><div><div style="font-size:.75rem;font-weight:600;color:#fbbf24;margin-bottom:2px">🏆 LOGRO DESBLOQUEADO</div><div style="font-weight:700;color:#f0f0f5">${badge.name}</div><div style="font-size:.8rem;color:#9898b0">${badge.desc}</div></div></div>`;
  document.body.appendChild(t);
  setTimeout(() => { t.style.opacity='0'; t.style.transition='all 0.5s'; setTimeout(() => t.remove(), 500); }, 4000);
}

export const SUBJECTS = ['Matemáticas','Español','Estudios Sociales','Ciencias','Inglés','Física','Química','Biología','Historia','Geografía','Educación Cívica','Arte','Música','Filosofía'];
export const GRADES = ['7° año','8° año','9° año','10° año','11° año','12° año','Bachillerato MEP'];
