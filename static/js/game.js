let score = 0;
let streak = 0;
let highScore = localStorage.getItem('flagquest_highscore') || 0;
let currentCountry = null;
let isAnswered = false;
let selectedRegion = 'all';
let autoNextTimer = null;
let mapSDK = null;
let guessedCountryIds = new Set();

window.addEventListener('DOMContentLoaded', () => {
    initMap();
    updateStatsDisplay();
    setTimeout(nextQuestion, 800);

    document.getElementById('restartBtn').addEventListener('click', () => {
        score = 0;
        streak = 0;
        guessedCountryIds.clear();
        updateStatsDisplay();
        if (mapSDK) mapSDK.resetAll();
        nextQuestion();
    });

    document.getElementById('regionSelect').addEventListener('change', (e) => {
        selectedRegion = e.target.value;
        guessedCountryIds.clear();
        if (mapSDK) mapSDK.resetAll();
        nextQuestion();
    });
});

function initMap() {
    mapSDK = new WorldMapSDK('#map-container', {
        defaultColor: '#1e293b',
        hoverColor: '#38bdf8',
        selectedColor: '#10b981',
        waterColor: '#090d16',
        showCountryNameInTooltip: false, // Hide country names on hover for challenge
        onCountryClick: (country, event) => {
            handleMapClick(country);
        }
    });
}

function playSound(type) {
    try {
        const ctx = new (window.AudioContext || window.webkitAudioContext)();
        const now = ctx.currentTime;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.connect(gain);
        gain.connect(ctx.destination);

        if (type === 'success') {
            osc.frequency.setValueAtTime(440, now);
            osc.frequency.setValueAtTime(660, now + 0.1);
            gain.gain.setValueAtTime(0.2, now);
            gain.gain.exponentialRampToValueAtTime(0.01, now + 0.3);
            osc.start(now);
            osc.stop(now + 0.3);
        } else {
            osc.frequency.setValueAtTime(220, now);
            osc.frequency.setValueAtTime(150, now + 0.15);
            gain.gain.setValueAtTime(0.3, now);
            gain.gain.exponentialRampToValueAtTime(0.01, now + 0.3);
            osc.start(now);
            osc.stop(now + 0.3);
        }
    } catch(e) {}
}

function updateStatsDisplay() {
    document.getElementById('scoreVal').textContent = score;
    document.getElementById('streakVal').textContent = streak;
    document.getElementById('highScoreVal').textContent = highScore;
}

function getFilteredCountries() {
    if (selectedRegion === 'all') return COUNTRIES;
    return COUNTRIES.filter(c => c.region === selectedRegion);
}

function nextQuestion() {
    isAnswered = false;
    if (autoNextTimer) clearTimeout(autoNextTimer);

    const banner = document.getElementById('feedbackBanner');
    banner.style.display = 'none';

    const pool = getFilteredCountries();
    let available = pool.filter(c => !guessedCountryIds.has(c.id));

    if (available.length === 0) {
        guessedCountryIds.clear();
        available = pool;
    }

    currentCountry = available[Math.floor(Math.random() * available.length)];

    const flagImg = document.getElementById('flagImg');
    flagImg.src = `https://flagcdn.com/w320/${currentCountry.code}.png`;

    const flagEl = document.getElementById('flagDisplay');
    flagEl.style.animation = 'none';
    flagEl.offsetHeight;
    flagEl.style.animation = 'bounceIn 0.4s cubic-bezier(0.175, 0.885, 0.32, 1.275)';

    document.getElementById('questionInstruction').textContent = `Find ${currentCountry.name} on the map!`;
}

function handleMapClick(clickedCountryFeature) {
    if (!currentCountry || !clickedCountryFeature || isAnswered) return;

    const banner = document.getElementById('feedbackBanner');
    banner.style.display = 'block';

    const clickedId = String(clickedCountryFeature.id);
    const targetId = String(currentCountry.id);
    const clickedName = (clickedCountryFeature.properties?.name || '').trim().toLowerCase();

    const isIdMatch = clickedId === targetId;
    const isNameMatch = currentCountry.aliases.some(alias => alias.toLowerCase() === clickedName);
    const isCorrect = isIdMatch || isNameMatch;

    if (isCorrect) {
        isAnswered = true;
        guessedCountryIds.add(currentCountry.id);
        score += 15 + (streak * 3);
        streak++;
        if (score > highScore) {
            highScore = score;
            localStorage.setItem('flagquest_highscore', highScore);
        }
        mapSDK.setCountryColor(clickedCountryFeature.id, '#10b981');
        banner.className = 'feedback-banner success';
        banner.textContent = `Correct! That is ${currentCountry.name}! 🎉`;
        playSound('success');

        updateStatsDisplay();
        autoNextTimer = setTimeout(nextQuestion, 1200);
    } else {
        streak = 0;
        guessedCountryIds.clear();
        if (mapSDK) mapSDK.resetAll();
        updateStatsDisplay();

        mapSDK.setCountryColor(clickedCountryFeature.id, '#f43f5e');
        banner.className = 'feedback-banner error';
        banner.textContent = `Incorrect! Streak lost. Try again!`;
        playSound('error');

        setTimeout(() => {
            mapSDK.resetCountry(clickedCountryFeature.id);
            nextQuestion();
        }, 2000);
    }
}
