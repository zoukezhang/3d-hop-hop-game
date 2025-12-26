// --- 音频管理器 (Web Audio API) ---
export class SoundManager {
    constructor() {
        this.ctx = null;
        this.bgmOscillators = [];
        this.isMuted = false;
        this.isInitialized = false;
    }

    init() {
        if (this.isInitialized) return;
        const AudioContext = window.AudioContext || window.webkitAudioContext;
        this.ctx = new AudioContext();
        this.isInitialized = true;
        this.startBGM();
    }

    // 播放简单的音调
    playTone(freq, type, duration, vol = 0.1) {
        if (!this.ctx || this.isMuted) return;
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = type;
        osc.frequency.setValueAtTime(freq, this.ctx.currentTime);
        gain.gain.setValueAtTime(vol, this.ctx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.01, this.ctx.currentTime + duration);
        
        osc.connect(gain);
        gain.connect(this.ctx.destination);
        osc.start();
        osc.stop(this.ctx.currentTime + duration);
    }

    playJump() {
        // 蓄力释放的声音：频率上升
        if (!this.ctx) return;
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(150, this.ctx.currentTime);
        osc.frequency.linearRampToValueAtTime(600, this.ctx.currentTime + 0.1);
        gain.gain.setValueAtTime(0.1, this.ctx.currentTime);
        gain.gain.linearRampToValueAtTime(0, this.ctx.currentTime + 0.1);
        
        osc.connect(gain);
        gain.connect(this.ctx.destination);
        osc.start();
        osc.stop(this.ctx.currentTime + 0.1);
    }

    playLand() {
        // 落地声音：短促低音
        this.playTone(100, 'triangle', 0.1, 0.2);
    }

    playFail() {
        // 失败声音：下降的锯齿波
        if (!this.ctx) return;
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(200, this.ctx.currentTime);
        osc.frequency.exponentialRampToValueAtTime(50, this.ctx.currentTime + 0.5);
        gain.gain.setValueAtTime(0.1, this.ctx.currentTime);
        gain.gain.linearRampToValueAtTime(0, this.ctx.currentTime + 0.5);
        
        osc.connect(gain);
        gain.connect(this.ctx.destination);
        osc.start();
        osc.stop(this.ctx.currentTime + 0.5);
    }

    startBGM() {
        // 极简的环境循环，不吵的那种
        if (!this.ctx) return;
        
        // 简单的琶音循环
        const notes = [261.63, 329.63, 392.00, 523.25]; // C Major
        let noteIndex = 0;
        
        setInterval(() => {
            if(this.ctx.state === 'running' && !this.isMuted) {
                // 随机挑一个音符，营造轻盈感
                const freq = notes[Math.floor(Math.random() * notes.length)];
                // 非常轻的声音
                this.playTone(freq, 'sine', 1.0, 0.02); 
            }
        }, 800);
    }
}