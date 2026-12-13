/* --- DOM Elements --- */
const videoElement = document.getElementById('webcam-video');
const canvasElement = document.getElementById('game-canvas');
const canvasCtx = canvasElement.getContext('2d');
const scoreDisplay = document.getElementById('score-display');
const scoreIcon = document.getElementById('score-icon');
const timeDisplay = document.getElementById('time-display');
const overlayScreen = document.getElementById('overlay-screen');
const modalTitle = document.getElementById('modal-title');
const modalDesc = document.getElementById('modal-desc');
const startBtn = document.getElementById('start-btn');
const loadingSpinner = document.getElementById('loading-spinner');

/* Start Menu Elements */
const startMenu = document.getElementById('start-menu');
const menuTitleEl = document.getElementById('menu-title');
const menuSubtitleEl = document.getElementById('menu-subtitle');
const menuStartBtn = document.getElementById('menu-start-btn');
const themeChristmasBtn = document.getElementById('theme-christmas-btn');
const themeClassicBtn = document.getElementById('theme-classic-btn');
const modeNormalBtn = document.getElementById('mode-normal-btn');
const modeEndlessBtn = document.getElementById('mode-endless-btn');
const modeDescEl = document.getElementById('mode-desc');
const timerStat = document.getElementById('timer-stat');
const livesStat = document.getElementById('lives-stat');
const livesDisplay = document.getElementById('lives-display');

/* --- Holiday & Classic Theme Definitions --- */
const THEMES = {
    christmas: {
        id: 'christmas',
        title: 'MunchAR 🎄',
        subtitle: 'Open your mouth to catch Christmas treats in AR!',
        scoreIcon: '🍪',
        hazardIcon: '🪨',
        itemLabel: 'treats',
        hazardLabel: 'lumps of coal',
        hazardText: 'COAL!',
        popColor: 'rgba(255, 215, 0, 0.85)',
        hasSantaHat: true,
        hasSnow: true,
        hatUrl: 'images/christmas/santa-hat.png',
        items: [
            { key: 'candy-cane', url: 'images/christmas/candy-cane.png' },
            { key: 'gingerbread', url: 'images/christmas/gingerbread.png' },
            { key: 'cookie', url: 'images/christmas/cookie.png' },
            { key: 'pudding', url: 'images/christmas/pudding.png' },
            { key: 'hot-cocoa', url: 'images/christmas/hot-cocoa.png' }
        ],
        hazard: { key: 'coal', url: 'images/christmas/coal.png' },
        sounds: {
            eat: 'sounds/christmas/jingle-eat.mp3',
            bomb: 'sounds/bomb.mp3',
            end: 'sounds/christmas/hohoho-end.mp3'
        }
    },
    classic: {
        id: 'classic',
        title: 'MunchAR',
        subtitle: 'Open your mouth to eat fruits in AR!',
        scoreIcon: '🍎',
        hazardIcon: '💣',
        itemLabel: 'fruits',
        hazardLabel: 'bombs',
        hazardText: 'BOOM!',
        popColor: 'rgba(46, 213, 115, 0.8)',
        hasSantaHat: false,
        hasSnow: false,
        hatUrl: null,
        items: [
            { key: 'apple', url: 'images/apple.png' },
            { key: 'orange', url: 'images/orange.png' },
            { key: 'grapes', url: 'images/grapes.png' },
            { key: 'watermelon', url: 'images/watermelon.png' },
            { key: 'strawberry', url: 'images/strawberry.png' },
            { key: 'mango', url: 'images/mango.png' },
            { key: 'pineapple', url: 'images/pineapple.png' },
            { key: 'banana', url: 'images/banana.png' }
        ],
        hazard: { key: 'bomb', url: 'images/bomb.png' },
        sounds: {
            eat: 'sounds/eat.mp3',
            bomb: 'sounds/bomb.mp3',
            end: 'sounds/endgame.mp3'
        }
    }
};

let activeThemeKey = 'christmas'; // Christmas is default
let currentTheme = THEMES[activeThemeKey];

/* --- Game State --- */
let isPlaying = false;
let score = 0;
let timeLeft = 60;
let gameTimer = null;
let spawnTimer = null;
let fruits = [];
let mouthBoundingBox = null;
let smokeEffectEndTime = 0;
let smokeParticles = [];
let boomEffectEndTime = 0;
let burntFaceEndTime = 0;

/* Game Mode State */
let gameMode = 'normal'; // 'normal' or 'endless'
let lives = 3;

/* --- Asset Preloading --- */
const loadedImages = {};

