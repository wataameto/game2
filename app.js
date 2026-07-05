// --- Game States ---
const state = {
  gameState: 'lobby', // 'lobby', 'playing', 'gameover'
  wave: 1,
  defeated: 0,
  highScore: 1,
  multiplier: 1.0,
  lastDefeatTime: 0,
  
  // Canvas
  canvas: null,
  ctx: null,
  animationId: null,
  
  // Entities
  player: null,
  enemies: [],
  particles: [],
  powerups: [],
  
  // Controls
  isDragging: false,
  dragStart: { x: 0, y: 0 },
  dragCurrent: { x: 0, y: 0 },
  maxDragLen: 150,
  
  // Arena Configuration
  arena: {
    cx: 0,
    cy: 0,
    radius: 0,
    glowAngle: 0
  },
  
  // Active Powerup
  activePowerup: null, // { type, endTime, duration }
  
  // Audio Context
  audioCtx: null
};

// --- Powerup Config ---
const POWERUP_TYPES = [
  { type: 'giga', name: 'MEGA SIZE', icon: '🔮', color: 'oklch(0.85 0.18 90)' },    // 黄色
  { type: 'shield', name: 'SHIELD', icon: '🛡️', color: 'oklch(0.78 0.2 140)' },   // 緑
  { type: 'boost', name: 'SUPER DASH', icon: '⚡', color: 'oklch(0.65 0.25 330)' }  // マゼンタ
];

// --- Audio Synthesizer ---
function initAudio() {
  if (state.audioCtx) return;
  state.audioCtx = new (window.AudioContext || window.webkitAudioContext)();
}

let chargeOsc = null;
let chargeGain = null;

function startChargeSound() {
  if (!state.audioCtx) return;
  const ctx = state.audioCtx;
  const now = ctx.currentTime;
  
  chargeOsc = ctx.createOscillator();
  chargeGain = ctx.createGain();
  
  chargeOsc.type = 'triangle';
  chargeOsc.frequency.setValueAtTime(150, now);
  chargeGain.gain.setValueAtTime(0, now);
  chargeGain.gain.linearRampToValueAtTime(0.2, now + 0.1);
  
  chargeOsc.connect(chargeGain);
  chargeGain.connect(ctx.destination);
  chargeOsc.start(now);
}

function updateChargeSound(ratio) {
  if (!state.audioCtx || !chargeOsc) return;
  const ctx = state.audioCtx;
  const now = ctx.currentTime;
  
  // 引っ張る強さに合わせて周波数と音量をあげる
  chargeOsc.frequency.setTargetAtTime(150 + ratio * 350, now, 0.05);
  chargeGain.gain.setTargetAtTime(0.05 + ratio * 0.2, now, 0.05);
}

function stopChargeSound() {
  if (!chargeOsc) return;
  try {
    const now = state.audioCtx.currentTime;
    chargeGain.gain.exponentialRampToValueAtTime(0.001, now + 0.08);
    chargeOsc.stop(now + 0.09);
  } catch(e) {}
  chargeOsc = null;
  chargeGain = null;
}

function playSound(type, param = 1) {
  if (!state.audioCtx) return;
  if (state.audioCtx.state === 'suspended') {
    state.audioCtx.resume();
  }
  
  const ctx = state.audioCtx;
  const now = ctx.currentTime;
  
  switch(type) {
    case 'hit': { // 衝突金属音 (衝突強さに応じてピッチと音量を変化)
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      
      osc.type = 'sine';
      // 衝撃の強さ param (0.1 ~ 2.0)
      const force = Math.max(0.1, Math.min(2.0, param));
      const freq = 300 + (2 - force) * 150; // 強いほど低く重厚な金属音
      
      osc.frequency.setValueAtTime(freq, now);
      osc.frequency.exponentialRampToValueAtTime(freq * 0.6, now + 0.15);
      
      gain.gain.setValueAtTime(0.3 * force, now);
      gain.gain.exponentialRampToValueAtTime(0.005, now + 0.15);
      
      // サイン波に少しの三角波を重ねて金属感を出す
      const subOsc = ctx.createOscillator();
      subOsc.type = 'triangle';
      subOsc.frequency.setValueAtTime(freq * 1.5, now);
      subOsc.connect(gain);
      
      osc.connect(gain);
      gain.connect(ctx.destination);
      
      osc.start(now);
      subOsc.start(now);
      osc.stop(now + 0.15);
      subOsc.stop(now + 0.15);
      break;
    }
    case 'dash': { // 発射ダッシュ音 (シュパァン)
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(200, now);
      osc.frequency.exponentialRampToValueAtTime(1000, now + 0.15);
      
      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(800, now);
      filter.Q.setValueAtTime(5, now);
      
      gain.gain.setValueAtTime(0.2, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
      
      osc.connect(filter);
      filter.connect(gain);
      gain.connect(ctx.destination);
      
      osc.start(now);
      osc.stop(now + 0.18);
      break;
    }
    case 'fall': { // 奈落へ落下 (ひゅぅぅん...)
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(400, now);
      osc.frequency.exponentialRampToValueAtTime(80, now + 0.8);
      
      gain.gain.setValueAtTime(0.25, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.8);
      
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.8);
      break;
    }
    case 'powerup': { // アイテム獲得 (ピロリ〜ン！)
      const notes = [329.63, 392.00, 523.25, 659.25]; // E, G, C, E
      notes.forEach((freq, idx) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, now + idx * 0.06);
        
        gain.gain.setValueAtTime(0, now);
        gain.gain.linearRampToValueAtTime(0.12, now + idx * 0.06 + 0.01);
        gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.06 + 0.2);
        
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now + idx * 0.06);
        osc.stop(now + idx * 0.06 + 0.2);
      });
      break;
    }
    case 'waveclear': { // ウェーブクリア (ファンファーレ)
      const notes = [523.25, 587.33, 659.25, 783.99, 1046.50]; // C, D, E, G, C
      notes.forEach((freq, idx) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(freq, now + idx * 0.08);
        
        gain.gain.setValueAtTime(0, now);
        gain.gain.linearRampToValueAtTime(0.15, now + idx * 0.08 + 0.01);
        gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.08 + 0.35);
        
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now + idx * 0.08);
        osc.stop(now + idx * 0.08 + 0.35);
      });
      break;
    }
    case 'gameover': { // ゲームオーバー (暗い減衰音)
      const notes = [196.00, 185.00, 174.61]; // G3, F#3, F3
      notes.forEach((freq, idx) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(freq, now + idx * 0.15);
        
        const filter = ctx.createBiquadFilter();
        filter.type = 'lowpass';
        filter.frequency.setValueAtTime(300, now);
        
        gain.gain.setValueAtTime(0.2, now + idx * 0.15);
        gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.15 + 0.6);
        
        osc.connect(filter);
        filter.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now + idx * 0.15);
        osc.stop(now + idx * 0.15 + 0.6);
      });
      break;
    }
  }
}

