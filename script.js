/**
 * Ondes Martenot Simulation
 * 
 * Core Features:
 * - Monophonic Oscillator (Heterodyning simulation via simple waveforms)
 * - Intensity Key (Gain control) - Sound only produced when pressed
 * - Ribbon Controller (Continuous frequency)
 * - Keyboard (Discrete frequency + Vibrato potential)
 */

class OndesMartenot {
    constructor() {
        this.audioCtx = null;
        this.oscillator = null;
        this.gainNode = null;
        this.masterGain = null;
        this.analyser = null;
        
        this.isPlaying = false;
        this.currentFrequency = 440; // A4
        this.currentWaveform = 'sine';
        this.intensity = 0; // 0 to 1
        
        // UI Elements
        this.ribbonContainer = document.getElementById('ribbon-container');
        this.ribbonRing = document.getElementById('ribbon-ring');
        this.intensityKey = document.getElementById('intensity-key');
        this.keyboard = document.getElementById('keyboard');
        this.statusText = document.getElementById('status-text');
        this.canvas = document.getElementById('oscilloscope');
        this.canvasCtx = this.canvas.getContext('2d');
        
        // Range of the instrument (C2 to C6 approx)
        this.minFreq = 65.41; // C2
        this.maxFreq = 1046.50; // C6
        
        this.init();
    }

    init() {
        this.setupKeyboard();
        this.setupEventListeners();
        this.resizeCanvas();
        window.addEventListener('resize', () => this.resizeCanvas());
        
        // Start animation loop for oscilloscope
        requestAnimationFrame(() => this.drawOscilloscope());
    }

    async initAudio() {
        if (this.audioCtx) return;

        const AudioContext = window.AudioContext || window.webkitAudioContext;
        this.audioCtx = new AudioContext();
        
        // Master Gain (Volume Knob)
        this.masterGain = this.audioCtx.createGain();
        this.masterGain.gain.value = 0.7;
        this.masterGain.connect(this.audioCtx.destination);

        // Intensity Gain (Controlled by Key)
        this.gainNode = this.audioCtx.createGain();
        this.gainNode.gain.value = 0;
        this.gainNode.connect(this.masterGain);

        // Analyser for Visuals
        this.analyser = this.audioCtx.createAnalyser();
        this.analyser.fftSize = 2048;
        this.masterGain.connect(this.analyser);

        // Oscillator
        this.oscillator = this.audioCtx.createOscillator();
        this.oscillator.type = this.currentWaveform;
        this.oscillator.frequency.value = this.currentFrequency;
        this.oscillator.connect(this.gainNode);
        this.oscillator.start();

        this.statusText.textContent = "Audio Engine Active";
        this.statusText.style.color = "#0f0";
    }

    setupKeyboard() {
        // Generate keys (C2 to C6)
        const notes = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
        const startOctave = 2;
        const endOctave = 6;
        
        for (let oct = startOctave; oct <= endOctave; oct++) {
            notes.forEach(note => {
                if (oct === endOctave && note !== 'C') return; // Stop at C6
                
                const key = document.createElement('div');
                const isBlack = note.includes('#');
                key.className = `key ${isBlack ? 'black' : 'white'}`;
                key.dataset.note = `${note}${oct}`;
                
                // Calculate frequency
                const noteIndex = notes.indexOf(note);
                const semitonesFromA4 = (oct - 4) * 12 + noteIndex - 9; // A4 is index 9
                const freq = 440 * Math.pow(2, semitonesFromA4 / 12);
                key.dataset.freq = freq;

                key.addEventListener('mousedown', (e) => {
                    this.playNote(freq);
                    this.activeKey = key;
                    this.activeKeyStartX = e.clientX;
                    this.activeKeyBaseFreq = freq;
                });
                
                // Touch support for keys
                key.addEventListener('touchstart', (e) => { 
                    e.preventDefault(); 
                    this.playNote(freq);
                    this.activeKey = key;
                    this.activeKeyStartX = e.touches[0].clientX;
                    this.activeKeyBaseFreq = freq;
                });

                this.keyboard.appendChild(key);
            });

            // Global mouse move for key vibrato
            window.addEventListener('mousemove', (e) => {
                if (this.activeKey) {
                    const deltaX = e.clientX - this.activeKeyStartX;
                    // Vibrato sensitivity: 10px = 1 semitone approx
                    const semitoneRatio = 1.05946;
                    const bend = deltaX / 20; // Scale down
                    const newFreq = this.activeKeyBaseFreq * Math.pow(semitoneRatio, bend);
                    this.setFrequency(newFreq);
                    
                    // Visual key movement
                    this.activeKey.style.transform = `translateX(${deltaX}px)`;
                }
            });

            window.addEventListener('mouseup', () => {
                if (this.activeKey) {
                    this.activeKey.style.transform = 'none';
                    this.activeKey = null;
                }
            });
            
            // Global touch move for key vibrato
             window.addEventListener('touchmove', (e) => {
                if (this.activeKey) {
                    const deltaX = e.touches[0].clientX - this.activeKeyStartX;
                    const semitoneRatio = 1.05946;
                    const bend = deltaX / 20; 
                    const newFreq = this.activeKeyBaseFreq * Math.pow(semitoneRatio, bend);
                    this.setFrequency(newFreq);
                     this.activeKey.style.transform = `translateX(${deltaX}px)`;
                }
            });

             window.addEventListener('touchend', () => {
                if (this.activeKey) {
                    this.activeKey.style.transform = 'none';
                    this.activeKey = null;
                }
            });
        }
    }