function preloadAllThemeImages() {
    Object.values(THEMES).forEach(theme => {
        if (theme.hatUrl) {
            const hatImg = new Image();
            hatImg.src = theme.hatUrl;
            loadedImages[theme.hatUrl] = hatImg;
        }
        theme.items.forEach(item => {
            const img = new Image();
            img.src = item.url;
            loadedImages[item.url] = img;
        });
        const hazardImg = new Image();
        hazardImg.src = theme.hazard.url;
        loadedImages[theme.hazard.url] = hazardImg;
    });
}

preloadAllThemeImages();

/* --- Audio Assets with Web Audio Fallback --- */
let audioCtx = null;

function playSynthTone(type) {
    try {
        if (!audioCtx) {
            audioCtx = new (window.AudioContext || window.webkitAudioContext)();
        }
        if (audioCtx.state === 'suspended') audioCtx.resume();

        const now = audioCtx.currentTime;
        const osc = audioCtx.createOscillator();
        const gain = audioCtx.createGain();
        osc.connect(gain);
        gain.connect(audioCtx.destination);

        if (type === 'eat') {
            osc.type = 'triangle';
            osc.frequency.setValueAtTime(587.33, now); // D5
            osc.frequency.setValueAtTime(880, now + 0.08); // A5
            gain.gain.setValueAtTime(0.18, now);
            gain.gain.exponentialRampToValueAtTime(0.001, now + 0.25);
            osc.start(now);
            osc.stop(now + 0.25);
        } else if (type === 'bomb') {
            osc.type = 'sawtooth';
            osc.frequency.setValueAtTime(140, now);
            osc.frequency.exponentialRampToValueAtTime(42, now + 0.35);
            gain.gain.setValueAtTime(0.25, now);
            gain.gain.exponentialRampToValueAtTime(0.001, now + 0.35);
            osc.start(now);
            osc.stop(now + 0.35);
        } else if (type === 'end') {
            const notes = [523.25, 659.25, 783.99, 1046.5];
            notes.forEach((freq, idx) => {
                const o = audioCtx.createOscillator();
                const g = audioCtx.createGain();
                o.type = 'sine';
                o.frequency.setValueAtTime(freq, now + idx * 0.11);
                g.gain.setValueAtTime(0.14, now + idx * 0.11);
                g.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.11 + 0.3);
                o.connect(g);
                g.connect(audioCtx.destination);
                o.start(now + idx * 0.11);
                o.stop(now + idx * 0.11 + 0.3);
            });
        }
    } catch (_) {}
}

function playThemeSound(kind) {
    const src = currentTheme.sounds[kind];
    const audio = new Audio(src);
    audio.play().catch(() => {
        // Fallback to classic audio if Christmas MP3 isn't added yet, or synth chime
        const fallbackSrc = THEMES.classic.sounds[kind];
        if (src !== fallbackSrc) {
            const fallbackAudio = new Audio(fallbackSrc);
            fallbackAudio.play().catch(() => playSynthTone(kind));
        } else {
            playSynthTone(kind);
        }
    });
}

/* --- Theme Application --- */
function applyTheme(themeKey) {
    activeThemeKey = themeKey;
    currentTheme = THEMES[themeKey];
    document.body.dataset.theme = themeKey;

    themeChristmasBtn.classList.toggle('active', themeKey === 'christmas');
    themeClassicBtn.classList.toggle('active', themeKey === 'classic');

    menuTitleEl.textContent = currentTheme.title;
    menuSubtitleEl.textContent = currentTheme.subtitle;
    scoreIcon.textContent = currentTheme.scoreIcon;
    modalTitle.innerText = currentTheme.title;

    updateModeDescription();
    updateInstructionForMode();
}

function updateModeDescription() {
    if (gameMode === 'normal') {
        modeDescEl.textContent = `60 seconds — eat as many ${currentTheme.itemLabel} as you can!`;
    } else {
        modeDescEl.textContent = '3 lives — survive as long as you can!';
    }
}

/* --- Snowfall Particle System --- */
const snowflakes = Array.from({ length: 50 }, () => ({
    x: Math.random() * 640,
    y: Math.random() * 480,
    r: 1.5 + Math.random() * 3,
    speedY: 1 + Math.random() * 1.8,
    drift: Math.random() * Math.PI * 2
}));

function updateAndDrawSnow() {
    canvasCtx.save();
    canvasCtx.fillStyle = 'rgba(255, 255, 255, 0.85)';
    snowflakes.forEach(s => {
        s.y += s.speedY;
        s.drift += 0.025;
        s.x += Math.sin(s.drift) * 0.7;

        if (s.y > canvasElement.height) {
            s.y = -10;
            s.x = Math.random() * canvasElement.width;
        }
        if (s.x > canvasElement.width) s.x = 0;
        if (s.x < 0) s.x = canvasElement.width;

        canvasCtx.beginPath();
        canvasCtx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
        canvasCtx.fill();
    });
    canvasCtx.restore();
}