// --- Particle System ---
class SparkParticle {
  constructor(x, y, color, size, vx, vy, decay = 0.02) {
    this.x = x;
    this.y = y;
    this.color = color;
    this.size = size || Math.random() * 5 + 2;
    this.vx = vx || (Math.random() * 10 - 5);
    this.vy = vy || (Math.random() * 10 - 5);
    this.alpha = 1;
    this.decay = decay;
  }
  
  update() {
    this.x += this.vx;
    this.y += this.vy;
    this.vx *= 0.96; // 摩擦
    this.vy *= 0.96;
    this.alpha -= this.decay;
    return this.alpha > 0;
  }
  
  draw(ctx) {
    ctx.save();
    ctx.globalAlpha = this.alpha;
    ctx.fillStyle = this.color;
    ctx.shadowBlur = 12;
    ctx.shadowColor = this.color;
    ctx.beginPath();
    ctx.arc(this.x, this.y, this.size, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
}

// --- Entity: Bumper (Player / Enemy Base) ---
class Bumper {
  constructor(x, y, radius, color, mass, type = 'enemy') {
    this.x = x;
    this.y = y;
    this.radius = radius;
    this.baseRadius = radius;
    this.color = color;
    this.mass = mass;
    this.baseMass = mass;
    this.type = type; // 'player', 'enemy', 'heavy', 'speedy', 'boss'
    
    this.vx = 0;
    this.vy = 0;
    this.isFalling = false;
    this.scale = 1.0;
    
    // AI or dash states
    this.lastDashTime = 0;
    this.dashCooldown = Math.random() * 2000 + 1500; // AIダッシュ間隔
    
    // Trail particles cooldown
    this.trailTimer = 0;
  }
  
  update(cx, cy, arenaRadius) {
    // 摩擦
    const friction = 0.985;
    this.vx *= friction;
    this.vy *= friction;
    
    this.x += this.vx;
    this.y += this.vy;
    
    const distFromCenter = Math.hypot(this.x - cx, this.y - cy);
    
    if (this.isFalling) {
      // 奈落へ落ちる物理 (アリーナの外側へ滑り落ちながら縮小)
      const angle = Math.atan2(this.y - cy, this.x - cx);
      this.vx += Math.cos(angle) * 0.4;
      this.vy += Math.sin(angle) * 0.4;
      this.scale -= 0.035;
      return this.scale > 0.05;
    } else {
      // アリーナ内での衝突外判定
      if (distFromCenter > arenaRadius) {
        this.isFalling = true;
        playSound('fall');
        
        // プレイヤーの場合はコンボマルチプライヤー解除、敵の場合はスコア加算などの処理はゲーム管理側で行う
        if (this.type !== 'player') {
          handleEnemyFell(this);
        }
      }
    }
    
    // ダッシュ中（高速移動中）のパーティクル軌跡
    const speed = Math.hypot(this.vx, this.vy);
    if (speed > 5.5 && !this.isFalling) {
      this.trailTimer++;
      if (this.trailTimer % 2 === 0) {
        state.particles.push(new SparkParticle(
          this.x - (this.vx / speed) * this.radius,
          this.y - (this.vy / speed) * this.radius,
          this.color,
          this.radius * 0.35,
          -this.vx * 0.15 + (Math.random() * 2 - 1),
          -this.vy * 0.15 + (Math.random() * 2 - 1),
          0.04
        ));
      }
    }
    
    // 敵のAIロジック
    if (this.type !== 'player' && !this.isFalling) {
      this.updateAI(cx, cy, speed);
    }
    
    return true;
  }
  
  updateAI(cx, cy, currentSpeed) {
    const now = performance.now();
    if (now - this.lastDashTime > this.dashCooldown) {
      this.lastDashTime = now;
      this.dashCooldown = Math.random() * 2500 + 1000; // 次の間隔
      
      // 目標の決定: プレイヤーを追うか、アリーナ中央に戻るか
      let targetX = cx;
      let targetY = cy;
      
      const distToPlayer = Math.hypot(state.player.x - this.x, state.player.y - this.y);
      const isPlayerSafe = !state.player.isFalling;
      
      // 80%の確率でプレイヤーを狙う（アリーナ外にいない場合）
      if (isPlayerSafe && Math.random() < 0.8 && distToPlayer < 450) {
        targetX = state.player.x;
        targetY = state.player.y;
      }
      
      // 狙撃ベクトル
      const angle = Math.atan2(targetY - this.y, targetX - this.x);
      
      // 敵タイプごとのダッシュ力
      let power = 4.5;
      if (this.type === 'speedy') power = 8.5;
      if (this.type === 'heavy') power = 3.5;
      if (this.type === 'boss') power = 2.0;
      
      // ダッシュ実行
      this.vx += Math.cos(angle) * power;
      this.vy += Math.sin(angle) * power;
      
      // ダッシュの光花パーティクル
      for (let i = 0; i < 6; i++) {
        state.particles.push(new SparkParticle(
          this.x, this.y,
          this.color,
          2.5,
          Math.cos(angle + (Math.random() * 0.6 - 0.3)) * -3,
          Math.sin(angle + (Math.random() * 0.6 - 0.3)) * -3,
          0.05
        ));
      }
    }
  }
  
  draw(ctx) {
    ctx.save();
    ctx.translate(this.x, this.y);
    ctx.scale(this.scale, this.scale);
    
    // ネオングロー効果
    ctx.shadowBlur = 18;
    ctx.shadowColor = this.color;
    
    // 球体グラデーション
    const grad = ctx.createRadialGradient(
      -this.radius * 0.3, -this.radius * 0.3, this.radius * 0.1,
      0, 0, this.radius
    );
    
    // パワーアップ状態に応じた色
    let coreColor = 'rgba(255, 255, 255, 0.9)';
    let strokeColor = this.color;
    
    if (this.type === 'player') {
      if (state.activePowerup) {
        if (state.activePowerup.type === 'shield') {
          strokeColor = 'oklch(0.78 0.2 140)'; // 緑シールド
          // シールド外枠をさらに描画
          ctx.strokeStyle = strokeColor;
          ctx.lineWidth = 4;
          ctx.beginPath();
          ctx.arc(0, 0, this.radius + 6, 0, Math.PI * 2);
          ctx.stroke();
        } else if (state.activePowerup.type === 'boost') {
          strokeColor = 'oklch(0.65 0.25 330)'; // マゼンタダッシュ
        }
      }
      
      // プレイヤーがダッシュ（急加速中）の時は白熱
      const speed = Math.hypot(this.vx, this.vy);
      if (speed > 8.0) {
        coreColor = '#ffffff';
        ctx.shadowBlur = 30;
      }
    }
    
    grad.addColorStop(0, coreColor);
    grad.addColorStop(0.3, strokeColor);
    grad.addColorStop(1, 'rgba(0, 0, 0, 0.95)');
    
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(0, 0, this.radius, 0, Math.PI * 2);
    ctx.fill();
    
    // 輪郭線
    ctx.strokeStyle = strokeColor;
    ctx.lineWidth = 2.5;
    ctx.stroke();
    
    // 内側のガラスハイライト
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.4)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(0, 0, this.radius - 3, -Math.PI * 0.7, -Math.PI * 0.3);
    ctx.stroke();
    
    // テキスト/アイコンの描画（ボスの顔、スピードなどのシンボル）
    if (this.type === 'boss') {
      ctx.fillStyle = '#fff';
      ctx.font = 'bold 24px Orbitron';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('😈', 0, 0);
    } else if (this.type === 'heavy') {
      ctx.fillStyle = 'rgba(255, 255, 255, 0.3)';
      ctx.font = 'bold 12px Orbitron';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('H', 0, 0);
    }
    
    ctx.restore();
  }
  
  static resolveCollision(b1, b2) {
    if (b1.isFalling || b2.isFalling) return;
    
    const dx = b2.x - b1.x;
    const dy = b2.y - b1.y;
    const dist = Math.hypot(dx, dy);
    const minDist = b1.radius + b2.radius;
    
    if (dist < minDist) {
      // 押し出し
      const overlap = minDist - dist;
      const nx = dx / dist;
      const ny = dy / dist;
      
      const totalMass = b1.mass + b2.mass;
      
      b1.x -= nx * overlap * (b2.mass / totalMass);
      b1.y -= ny * overlap * (b2.mass / totalMass);
      b2.x += nx * overlap * (b1.mass / totalMass);
      b2.y += ny * overlap * (b1.mass / totalMass);
      
      // 衝突物理ベクトル計算
      const kx = b1.vx - b2.vx;
      const ky = b1.vy - b2.vy;
      const vn = kx * nx + ky * ny;
      
      if (vn > 0) {
        // パワーアップ状態のノックバック倍率
        let b1KnockbackMult = 1.0;
        let b2KnockbackMult = 1.0;
        
        if (b1.type === 'player' && state.activePowerup) {
          if (state.activePowerup.type === 'boost') b2KnockbackMult = 2.2; // 相手を弾き飛ばす力2.2倍
          if (state.activePowerup.type === 'shield') b1KnockbackMult = 0.15; // 自分が弾かれるのを85%削減
        }
        if (b2.type === 'player' && state.activePowerup) {
          if (state.activePowerup.type === 'boost') b1KnockbackMult = 2.2;
          if (state.activePowerup.type === 'shield') b2KnockbackMult = 0.15;
        }
        
        // 弾性反発力
        const restitution = 0.85;
        const impulse = (1 + restitution) * vn / totalMass;
        
        b1.vx -= impulse * b2.mass * nx * b1KnockbackMult;
        b1.vy -= impulse * b2.mass * ny * b1KnockbackMult;
        b2.vx += impulse * b1.mass * nx * b2KnockbackMult;
        b2.vy += impulse * b1.mass * ny * b2KnockbackMult;
        
        // 衝突エフェクトの強さ
        const impactForce = Math.min(2.5, vn * 0.15);
        playSound('hit', impactForce);
        
        // 火花パーティクル
        const hitX = b1.x + nx * b1.radius;
        const hitY = b1.y + ny * b1.radius;
        
        const sparkCount = Math.floor(5 + impactForce * 8);
        const combinedColor = b1.type === 'player' ? b1.color : b2.color;
        
        for (let i = 0; i < sparkCount; i++) {
          const angle = Math.random() * Math.PI * 2;
          const force = Math.random() * 6 * impactForce;
          state.particles.push(new SparkParticle(
            hitX, hitY,
            combinedColor,
            Math.random() * 3.5 + 1.5,
            Math.cos(angle) * force,
            Math.sin(angle) * force,
            0.02 + Math.random() * 0.02
          ));
        }
      }
    }
  }
}

// --- Entity: PowerUp Item ---
class PowerUpItem {
  constructor(x, y, config) {
    this.x = x;
    this.y = y;
    this.type = config.type;
    this.name = config.name;
    this.icon = config.icon;
    this.color = config.color;
    
    this.radius = 18;
    this.scale = 0;
    this.pulse = 0;
    this.isDead = false;
  }
  
