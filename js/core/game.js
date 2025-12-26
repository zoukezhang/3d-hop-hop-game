import { SoundManager } from '../managers/SoundManager.js';
import { CONFIG } from './config.js';

// --- 游戏状态变量 ---
let scene, camera, renderer;
let player;
let blocks = [];
let score = 0;
let level = 1;
let gameState = 'ready'; 
let power = 0;
let jumpDirection = 'x'; 
let targetBlockPosition = { x: 0, z: 0 };

// 物理/动画相关
let velocityY = 0;
let velocityH = 0;
const gravity = 0.6;

// DOM 元素
let scoreEl, levelEl, finalScoreEl, gameOverScreen, restartBtn, tutorialEl;

// 音频管理器
const audio = new SoundManager();

// --- 初始化 Three.js ---
export function init() {
    // 获取DOM元素
    scoreEl = document.getElementById('score-board');
    levelEl = document.getElementById('level-board');
    finalScoreEl = document.getElementById('final-score');
    gameOverScreen = document.getElementById('game-over-screen');
    restartBtn = document.getElementById('restart-btn');
    tutorialEl = document.getElementById('tutorial');
    
    scene = new THREE.Scene();
    scene.background = new THREE.Color(CONFIG.bgColor);
    scene.fog = new THREE.Fog(CONFIG.bgColor, 20, 100);

    const aspect = window.innerWidth / window.innerHeight;
    const d = 25;
    camera = new THREE.OrthographicCamera(-d * aspect, d * aspect, d, -d, 1, 1000);
    camera.position.set(20, 25, 20);
    camera.lookAt(0, 0, 0);

    renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    renderer.setSize(window.innerWidth, window.innerHeight);
    renderer.shadowMap.enabled = true;
    document.getElementById('game-container').appendChild(renderer.domElement);

    const ambientLight = new THREE.AmbientLight(0xffffff, 0.6);
    scene.add(ambientLight);

    const dirLight = new THREE.DirectionalLight(0xffffff, 0.6);
    dirLight.position.set(10, 20, 10);
    dirLight.castShadow = true;
    dirLight.shadow.mapSize.width = 2048;
    dirLight.shadow.mapSize.height = 2048;
    dirLight.shadow.camera.left = -50;
    dirLight.shadow.camera.right = 50;
    dirLight.shadow.camera.top = 50;
    dirLight.shadow.camera.bottom = -50;
    scene.add(dirLight);

    window.addEventListener('resize', onWindowResize);
    
    const container = document.getElementById('game-container');
    container.addEventListener('mousedown', (e) => {
        handleInputStart();
        // 首次点击初始化音频
        audio.init();
    });
    container.addEventListener('touchstart', (e) => { 
        e.preventDefault(); 
        handleInputStart();
        audio.init();
    }, {passive: false});
    
    container.addEventListener('mouseup', handleInputEnd);
    container.addEventListener('touchend', handleInputEnd);

    restartBtn.addEventListener('click', resetGame);

    resetGame();
    animate();
}

// --- 核心游戏逻辑 ---

function resetGame() {
    gameState = 'ready';
    score = 0;
    level = 1;
    scoreEl.innerText = score;
    updateLevelUI();
    
    power = 0;
    gameOverScreen.style.display = 'none';
    tutorialEl.style.display = 'block';

    blocks.forEach(b => scene.remove(b));
    blocks = [];
    if (player) scene.remove(player);

    camera.position.set(20, 25, 20);
    camera.lookAt(0, 0, 0);

    // 初始重置背景色
    document.body.style.backgroundColor = CONFIG.levelColors[0];
    scene.background = new THREE.Color(CONFIG.levelColors[0]);
    scene.fog = new THREE.Fog(CONFIG.levelColors[0], 20, 100);

    createBlock(0, 0, CONFIG.baseCubeSize, true); 
    createBlock(CONFIG.baseCubeSize * 3, 0, CONFIG.baseCubeSize);

    createPlayer();
}

