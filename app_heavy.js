// --- Game States ---
const state = {
  gameState: 'lobby', // 'lobby', 'playing', 'gameover'
  wave: 1,
  defeated: 0,
  highScores: { easy: 1, normal: 1, hard: 1 }, // 難易度別ハイスコア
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
  bombs: [], // イチゴ爆弾
  lastBombSpawnTime: 0,
  
  // Pointer Controls (目的地クリック移動用)
  targetPos: null,
  
  // Game Difficulty ('easy', 'normal', 'hard')
  difficulty: 'normal',
  muted: false, // ミュート状態
  
  // Arena Configuration
  arena: {
    cx: 0,
    cy: 0,
    radius: 0,
    baseRadius: 0, // 基準サイズ
    glowAngle: 0
  },
  
  // Active Powerup
  activePowerup: null, // { type, endTime, duration }
  
  // Audio Context
  audioCtx: null
};

// --- Powerup Config (Fancy Pastel Colors) ---
const POWERUP_TYPES = [
  { type: 'giga', name: 'デカプリン', icon: '🍮', color: '#ffe53b' },     // レモンイエロー
  { type: 'shield', name: 'クッキーバリア', icon: '🍪', color: '#80ed99' },  // メロングリーン
  { type: 'boost', name: 'ソーダスピード', icon: '🍹', color: '#ff70a6' }   // パステルピンク
];

// --- Audio Synthesizer (Fancy Bubble Synthesizers) ---
function initAudio() {
  if (state.audioCtx) return;
  state.audioCtx = new (window.AudioContext || window.webkitAudioContext)();
}

function playSound(type, param = 1) {
  if (state.muted) return; // ミュート中は即座にリターン
  if (!state.audioCtx) return;
  if (state.audioCtx.state === 'suspended') {
    state.audioCtx.resume();
  }
  
  const ctx = state.audioCtx;
  const now = ctx.currentTime;
  
  switch(type) {
    case 'hit': { // ぷにっとしたポップな打撃音 (木琴やゴムのポコッ、ポヨーンという音)
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      
      osc.type = 'triangle';
      const force = Math.max(0.1, Math.min(2.0, param));
      const freq = 180 + force * 100; // 衝撃に応じてピッチ変化
      
      osc.frequency.setValueAtTime(freq, now);
      osc.frequency.exponentialRampToValueAtTime(freq * 0.4, now + 0.18);
      
      gain.gain.setValueAtTime(0.35 * force, now);
      gain.gain.exponentialRampToValueAtTime(0.005, now + 0.18);
      
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.18);
      
      // 高音の「ぷちっ」を重ねてアタック感を出す
      const click = ctx.createOscillator();
      const clickGain = ctx.createGain();
      click.type = 'sine';
      click.frequency.setValueAtTime(freq * 4.0, now);
      clickGain.gain.setValueAtTime(0.08, now);
      clickGain.gain.exponentialRampToValueAtTime(0.001, now + 0.04);
      click.connect(clickGain);
      clickGain.connect(ctx.destination);
      click.start(now);
      click.stop(now + 0.04);
      break;
    }
    case 'dash': { // ピュン！というおもちゃ風の加速音
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(320, now);
      osc.frequency.exponentialRampToValueAtTime(600, now + 0.15);
      
      gain.gain.setValueAtTime(0.12, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.15);
      
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.15);
      break;
    }
    case 'fall': { // コロボックルのような可愛い階段下降音 (ピロリロ...)
      const notes = [440, 392, 349.23, 293.66, 261.63];
      notes.forEach((freq, idx) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, now + idx * 0.06);
        
        gain.gain.setValueAtTime(0.08, now + idx * 0.06);
        gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.06 + 0.12);
        
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now + idx * 0.06);
        osc.stop(now + idx * 0.06 + 0.12);
      });
      break;
    }
    case 'powerup': { // 魔法のハープ (ティロリリ〜ン！)
      const notes = [261.63, 329.63, 392.00, 523.25, 659.25, 783.99]; // C4, E4, G4, C5, E5, G5
      notes.forEach((freq, idx) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, now + idx * 0.05);
        
        gain.gain.setValueAtTime(0, now);
        gain.gain.linearRampToValueAtTime(0.1, now + idx * 0.05 + 0.01);
        gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.05 + 0.25);
        
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now + idx * 0.05);
        osc.stop(now + idx * 0.05 + 0.25);
      });
      break;
    }
    case 'waveclear': { // ポジティブなファンファーレ (パパパパーン！)
      const notes = [523.25, 659.25, 783.99, 1046.50];
      notes.forEach((freq, idx) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(freq, now + idx * 0.08);
        
        gain.gain.setValueAtTime(0, now);
        gain.gain.linearRampToValueAtTime(0.12, now + idx * 0.08 + 0.01);
        gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.08 + 0.35);
        
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now + idx * 0.08);
        osc.stop(now + idx * 0.08 + 0.35);
      });
      break;
    }
    case 'gameover': { // どんまい効果音
      const notes = [329.63, 293.66, 220.00]; // E, D, A
      notes.forEach((freq, idx) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, now + idx * 0.15);
        
        gain.gain.setValueAtTime(0.15, now + idx * 0.15);
        gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.15 + 0.5);
        
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now + idx * 0.15);
        osc.stop(now + idx * 0.15 + 0.5);
      });
      break;
    }
  }
}

// --- Strawberry Bomb Obstacle System (イチゴ爆弾) ---
class StrawberryBomb {
  constructor(x, y) {
    this.x = x;
    this.y = y;
    this.radius = 24;
    this.maxTimer = 180; // 3秒 (60fps想定)
    this.timer = this.maxTimer;
    this.scale = 1.0;
    this.wobbleSpeed = 0;
    this.color = '#ff4d6d';
  }
  