  update(player) {
    // スケールアニメーション
    if (this.scale < 1.0) this.scale += 0.05;
    
    this.pulse += 0.07;
    
    // プレイヤーとの衝突判定
    const dist = Math.hypot(player.x - this.x, player.y - this.y);
    if (dist < player.radius + this.radius && !player.isFalling) {
      applyPowerUp(this.type);
      playSound('powerup');
      
      // 獲得時のパーティクル
      for (let i = 0; i < 15; i++) {
        const angle = (i / 15) * Math.PI * 2;
        state.particles.push(new SparkParticle(
          this.x, this.y,
          this.color,
          3,
          Math.cos(angle) * 5,
          Math.sin(angle) * 5,
          0.03
        ));
      }
      
      // HUDメッセージ表示
      showFloatMessage(`${this.name} ACTIVE!`, this.color);
      
      this.isDead = true;
    }
  }
  
  draw(ctx) {
    ctx.save();
    ctx.translate(this.x, this.y);
    ctx.scale(this.scale, this.scale);
    
    // ネオングロー
    ctx.shadowBlur = 15 + Math.sin(this.pulse) * 5;
    ctx.shadowColor = this.color;
    
    // リング描画
    ctx.strokeStyle = this.color;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(0, 0, this.radius + Math.sin(this.pulse) * 2, 0, Math.PI * 2);
    ctx.stroke();
    
    // コアの光
    ctx.fillStyle = 'rgba(255, 255, 255, 0.9)';
    ctx.beginPath();
    ctx.arc(0, 0, this.radius * 0.6, 0, Math.PI * 2);
    ctx.fill();
    
    // アイコンのテキスト
    ctx.fillStyle = '#000';
    ctx.font = '10px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(this.icon, 0, 0);
    
    ctx.restore();
  }
}

// --- Game Logic Functions ---

function initGame() {
  state.canvas = document.getElementById('game-canvas');
  state.ctx = state.canvas.getContext('2d');
  resizeCanvas();
  
  window.addEventListener('resize', resizeCanvas);
  setupControls();
  
  // ハイスコア読み込み
  const saved = localStorage.getItem('bumper_neon_highscore');
  if (saved) {
    state.highScore = parseInt(saved, 10);
    document.getElementById('best-score').textContent = `WAVE ${state.highScore}`;
  }
}

function resizeCanvas() {
  if (state.canvas) {
    state.canvas.width = window.innerWidth;
    state.canvas.height = window.innerHeight;
    
    state.arena.cx = state.canvas.width / 2;
    state.arena.cy = state.canvas.height / 2;
    state.arena.radius = Math.min(state.canvas.width, state.canvas.height) * 0.40;
    
    // 最小サイズ保障
    if (state.arena.radius < 180) state.arena.radius = 180;
  }
}

function startGame() {
  initAudio();
  state.wave = 1;
  state.defeated = 0;
  state.multiplier = 1.0;
  state.enemies = [];
  state.particles = [];
  state.powerups = [];
  state.activePowerup = null;
  
  // プレイヤー生成 (アリーナの中央)
  state.player = new Bumper(
    state.arena.cx,
    state.arena.cy,
    22, // 半径
    'oklch(0.75 0.2 195)', // シアン
    25, // 質量
    'player'
  );
  
  // UIの更新
  updateHUD();
  document.getElementById('powerup-status').style.display = 'none';
  
  // 画面切り替え
  document.getElementById('lobby-screen').classList.remove('active');
  document.getElementById('game-screen').classList.add('active');
  
  state.gameState = 'playing';
  
  // ウェーブの開始
  startWave();
  
  // ゲームループ
  if (state.animationId) cancelAnimationFrame(state.animationId);
  state.animationId = requestAnimationFrame(gameLoop);
}

function startWave() {
  state.enemies = [];
  state.powerups = [];
  
  // ウェーブ数に応じた敵の配置
  const count = Math.min(3 + state.wave * 2, 18);
  const types = ['enemy'];
  
  if (state.wave >= 2) types.push('speedy');
  if (state.wave >= 3) types.push('heavy');
  
  // ボスウェーブ（5の倍数のウェーブ）
  const isBossWave = state.wave % 5 === 0;
  
  if (isBossWave) {
    // ボス1体 + 雑魚数体
    const bossRadius = 45;
    const spawnAngle = Math.random() * Math.PI * 2;
    const bossX = state.arena.cx + Math.cos(spawnAngle) * (state.arena.radius * 0.5);
    const bossY = state.arena.cy + Math.sin(spawnAngle) * (state.arena.radius * 0.5);
    
    state.enemies.push(new Bumper(
      bossX, bossY,
      bossRadius,
      'oklch(0.62 0.22 25)', // 赤色
      180, // 圧倒的な質量
      'boss'
    ));
    
    // 雑魚を少し減らして出現
    const minions = Math.floor(count * 0.5);
    for (let i = 0; i < minions; i++) {
      spawnEnemyRandomly();
    }
    
    showFloatMessage(`BOSS WAVE ${state.wave}!`, 'oklch(0.62 0.22 25)');
  } else {
    // 通常ウェーブ
    for (let i = 0; i < count; i++) {
      spawnEnemyRandomly(types);
    }
    showFloatMessage(`WAVE ${state.wave}`, 'oklch(0.75 0.2 195)');
  }
}

function spawnEnemyRandomly(types = ['enemy']) {
  const margin = 80;
  const spawnAngle = Math.random() * Math.PI * 2;
  const dist = Math.random() * (state.arena.radius - margin) + 40;
  const x = state.arena.cx + Math.cos(spawnAngle) * dist;
  const y = state.arena.cy + Math.sin(spawnAngle) * dist;
  
  // プレイヤーから最低限離す
  const distToPlayer = Math.hypot(x - state.player.x, y - state.player.y);
  if (distToPlayer < 100) {
    spawnEnemyRandomly(types);
    return;
  }
  
  const selectedType = types[Math.floor(Math.random() * types.length)];
  
  let radius = 20;
  let color = 'oklch(0.65 0.25 330)'; // マゼンタ
  let mass = 20;
  
  if (selectedType === 'speedy') {
    radius = 15;
    color = 'oklch(0.78 0.2 140)'; // ネオングリーン
    mass = 12;
  } else if (selectedType === 'heavy') {
    radius = 28;
    color = 'oklch(0.85 0.18 90)'; // ネオンイエロー
    mass = 75;
  }
  
  state.enemies.push(new Bumper(x, y, radius, color, mass, selectedType));
}

// 敵が奈落に落ちたときの処理
function handleEnemyFell(enemy) {
  state.defeated++;
  
  // マルチプライヤー (素早く落とすと上昇)
  const now = performance.now();
  if (now - state.lastDefeatTime < 2000) {
    state.multiplier = Math.min(5.0, state.multiplier + 0.5);
    showFloatMessage(`Combo x${state.multiplier.toFixed(1)}!`, 'oklch(0.85 0.18 90)');
  } else {
    state.multiplier = 1.0;
  }
  state.lastDefeatTime = now;
  
  // 撃破時に確率でパワーアップアイテムを落とす (15%の確率)
  if (Math.random() < 0.15 && state.powerups.length < 2) {
    const itemConfig = POWERUP_TYPES[Math.floor(Math.random() * POWERUP_TYPES.length)];
    state.powerups.push(new PowerUpItem(enemy.x, enemy.y, itemConfig));
  }
  
  updateHUD();
  
  // 全て撃破したか確認
  const activeEnemies = state.enemies.filter(e => !e.isFalling);
  if (activeEnemies.length === 0) {
    playSound('waveclear');
    state.wave++;
    showFloatMessage("WAVE CLEAR!", 'oklch(0.78 0.2 140)');
    
    // ちょっとディレイして次のウェーブを開始
    setTimeout(() => {
      if (state.gameState === 'playing') {
        startWave();
        updateHUD();
      }
    }, 1500);
  }
}

// パワーアップ効果の適用
function applyPowerUp(type) {
  const duration = 7000; // 7秒
  state.activePowerup = {
    type: type,
    endTime: performance.now() + duration,
    duration: duration
  };
  
  // プレイヤーの物理ステータスを即時変化
  state.player.radius = state.player.baseRadius;
  state.player.mass = state.player.baseMass;
  
  if (type === 'giga') {
    state.player.radius = state.player.baseRadius * 1.6;
    state.player.mass = state.player.baseMass * 4.5;
  }
  
  // UIの表示
  const panel = document.getElementById('powerup-status');
  const nameEl = document.getElementById('powerup-name');
  const config = POWERUP_TYPES.find(p => p.type === type);
  
  nameEl.textContent = config.name;
  nameEl.style.color = config.color;
  panel.querySelector('.powerup-icon').textContent = config.icon;
  panel.querySelector('.powerup-progress-fill').style.backgroundColor = config.color;
  panel.querySelector('.powerup-progress-fill').style.boxShadow = `0 0 10px ${config.color}`;
  
  panel.style.display = 'flex';
}

function updatePowerUpTimer() {
  if (!state.activePowerup) return;
  
  const now = performance.now();
  const timeLeft = state.activePowerup.endTime - now;
  
  if (timeLeft <= 0) {
    // 効果終了
    state.activePowerup = null;
    state.player.radius = state.player.baseRadius;
    state.player.mass = state.player.baseMass;
    document.getElementById('powerup-status').style.display = 'none';
    showFloatMessage("POWER DOWN", 'oklch(0.62 0.22 25)');
  } else {
    // ゲージの割合更新
    const ratio = Math.max(0, timeLeft / state.activePowerup.duration);
    document.getElementById('powerup-progress-fill').style.width = `${ratio * 100}%`;
  }
}

function gameOver() {
  if (state.animationId) cancelAnimationFrame(state.animationId);
  state.gameState = 'gameover';
  playSound('gameover');
  
  // ハイスコア更新
  if (state.wave > state.highScore) {
    state.highScore = state.wave;
    localStorage.setItem('bumper_neon_highscore', state.wave);
    document.getElementById('best-score').textContent = `WAVE ${state.highScore}`;
  }
  
  // リザルト表示
  document.getElementById('result-wave').textContent = state.wave;
  document.getElementById('result-defeated').textContent = state.defeated;
  
  // メッセージ
  const msgBox = document.getElementById('result-text-msg');
  if (state.wave === 1) {
    msgBox.textContent = 'まずはアリーナの感覚を掴みましょう！引っ張って弾くだけ！💪';
  } else if (state.wave < 5) {
    msgBox.textContent = 'ナイスファイト！敵をうまくアリーナの縁へ追いつめるのがコツです！🚀';
  } else if (state.wave < 10) {
    msgBox.textContent = '素晴らしい技術です！アイテム（MEGA SIZEなど）を活用して有利に進めましょう！🔥';
  } else {
    msgBox.textContent = 'レジェンド級の腕前！ネオンアリーナの真の覇者です！👑';
  }
  
  // ダイアログ表示
  const dialog = document.getElementById('gameover-dialog');
  dialog.showModal();
}

function quitGame() {
  if (state.animationId) cancelAnimationFrame(state.animationId);
  document.getElementById('game-screen').classList.remove('active');
  document.getElementById('lobby-screen').classList.add('active');
  state.gameState = 'lobby';
}

function updateHUD() {
  document.getElementById('wave-val').textContent = state.wave;
  document.getElementById('defeated-val').textContent = state.defeated;
  document.getElementById('multiplier-val').textContent = `${state.multiplier.toFixed(1)}x`;
}

// --- Game Loop ---
function gameLoop() {
  const ctx = state.ctx;
  const canvas = state.canvas;
  
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  
  // パワーアップ状態の管理
  updatePowerUpTimer();
  
  // 1. アリーナ（リング）の描画
  drawArena(ctx);
  
  // 2. エンティティの更新と衝突解決 (オブジェクト同士)
  const activeEnemies = state.enemies.filter(e => !e.isFalling);
  
  // 敵同士の衝突
  for (let i = 0; i < activeEnemies.length; i++) {
    for (let j = i + 1; j < activeEnemies.length; j++) {
      Bumper.resolveCollision(activeEnemies[i], activeEnemies[j]);
    }
  }
  
  // プレイヤーと敵の衝突
  if (!state.player.isFalling) {
    activeEnemies.forEach(enemy => {
      Bumper.resolveCollision(state.player, enemy);
    });
  }
  
  // 3. パワーアップアイテムの更新・描画
  state.powerups = state.powerups.filter(item => {
    item.update(state.player);
    if (!item.isDead) item.draw(ctx);
    return !item.isDead;
  });
  
  // 4. プレイヤーの更新・描画
  const playerAlive = state.player.update(state.arena.cx, state.arena.cy, state.arena.radius);
  state.player.draw(ctx);
  if (!playerAlive && state.gameState === 'playing') {
    gameOver();
    return;
  }
  
  // 5. 敵の更新・描画
  state.enemies = state.enemies.filter(enemy => {
    const alive = enemy.update(state.arena.cx, state.arena.cy, state.arena.radius);
    if (alive) enemy.draw(ctx);
    return alive;
  });
  
  // 6. パーティクルの更新・描画
  state.particles = state.particles.filter(p => {
    const alive = p.update();
    if (alive) p.draw(ctx);
    return alive;
  });
  
  // 7. スリングショット操作時の引っ張りプレビュー
  if (state.isDragging && !state.player.isFalling) {
    drawDragIndicator(ctx);
  }
  
  state.animationId = requestAnimationFrame(gameLoop);
}

// --- Draw Helpers ---

function drawArena(ctx) {
  const arena = state.arena;
  
  ctx.save();
  
  // 外側の境界線（光るリング）
  arena.glowAngle += 0.005;
  const gradient = ctx.createLinearGradient(
    arena.cx - arena.radius, arena.cy - arena.radius,
    arena.cx + arena.radius, arena.cy + arena.radius
  );
  gradient.addColorStop(0, 'var(--neon-cyan)');
  gradient.addColorStop(0.5, 'var(--neon-magenta)');
  gradient.addColorStop(1, 'var(--neon-cyan)');
  
  ctx.strokeStyle = gradient;
  ctx.lineWidth = 8;
  ctx.shadowBlur = 25;
  ctx.shadowColor = 'rgba(0, 191, 255, 0.5)';
  ctx.beginPath();
  ctx.arc(arena.cx, arena.cy, arena.radius, 0, Math.PI * 2);
  ctx.stroke();
  
  // 内側のすりガラス効果＆グリッド模様
  ctx.shadowBlur = 0;
  ctx.fillStyle = 'rgba(255, 255, 255, 0.01)';
  ctx.beginPath();
  ctx.arc(arena.cx, arena.cy, arena.radius, 0, Math.PI * 2);
  ctx.fill();
  
  // アリーナ内部のグリッド（少し暗く控えめに）
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.03)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  const step = 40;
  