    setupEventListeners() {
        // Initialize Audio on first interaction
        const startAudio = () => {
            this.initAudio();
            document.removeEventListener('click', startAudio);
            document.removeEventListener('keydown', startAudio);
        };
        document.addEventListener('click', startAudio);
        document.addEventListener('keydown', startAudio);

        // Intensity Key (Spacebar or Click)
        const setIntensity = (val) => {
            if (!this.audioCtx) return;
            const now = this.audioCtx.currentTime;
            // Smooth transition to avoid clicking
            this.gainNode.gain.setTargetAtTime(val, now, 0.01);
            
            if (val > 0) {
                this.intensityKey.classList.add('pressed');
            } else {
                this.intensityKey.classList.remove('pressed');
            }
        };

        // Mouse/Touch on Intensity Key
        this.intensityKey.addEventListener('mousedown', () => setIntensity(1));
        this.intensityKey.addEventListener('mouseup', () => setIntensity(0));
        this.intensityKey.addEventListener('mouseleave', () => setIntensity(0));
        
        this.intensityKey.addEventListener('touchstart', (e) => { e.preventDefault(); setIntensity(1); });
        this.intensityKey.addEventListener('touchend', (e) => { e.preventDefault(); setIntensity(0); });

        // Keyboard (Spacebar)
        document.addEventListener('keydown', (e) => {
            if (e.code === 'Space' && !e.repeat) setIntensity(1);
        });
        document.addEventListener('keyup', (e) => {
            if (e.code === 'Space') setIntensity(0);
        });

        // Ribbon Interaction
        const updateRibbonFreq = (clientX) => {
            if (!this.audioCtx) return;
            
            const rect = this.ribbonContainer.getBoundingClientRect();
            const x = Math.max(0, Math.min(clientX - rect.left, rect.width));
            const percentage = x / rect.width;
            
            // Move Ring
            this.ribbonRing.style.left = `${percentage * 100}%`;
            
            // Logarithmic frequency mapping
            // minFreq at 0%, maxFreq at 100%
            // f = min * (max/min)^p
            const freq = this.minFreq * Math.pow(this.maxFreq / this.minFreq, percentage);
            
            this.setFrequency(freq);
        };

        let isDraggingRibbon = false;

        this.ribbonContainer.addEventListener('mousedown', (e) => {
            isDraggingRibbon = true;
            updateRibbonFreq(e.clientX);
        });
        
        window.addEventListener('mousemove', (e) => {
            if (isDraggingRibbon) updateRibbonFreq(e.clientX);
        });
        
        window.addEventListener('mouseup', () => {
            isDraggingRibbon = false;
        });

        // Timbre Switching
        document.querySelectorAll('.timbre-switch').forEach(btn => {
            btn.addEventListener('click', (e) => {
                // Visual update
                document.querySelectorAll('.timbre-switch').forEach(b => b.classList.remove('active'));
                e.target.classList.add('active');
                
                // Audio update
                this.currentWaveform = e.target.dataset.wave;
                if (this.oscillator) {
                    this.oscillator.type = this.currentWaveform;
                }
            });
        });

        // Master Volume
        document.getElementById('master-volume').addEventListener('input', (e) => {
            if (this.masterGain) {
                this.masterGain.gain.value = e.target.value;
            }
        });
    }

    playNote(freq) {
        if (!this.audioCtx) this.initAudio();
        this.setFrequency(freq);
        
        // Update Ribbon Visual to match Key
        // p = log(f/min) / log(max/min)
        const percentage = Math.log(freq / this.minFreq) / Math.log(this.maxFreq / this.minFreq);
        this.ribbonRing.style.left = `${percentage * 100}%`;
    }

    setFrequency(freq) {
        this.currentFrequency = freq;
        if (this.oscillator) {
            const now = this.audioCtx.currentTime;
            this.oscillator.frequency.setTargetAtTime(freq, now, 0.01); // Portamento
        }
    }

    resizeCanvas() {
        this.canvas.width = this.canvas.offsetWidth;
        this.canvas.height = this.canvas.offsetHeight;
    }

    drawOscilloscope() {
        requestAnimationFrame(() => this.drawOscilloscope());
        
        if (!this.analyser) return;

        const bufferLength = this.analyser.frequencyBinCount;
        const dataArray = new Uint8Array(bufferLength);
        this.analyser.getByteTimeDomainData(dataArray);

        this.canvasCtx.fillStyle = 'rgba(34, 34, 34, 0.2)'; // Fade effect
        this.canvasCtx.fillRect(0, 0, this.canvas.width, this.canvas.height);

        this.canvasCtx.lineWidth = 2;
        this.canvasCtx.strokeStyle = '#d4af37'; // Gold
        this.canvasCtx.beginPath();

        const sliceWidth = this.canvas.width * 1.0 / bufferLength;
        let x = 0;

        for (let i = 0; i < bufferLength; i++) {
            const v = dataArray[i] / 128.0;
            const y = v * this.canvas.height / 2;

            if (i === 0) {
                this.canvasCtx.moveTo(x, y);
            } else {
                this.canvasCtx.lineTo(x, y);
            }

            x += sliceWidth;
        }

        this.canvasCtx.lineTo(this.canvas.width, this.canvas.height / 2);
        this.canvasCtx.stroke();
    }
}

// Initialize
window.addEventListener('DOMContentLoaded', () => {
    const app = new OndesMartenot();
});