  update() {
    this.timer--;
    
    // 爆発寸前の1秒（60フレーム）はブルブル震えて光る
    if (this.timer < 60) {
      this.wobbleSpeed = Math.sin(performance.now() * 0.08) * 4;
      this.color = Math.floor(this.timer / 4) % 2 === 0 ? '#ff1a40' : '#fdf6ec';
      this.scale = 1.0 + Math.sin(performance.now() * 0.06) * 0.12;
    } else {
      this.color = Math.floor(this.timer / 15) % 2 === 0 ? '#ff4d6d' : '#ffd2b3';
    }
    
    return this.timer > 0;
  }
  
  draw(ctx) {
    ctx.save();
    ctx.translate(this.x + (this.timer < 60 ? this.wobbleSpeed : 0), this.y);
    ctx.scale(this.scale, this.scale);
    
    // 爆弾の影
    ctx.fillStyle = 'rgba(74, 62, 61, 0.15)';
    ctx.beginPath();
    ctx.ellipse(0, this.radius - 2, this.radius * 0.8, 6, 0, 0, Math.PI * 2);
    ctx.fill();
    
    // 爆弾本体（可愛いイチゴ）
    ctx.fillStyle = this.color;
    ctx.strokeStyle = '#4a3e3d';
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.arc(0, -2, this.radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    
    // イチゴのつぶつぶ
    ctx.fillStyle = '#fdf6ec';
    ctx.beginPath();
    ctx.arc(-8, -4, 2, 0, Math.PI * 2);
    ctx.arc(8, -4, 2, 0, Math.PI * 2);
    ctx.arc(0, 4, 2, 0, Math.PI * 2);
    ctx.arc(-5, 8, 1.5, 0, Math.PI * 2);
    ctx.arc(5, 8, 1.5, 0, Math.PI * 2);
    ctx.fill();
    
    // イチゴのヘタ（緑の葉っぱ 🌿）
    ctx.fillStyle = '#40c9a2';
    ctx.beginPath();
    ctx.moveTo(-12, -this.radius);
    ctx.quadraticCurveTo(0, -this.radius - 6, 12, -this.radius);
    ctx.quadraticCurveTo(0, -this.radius + 2, -12, -this.radius);
    ctx.fill();
    ctx.stroke();
    
    // カウントダウン数字
    ctx.fillStyle = '#fdf6ec';
    ctx.font = '900 15px Fredoka';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const sec = Math.ceil(this.timer / 60);
    ctx.fillText(sec, 0, -2);
    
    ctx.restore();
  }
  
  explode() {
    playSound('hit', 2.0); // 爆発音
    
    const blastRadius = 140;
    const targets = [state.player, ...state.enemies];
    
    targets.forEach(t => {
      if (!t || t.isFalling) return;
      
      const dx = t.x - this.x;
      const dy = t.y - this.y;
      const dist = Math.hypot(dx, dy);
      
      if (dist < blastRadius) {
        const angle = Math.atan2(dy, dx);
        // 中心に近いほど強烈に吹き飛ばす
        const force = (1.0 - (dist / blastRadius)) * 28.0;
        
        // 質量補正（重いプレイヤーもハード難易度では大きく吹っ飛ぶ）
        const massFactor = 40.0 / t.mass;
        const actualForce = force * Math.max(0.12, massFactor);
        
        t.vx += Math.cos(angle) * actualForce;
        t.vy += Math.sin(angle) * actualForce;
        
        // 被弾した瞬間に「ぷにっ」と縮む変形演出
        t.scale = 0.65;
      }
    });
    
    // 爆発バブルパーティクルを大量生成
    for (let i = 0; i < 18; i++) {
      const angle = Math.random() * Math.PI * 2;
      const speed = Math.random() * 5 + 3;
      state.particles.push(new JellyParticle(
        this.x, this.y,
        Math.random() < 0.5 ? '#ff4d6d' : '#fca311',
        Math.random() * 10 + 6,
        Math.cos(angle) * speed,
        Math.sin(angle) * speed,
        0.025
      ));
    }
  }
}

// --- Jelly Bubble Particle System ---
class JellyParticle {
  constructor(x, y, color, size, vx, vy, decay = 0.02) {
    this.x = x;
    this.y = y;
    this.color = color;
    this.size = size || Math.random() * 8 + 3;
    this.vx = vx || (Math.random() * 6 - 3);
    this.vy = vy || (Math.random() * 6 - 3);
    this.alpha = 1;
    this.decay = decay;
    
    // ぷにぷにした揺れ用パラメータ
    this.wobble = Math.random() * Math.PI * 2;
    this.wobbleSpeed = Math.random() * 0.15 + 0.05;
  }
  
  update() {
    this.x += this.vx;
    this.y += this.vy;
    this.vx *= 0.95;
    this.vy *= 0.95;
    
    this.wobble += this.wobbleSpeed;
    this.alpha -= this.decay;
    return this.alpha > 0;
  }
  
  draw(ctx) {
    ctx.save();
    ctx.globalAlpha = this.alpha;
    ctx.fillStyle = this.color;
    
    ctx.beginPath();
    // ぷにぷに動く楕円バブル
    const rx = this.size + Math.sin(this.wobble) * 1.5;
    const ry = this.size + Math.cos(this.wobble) * 1.5;
    ctx.ellipse(this.x, this.y, rx, ry, this.wobble * 0.1, 0, Math.PI * 2);
    ctx.fill();
    
    // バブルの可愛い丸いハイライト
    ctx.fillStyle = 'rgba(255, 255, 255, 0.65)';
    ctx.beginPath();
    ctx.arc(this.x - rx * 0.3, this.y - ry * 0.3, rx * 0.28, 0, Math.PI * 2);
    ctx.fill();
    
    ctx.restore();
  }
}

// --- Entity: Bumper (PuniPuni Jelly Ball) ---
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
    
