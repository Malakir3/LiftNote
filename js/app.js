// 筋トレ記録アプリ
const TABLE = 'workout_records';

const state = {
    records: [],
    currentMonth: new Date(),
    selectedDate: null,
    suggestionIndex: -1,
};

// DOM
const el = {
    form: document.getElementById('workout-form'),
    dateInput: document.getElementById('date-input'),
    exerciseInput: document.getElementById('exercise-input'),
    weightInput: document.getElementById('weight-input'),
    repsInput: document.getElementById('reps-input'),
    suggestions: document.getElementById('exercise-suggestions'),
    pastSection: document.getElementById('past-record-section'),
    pastName: document.getElementById('past-exercise-name'),
    pastList: document.getElementById('past-record-list'),
    calendarTitle: document.getElementById('calendar-title'),
    calendarGrid: document.getElementById('calendar-grid'),
    prevMonth: document.getElementById('prev-month'),
    nextMonth: document.getElementById('next-month'),
    historyList: document.getElementById('history-list'),
    historyTitle: document.getElementById('history-title'),
    toast: document.getElementById('toast'),
};

// ===== ユーティリティ =====
function formatDate(d) {
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
}

function formatDateJP(dateStr) {
    const [y, m, d] = dateStr.split('-');
    return `${y}年${parseInt(m)}月${parseInt(d)}日`;
}

function showToast(msg, type = 'success') {
    el.toast.textContent = msg;
    el.toast.className = `toast show ${type}`;
    setTimeout(() => {
        el.toast.className = 'toast';
    }, 2200);
}

// ===== API =====
async function apiList() {
    try {
        const res = await fetch(`tables/${TABLE}?limit=1000`);
        if (!res.ok) throw new Error('取得に失敗');
        const json = await res.json();
        return json.data || [];
    } catch (e) {
        console.error('API list error:', e);
        return [];
    }
}