/* --- AR Santa Hat Renderer --- */
function drawSantaHat(landmarks) {
    const forehead = landmarks[10];
    const chin = landmarks[152];
    const leftTemple = landmarks[234];
    const rightTemple = landmarks[454];

    if (!forehead || !chin || !leftTemple || !rightTemple) return;

    const w = canvasElement.width;
    const h = canvasElement.height;

    const fx = forehead.x * w;
    const fy = forehead.y * h;
    const lx = leftTemple.x * w;
    const ly = leftTemple.y * h;
    const rx = rightTemple.x * w;
    const ry = rightTemple.y * h;

    const faceWidth = Math.hypot(rx - lx, ry - ly);
    const angle = Math.atan2(ry - ly, rx - lx);

    const hatWidth = faceWidth * 1.48;
    const hatHeight = hatWidth * 0.88;

    canvasCtx.save();
    canvasCtx.translate(fx, fy);
    canvasCtx.rotate(angle);
    canvasCtx.translate(20, 50);

   const hatImg = currentTheme.hatUrl ? loadedImages[currentTheme.hatUrl] : null;
    if (hatImg && hatImg.complete && hatImg.naturalWidth > 0) {
        canvasCtx.drawImage(hatImg, -hatWidth / 2, -hatHeight * 0.78, hatWidth, hatHeight);
    } else {
        // Procedural Santa Hat
        // 1. Crimson cone with shading
        const coneGrad = canvasCtx.createLinearGradient(-hatWidth * 0.4, -hatHeight, hatWidth * 0.4, 0);
        coneGrad.addColorStop(0, '#ff4d4d');
        coneGrad.addColorStop(0.55, '#d63031');
        coneGrad.addColorStop(1, '#991b1b');

        canvasCtx.fillStyle = coneGrad;
        canvasCtx.beginPath();
        canvasCtx.moveTo(-hatWidth * 0.43, 0);
        canvasCtx.quadraticCurveTo(-hatWidth * 0.05, -hatHeight * 1.15, hatWidth * 0.56, -hatHeight * 0.48);
        canvasCtx.quadraticCurveTo(hatWidth * 0.36, -hatHeight * 0.25, hatWidth * 0.43, 0);
        canvasCtx.closePath();
        canvasCtx.fill();

        // 2. Fluffy white pom-pom
        canvasCtx.fillStyle = '#ffffff';
        canvasCtx.shadowColor = 'rgba(0, 0, 0, 0.25)';
        canvasCtx.shadowBlur = 8;
        canvasCtx.beginPath();
        canvasCtx.arc(hatWidth * 0.56, -hatHeight * 0.48, hatWidth * 0.12, 0, Math.PI * 2);
        canvasCtx.fill();

        // 3. White fur brim
        canvasCtx.fillStyle = '#f8fafc';
        canvasCtx.beginPath();
        if (canvasCtx.roundRect) {
            canvasCtx.roundRect(-hatWidth * 0.48, -hatHeight * 0.13, hatWidth * 0.96, hatHeight * 0.24, 18);
        } else {
            canvasCtx.rect(-hatWidth * 0.48, -hatHeight * 0.13, hatWidth * 0.96, hatHeight * 0.24);
        }
        canvasCtx.fill();
    }

    canvasCtx.restore();
}

/* --- MediaPipe Setup --- */
let faceMeshReady = false;

const faceMesh = new FaceMesh({
    locateFile: (file) => `https://cdn.jsdelivr.net/npm/@mediapipe/face_mesh/${file}`
});

faceMesh.setOptions({
    maxNumFaces: 1,
    refineLandmarks: true,
    minDetectionConfidence: 0.5,
    minTrackingConfidence: 0.5
});

faceMesh.onResults(onResults);

const camera = new Camera(videoElement, {
    onFrame: async () => {
        await faceMesh.send({ image: videoElement });
    },
    width: 640,
    height: 480
});

camera.start().catch((err) => {
    console.error('Camera start error:', err);
});

/* --- Start Menu Logic --- */
function initStartMenu() {
    themeChristmasBtn.addEventListener('click', () => applyTheme('christmas'));
    themeClassicBtn.addEventListener('click', () => applyTheme('classic'));

    modeNormalBtn.addEventListener('click', () => {
        gameMode = 'normal';
        modeNormalBtn.classList.add('active');
        modeEndlessBtn.classList.remove('active');
        updateModeDescription();
    });

    modeEndlessBtn.addEventListener('click', () => {
        gameMode = 'endless';
        modeEndlessBtn.classList.add('active');
        modeNormalBtn.classList.remove('active');
        updateModeDescription();
    });

    menuStartBtn.addEventListener('click', () => {
        startMenu.classList.add('hidden');

        if (faceMeshReady) {
            startGame();
        } else {
            overlayScreen.classList.remove('hidden');
            modalTitle.innerText = currentTheme.title;
            modalDesc.innerHTML = 'Loading Face Tracking... Please ensure your face is well-lit.';
            loadingSpinner.classList.remove('hidden');
            startBtn.classList.add('hidden');
        }
    });
}