    // AI / wobble parameters
    this.lastDashTime = 0;
    this.dashCooldown = Math.random() * 2000 + 1500;
    this.wobblePhase = Math.random() * Math.PI * 2;
  }
  
  update(cx, cy, arenaRadius) {
    // 摩擦 (プレイヤーも氷の上のようにツルツルと滑る慣性をつけ、少しやりにくくする)
    const friction = this.type === 'player' ? 0.982 : 0.985;
    this.vx *= friction;
    this.vy *= friction;
    
    this.x += this.vx;
    this.y += this.vy;
    
    const distFromCenter = Math.hypot(this.x - cx, this.y - cy);
    
    if (this.isFalling) {
      // 奈落へ落ちる物理 (アリーナの外側へ滑り落ちながら縮小)
      const angle = Math.atan2(this.y - cy, this.x - cx);
      this.vx += Math.cos(angle) * 0.3;
      this.vy += Math.sin(angle) * 0.3;
      this.scale -= 0.035;
      return this.scale > 0.05;
    } else {
      // アリーナ内での衝突外判定
      if (distFromCenter > arenaRadius) {
        this.isFalling = true;
        playSound('fall');
        
        if (this.type !== 'player') {
          handleEnemyFell(this);
        }
      }
    }
    
    // 移動中に可愛い泡の軌跡を残す
    const speed = Math.hypot(this.vx, this.vy);
    if (speed > 1.8 && !this.isFalling && Math.random() < 0.15) {
      state.particles.push(new JellyParticle(
        this.x - (this.vx / speed) * this.radius,
        this.y - (this.vy / speed) * this.radius,
        'rgba(255, 255, 255, 0.4)',
        this.radius * 0.25,
        -this.vx * 0.15 + (Math.random() * 1 - 0.5),
        -this.vy * 0.15 + (Math.random() * 1 - 0.5),
        0.04
      ));
    }
    
    // 敵のAIロジック
    if (this.type !== 'player' && !this.isFalling) {
      this.updateAI(cx, cy);
    }
    
    return true;
  }
  
  updateAI(cx, cy) {
    const now = performance.now();
    if (now - this.lastDashTime > this.dashCooldown) {
      this.lastDashTime = now;
      
      // 難易度によるクールダウン補正 (ハードはダッシュしまくる)
      let diffCooldownMult = 1.0;
      if (state.difficulty === 'easy') diffCooldownMult = 0.6;
      if (state.difficulty === 'hard') diffCooldownMult = 1.4;
      
      const cooldownReduction = (1.0 + (state.wave - 1) * 0.12) * diffCooldownMult;
      this.dashCooldown = (Math.random() * 2000 + 1000) / cooldownReduction;
      
      let targetX = cx;
      let targetY = cy;
      
      const distToPlayer = Math.hypot(state.player.x - this.x, state.player.y - this.y);
      const isPlayerSafe = !state.player.isFalling;
      
      if (isPlayerSafe && Math.random() < 0.75 && distToPlayer < 450) {
        targetX = state.player.x;
        targetY = state.player.y;
      }
      
      const angle = Math.atan2(targetY - this.y, targetX - this.x);
      
      // 難易度によるパワー補正 (ハードは突撃力が非常に強い)
      let diffPowerMult = 1.0;
      if (state.difficulty === 'easy') diffPowerMult = 0.75;
      if (state.difficulty === 'hard') diffPowerMult = 1.25;
      
      const powerScale = (1.0 + (state.wave - 1) * 0.03) * diffPowerMult;
      
      let power = 3.5 * powerScale;
      if (this.type === 'speedy') power = 6.0 * powerScale;
      if (this.type === 'heavy') power = 2.5 * powerScale;
      if (this.type === 'boss') power = 1.8 * powerScale;
      
      this.vx += Math.cos(angle) * power;
      this.vy += Math.sin(angle) * power;
    }
  }
  
  draw(ctx) {
    ctx.save();
    ctx.translate(this.x, this.y);
    ctx.scale(this.scale, this.scale);
    
    // 移動速度に合わせて「ぷにっ」と変形するアニメーション
    const speed = Math.hypot(this.vx, this.vy);
    const angle = speed > 0.15 ? Math.atan2(this.vy, this.vx) : 0;
    
    // ぷにぷに変形の強さ (最高速度近辺で最大25%伸ばす)
    const stretch = 1.0 + Math.min(0.25, speed * 0.025);
    
    if (speed > 0.15) {
      ctx.rotate(angle);
      ctx.scale(stretch, 1.0 / stretch); // 体積を保ちつつ進行方向に引き伸ばす
    }
    
    // パステル調のグロー効果
    ctx.shadowBlur = 15;
    ctx.shadowColor = this.color;
    
    // ぷるぷるゼリー球体のグラデーション
    const grad = ctx.createRadialGradient(
      -this.radius * 0.35, -this.radius * 0.35, this.radius * 0.1,
      0, 0, this.radius
    );
    
    let strokeColor = this.color;
    if (this.type === 'player' && state.activePowerup) {
      if (state.activePowerup.type === 'shield') {
        strokeColor = '#80ed99'; // メロングリーン
        // シールド外枠をポップに二重描画
        ctx.strokeStyle = 'rgba(128, 237, 153, 0.4)';
        ctx.lineWidth = 6;
        ctx.beginPath();
        ctx.arc(0, 0, this.radius + 8, 0, Math.PI * 2);
        ctx.stroke();
      } else if (state.activePowerup.type === 'boost') {
        strokeColor = '#ff70a6'; // パステルピンク
      }
    }
    
    grad.addColorStop(0, '#ffffff'); // 中央は光るハイライト
    grad.addColorStop(0.35, strokeColor);
    grad.addColorStop(1, 'rgba(30, 20, 40, 0.12)'); // 外側は透けた影
    
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(0, 0, this.radius, 0, Math.PI * 2);
    ctx.fill();
    
    // 柔らかい輪郭線
    ctx.strokeStyle = strokeColor;
    ctx.lineWidth = 3;
    ctx.stroke();
    
    // ゼリー特有の丸くて可愛い反射ハイライト (Fredoka風ポップスタイル)
    ctx.fillStyle = 'rgba(255, 255, 255, 0.65)';
    ctx.beginPath();
    ctx.arc(-this.radius * 0.35, -this.radius * 0.35, this.radius * 0.28, 0, Math.PI * 2);
    ctx.fill();
    
    // アイコンや目印
    if (this.type === 'boss') {
      ctx.fillStyle = '#fff';
      ctx.font = 'bold 24px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('🍪', 0, 0);
    } else if (this.type === 'heavy') {
      ctx.fillStyle = 'rgba(255, 255, 255, 0.5)';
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
      
      const kx = b1.vx - b2.vx;
      const ky = b1.vy - b2.vy;
      const vn = kx * nx + ky * ny;
      
      if (vn > 0) {
        let b1KnockbackMult = 1.0;
        let b2KnockbackMult = 1.0;
        
        if (b1.type === 'player' && state.activePowerup) {
          if (state.activePowerup.type === 'boost') b2KnockbackMult = 2.0;
          if (state.activePowerup.type === 'shield') b1KnockbackMult = 0.10;
        }
        if (b2.type === 'player' && state.activePowerup) {
          if (state.activePowerup.type === 'boost') b1KnockbackMult = 2.0;
          if (state.activePowerup.type === 'shield') b2KnockbackMult = 0.10;
        }
        
        const restitution = 0.88; // ぷにっと強く弾み返す
        const impulse = (1 + restitution) * vn / totalMass;
        
        b1.vx -= impulse * b2.mass * nx * b1KnockbackMult;
        b1.vy -= impulse * b2.mass * ny * b1KnockbackMult;
        b2.vx += impulse * b1.mass * nx * b2KnockbackMult;
        b2.vy += impulse * b1.mass * ny * b2KnockbackMult;
        
        const impactForce = Math.min(2.0, vn * 0.15);
        playSound('hit', impactForce);
        
        // ぷるぷる泡パーティクルの生成
        const hitX = b1.x + nx * b1.radius;
        const hitY = b1.y + ny * b1.radius;
        const sparkCount = Math.floor(4 + impactForce * 6);
        const combinedColor = b1.type === 'player' ? b1.color : b2.color;
        
        for (let i = 0; i < sparkCount; i++) {
          const angle = Math.random() * Math.PI * 2;
          const force = Math.random() * 4 * impactForce;
          state.particles.push(new JellyParticle(
            hitX, hitY,
            combinedColor,
            Math.random() * 5 + 3,
            Math.cos(angle) * force,
            Math.sin(angle) * force,
            0.025 + Math.random() * 0.015
          ));
        }
      }
    }
  }
}