function createBlock(x, z, size, isFirst = false) {
    const color = isFirst ? 0xffffff : CONFIG.colors[Math.floor(Math.random() * CONFIG.colors.length)];
    
    // 几何体大小
    const geometry = new THREE.BoxGeometry(size, CONFIG.baseCubeSize, size); // 高度不变，改宽度
    const material = new THREE.MeshLambertMaterial({ color: color });
    const block = new THREE.Mesh(geometry, material);
    
    // Y位置调整：方块中心在0，所以表面在 size/2
    block.position.set(x, 0, z);
    block.castShadow = true;
    block.receiveShadow = true;
    
    // 将大小信息存在userData里，方便碰撞检测读取
    block.userData.size = size;

    scene.add(block);
    blocks.push(block);

    if (blocks.length > 10) {
        const oldBlock = blocks.shift();
        scene.remove(oldBlock);
    }
}

function createPlayer() {
    const geometry = new THREE.CylinderGeometry(CONFIG.playerSize / 1.5, CONFIG.playerSize / 1.5, CONFIG.playerHeight, 32);
    geometry.translate(0, CONFIG.playerHeight / 2, 0); 
    
    const material = new THREE.MeshLambertMaterial({ color: 0x333333 });
    player = new THREE.Mesh(geometry, material);
    
    // 放在方块表面 (0 + baseCubeSize/2)
    player.position.set(0, CONFIG.baseCubeSize / 2, 0); 
    player.castShadow = true;
    player.receiveShadow = true;
    
    scene.add(player);
}

function generateNextBlock() {
    const lastBlock = blocks[blocks.length - 1];
    
    const direction = Math.random() > 0.5 ? 'x' : 'z';
    
    // 关卡难度逻辑：等级越高，可能的距离越远，且方块可能变小
    // 最小距离保证不重叠
    const minGap = 2; 
    const currentBlockSize = lastBlock.userData.size;
    
    // 下一个方块大小：每3级变小一点，最小2.5
    let nextSize = Math.max(2.5, CONFIG.baseCubeSize - Math.floor((level - 1) / 3) * 0.5);
    
    // 距离计算
    // 基础距离 + 随机距离 (随等级增加上限)
    const minDistance = (currentBlockSize/2 + nextSize/2) + minGap;
    const extraDist = 4 + (level * 0.5); // 随等级增加跳跃难度
    const distance = minDistance + Math.random() * extraDist;

    let nextX = lastBlock.position.x;
    let nextZ = lastBlock.position.z;

    if (direction === 'x') {
        nextX += distance;
        jumpDirection = 'x';
    } else {
        nextZ -= distance; 
        jumpDirection = 'z';
    }

    createBlock(nextX, nextZ, nextSize);
}

// --- 输入处理 ---

let chargeStartTime = 0;

function handleInputStart() {
    if (gameState === 'gameover' || gameState === 'jumping' || gameState === 'falling') return;
    
    gameState = 'charging';
    chargeStartTime = Date.now();
    tutorialEl.style.display = 'none';
}

function handleInputEnd() {
    if (gameState !== 'charging') return;

    const chargeDuration = Date.now() - chargeStartTime;
    const maxCharge = 1200; // 毫秒
    const actualCharge = Math.min(chargeDuration, maxCharge);
    
    power = actualCharge / maxCharge;
    
    gameState = 'jumping';
    audio.playJump(); // 播放音效
    
    player.scale.y = 1;
    player.scale.x = 1;
    player.scale.z = 1;
    player.position.y = CONFIG.baseCubeSize / 2;

    velocityY = CONFIG.jumpHeight; 
    
    // 水平跳跃距离系数
    const maxJumpDist = CONFIG.baseCubeSize * (3.5 + level * 0.1); // 等级高跳得略远一点点适应大间距
    const distance = power * maxJumpDist + 2; 
    
    const flightTime = (2 * velocityY) / gravity;
    velocityH = distance / flightTime;

    // 智能判定朝向
    const lastBlock = blocks[blocks.length - 2];
    const targetBlock = blocks[blocks.length - 1];
    
    const diffX = targetBlock.position.x - lastBlock.position.x;
    const diffZ = targetBlock.position.z - lastBlock.position.z;
    
    // 如果两个方块X差值大，说明目标在X方向
    if (Math.abs(diffX) > Math.abs(diffZ)) {
        jumpDirection = 'x';
    } else {
        jumpDirection = 'z';
    }
}

// --- 游戏循环 ---