applyTheme('christmas');
initStartMenu();
overlayScreen.classList.add('hidden');

/* --- Landmark Processing & Drawing --- */
function onResults(results) {
    if (!faceMeshReady) {
        faceMeshReady = true;
        loadingSpinner.classList.add('hidden');
        startBtn.classList.remove('hidden');
        const instructions = document.getElementById('instructions');
        if (instructions) instructions.classList.remove('hidden');
        modalDesc.innerHTML = "Tracking Ready! Ready to play.";
        updateInstructionForMode();
    }

    if (videoElement.videoWidth && canvasElement.width !== videoElement.videoWidth) {
        canvasElement.width = videoElement.videoWidth;
        canvasElement.height = videoElement.videoHeight;
    }

    canvasCtx.clearRect(0, 0, canvasElement.width, canvasElement.height);

    // Draw falling snow behind/around AR elements in Christmas theme
    if (currentTheme.hasSnow) {
        updateAndDrawSnow();
    }

    if (results.multiFaceLandmarks && results.multiFaceLandmarks.length > 0) {
        const landmarks = results.multiFaceLandmarks[0];

        const upperLip = landmarks[13];
        const lowerLip = landmarks[14];
        const leftMouth = landmarks[78];
        const rightMouth = landmarks[308];

        const mouthOpenRatio = getMouthOpenRatio(upperLip, lowerLip, leftMouth, rightMouth);
        const isMouthOpen = mouthOpenRatio > 0.2;

        const mouthCenter = {
            x: (upperLip.x + lowerLip.x) / 2 * canvasElement.width,
            y: (upperLip.y + lowerLip.y) / 2 * canvasElement.height
        };

        const mouthWidthPixels = getDistance(leftMouth, rightMouth) * canvasElement.width;
        const mouthHitRadius = isMouthOpen ? mouthWidthPixels * 0.6 : mouthWidthPixels * 0.2;

        mouthBoundingBox = {
            x: mouthCenter.x,
            y: mouthCenter.y,
            radius: mouthHitRadius,
            isOpen: isMouthOpen
        };

        // Draw AR Santa Hat on the player's head
        if (currentTheme.hasSantaHat) {
            drawSantaHat(landmarks);
        }

        if (isPlaying && performance.now() < burntFaceEndTime) {
            drawBurntFace(landmarks);
        }
    } else {
        mouthBoundingBox = null;
    }

    if (isPlaying) {
        if (performance.now() < smokeEffectEndTime || smokeParticles.length > 0) {
            updateAndDrawWindySmoke();
            canvasCtx.globalAlpha = 1.0;
        }
        updateAndDrawFruits();

        if (performance.now() < boomEffectEndTime) {
            drawBoomEffect();
        }
    }
}

function getDistance(p1, p2) {
    return Math.sqrt(Math.pow(p1.x - p2.x, 2) + Math.pow(p1.y - p2.y, 2));
}

function getMouthOpenRatio(upper, lower, left, right) {
    const verticalD = getDistance(upper, lower);
    const horizontalD = getDistance(left, right);
    return horizontalD === 0 ? 0 : verticalD / horizontalD;
}

