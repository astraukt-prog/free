// === Конфигурация ===
const DEFAULTS = {
    focus: 25,
    shortBreak: 5,
    longBreak: 15
};

const MODE_LABELS = {
    focus: 'Фокус',
    shortBreak: 'Короткий перерыв',
    longBreak: 'Длинный перерыв'
};

const COLORS = {
    focus: '#e74c3c',
    shortBreak: '#27ae60',
    longBreak: '#2980b9'
};

// === Состояние приложения ===
let state = {
    mode: 'focus',
    timeLeft: DEFAULTS.focus * 60,
    totalTime: DEFAULTS.focus * 60,
    isRunning: false,
    intervalId: null,
    settings: { ...DEFAULTS }
};

// === DOM элементы ===
const elements = {
    timer: document.getElementById('timer'),
    modeLabel: document.getElementById('modeLabel'),
    btnStart: document.getElementById('btnStart'),
    btnPause: document.getElementById('btnPause'),
    btnReset: document.getElementById('btnReset'),
    btnSaveSettings: document.getElementById('btnSaveSettings'),
    focusDuration: document.getElementById('focusDuration'),
    shortBreakDuration: document.getElementById('shortBreakDuration'),
    longBreakDuration: document.getElementById('longBreakDuration'),
    statSessions: document.getElementById('statSessions'),
    statMinutes: document.getElementById('statMinutes'),
    statStreak: document.getElementById('statStreak'),
    ringProgress: document.querySelector('.ring-progress'),
    timerDisplay: document.querySelector('.timer-display')
};

// === LocalStorage ===
function loadSettings() {
    const saved = localStorage.getItem('pomodoro_settings');
    if (saved) {
        state.settings = JSON.parse(saved);
        elements.focusDuration.value = state.settings.focus;
        elements.shortBreakDuration.value = state.settings.shortBreak;
        elements.longBreakDuration.value = state.settings.longBreak;
    }
}

function saveSettings() {
    localStorage.setItem('pomodoro_settings', JSON.stringify(state.settings));
}

function loadStats() {
    const today = getTodayKey();
    const saved = localStorage.getItem(`pomodoro_stats_${today}`);
    if (saved) {
        return JSON.parse(saved);
    }
    return { sessions: 0, minutes: 0 };
}

function saveStats(stats) {
    const today = getTodayKey();
    localStorage.setItem(`pomodoro_stats_${today}`, JSON.stringify(stats));
}

function loadStreak() {
    const saved = localStorage.getItem('pomodoro_streak');
    if (saved) {
        return JSON.parse(saved);
    }
    return { lastDate: null, count: 0 };
}

function saveStreak(streak) {
    localStorage.setItem('pomodoro_streak', JSON.stringify(streak));
}

function getTodayKey() {
    return new Date().toISOString().split('T')[0];
}

// === Таймер ===
function updateDisplay() {
    const minutes = Math.floor(state.timeLeft / 60);
    const seconds = state.timeLeft % 60;
    elements.timer.textContent = `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
    
    // Обновить прогресс-кольцо
    const progress = 1 - (state.timeLeft / state.totalTime);
    const circumference = 2 * Math.PI * 90;
    const offset = circumference * (1 - progress);
    elements.ringProgress.style.strokeDashoffset = offset;
    
    // Обновить заголовок вкладки
    document.title = `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')} — Pomodoro`;
}

function setMode(mode) {
    state.mode = mode;
    state.timeLeft = state.settings[mode] * 60;
    state.totalTime = state.settings[mode] * 60;
    state.isRunning = false;
    
    if (state.intervalId) {
        clearInterval(state.intervalId);
        state.intervalId = null;
    }
    
    // Обновить UI
    elements.modeLabel.textContent = MODE_LABELS[mode];
    
    // Обновить цвет
    document.documentElement.style.setProperty('--active-mode', COLORS[mode]);
    
    // Обновить кнопки режимов
    document.querySelectorAll('.mode-btn').forEach(btn => {
        btn.classList.toggle('active', btn.dataset.mode === mode);
    });
    
    // Обновить кнопки управления
    elements.btnStart.disabled = false;
    elements.btnPause.disabled = true;
    
    updateDisplay();
}

function startTimer() {
    if (state.isRunning) return;
    
    state.isRunning = true;
    elements.btnStart.disabled = true;
    elements.btnPause.disabled = false;
    
    state.intervalId = setInterval(() => {
        state.timeLeft--;
        
        if (state.timeLeft <= 0) {
            completeSession();
            return;
        }
        
        updateDisplay();
    }, 1000);
}

function pauseTimer() {
    if (!state.isRunning) return;
    
    state.isRunning = false;
    clearInterval(state.intervalId);
    state.intervalId = null;
    
    elements.btnStart.disabled = false;
    elements.btnPause.disabled = true;
}

function resetTimer() {
    pauseTimer();
    state.timeLeft = state.totalTime;
    elements.btnStart.disabled = false;
    elements.btnPause.disabled = true;
    updateDisplay();
}