// --- Entity: PowerUp Item (Cute Rotating Star) ---
class PowerUpItem {
  constructor(x, y, config) {
    this.x = x;
    this.y = y;
    this.type = config.type;
    this.name = config.name;
    this.icon = config.icon;
    this.color = config.color;
    
    this.radius = 20;
    this.scale = 0;
    this.pulse = 0;
    this.isDead = false;
  }
  
  update(player) {
    if (this.scale < 1.0) this.scale += 0.05;
    this.pulse += 0.05;
    
    const dist = Math.hypot(player.x - this.x, player.y - this.y);
    if (dist < player.radius + this.radius && !player.isFalling) {
      applyPowerUp(this.type);
      playSound('powerup');
      
      for (let i = 0; i < 15; i++) {
        const angle = (i / 15) * Math.PI * 2;
        state.particles.push(new JellyParticle(
          this.x, this.y,
          this.color,
          4,
          Math.cos(angle) * 4,
          Math.sin(angle) * 4,
          0.03
        ));
      }
      
      showFloatMessage(`パワーアップ：${this.name}!`, this.color);
      this.isDead = true;
    }
  }
  
  draw(ctx) {
    ctx.save();
    ctx.translate(this.x, this.y);
    ctx.scale(this.scale, this.scale);
    ctx.rotate(this.pulse * 0.5);
    
    ctx.shadowBlur = 15 + Math.sin(this.pulse) * 3;
    ctx.shadowColor = this.color;
    
    // ファンシーな星型・あるいは花びら型
    ctx.fillStyle = this.color;
    ctx.beginPath();
    for (let i = 0; i < 5; i++) {
      const angle = (i * Math.PI * 2) / 5;
      const rx = (this.radius + Math.sin(this.pulse * 2.5) * 2.0) * Math.cos(angle);
      const ry = (this.radius + Math.sin(this.pulse * 2.5) * 2.0) * Math.sin(angle);
      if (i === 0) ctx.moveTo(rx, ry);
      else ctx.lineTo(rx, ry);
      
      const innerAngle = angle + Math.PI / 5;
      const irx = (this.radius * 0.5) * Math.cos(innerAngle);
      const iry = (this.radius * 0.5) * Math.sin(innerAngle);
      ctx.lineTo(irx, iry);
    }
    ctx.closePath();
    ctx.fill();
    
    // アイコンフォント
    ctx.fillStyle = '#111';
    ctx.font = '11px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    // 逆回転させてアイコンをまっすぐ見せる
    ctx.rotate(-this.pulse * 0.5);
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
  
  loadHighScores();
  loadMuteSetting();
}

// --- LocalStorage & Mute Helper Functions ---
function loadHighScores() {
  const saved = localStorage.getItem('punipuni_highscores_v3');
  if (saved) {
    try {
      state.highScores = JSON.parse(saved);
    } catch (e) {
      console.error(e);
    }
  }
  updateHighScoreUI();
}

function updateHighScoreUI() {
  const easyEl = document.getElementById('best-easy');
  const normalEl = document.getElementById('best-normal');
  const hardEl = document.getElementById('best-hard');
  
  if (easyEl) easyEl.textContent = `WAVE ${state.highScores.easy || 1}`;
  if (normalEl) normalEl.textContent = `WAVE ${state.highScores.normal || 1}`;
  if (hardEl) hardEl.textContent = `WAVE ${state.highScores.hard || 1}`;
}

function checkAndSaveHighScore() {
  const diff = state.difficulty;
  const currentWave = state.wave;
  const prevBest = state.highScores[diff] || 1;
  
  if (currentWave > prevBest) {
    state.highScores[diff] = currentWave;
    localStorage.setItem('punipuni_highscores_v3', JSON.stringify(state.highScores));
    updateHighScoreUI();
    return true; // 新記録！
  }
  return false;
}

function loadMuteSetting() {
  const saved = localStorage.getItem('punipuni_muted_v3');
  state.muted = saved === 'true';
  updateMuteUI();
}

function toggleMute() {
  state.muted = !state.muted;
  localStorage.setItem('punipuni_muted_v3', state.muted ? 'true' : 'false');
  updateMuteUI();
}

function updateMuteUI() {
  const lobbyMute = document.getElementById('lobby-mute-btn');
  const gameMute = document.getElementById('game-mute-btn');
  const icon = state.muted ? '🔇' : '🔊';
  
  if (lobbyMute) lobbyMute.textContent = icon;
  if (gameMute) gameMute.textContent = icon;
}

function resizeCanvas() {
  if (state.canvas) {
    state.canvas.width = window.innerWidth;
    state.canvas.height = window.innerHeight;
    
    state.arena.cx = state.canvas.width / 2;
    state.arena.cy = state.canvas.height / 2;
    
    const calculatedRadius = Math.min(state.canvas.width, state.canvas.height) * 0.38;
    state.arena.baseRadius = calculatedRadius < 180 ? 180 : calculatedRadius;
    
    // プレイ中以外、または初期化時はアリーナ半径を基準サイズに設定
    if (state.gameState !== 'playing' || state.arena.radius === 0) {
      state.arena.radius = state.arena.baseRadius;
    }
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
  state.targetPos = null;
  state.arena.radius = state.arena.baseRadius; // アリーナのサイズをリセット
  state.bombs = []; // イチゴ爆弾クリア
  state.lastBombSpawnTime = performance.now(); // 爆弾スポーンタイマー開始
  
  // 難易度に応じたプレイヤーの質量設定 (ハードは非常に軽く、敵に吹き飛ばされやすくなる！)
  let playerMass = 1400;
  if (state.difficulty === 'easy') playerMass = 2400;
  if (state.difficulty === 'hard') playerMass = 680;
  
  // プレイヤー生成 (アリーナの中央、巨大な鉄球ゼリー)
  state.player = new Bumper(
    state.arena.cx,
    state.arena.cy,
    35, // 半径 (巨大サイズ)
    '#00b4d8', // 濃いソーダブルー
    playerMass,
    'player'
  );
  
  updateHUD();
  document.getElementById('powerup-status').style.display = 'none';
  document.getElementById('lobby-screen').classList.remove('active');
  document.getElementById('game-screen').classList.add('active');
  
  state.gameState = 'playing';
  
  startWave();
  
  if (state.animationId) cancelAnimationFrame(state.animationId);
  state.animationId = requestAnimationFrame(gameLoop);
}

function startWave() {
  state.enemies = [];
  state.powerups = [];
  state.bombs = []; // 爆弾リセット
  state.arena.radius = state.arena.baseRadius; // WAVE開始時にアリーナサイズを必ずリセット！
  
  // プレイヤーの位置と速度を中央に安全リセット (スポーン衝突や再帰ループ防止)
  if (state.player) {
    state.player.x = state.arena.cx;
    state.player.y = state.arena.cy;
    state.player.vx = 0;
    state.player.vy = 0;
    state.targetPos = null;
  }
  
  // 爆弾のインターバルタイマーもリセット
  state.lastBombSpawnTime = performance.now();
  
  const count = Math.min(3 + state.wave * 2, 16);
  const types = ['enemy'];
  
  if (state.wave >= 2) types.push('speedy');
  if (state.wave >= 3) types.push('heavy');
  
  const isBossWave = state.wave % 5 === 0;
  
  if (isBossWave) {
    const waveScale = 1.0 + (state.wave - 5) * 0.12;
    const bossRadius = 50 * (1.0 + (state.wave - 5) * 0.02);
    
    // 変数定義を復元してクラッシュを防ぐ
    const spawnAngle = Math.random() * Math.PI * 2;
    const bossX = state.arena.cx + Math.cos(spawnAngle) * (state.arena.radius * 0.5);
    const bossY = state.arena.cy + Math.sin(spawnAngle) * (state.arena.radius * 0.5);
    
    state.enemies.push(new Bumper(
      bossX, bossY,
      bossRadius,
      '#c8b6ff', // パステルパープル (巨峰)
      1600 * waveScale, // ボスもWAVE進行で超巨大・超重量化
      'boss'
    ));
    
    const minions = Math.floor(count * 0.5);
    for (let i = 0; i < minions; i++) {
      spawnEnemyRandomly();
    }
    
    showFloatMessage(`デカボスあらわる！ WAVE ${state.wave}`, '#7209b7');
  } else {
    for (let i = 0; i < count; i++) {
      spawnEnemyRandomly(types);
    }
    showFloatMessage(`WAVE ${state.wave}`, '#00b4d8');
  }
}

function spawnEnemyRandomly(types = ['enemy'], depth = 0) {
  // 無限再帰によるスタックオーバーフローを100%防止する安全フラグ
  const forceSpawn = depth > 8;
  
  const margin = 60; // マージンを少し狭めてスポーン可能エリアを広げる
  const spawnAngle = Math.random() * Math.PI * 2;
  const maxSpawnDist = Math.max(30, state.arena.radius - margin);
  const dist = Math.random() * maxSpawnDist + 20;
  
  const x = state.arena.cx + Math.cos(spawnAngle) * dist;
  const y = state.arena.cy + Math.sin(spawnAngle) * dist;
  
  const distToPlayer = Math.hypot(x - state.player.x, y - state.player.y);
  if (distToPlayer < 75 && !forceSpawn) {
    spawnEnemyRandomly(types, depth + 1);
    return;
  }
  
  const selectedType = types[Math.floor(Math.random() * types.length)];
  
  // 難易度に応じた敵の基本質量スケール (ハードは敵の質量がさらに1.3倍に重くなる)
  let diffEnemyMassScale = 1.0;
  if (state.difficulty === 'easy') diffEnemyMassScale = 0.8;
  if (state.difficulty === 'hard') diffEnemyMassScale = 1.3;
  
  // WAVE進行に応じたスケール係数 (WAVEが進むほど敵が大きく、重くなる)
  const waveScale = 1.0 + (state.wave - 1) * 0.09;
  const sizeScale = 1.0 + (state.wave - 1) * 0.02;
  
  let radius = 20 * sizeScale;
  let color = '#ff4d6d'; // 濃いイチゴピンク (Normal)
  let mass = 20 * waveScale * diffEnemyMassScale;
  
  if (selectedType === 'speedy') {
    radius = 16 * sizeScale;
    color = '#40c9a2'; // 濃いミントグリーン
    mass = 12 * waveScale * diffEnemyMassScale;
  } else if (selectedType === 'heavy') {
    radius = 28 * sizeScale;
    color = '#fca311'; // 濃いプリンオレンジ/イエロー
    mass = 75 * waveScale * diffEnemyMassScale;
  }
  
  state.enemies.push(new Bumper(x, y, radius, color, mass, selectedType));
}

function handleEnemyFell(enemy) {
  state.defeated++;
  
  const now = performance.now();
  if (now - state.lastDefeatTime < 2000) {
    state.multiplier = Math.min(5.0, state.multiplier + 0.5);
    showFloatMessage(`れんぞく！ x${state.multiplier.toFixed(1)}`, '#ffe53b');
  } else {
    state.multiplier = 1.0;
  }
  state.lastDefeatTime = now;
  
  if (Math.random() < 0.20 && state.powerups.length < 2) {
    const itemConfig = POWERUP_TYPES[Math.floor(Math.random() * POWERUP_TYPES.length)];
    state.powerups.push(new PowerUpItem(enemy.x, enemy.y, itemConfig));
  }
  
  updateHUD();
  
  const activeEnemies = state.enemies.filter(e => !e.isFalling);
  if (activeEnemies.length === 0) {
    playSound('waveclear');
    state.wave++;
    showFloatMessage("ウェーブクリア！", '#80ed99');
    
    setTimeout(() => {
      if (state.gameState === 'playing') {
        startWave();
        updateHUD();
      }
    }, 1500);
  }
}

function applyPowerUp(type) {
  const duration = 7000;
  state.activePowerup = {
    type: type,
    endTime: performance.now() + duration,
    duration: duration
  };
  
  state.player.radius = state.player.baseRadius;
  state.player.mass = state.player.baseMass;
  
  if (type === 'giga') {
    state.player.radius = state.player.baseRadius * 1.5;
    state.player.mass = state.player.baseMass * 4.0;
  }
  
  const panel = document.getElementById('powerup-status');
  const nameEl = document.getElementById('powerup-name');
  const config = POWERUP_TYPES.find(p => p.type === type);
  
  nameEl.textContent = config.name;
  nameEl.style.color = config.color;
  panel.querySelector('.powerup-icon').textContent = config.icon;
  panel.querySelector('.powerup-progress-fill').style.backgroundColor = config.color;
  
  panel.style.display = 'flex';
}

function updatePowerUpTimer() {
  if (!state.activePowerup) return;
  
  const now = performance.now();
  const timeLeft = state.activePowerup.endTime - now;
  
  if (timeLeft <= 0) {
    state.activePowerup = null;
    state.player.radius = state.player.baseRadius;
    state.player.mass = state.player.baseMass;
    document.getElementById('powerup-status').style.display = 'none';
    showFloatMessage("パワーおわり", '#ff70a6');
  } else {
    const ratio = Math.max(0, timeLeft / state.activePowerup.duration);
    document.getElementById('powerup-progress-fill').style.width = `${ratio * 100}%`;
  }
}

function gameOver() {
  if (state.animationId) cancelAnimationFrame(state.animationId);
  state.gameState = 'gameover';
  playSound('gameover');
  
  // ハイスコアのチェックと難易度別保存
  const isNewRecord = checkAndSaveHighScore();
  
  document.getElementById('result-wave').textContent = state.wave;
  document.getElementById('result-defeated').textContent = state.defeated;
  
  const msgBox = document.getElementById('result-text-msg');
  if (isNewRecord) {
    msgBox.innerHTML = `<span style="color: #ff4d6d; font-weight: 900; font-size: 1.1rem;">👑 ハイスコアこうしん！ 👑</span><br>この難易度での最高きろくをぬりかえたよ！`;
  } else {
    if (state.wave === 1) {
      msgBox.textContent = 'クリックした場所に向かってツルッと動くよ！🍮';
    } else if (state.wave < 5) {
      msgBox.textContent = 'すごいです！てきをどんどん押し出しちゃおう！🌟';
    } else {
      msgBox.textContent = 'てんさいゼリーマスター！アリーナのキングです！👑';
    }
  }
  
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
  
  updatePowerUpTimer();
  
  // 1. アリーナ（リング）の描画
  drawArena(ctx);
  
  // アリーナの縮小・復元ロジック (敵が残っている間はじわじわ収縮して緊張感を出す)
  const activeEnemiesCount = state.enemies.filter(e => !e.isFalling).length;
  if (state.gameState === 'playing') {
    if (activeEnemiesCount > 0) {
      // 難易度に応じた縮小スピードの切り替え (やさしいはほとんど縮まない、ハードは凄まじく速い)
      let shrinkSpeed = 0.08 + (state.wave * 0.015);
      if (state.difficulty === 'easy') shrinkSpeed = 0.015;
      if (state.difficulty === 'hard') shrinkSpeed = 0.20 + (state.wave * 0.035);
      
      state.arena.radius = Math.max(125, state.arena.radius - shrinkSpeed);
    } else {
      // 敵が全滅したら、次のWAVE開始に向けてアリーナを元のサイズへ滑らかに復元
      state.arena.radius += (state.arena.baseRadius - state.arena.radius) * 0.08;
    }
    
    // イチゴ爆弾の自動スポーン (WAVE進行中のみ、8〜13秒間隔で降る)
    const now = performance.now();
    const bombInterval = 8500 + Math.random() * 4500;
    if (activeEnemiesCount > 0 && now - state.lastBombSpawnTime > bombInterval) {
      state.lastBombSpawnTime = now;
      
      // プレイヤーの周囲を避けつつ、アリーナ内にスポーン
      const spawnAngle = Math.random() * Math.PI * 2;
      const maxSpawnDist = Math.max(30, state.arena.radius - 80);
      const dist = Math.random() * maxSpawnDist + 20;
      
      const bx = state.arena.cx + Math.cos(spawnAngle) * dist;
      const by = state.arena.cy + Math.sin(spawnAngle) * dist;
      
      // プレイヤーから最低 90px 以上離してスポーン (直撃防止)
      if (Math.hypot(bx - state.player.x, by - state.player.y) > 90) {
        state.bombs.push(new StrawberryBomb(bx, by));
        showFloatMessage("ばくだん注意！ 🍓💣", '#ff4d6d');
      }
    }
  }
  
  // イチゴ爆弾の更新 ＆ 描画 ＆ 爆発ハンドリング
  state.bombs = state.bombs.filter(b => {
    const alive = b.update();
    b.draw(ctx);
    if (!alive) {
      b.explode();
    }
    return alive;
  });
  
  // 2. プレイヤーの目的地への自動加速移動 (徐々に加速 ＆ 氷の上のスライド慣性)
  if (state.targetPos && state.player && !state.player.isFalling) {
    const p = state.player;
    const dx = state.targetPos.x - p.x;
    const dy = state.targetPos.y - p.y;
    const dist = Math.hypot(dx, dy);
    
    // 目的地手前 25px で目標をクリアするが、速度は0にせず「ズサーッ」と滑り込ませる (ぴったり止まれないやりにくさ)
    if (dist < 25) {
      state.targetPos = null;
    } else {
      const angle = Math.atan2(dy, dx);
      
      // イージング：目標速度を設定する (目的地に近づくほど減速)
      let targetSpeed = 8.5; // 標準最高速
      if (state.activePowerup && state.activePowerup.type === 'boost') {
        targetSpeed = 13.0;
      }
      
      // 目的地手前 80px からイージング（徐々にスピードを落とす）
      if (dist < 80) {
        targetSpeed *= (dist / 80);
      }
      
      // イージング係数を 0.045 から 0.035 に下げることで、方向転換やブレーキの反応をさらに遅くし、強力な滑り慣性を再現
      const targetVx = Math.cos(angle) * targetSpeed;
      const targetVy = Math.sin(angle) * targetSpeed;
      
      p.vx += (targetVx - p.vx) * 0.035;
      p.vy += (targetVy - p.vy) * 0.035;
      
      // 移動中の泡エフェクト
      if (Math.random() < 0.2) {
        state.particles.push(new JellyParticle(
          p.x - Math.cos(angle) * p.radius,
          p.y - Math.sin(angle) * p.radius,
          'rgba(255, 255, 255, 0.45)',
          p.radius * 0.22,
          -p.vx * 0.15 + (Math.random() * 2 - 1),
          -p.vy * 0.15 + (Math.random() * 2 - 1),
          0.04
        ));
      }
    }
  }
  
  // 3. 衝突解決
  const activeEnemies = state.enemies.filter(e => !e.isFalling);
  for (let i = 0; i < activeEnemies.length; i++) {
    for (let j = i + 1; j < activeEnemies.length; j++) {
      Bumper.resolveCollision(activeEnemies[i], activeEnemies[j]);
    }
  }
  
  if (!state.player.isFalling) {
    activeEnemies.forEach(enemy => {
      Bumper.resolveCollision(state.player, enemy);
    });
  }
  
  // 4. パワーアップアイテム更新
  state.powerups = state.powerups.filter(item => {
    item.update(state.player);
    if (!item.isDead) item.draw(ctx);
    return !item.isDead;
  });
  
  // 5. プレイヤー更新
  const playerAlive = state.player.update(state.arena.cx, state.arena.cy, state.arena.radius);
  state.player.draw(ctx);
  if (!playerAlive && state.gameState === 'playing') {
    gameOver();
    return;
  }
  
  // 6. 敵更新
  state.enemies = state.enemies.filter(enemy => {
    const alive = enemy.update(state.arena.cx, state.arena.cy, state.arena.radius);
    if (alive) enemy.draw(ctx);
    return alive;
  });
  
  // 7. パーティクル更新
  state.particles = state.particles.filter(p => {
    const alive = p.update();
    if (alive) p.draw(ctx);
    return alive;
  });
  
  state.animationId = requestAnimationFrame(gameLoop);
}

// --- Draw Helpers ---

function drawArena(ctx) {
  const arena = state.arena;
  
  ctx.save();
  
  // 外側の境界線（お菓子のような丸い輪郭）
  ctx.strokeStyle = '#f4a261'; // 温かいアプリコットオレンジ
  ctx.lineWidth = 10;
  ctx.shadowBlur = 0;
  ctx.beginPath();
  ctx.arc(arena.cx, arena.cy, arena.radius, 0, Math.PI * 2);
  ctx.stroke();
  
  // 内側の細い境界線
  ctx.strokeStyle = '#e76f51'; // 温かいテラコッタコーラル
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(arena.cx, arena.cy, arena.radius - 5, 0, Math.PI * 2);
  ctx.stroke();
  
  // 内側のすりガラス効果 (白さを排除し、温かいビスケットミルク色に)
  ctx.fillStyle = 'rgba(253, 248, 235, 0.65)';
  ctx.beginPath();
  ctx.arc(arena.cx, arena.cy, arena.radius, 0, Math.PI * 2);
  ctx.fill();
  
  // アリーナ内部のグリッド (十字ではなく、可愛い温かみのある丸い水玉ドットを描く)
  ctx.fillStyle = 'rgba(231, 111, 81, 0.35)';
  const step = 40;
  
  const startX = Math.floor((arena.cx - arena.radius) / step) * step;
  const endX = Math.ceil((arena.cx + arena.radius) / step) * step;
  const startY = Math.floor((arena.cy - arena.radius) / step) * step;
  const endY = Math.ceil((arena.cy + arena.radius) / step) * step;
  
  ctx.beginPath();
  for (let x = startX; x <= endX; x += step) {
    for (let y = startY; y <= endY; y += step) {
      const dist = Math.hypot(x - arena.cx, y - arena.cy);
      if (dist < arena.radius - 12) {
        ctx.moveTo(x, y);
        ctx.arc(x, y, 3, 0, Math.PI * 2);
      }
    }
  }
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}

// --- Pointer Control Setup ---

function setupControls() {
  const getMousePos = (e) => {
    const rect = state.canvas.getBoundingClientRect();
    
    // タッチデバイスとマウスデバイスの両方で確実に座標を取得するフォールバック
    let clientX = e.clientX;
    let clientY = e.clientY;
    
    if (e.touches && e.touches.length > 0) {
      clientX = e.touches[0].clientX;
      clientY = e.touches[0].clientY;
    } else if (e.changedTouches && e.changedTouches.length > 0) {
      clientX = e.changedTouches[0].clientX;
      clientY = e.changedTouches[0].clientY;
    }
    
    return {
      x: clientX - rect.left,
      y: clientY - rect.top
    };
  };
  
  const handlePointerDown = (e) => {
    if (state.gameState !== 'playing' || state.player.isFalling) return;
    initAudio();
    
    const pos = getMousePos(e);
    state.targetPos = { x: pos.x, y: pos.y };
    
    // デバッグログ (実機確認用)
    console.log(`[PuniPuni] TargetPos: (${pos.x.toFixed(1)}, ${pos.y.toFixed(1)}), PlayerAt: (${state.player.x.toFixed(1)}, ${state.player.y.toFixed(1)}), Dist: ${Math.hypot(pos.x - state.player.x, pos.y - state.player.y).toFixed(1)}`);
    
    // 加速開始音（ピュン！）
    playSound('dash');
    
    // クリック地点にかわいいポップ波紋エフェクト
    for (let i = 0; i < 8; i++) {
      const angle = (i / 8) * Math.PI * 2;
      state.particles.push(new JellyParticle(
        pos.x, pos.y,
        'rgba(255, 182, 193, 0.65)',
        6,
        Math.cos(angle) * 2.2,
        Math.sin(angle) * 2.2,
        0.045
      ));
    }
  };
  
  // クリックした時だけ目的地を設定
  state.canvas.addEventListener('pointerdown', handlePointerDown);
}

// 浮遊テキスト通知
function showFloatMessage(text, color) {
  const container = document.getElementById('message-overlay');
  const el = document.createElement('div');
  el.className = 'hud-float-msg';
  el.textContent = text;
  el.style.left = `${state.arena.cx}px`;
  el.style.top = `${state.arena.cy - state.arena.radius * 0.35}px`;
  el.style.textShadow = `0 2px 10px rgba(0,0,0,0.1)`;
  el.style.color = color;
  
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
  
  // フォールバック 1: 古い難易度切り替えトグルのハンドリング (もしHTMLが古いキャッシュのままの場合)
  const diffBtns = document.querySelectorAll('.btn-diff');
  if (diffBtns.length > 0) {
    diffBtns.forEach(btn => {
      btn.addEventListener('click', () => {
        diffBtns.forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        state.difficulty = btn.dataset.diff;
        playSound('hit', 0.8);
      });
    });
  }
  
  // フォールバック 2: 古い「アリーナであそぶ！」ボタンのハンドリング (もしHTMLが古いキャッシュのままの場合)
  if (startBtn) {
    startBtn.addEventListener('click', startGame);
  }
  
  // 新しい「難易度別の即時スタートボタン」のハンドリング (HTMLが最新の場合)
  const startBtns = document.querySelectorAll('.btn-start');
  if (startBtns.length > 0) {
    startBtns.forEach(btn => {
      btn.addEventListener('click', () => {
        state.difficulty = btn.dataset.diff;
        startGame();
      });
    });
  }
  
  if (restartBtn) {
    restartBtn.addEventListener('click', () => {
      gameoverDialog.close();
      startGame();
    });
  }
  
  if (quitBtn) {
    quitBtn.addEventListener('click', quitGame);
  }
  
  // ミュート切り替えボタンのイベントハンドリング
  const lobbyMuteBtn = document.getElementById('lobby-mute-btn');
  const gameMuteBtn = document.getElementById('game-mute-btn');
  
  const handleToggleMute = () => {
    toggleMute();
  };
  
  if (lobbyMuteBtn) lobbyMuteBtn.addEventListener('click', handleToggleMute);
  if (gameMuteBtn) gameMuteBtn.addEventListener('click', handleToggleMute);
  
  shareBtn.addEventListener('click', () => {
    const textToCopy = `【ぷにぷにアリーナ】ぷるぷる押し出しバトル！\n難易度: ${state.difficulty === 'easy' ? 'やさしい' : state.difficulty === 'hard' ? 'ハード' : 'ふつう'}\n到達WAVE: WAVE ${state.wave}\nおとしたゼリー: ${state.defeated}匹\nぷにっと吹き飛ばして生き残れ！🍮💥\n#ぷにぷにアリーナ`;
    
    navigator.clipboard.writeText(textToCopy).then(() => {
      const toast = document.createElement('div');
      toast.className = 'toast-msg';
      toast.textContent = 'スコアをコピーしたよ！';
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