  const startX = Math.floor((arena.cx - arena.radius) / step) * step;
  const endX = Math.ceil((arena.cx + arena.radius) / step) * step;
  const startY = Math.floor((arena.cy - arena.radius) / step) * step;
  const endY = Math.ceil((arena.cy + arena.radius) / step) * step;
  
  for (let x = startX; x <= endX; x += step) {
    for (let y = startY; y <= endY; y += step) {
      // 円の内側にある線のみ描く
      const dist = Math.hypot(x - arena.cx, y - arena.cy);
      if (dist < arena.radius) {
        // 十字グリッドの小片を描く
        ctx.moveTo(x - 5, y);
        ctx.lineTo(x + 5, y);
        ctx.moveTo(x, y - 5);
        ctx.lineTo(x, y + 5);
      }
    }
  }
  ctx.stroke();
  ctx.restore();
}

function drawDragIndicator(ctx) {
  const p = state.player;
  const dx = state.dragCurrent.x - state.dragStart.x;
  const dy = state.dragCurrent.y - state.dragStart.y;
  const len = Math.min(state.maxDragLen, Math.hypot(dx, dy));
  
  if (len < 10) return;
  
  const angle = Math.atan2(dy, dx);
  
  // プレイヤーがダッシュ（発射）される方向 (逆方向)
  const targetAngle = angle + Math.PI;
  
  ctx.save();
  ctx.translate(p.x, p.y);
  
  // ドラッグ量（パワー）に応じた色
  const ratio = len / state.maxDragLen;
  const strokeColor = ratio > 0.75 
    ? 'rgba(255, 0, 50, 0.8)' // 強：赤
    : ratio > 0.4 
      ? 'rgba(255, 230, 0, 0.8)' // 中：黄
      : 'rgba(0, 240, 255, 0.8)'; // 弱：青
  
  ctx.strokeStyle = strokeColor;
  ctx.fillStyle = strokeColor;
  ctx.lineWidth = 3 + ratio * 3;
  ctx.shadowBlur = 15;
  ctx.shadowColor = strokeColor;
  
  // 1. 引っ張り線（プレイヤーからマウスと反対のダッシュ方向へ伸ばす矢印）
  ctx.beginPath();
  ctx.moveTo(0, 0);
  const arrowLen = len * 1.2;
  const ax = Math.cos(targetAngle) * arrowLen;
  const ay = Math.sin(targetAngle) * arrowLen;
  ctx.lineTo(ax, ay);
  ctx.stroke();
  
  // 矢印の先端
  ctx.beginPath();
  ctx.moveTo(ax, ay);
  const wingAngle1 = targetAngle + 2.5;
  const wingAngle2 = targetAngle - 2.5;
  const wingLen = 12 + ratio * 8;
  ctx.lineTo(ax + Math.cos(wingAngle1) * wingLen, ay + Math.sin(wingAngle1) * wingLen);
  ctx.lineTo(ax + Math.cos(wingAngle2) * wingLen, ay + Math.sin(wingAngle2) * wingLen);
  ctx.closePath();
  ctx.fill();
  
  // 2. 引っ張っている物理的なガイドライン（マウスポインターへのゴムバンド）
  ctx.restore();
  ctx.save();
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.15)';
  ctx.lineWidth = 2.0;
  ctx.setLineDash([4, 4]);
  ctx.beginPath();
  ctx.moveTo(p.x, p.y);
  ctx.lineTo(state.dragCurrent.x, state.dragCurrent.y);
  ctx.stroke();
  
  ctx.restore();
}