function animate() {
    requestAnimationFrame(animate);

    if (gameState === 'charging') {
        if (player.scale.y > 0.6) {
            player.scale.y -= 0.015;
            player.scale.x += 0.01;
            player.scale.z += 0.01;
        }
        player.rotation.y += 0.2; // 蓄力时旋转快一点
    } else {
        player.rotation.y = 0;
    }

    if (gameState === 'jumping') {
        player.position.y += velocityY;
        velocityY -= gravity;

        if (jumpDirection === 'x') {
            player.position.x += velocityH;
            player.rotation.z -= 0.15;
        } else {
            player.position.z -= velocityH;
            player.rotation.x -= 0.15;
        }

        // 落地判定：当Y轴回到方块表面高度时
        if (player.position.y <= CONFIG.baseCubeSize / 2) {
            player.position.y = CONFIG.baseCubeSize / 2;
            player.rotation.x = 0;
            player.rotation.z = 0;
            checkLanding();
        }
    }

    if (gameState === 'falling') {
        // 掉落动画
        player.position.y -= 1;
        // 稍微给点水平速度，感觉像是滑下去了
        if (jumpDirection === 'x') player.position.x += 0.1;
        else player.position.z -= 0.1;
        
        // 翻滚
        player.rotation.x += 0.1;
        player.rotation.y += 0.1;

        if (player.position.y < -15) {
            triggerGameOver();
        }
    }

    updateCamera();
    renderer.render(scene, camera);
}

function checkLanding() {
    const px = player.position.x;
    const pz = player.position.z;

    const target = blocks[blocks.length - 1];
    const prev = blocks[blocks.length - 2];

    // 严格的碰撞检测
    const isOnBlock = (block) => {
        const size = block.userData.size;
        const halfSize = size / 2;
        // 玩家半径
        const pRadius = CONFIG.playerSize / 2;
        // 允许误差：如果玩家中心点在方块内，就算成功。
        const tolerance = 0; 
        
        return (
            px >= block.position.x - halfSize - tolerance &&
            px <= block.position.x + halfSize + tolerance &&
            pz >= block.position.z - halfSize - tolerance &&
            pz <= block.position.z + halfSize + tolerance
        );
    };

    if (isOnBlock(target)) {
        // 完美落在下一个
        audio.playLand();
        handleSuccess();
    } else if (isOnBlock(prev)) {
        // 没跳出去，落在原地
        audio.playLand();
        gameState = 'ready';
    } else {
        // 落在空地
        audio.playFail();
        gameState = 'falling';
    }
}

function handleSuccess() {
    score++;
    scoreEl.innerText = score;
    gameState = 'ready';
    
    // 关卡升级判定
    if (score > 0 && score % 5 === 0) {
        levelUp();
    }

    generateNextBlock();
}

function levelUp() {
    level++;
    updateLevelUI();
    
    // 改变背景色
    const colorIndex = (level - 1) % CONFIG.levelColors.length;
    const newColor = CONFIG.levelColors[colorIndex];
    
    document.body.style.backgroundColor = newColor;
    scene.background = new THREE.Color(newColor);
    scene.fog.color = new THREE.Color(newColor);
}

function updateLevelUI() {
    levelEl.innerText = `Lv. ${level}`;
}

function updateCamera() {
    let targetX, targetZ;
    
    if (blocks.length > 1) {
        const lastBlock = blocks[blocks.length - 1];
        targetX = lastBlock.position.x;
        targetZ = lastBlock.position.z;
    } else {
        targetX = 0;
        targetZ = 0;
    }

    const lerpSpeed = 0.05;
    const desiredCamX = targetX + 20;
    const desiredCamZ = targetZ + 20;

    camera.position.x += (desiredCamX - camera.position.x) * lerpSpeed;
    camera.position.z += (desiredCamZ - camera.position.z) * lerpSpeed;
    camera.lookAt(camera.position.x - 20, 0, camera.position.z - 20);
}

function triggerGameOver() {
    if(gameState === 'gameover') return;
    gameState = 'gameover';
    finalScoreEl.innerText = score;
    gameOverScreen.style.display = 'flex';
}

function onWindowResize() {
    const aspect = window.innerWidth / window.innerHeight;
    const d = 25;
    camera.left = -d * aspect;
    camera.right = d * aspect;
    camera.top = d;
    camera.bottom = -d;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
}