function completeSession() {
    pauseTimer();
    
    // Анимация завершения
    elements.timerDisplay.classList.add('pulse');
    setTimeout(() => elements.timerDisplay.classList.remove('pulse'), 1500);
    
    // Обновить статистику если это была сессия фокуса
    if (state.mode === 'focus') {
        const stats = loadStats();
        stats.sessions += 1;
        stats.minutes += state.settings.focus;
        saveStats(stats);
        
        // Обновить серию
        updateStreak();
        
        updateStatsDisplay();
        showNotification(`🎉 Сессия завершена! ${state.settings.focus} минут фокуса`);
    } else {
        showNotification('⏰ Перерыв окончен! Время фокусироваться!');
    }
    
    // Звуковое уведомление
    playNotificationSound();
    
    // Автоматически переключить режим
    if (state.mode === 'focus') {
        const stats = loadStats();
        if (stats.sessions % 4 === 0) {
            setMode('longBreak');
        } else {
            setMode('shortBreak');
        }
    } else {
        setMode('focus');
    }
}

// === Статистика ===
function updateStatsDisplay() {
    const stats = loadStats();
    const streak = loadStreak();
    
    elements.statSessions.textContent = stats.sessions;
    elements.statMinutes.textContent = stats.minutes;
    elements.statStreak.textContent = streak.count;
}

function updateStreak() {
    const today = getTodayKey();
    const streak = loadStreak();
    
    if (streak.lastDate === today) {
        // Уже обновлено сегодня
        return;
    }
    
    const yesterday = new Date();
    yesterday.setDate(yesterday.getDate() - 1);
    const yesterdayKey = yesterday.toISOString().split('T')[0];
    
    if (streak.lastDate === yesterdayKey) {
        streak.count += 1;
    } else if (streak.lastDate !== today) {
        streak.count = 1;
    }
    
    streak.lastDate = today;
    saveStreak(streak);
}

// === Уведомления ===
function showNotification(message) {
    // Удалить существующее уведомление
    const existing = document.querySelector('.notification');
    if (existing) existing.remove();
    
    const notification = document.createElement('div');
    notification.className = 'notification';
    notification.textContent = message;
    document.body.appendChild(notification);
    
    setTimeout(() => notification.classList.add('show'), 10);
    setTimeout(() => {
        notification.classList.remove('show');
        setTimeout(() => notification.remove(), 300);
    }, 4000);
}

function playNotificationSound() {
    // Использовать Web Audio API для звука
    try {
        const audioCtx = new (window.AudioContext || window.webkitAudioContext)();
        
        const playTone = (freq, startTime, duration) => {
            const osc = audioCtx.createOscillator();
            const gain = audioCtx.createGain();
            osc.connect(gain);
            gain.connect(audioCtx.destination);
            osc.frequency.value = freq;
            osc.type = 'sine';
            gain.gain.setValueAtTime(0.3, startTime);
            gain.gain.exponentialRampToValueAtTime(0.01, startTime + duration);
            osc.start(startTime);
            osc.stop(startTime + duration);
        };
        
        const now = audioCtx.currentTime;
        playTone(523.25, now, 0.2);        // C5
        playTone(659.25, now + 0.2, 0.2);  // E5
        playTone(783.99, now + 0.4, 0.4);  // G5
    } catch (e) {
        // Звук не поддерживается, игнорируем
    }
}

// === Обработчики событий ===
function initEventListeners() {
    // Кнопки режимов
    document.querySelectorAll('.mode-btn').forEach(btn => {
        btn.addEventListener('click', () => {
            if (state.isRunning) {
                if (!confirm('Таймер запущен. Переключить режим?')) return;
            }
            setMode(btn.dataset.mode);
        });
    });
    
    // Управление
    elements.btnStart.addEventListener('click', startTimer);
    elements.btnPause.addEventListener('click', pauseTimer);
    elements.btnReset.addEventListener('click', resetTimer);
    
    // Сохранение настроек
    elements.btnSaveSettings.addEventListener('click', () => {
        const focus = parseInt(elements.focusDuration.value) || DEFAULTS.focus;
        const shortBreak = parseInt(elements.shortBreakDuration.value) || DEFAULTS.shortBreak;
        const longBreak = parseInt(elements.longBreakDuration.value) || DEFAULTS.longBreak;
        
        state.settings = {
            focus: Math.max(1, Math.min(120, focus)),
            shortBreak: Math.max(1, Math.min(30, shortBreak)),
            longBreak: Math.max(1, Math.min(60, longBreak))
        };
        
        saveSettings();
        
        // Обновить значения в полях (на случай выхода за пределы)
        elements.focusDuration.value = state.settings.focus;
        elements.shortBreakDuration.value = state.settings.shortBreak;
        elements.longBreakDuration.value = state.settings.longBreak;
        
        // Сбросить таймер с новыми настройками
        setMode(state.mode);
        
        showNotification('✅ Настройки сохранены');
    });
    
    // Клавиатурные сокращения
    document.addEventListener('keydown', (e) => {
        if (e.target.tagName === 'INPUT') return;
        
        switch (e.code) {
            case 'Space':
                e.preventDefault();
                if (state.isRunning) {
                    pauseTimer();
                } else {
                    startTimer();
                }
                break;
            case 'KeyR':
                resetTimer();
                break;
            case 'Digit1':
                setMode('focus');
                break;
            case 'Digit2':
                setMode('shortBreak');
                break;
            case 'Digit3':
                setMode('longBreak');
                break;
        }
    });
}

// === Инициализация ===
function init() {
    loadSettings();
    setMode('focus');
    updateStatsDisplay();
    initEventListeners();
}

// Запуск
document.addEventListener('DOMContentLoaded', init);