// --- Interaction / Control Logics ---

function setupControls() {
  const getMousePos = (e) => {
    const rect = state.canvas.getBoundingClientRect();
    const clientX = e.touches ? e.touches[0].clientX : e.clientX;
    const clientY = e.touches ? e.touches[0].clientY : e.clientY;
    return {
      x: clientX - rect.left,
      y: clientY - rect.top
    };
  };
  
  const handleStart = (e) => {
    if (state.gameState !== 'playing' || state.player.isFalling) return;
    initAudio();
    
    const pos = getMousePos(e);
    
    // プレイヤーの近くをタップした場合のみドラッグ開始とする
    const distToPlayer = Math.hypot(pos.x - state.player.x, pos.y - state.player.y);
    if (distToPlayer < state.player.radius * 2.2) {
      state.isDragging = true;
      state.dragStart = pos;
      state.dragCurrent = pos;
      
      startChargeSound();
    }
  };
  
  const handleMove = (e) => {
    if (!state.isDragging) return;
    state.dragCurrent = getMousePos(e);
    
    // チャージ音の更新
    const dx = state.dragCurrent.x - state.dragStart.x;
    const dy = state.dragCurrent.y - state.dragStart.y;
    const len = Math.hypot(dx, dy);
    const ratio = Math.min(1.0, len / state.maxDragLen);
    updateChargeSound(ratio);
  };
  
  const handleEnd = () => {
    if (!state.isDragging) return;
    state.isDragging = false;
    
    stopChargeSound();
    
    const dx = state.dragCurrent.x - state.dragStart.x;
    const dy = state.dragCurrent.y - state.dragStart.y;
    const len = Math.hypot(dx, dy);
    
    if (len > 12) {
      // 弾く (逆方向に速度を追加)
      const ratio = Math.min(1.0, len / state.maxDragLen);
      const angle = Math.atan2(dy, dx) + Math.PI; // 逆方向
      
      // ダッシュのパワー
      let power = 5.0 + ratio * 15.0;
      
      // 武器・パワーアップ補正
      if (state.activePowerup && state.activePowerup.type === 'boost') {
        power *= 1.6;
      }
      
      state.player.vx = Math.cos(angle) * power;
      state.player.vy = Math.sin(angle) * power;
      
      playSound('dash');
      
      // 発射時の派手な火花エフェクト
      const sparkCount = Math.floor(8 + ratio * 12);
      for (let i = 0; i < sparkCount; i++) {
        const a = angle + (Math.random() * 0.8 - 0.4);
        const f = Math.random() * 5 * ratio;
        state.particles.push(new SparkParticle(
          state.player.x, state.player.y,
          '#ffffff',
          Math.random() * 4 + 1,
          Math.cos(a) * -f + (Math.random() * 2 - 1),
          Math.sin(a) * -f + (Math.random() * 2 - 1),
          0.04
        ));
      }
    }
  };
  
  // PC listeners
  state.canvas.addEventListener('mousedown', handleStart);
  window.addEventListener('mousemove', handleMove);
  window.addEventListener('mouseup', handleEnd);
  
  // Touch listeners (mobile)
  state.canvas.addEventListener('touchstart', (e) => {
    e.preventDefault();
    handleStart(e);
  }, { passive: false });
  
  window.addEventListener('touchmove', (e) => {
    e.preventDefault();
    handleMove(e);
  }, { passive: false });
  
  window.addEventListener('touchend', handleEnd);
}