/* --- Procedural Holiday & Fallback Sprites --- */
function drawProceduralSprite(key, size) {
    const r = size * 0.85;
    if (key === 'coal') {
        // Lump of coal with glowing ember cracks
        canvasCtx.fillStyle = '#1e272e';
        canvasCtx.beginPath();
        canvasCtx.moveTo(-r * 0.8, -r * 0.2);
        canvasCtx.lineTo(-r * 0.3, -r * 0.85);
        canvasCtx.lineTo(r * 0.5, -r * 0.7);
        canvasCtx.lineTo(r * 0.85, 0);
        canvasCtx.lineTo(r * 0.45, r * 0.8);
        canvasCtx.lineTo(-r * 0.5, r * 0.75);
        canvasCtx.closePath();
        canvasCtx.fill();

        canvasCtx.strokeStyle = '#ff6b6b';
        canvasCtx.lineWidth = 3;
        canvasCtx.beginPath();
        canvasCtx.moveTo(-r * 0.3, -r * 0.2);
        canvasCtx.lineTo(r * 0.2, r * 0.15);
        canvasCtx.lineTo(-r * 0.1, r * 0.45);
        canvasCtx.stroke();
    } else if (key === 'candy-cane') {
        canvasCtx.lineCap = 'round';
        canvasCtx.lineWidth = r * 0.34;
        canvasCtx.strokeStyle = '#ffffff';
        canvasCtx.beginPath();
        canvasCtx.arc(0, -r * 0.25, r * 0.38, Math.PI, 0);
        canvasCtx.lineTo(r * 0.38, r * 0.7);
        canvasCtx.stroke();

        canvasCtx.setLineDash([r * 0.25, r * 0.25]);
        canvasCtx.strokeStyle = '#e11d48';
        canvasCtx.stroke();
        canvasCtx.setLineDash([]);
    } else if (key === 'gingerbread') {
        canvasCtx.fillStyle = '#b45309';
        // Head
        canvasCtx.beginPath();
        canvasCtx.arc(0, -r * 0.45, r * 0.32, 0, Math.PI * 2);
        canvasCtx.fill();
        // Body & arms
        canvasCtx.beginPath();
        canvasCtx.roundRect(-r * 0.65, -r * 0.18, r * 1.3, r * 0.32, 10);
        canvasCtx.roundRect(-r * 0.32, -r * 0.2, r * 0.64, r * 0.9, 12);
        canvasCtx.fill();
        // Icing buttons
        canvasCtx.fillStyle = '#ffffff';
        canvasCtx.beginPath();
        canvasCtx.arc(0, r * 0.1, r * 0.08, 0, Math.PI * 2);
        canvasCtx.arc(0, r * 0.38, r * 0.08, 0, Math.PI * 2);
        canvasCtx.fill();
    } else if (key === 'cookie') {
        canvasCtx.fillStyle = '#d97706';
        canvasCtx.beginPath();
        canvasCtx.arc(0, 0, r * 0.75, 0, Math.PI * 2);
        canvasCtx.fill();
        canvasCtx.fillStyle = '#451a03';
        [[-0.3, -0.25], [0.25, -0.3], [0, 0.05], [-0.25, 0.35], [0.3, 0.28]].forEach(([cx, cy]) => {
            canvasCtx.beginPath();
            canvasCtx.arc(r * cx, r * cy, r * 0.11, 0, Math.PI * 2);
            canvasCtx.fill();
        });
    } else if (key === 'pudding') {
        canvasCtx.fillStyle = '#5c2d16';
        canvasCtx.beginPath();
        canvasCtx.arc(0, r * 0.1, r * 0.72, Math.PI, 0);
        canvasCtx.closePath();
        canvasCtx.fill();
        // White icing top + holly berry
        canvasCtx.fillStyle = '#ffffff';
        canvasCtx.beginPath();
        canvasCtx.arc(0, -r * 0.35, r * 0.38, Math.PI, 0);
        canvasCtx.fill();
        canvasCtx.fillStyle = '#dc2626';
        canvasCtx.beginPath();
        canvasCtx.arc(0, -r * 0.65, r * 0.12, 0, Math.PI * 2);
        canvasCtx.fill();
    } else if (key === 'hot-cocoa') {
        canvasCtx.fillStyle = '#dc2626';
        canvasCtx.beginPath();
        canvasCtx.roundRect(-r * 0.55, -r * 0.45, r * 1.1, r * 1.15, 12);
        canvasCtx.fill();
        // Marshmallows
        canvasCtx.fillStyle = '#ffffff';
        canvasCtx.beginPath();
        canvasCtx.arc(-r * 0.2, -r * 0.48, r * 0.18, 0, Math.PI * 2);
        canvasCtx.arc(r * 0.18, -r * 0.48, r * 0.18, 0, Math.PI * 2);
        canvasCtx.fill();
    } else {
        canvasCtx.fillStyle = '#ff4757';
        canvasCtx.beginPath();
        canvasCtx.arc(0, 0, size / 2, 0, Math.PI * 2);
        canvasCtx.fill();
    }
}

/* --- Game Engine Logic --- */
let lastSpawnX = -999;
let lastLane = -1;
let lastItemKey = null;
let itemBag = [];

function getNextThemeItem() {
    if (itemBag.length === 0) {
        itemBag = [...currentTheme.items];
        for (let i = itemBag.length - 1; i > 0; i--) {
            const j = Math.floor(Math.random() * (i + 1));
            [itemBag[i], itemBag[j]] = [itemBag[j], itemBag[i]];
        }
        if (itemBag.length > 1 && itemBag[itemBag.length - 1].key === lastItemKey) {
            [itemBag[0], itemBag[itemBag.length - 1]] = [itemBag[itemBag.length - 1], itemBag[0]];
        }
    }
    const nextItem = itemBag.pop();
    lastItemKey = nextItem.key;
    return nextItem;
}