async function apiCreate(data) {
    const res = await fetch(`tables/${TABLE}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data),
    });
    if (!res.ok) throw new Error('作成に失敗');
    return await res.json();
}

async function apiDelete(id) {
    const res = await fetch(`tables/${TABLE}/${id}`, { method: 'DELETE' });
    if (!res.ok && res.status !== 204) throw new Error('削除に失敗');
}

// ===== データロード =====
async function loadRecords() {
    state.records = await apiList();
    // 削除フラグを除外
    state.records = state.records.filter(r => !r.deleted);
    renderCalendar();
    renderHistory();
}

// ===== カレンダー描画 =====
function renderCalendar() {
    const year = state.currentMonth.getFullYear();
    const month = state.currentMonth.getMonth();
    el.calendarTitle.textContent = `${year}年 ${month + 1}月`;

    const firstDay = new Date(year, month, 1);
    const lastDay = new Date(year, month + 1, 0);
    const startWeek = firstDay.getDay();
    const totalDays = lastDay.getDate();

    // 当月の実施日セット
    const activeDates = new Set(
        state.records
            .filter(r => {
                const [y, m] = r.date.split('-').map(Number);
                return y === year && m === month + 1;
            })
            .map(r => r.date)
    );

    const today = formatDate(new Date());
    el.calendarGrid.innerHTML = '';

    // 空白セル
    for (let i = 0; i < startWeek; i++) {
        const empty = document.createElement('div');
        empty.className = 'calendar-day empty';
        el.calendarGrid.appendChild(empty);
    }

    // 日付セル
    for (let d = 1; d <= totalDays; d++) {
        const dateStr = `${year}-${String(month + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
        const cell = document.createElement('div');
        cell.className = 'calendar-day';
        cell.textContent = d;
        cell.dataset.date = dateStr;

        if (activeDates.has(dateStr)) cell.classList.add('active');
        if (dateStr === today) cell.classList.add('today');
        if (dateStr === state.selectedDate) cell.classList.add('selected');

        cell.addEventListener('click', () => onDayClick(dateStr));
        el.calendarGrid.appendChild(cell);
    }
}

function onDayClick(dateStr) {
    if (state.selectedDate === dateStr) {
        state.selectedDate = null;
        el.historyTitle.textContent = '最近の記録';
    } else {
        state.selectedDate = dateStr;
        el.historyTitle.textContent = `${formatDateJP(dateStr)} の記録`;
    }
    renderCalendar();
    renderHistory();
}

// ===== 履歴 =====
function renderHistory() {
    let list = [...state.records];
    if (state.selectedDate) {
        list = list.filter(r => r.date === state.selectedDate);
    }
    // 日付降順、同日内は新しいものを上に
    list.sort((a, b) => {
        if (b.date !== a.date) return b.date.localeCompare(a.date);
        return (b.created_at || 0) - (a.created_at || 0);
    });

    if (list.length === 0) {
        el.historyList.innerHTML = '<p class="empty-message">記録がありません</p>';
        return;
    }

    const limited = state.selectedDate ? list : list.slice(0, 30);
    el.historyList.innerHTML = limited.map(r => `
        <div class="history-item" data-id="${r.id}">
            <div class="info">
                <div class="ex-name">${escapeHtml(r.exercise)}</div>
                <div class="ex-date">${formatDateJP(r.date)}</div>
            </div>
            <div class="ex-stats">${r.weight}kg × ${r.reps}回</div>
            <button class="delete-btn" data-id="${r.id}" aria-label="削除"><i class="fas fa-trash"></i></button>
        </div>
    `).join('');

    el.historyList.querySelectorAll('.delete-btn').forEach(btn => {
        btn.addEventListener('click', async (e) => {
            e.stopPropagation();
            const id = btn.dataset.id;
            if (!confirm('この記録を削除しますか？')) return;
            try {
                await apiDelete(id);
                showToast('削除しました', 'success');
                await loadRecords();
            } catch (err) {
                showToast('削除に失敗しました', 'error');
            }
        });
    });
}

function escapeHtml(s) {
    return String(s).replace(/[&<>"']/g, c => ({
        '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    }[c]));
}

// ===== 種目サジェスト & 過去記録 =====
function getUniqueExercises() {
    const set = new Set(state.records.map(r => r.exercise));
    return Array.from(set);
}

function findExactMatch(name) {
    if (!name) return [];
    const lower = name.trim().toLowerCase();
    return state.records.filter(r => r.exercise.toLowerCase() === lower);
}

function renderSuggestions(query) {
    const q = query.trim().toLowerCase();
    if (!q) {
        el.suggestions.classList.remove('show');
        el.suggestions.innerHTML = '';
        return;
    }
    const all = getUniqueExercises();
    const matches = all.filter(name => name.toLowerCase().includes(q)).slice(0, 6);
    if (matches.length === 0) {
        el.suggestions.classList.remove('show');
        el.suggestions.innerHTML = '';
        return;
    }
    el.suggestions.innerHTML = matches.map((name, i) =>
        `<li data-name="${escapeHtml(name)}" data-index="${i}">${escapeHtml(name)}</li>`
    ).join('');
    el.suggestions.classList.add('show');
    state.suggestionIndex = -1;

    el.suggestions.querySelectorAll('li').forEach(li => {
        li.addEventListener('mousedown', (e) => {
            e.preventDefault();
            const name = li.dataset.name;
            el.exerciseInput.value = name;
            el.suggestions.classList.remove('show');
            renderPastRecords(name);
        });
    });
}

function renderPastRecords(name) {
    const matches = findExactMatch(name);
    if (matches.length === 0) {
        el.pastSection.classList.add('hidden');
        return;
    }
    matches.sort((a, b) => b.date.localeCompare(a.date));
    el.pastName.textContent = name;
    el.pastList.innerHTML = matches.slice(0, 20).map(r => `
        <div class="past-record-item">
            <span class="date">${formatDateJP(r.date)}</span>
            <span class="stats">${r.weight}kg × ${r.reps}回</span>
        </div>
    `).join('');
    el.pastSection.classList.remove('hidden');
}

// ===== イベント =====
el.exerciseInput.addEventListener('input', (e) => {
    const v = e.target.value;
    renderSuggestions(v);
    renderPastRecords(v);
});

el.exerciseInput.addEventListener('focus', (e) => {
    const v = e.target.value;
    if (v) renderSuggestions(v);
});

el.exerciseInput.addEventListener('blur', () => {
    setTimeout(() => el.suggestions.classList.remove('show'), 150);
});

el.exerciseInput.addEventListener('keydown', (e) => {
    const items = el.suggestions.querySelectorAll('li');
    if (items.length === 0) return;
    if (e.key === 'ArrowDown') {
        e.preventDefault();
        state.suggestionIndex = Math.min(state.suggestionIndex + 1, items.length - 1);
        updateSuggestionActive(items);
    } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        state.suggestionIndex = Math.max(state.suggestionIndex - 1, -1);
        updateSuggestionActive(items);
    } else if (e.key === 'Enter' && state.suggestionIndex >= 0) {
        e.preventDefault();
        const name = items[state.suggestionIndex].dataset.name;
        el.exerciseInput.value = name;
        el.suggestions.classList.remove('show');
        renderPastRecords(name);
    } else if (e.key === 'Escape') {
        el.suggestions.classList.remove('show');
    }
});

function updateSuggestionActive(items) {
    items.forEach((li, i) => li.classList.toggle('active', i === state.suggestionIndex));
}

el.prevMonth.addEventListener('click', () => {
    state.currentMonth = new Date(state.currentMonth.getFullYear(), state.currentMonth.getMonth() - 1, 1);
    renderCalendar();
});

el.nextMonth.addEventListener('click', () => {
    state.currentMonth = new Date(state.currentMonth.getFullYear(), state.currentMonth.getMonth() + 1, 1);
    renderCalendar();
});

el.form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const data = {
        date: el.dateInput.value,
        exercise: el.exerciseInput.value.trim(),
        weight: parseFloat(el.weightInput.value),
        reps: parseInt(el.repsInput.value, 10),
    };
    if (!data.date || !data.exercise || isNaN(data.weight) || isNaN(data.reps)) {
        showToast('全ての項目を入力してください', 'error');
        return;
    }
    try {
        await apiCreate(data);
        showToast('記録を追加しました', 'success');
        // フォームをクリア（日付は維持）
        el.exerciseInput.value = '';
        el.weightInput.value = '';
        el.repsInput.value = '';
        el.pastSection.classList.add('hidden');
        await loadRecords();
    } catch (err) {
        console.error(err);
        showToast('追加に失敗しました', 'error');
    }
});

// ===== 初期化 =====
function init() {
    el.dateInput.value = formatDate(new Date());
    loadRecords();
}

init();