// 浮遊テキスト通知
function showFloatMessage(text, color) {
  const container = document.getElementById('message-overlay');
  const el = document.createElement('div');
  el.className = 'hud-float-msg';
  el.textContent = text;
  el.style.left = `${state.arena.cx}px`;
  el.style.top = `${state.arena.cy - state.arena.radius * 0.3}px`;
  el.style.textShadow = `0 0 15px ${color}`;
  
  container.appendChild(el);
  
  el.addEventListener('animationend', () => el.remove());
}

// --- DOM UI Setup ---

function setupUI() {
  const startBtn = document.getElementById('start-game-btn');
  const restartBtn = document.getElementById('restart-btn');
  const quitBtn = document.getElementById('quit-btn');
  const shareBtn = document.getElementById('share-btn');
  const gameoverDialog = document.getElementById('gameover-dialog');
  
  startBtn.addEventListener('click', startGame);
  restartBtn.addEventListener('click', () => {
    gameoverDialog.close();
    startGame();
  });
  
  quitBtn.addEventListener('click', quitGame);
  
  shareBtn.addEventListener('click', () => {
    const textToCopy = `【Bumper Neon Arena】アリーナサバイバル！\n到達WAVE: WAVE ${state.wave}\n撃破数: ${state.defeated}エネミー\n弾き飛ばして生き残れ！💥\n#BumperNeonArena`;
    
    navigator.clipboard.writeText(textToCopy).then(() => {
      const toast = document.createElement('div');
      toast.className = 'toast-msg';
      toast.textContent = 'スコアをクリップボードにコピーしました！';
      document.body.appendChild(toast);
      
      requestAnimationFrame(() => {
        toast.classList.add('show');
      });
      
      setTimeout(() => {
        toast.classList.remove('show');
        toast.addEventListener('transitionend', () => toast.remove());
      }, 2500);
    }).catch(() => {
      alert('コピーに失敗しました。');
    });
  });
}

// --- Entry Point ---
window.addEventListener('DOMContentLoaded', () => {
  setupUI();
  initGame();
});