function getSpreadSpawnX() {
    const padding = canvasElement.width * 0.1;
    const usableWidth = canvasElement.width - padding * 2;
    const laneCount = 5;
    const laneWidth = usableWidth / laneCount;

    let lane = Math.floor(Math.random() * laneCount);
    if (lane === lastLane) {
        lane = (lane + 1 + Math.floor(Math.random() * (laneCount - 1))) % laneCount;
    }
    lastLane = lane;

    let spawnX = padding + lane * laneWidth + Math.random() * laneWidth;

    if (Math.abs(spawnX - lastSpawnX) < 110) {
        spawnX = lastSpawnX < canvasElement.width / 2
            ? Math.min(canvasElement.width - padding, lastSpawnX + 130 + Math.random() * 80)
            : Math.max(padding, lastSpawnX - 130 - Math.random() * 80);
    }

    lastSpawnX = spawnX;
    return spawnX;
}

function spawnFruit() {
    if (!isPlaying) return;

    const spawnX = getSpreadSpawnX();
    const isBomb = Math.random() < 0.2;
    const chosenObj = isBomb ? currentTheme.hazard : getNextThemeItem();

    let minSpeed = 3;
    let speedVar = 4;

    if (gameMode === 'normal') {
        if (timeLeft <= 20) {
            minSpeed = 6.5;
            speedVar = 5.5;
        }
    } else {
        const speedLevel = Math.floor(score / 20);
        minSpeed = 3 + speedLevel * 1.5;
        speedVar = 4 + speedLevel;
    }

    fruits.push({
        id: Math.random().toString(),
        key: chosenObj.key,
        url: chosenObj.url,
        isBomb: isBomb,
        x: spawnX,
        y: -60 - Math.random() * 50,
        speed: minSpeed + Math.random() * speedVar,
        size: 50,
        rotation: Math.random() * Math.PI * 2,
        rotationSpeed: (Math.random() - 0.5) * 0.16,
        dead: false
    });

    spawnTimer = setTimeout(spawnFruit, 850 + Math.random() * 450);
}

function updateAndDrawFruits() {
    for (let i = fruits.length - 1; i >= 0; i--) {
        const f = fruits[i];

        f.y += f.speed;
        f.rotation += f.rotationSpeed;

        const imgToDraw = loadedImages[f.url];
        canvasCtx.save();
        canvasCtx.translate(f.x, f.y);
        canvasCtx.rotate(f.rotation);

        if (imgToDraw && imgToDraw.complete && imgToDraw.naturalWidth > 0) {
            if (activeThemeKey === 'christmas') {
                canvasCtx.drawImage(imgToDraw, -50, -50, 100, 100);
            } else{
	    const aspect = imgToDraw.width / imgToDraw.height;
            const maxDim = f.size * 2;
            let drawWidth = maxDim;
            let drawHeight = maxDim;

            if (aspect > 1) {
                drawHeight = drawWidth / aspect;
            } else {
                drawWidth = drawHeight * aspect;
            }
            canvasCtx.drawImage(imgToDraw, -drawWidth / 2, -drawHeight / 2, drawWidth, drawHeight);
            }
        } else {
            drawProceduralSprite(f.key, f.size);
        }
        canvasCtx.restore();

        // Check collisions against Mouth
        if (mouthBoundingBox && mouthBoundingBox.isOpen && !f.dead) {
            const dist = Math.hypot(f.x - mouthBoundingBox.x, f.y - mouthBoundingBox.y);

            if (dist < mouthBoundingBox.radius + (f.size / 2)) {
                f.dead = true;

                if (f.isBomb) {
                    if (gameMode === 'normal') {
                        timeLeft = Math.max(0, timeLeft - 5);
                        timeDisplay.innerText = timeLeft;
                    } else {
                        lives--;
                        updateLivesDisplay();
                    }

                    playThemeSound('bomb');
                    smokeEffectEndTime = performance.now() + 2000;
                    boomEffectEndTime = performance.now() + 1000;
                    burntFaceEndTime = performance.now() + 2000;
                    createWindySmoke();

                    if (gameMode === 'normal' && timeLeft <= 0) {
                        endGame();
                    } else if (gameMode === 'endless' && lives <= 0) {
                        endGame();
                    }
                } else {
                    score++;
                    scoreDisplay.innerText = score;
                    playThemeSound('eat');
                    drawPopEffect(f.x, f.y);
                }
            }
        }

        if (f.y > canvasElement.height + 100 || f.dead) {
            fruits.splice(i, 1);
        }
    }
}

function drawPopEffect(x, y) {
    canvasCtx.beginPath();
    canvasCtx.arc(x, y, 40, 0, 2 * Math.PI);
    canvasCtx.fillStyle = 'rgba(255, 255, 255, 0.45)';
    canvasCtx.fill();
    canvasCtx.beginPath();
    canvasCtx.arc(x, y, 60, 0, 2 * Math.PI);
    canvasCtx.strokeStyle = currentTheme.popColor;
    canvasCtx.lineWidth = 4;
    canvasCtx.stroke();
    canvasCtx.globalAlpha = 1.0;
}

function createWindySmoke() {
    const particleCount = 60 + Math.random() * 40;
    for (let i = 0; i < particleCount; i++) {
        smokeParticles.push({
            x: canvasElement.width + Math.random() * 200,
            y: Math.random() * canvasElement.height,
            vx: -(10 + Math.random() * 25),
            vy: -2 + Math.random() * 4,
            radius: 40 + Math.random() * 100,
            life: 1.0,
            decay: 0.01 + Math.random() * 0.02
        });
    }
}

function drawBurntFace(landmarks) {
    const sootSpots = [
        { index: 2, size: 70 },
        { index: 205, size: 55 },
        { index: 425, size: 55 },
        { index: 152, size: 60 },
        { index: 33, size: 45 },
        { index: 263, size: 45 },
        { index: 10, size: 60 }
    ];

    canvasCtx.save();
    canvasCtx.globalCompositeOperation = 'multiply';

    sootSpots.forEach(spot => {
        const lm = landmarks[spot.index];
        if (!lm) return;

        const cx = lm.x * canvasElement.width;
        const cy = lm.y * canvasElement.height;

        const grad = canvasCtx.createRadialGradient(cx, cy, 0, cx, cy, spot.size);
        grad.addColorStop(0, 'rgba(10, 10, 15, 0.7)');
        grad.addColorStop(0.4, 'rgba(20, 20, 25, 0.5)');
        grad.addColorStop(0.7, 'rgba(30, 30, 30, 0.2)');
        grad.addColorStop(1, 'rgba(0, 0, 0, 0)');

        canvasCtx.beginPath();
        canvasCtx.arc(cx, cy, spot.size, 0, 2 * Math.PI);
        canvasCtx.fillStyle = grad;
        canvasCtx.fill();
    });

    canvasCtx.globalCompositeOperation = 'source-over';

    const upperLip = landmarks[13];
    const lowerLip = landmarks[14];
    if (upperLip && lowerLip) {
        const mx = ((upperLip.x + lowerLip.x) / 2) * canvasElement.width;
        const my = ((upperLip.y + lowerLip.y) / 2) * canvasElement.height;

        const t = performance.now();
        for (let i = 0; i < 8; i++) {
            const phase = ((t * 0.001) + (i * 0.125)) % 1.0;
            const sy = my - (phase * 200);
            const sx = mx + Math.sin(phase * Math.PI * 6 + i) * 30;
            const sSize = 10 + phase * 40;
            const opacity = Math.max(0, 0.6 - phase * 0.6);

            canvasCtx.beginPath();
            canvasCtx.arc(sx, sy, sSize, 0, 2 * Math.PI);
            canvasCtx.fillStyle = `rgba(160, 160, 160, ${opacity})`;
            canvasCtx.fill();
        }
    }

    canvasCtx.restore();
}

function drawBoomEffect() {
    const timeRemaining = boomEffectEndTime - performance.now();
    if (timeRemaining <= 0) return;

    const progress = 1 - (timeRemaining / 1000);
    const scale = 0.5 + Math.sin(progress * Math.PI) * 1.5;

    canvasCtx.save();
    canvasCtx.translate(canvasElement.width / 2, canvasElement.height / 2);
    canvasCtx.scale(-scale, scale);
    canvasCtx.rotate((Math.random() - 0.5) * 0.15);

    canvasCtx.font = "900 130px 'Arial Black', Impact, sans-serif";
    canvasCtx.textAlign = "center";
    canvasCtx.textBaseline = "middle";

    const grad = canvasCtx.createLinearGradient(0, -60, 0, 60);
    grad.addColorStop(0, "#ffeb3b");
    grad.addColorStop(0.5, "#ff9800");
    grad.addColorStop(1, "#f44336");

    canvasCtx.fillStyle = grad;
    canvasCtx.strokeStyle = "rgba(0,0,0,0.8)";
    canvasCtx.lineWidth = 10;

    canvasCtx.strokeText(currentTheme.hazardText, 0, 0);
    canvasCtx.fillText(currentTheme.hazardText, 0, 0);

    canvasCtx.restore();
}

function updateAndDrawWindySmoke() {
    for (let i = smokeParticles.length - 1; i >= 0; i--) {
        const p = smokeParticles[i];
        p.x += p.vx;
        p.y += p.vy;
        p.life -= p.decay;

        if (p.life > 0) {
            canvasCtx.beginPath();
            canvasCtx.arc(p.x, p.y, p.radius, 0, 2 * Math.PI);
            canvasCtx.fillStyle = `rgba(180, 180, 190, ${p.life * 0.6})`;
            canvasCtx.fill();
        } else {
            smokeParticles.splice(i, 1);
        }
    }
    canvasCtx.globalAlpha = 1.0;
}

/* --- Lives & Instructions Display --- */
function updateLivesDisplay() {
    const hearts = livesDisplay.querySelectorAll('.heart');
    hearts.forEach((heart, index) => {
        heart.classList.toggle('lost', index >= lives);
    });
}

function resetLivesDisplay() {
    const hearts = livesDisplay.querySelectorAll('.heart');
    hearts.forEach(heart => heart.classList.remove('lost'));
}

function updateInstructionForMode() {
    const instEat = document.getElementById('inst-eat');
    const instHazard = document.getElementById('inst-hazard');
    const detail = document.getElementById('instruction-mode-detail');

    if (instEat) {
        instEat.querySelector('.icon').textContent = currentTheme.scoreIcon;
        instEat.querySelector('span:last-child').textContent = `Tilt your head and open your mouth to eat ${currentTheme.itemLabel}!`;
    }
    if (instHazard) {
        instHazard.querySelector('.icon').textContent = currentTheme.hazardIcon;
        instHazard.querySelector('span:last-child').textContent = `Avoid ${currentTheme.hazardLabel}! They cost you time or lives.`;
    }
    if (!detail) return;
    if (gameMode === 'normal') {
        detail.querySelector('.icon').textContent = '⏱️';
        detail.querySelector('span:last-child').textContent = `You have 1 minute. Eat as many ${currentTheme.itemLabel} as possible!`;
    } else {
        detail.querySelector('.icon').textContent = '❤️';
        detail.querySelector('span:last-child').textContent = `3 lives — ${currentTheme.hazardLabel} cost 1 life. Survive as long as you can!`;
    }
}

/* --- App Flow Controls --- */
function startGame() {
    isPlaying = true;
    score = 0;
    fruits = [];
    smokeParticles = [];
    smokeEffectEndTime = 0;
    boomEffectEndTime = 0;
    burntFaceEndTime = 0;

    scoreDisplay.innerText = score;

    if (gameMode === 'normal') {
        timeLeft = 60;
        timeDisplay.innerText = timeLeft;
        timerStat.classList.remove('hidden');
        livesStat.classList.add('hidden');
    } else {
        lives = 3;
        resetLivesDisplay();
        timerStat.classList.add('hidden');
        livesStat.classList.remove('hidden');
    }

    overlayScreen.classList.add('hidden');
    startMenu.classList.add('hidden');
    
    if (gameTimer) {
        clearInterval(gameTimer);
        gameTimer = null;
    }
    if (spawnTimer) {
        clearTimeout(spawnTimer);
        spawnTimer = null;
    }
    lastSpawnX = -999;
    lastLane = -1;
    lastItemKey = null;
    itemBag = [];

    if (gameMode === 'normal') {
        gameTimer = setInterval(() => {
            timeLeft--;
            timeDisplay.innerText = timeLeft;
            if (timeLeft <= 0) {
                endGame();
            }
        }, 1000);
    }

    spawnFruit();
}

function endGame() {
    isPlaying = false;
    clearInterval(gameTimer);
    clearInterval(spawnTimer);

    modalTitle.innerText = activeThemeKey === 'christmas' ? "Merry Munchmas! 🎄" : "Game Over!";

    if (gameMode === 'normal') {
        modalDesc.innerHTML = `You consumed <br><strong class="final-score">${score}</strong> ${currentTheme.itemLabel}!`;
    } else {
        modalDesc.innerHTML = `You survived and ate <br><strong class="final-score">${score}</strong> ${currentTheme.itemLabel}!`;
    }

    const instructions = document.getElementById('instructions');
    if (instructions) instructions.classList.add('hidden');
    startBtn.innerText = "PLAY AGAIN!";
    overlayScreen.classList.remove('hidden');

    setTimeout(() => {
        playThemeSound('end');
    }, 800);
}

startBtn.addEventListener('click', () => {
    if (startBtn.innerText === 'PLAY AGAIN!') {
        overlayScreen.classList.add('hidden');
        startMenu.classList.remove('hidden');
    } else {
        startGame();
    }
});