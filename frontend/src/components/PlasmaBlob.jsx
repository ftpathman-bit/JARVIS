import { useEffect, useRef, useState } from "react";
import * as THREE from "three";

const noiseFunctions = `
  vec3 mod289v3(vec3 x){return x-floor(x*(1./289.))*289.;}
  vec4 mod289v4(vec4 x){return x-floor(x*(1./289.))*289.;}
  vec4 permute(vec4 x){return mod289v4(((x*34.)+1.)*x);}
  vec4 taylorInvSqrt(vec4 r){return 1.79284291400159-0.85373472095314*r;}
  float snoise(vec3 v){
    const vec2 C=vec2(1./6.,1./3.);const vec4 D=vec4(0.,.5,1.,2.);
    vec3 i=floor(v+dot(v,C.yyy));vec3 x0=v-i+dot(i,C.xxx);
    vec3 g=step(x0.yzx,x0.xyz);vec3 l=1.-g;
    vec3 i1=min(g.xyz,l.zxy);vec3 i2=max(g.xyz,l.zxy);
    vec3 x1=x0-i1+C.xxx;vec3 x2=x0-i2+C.yyy;vec3 x3=x0-D.yyy;
    i=mod289v3(i);
    vec4 p=permute(permute(permute(i.z+vec4(0.,i1.z,i2.z,1.))+i.y+vec4(0.,i1.y,i2.y,1.))+i.x+vec4(0.,i1.x,i2.x,1.));
    float n_=0.142857142857;vec3 ns=n_*D.wyz-D.xzx;
    vec4 j=p-49.*floor(p*ns.z*ns.z);
    vec4 x_=floor(j*ns.z);vec4 y_=floor(j-7.*x_);
    vec4 x=x_*ns.x+ns.yyyy;vec4 y=y_*ns.x+ns.yyyy;
    vec4 h=1.-abs(x)-abs(y);
    vec4 b0=vec4(x.xy,y.xy);vec4 b1=vec4(x.zw,y.zw);
    vec4 s0=floor(b0)*2.+1.;vec4 s1=floor(b1)*2.+1.;
    vec4 sh=-step(h,vec4(0.));
    vec4 a0=b0.xzyw+s0.xzyw*sh.xxyy;vec4 a1=b1.xzyw+s1.xzyw*sh.zzww;
    vec3 p0=vec3(a0.xy,h.x);vec3 p1=vec3(a0.zw,h.y);
    vec3 p2=vec3(a1.xy,h.z);vec3 p3=vec3(a1.zw,h.w);
    vec4 norm=taylorInvSqrt(vec4(dot(p0,p0),dot(p1,p1),dot(p2,p2),dot(p3,p3)));
    p0*=norm.x;p1*=norm.y;p2*=norm.z;p3*=norm.w;
    vec4 m=max(.6-vec4(dot(x0,x0),dot(x1,x1),dot(x2,x2),dot(x3,x3)),0.);
    m=m*m;return 42.*dot(m*m,vec4(dot(p0,x0),dot(p1,x1),dot(p2,x2),dot(p3,x3)));
  }
  float fbm(vec3 p){
    float t=0.;float a=.5;float f=1.;
    for(int i=0;i<4;i++){t+=snoise(p*f)*a;a*=.5;f*=2.;}
    return t;
  }
`;

const SHELL_VS = `
  varying vec3 vN; varying vec3 vVP;
  void main(){
    vN=normalize(normalMatrix*normal);
    vec4 mv=modelViewMatrix*vec4(position,1.);
    vVP=-mv.xyz;
    gl_Position=projectionMatrix*mv;
  }
`;

const SHELL_FS = `
  varying vec3 vN; varying vec3 vVP;
  uniform vec3 uColor; uniform float uOp;
  void main(){
    float f=pow(1.-dot(normalize(vN),normalize(vVP)),2.5);
    gl_FragColor=vec4(uColor,f*uOp);
  }
`;

const PLASMA_VS = `
  uniform float uTime; uniform float uMic;
  varying vec3 vPos; varying vec3 vN; varying vec3 vVP;
  ${noiseFunctions}
  void main(){
    vPos=position; vN=normalize(normalMatrix*normal);
    vec3 p=position*0.9;
    float pulse=fbm(p+uTime*0.4)*0.12*uMic;
    vec3 displaced=position*(1.0+pulse);
    vec4 mv=modelViewMatrix*vec4(displaced,1.);
    vVP=-mv.xyz;
    gl_Position=projectionMatrix*mv;
  }
`;

const PLASMA_FS = `
  uniform float uTime; uniform float uScale; uniform float uBrightness;
  uniform float uThreshold; uniform float uMic;
  uniform vec3 uColorDeep; uniform vec3 uColorMid; uniform vec3 uColorBright;
  varying vec3 vPos; varying vec3 vN; varying vec3 vVP;
  ${noiseFunctions}
  void main(){
    vec3 p=vPos*uScale;
    float micBoost=1.0+uMic*1.5;
    vec3 q=vec3(
      fbm(p+vec3(0.,uTime*.05,0.)),
      fbm(p+vec3(5.2,1.3,2.8)+uTime*.05),
      fbm(p+vec3(2.2,8.4,.5)-uTime*.02)
    );
    float density=fbm(p+2.*q*micBoost);
    float t=(density+0.4)*0.8;
    float alpha=smoothstep(uThreshold,0.7,t);
    vec3 cW=vec3(1.);
    vec3 color=mix(uColorDeep,uColorMid,smoothstep(uThreshold,.5,t));
    color=mix(color,uColorBright,smoothstep(.5,.8,t));
    color=mix(color,cW,smoothstep(.8,1.,t));
    // Subtle mic-reactive brightening — stays in greyscale
    color=mix(color,vec3(0.85,0.85,0.85),uMic*0.35);
    float facing=dot(normalize(vN),normalize(vVP));
    float depth=(facing+1.)*.5;
    float finalAlpha=alpha*(0.04+0.96*depth);
    gl_FragColor=vec4(color*uBrightness*(1.+uMic*.25),finalAlpha);
  }
`;

const PARTICLE_VS = `
  uniform float uTime; uniform float uMic;
  attribute float aSize; varying float vA;
  void main(){
    vec3 pos=position*(1.0+uMic*0.15);
    pos.y+=sin(uTime*.2+pos.x)*.02;
    pos.x+=cos(uTime*.15+pos.z)*.02;
    vec4 mv=modelViewMatrix*vec4(pos,1.);
    gl_Position=projectionMatrix*mv;
    float bs=8.*aSize+4.;
    gl_PointSize=bs*(1./-mv.z);
    vA=0.8+0.2*sin(uTime+aSize*10.);
  }
`;

const PARTICLE_FS = `
  varying float vA;
  void main(){
    vec2 uv=gl_PointCoord-vec2(.5);
    float d=length(uv);
    if(d>.5)discard;
    float g=pow(1.-d*2.,1.8);
    gl_FragColor=vec4(1.,1.,1.,g*vA);
  }
`;

export default function PlasmaBlob({
  blobColor,
  blobSize,
  blobPosition,
  setBlobPosition,
  isDraggingMode,
  onSpeechRecognized,
  onWakeChange,
  speechLang,
  isPlayingAudio
}) {
  const mountRef = useRef(null);
  const rendererRef = useRef(null);
  const sceneRef = useRef(null);
  const cameraRef = useRef(null);
  const groupRef = useRef(null);
  const plasmaMeshRef = useRef(null);
  const plasmaMatRef = useRef(null);
  const shellFrontMatRef = useRef(null);
  const particleMatRef = useRef(null);
  const startTimeRef = useRef(performance.now()); // replaces deprecated THREE.Clock

  // ── Mic / analyser refs ──────────────────────────────────────
  const analyserRef = useRef(null);
  const freqArrRef = useRef(null);       // frequency data (for blob animation)
  const timeDomainArrRef = useRef(null); // time-domain data (for clap detection)
  const smoothMicRef = useRef(0);
  const animFrameRef = useRef(null);

  // ── Wake / clap state ───────────────────────────────────────
  const [micEnabled, setMicEnabled] = useState(false);
  const [micDenied, setMicDenied] = useState(false);
  const [isAwake, setIsAwake] = useState(false);
  const [clapFlash, setClapFlash] = useState(false);
  const isAwakeRef = useRef(false);
  const clapCooldownRef = useRef(false);
  const autoSleepTimerRef = useRef(null);

  const speechLangRef = useRef(speechLang);
  const recognitionRef = useRef(null);

  // ── Sync isAwake → ref + notify parent ─────────────────────
  useEffect(() => {
    isAwakeRef.current = isAwake;
    if (onWakeChange) onWakeChange(isAwake);
  }, [isAwake, onWakeChange]);

  useEffect(() => {
    speechLangRef.current = speechLang;
    if (recognitionRef.current) {
      recognitionRef.current.lang = speechLang;
      try { recognitionRef.current.stop(); } catch (e) {}
    }
  }, [speechLang]);

  // ── Color update ──────────────────────────────────────────────
  useEffect(() => {
    if (plasmaMatRef.current && shellFrontMatRef.current && blobColor) {
      const c = new THREE.Color(blobColor);
      plasmaMatRef.current.uniforms.uColorMid.value.copy(c);
      shellFrontMatRef.current.uniforms.uColor.value.copy(c);
    }
  }, [blobColor]);

  // ── Drag logic ────────────────────────────────────────────────
  const dragStartRef = useRef(null);

  const handlePointerDown = (e) => {
    if (!isDraggingMode || !setBlobPosition) return;
    dragStartRef.current = {
      offsetX: e.clientX - (blobPosition?.x || 0),
      offsetY: e.clientY - (blobPosition?.y || 0)
    };
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handlePointerMove = (e) => {
    if (!isDraggingMode || !dragStartRef.current || !setBlobPosition) return;
    setBlobPosition({
      x: e.clientX - dragStartRef.current.offsetX,
      y: e.clientY - dragStartRef.current.offsetY
    });
  };

  const handlePointerUp = (e) => {
    if (!dragStartRef.current) return;
    dragStartRef.current = null;
    e.currentTarget.releasePointerCapture(e.pointerId);
  };

  // ── Three.js scene ────────────────────────────────────────────
  useEffect(() => {
    const el = mountRef.current;
    if (!el) return;

    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.setClearColor(0x000000, 0);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 0.9;
    renderer.setSize(el.clientWidth, el.clientHeight);
    renderer.domElement.style.background = 'transparent';
    el.appendChild(renderer.domElement);
    rendererRef.current = renderer;

    const scene = new THREE.Scene();
    sceneRef.current = scene;

    const camera = new THREE.PerspectiveCamera(75, el.clientWidth / el.clientHeight, 0.1, 100);
    camera.position.z = 2.4;
    cameraRef.current = camera;

    const group = new THREE.Group();
    scene.add(group);
    groupRef.current = group;

    // Shell
    const shellGeo = new THREE.SphereGeometry(1.0, 64, 64);
    group.add(new THREE.Mesh(shellGeo, new THREE.ShaderMaterial({
      vertexShader: SHELL_VS,
      fragmentShader: SHELL_FS,
      uniforms: {
        uColor: { value: new THREE.Color(0x111111) },
        uOp:   { value: 0.18 }
      },
      transparent: true,
      blending: THREE.AdditiveBlending,
      side: THREE.BackSide,
      depthWrite: false
    })));

    const shellFrontMat = new THREE.ShaderMaterial({
      vertexShader: SHELL_VS,
      fragmentShader: SHELL_FS,
      uniforms: {
        uColor: { value: new THREE.Color(0xcccccc) },
        uOp:   { value: 0.22 }
      },
      transparent: true,
      blending: THREE.AdditiveBlending,
      side: THREE.FrontSide,
      depthWrite: false
    });
    group.add(new THREE.Mesh(shellGeo, shellFrontMat));
    shellFrontMatRef.current = shellFrontMat;

    // Plasma
    const plasmaGeo = new THREE.SphereGeometry(0.998, 128, 128);
    const plasmaMat = new THREE.ShaderMaterial({
      uniforms: {
        uTime:        { value: 0 },
        uScale:       { value: 0.2 },
        uBrightness:  { value: 1.1  },   // not too bright
        uThreshold:   { value: 0.1  },   // slightly tighter surface
        uMic:         { value: 0.0 },
        uColorDeep:   { value: new THREE.Color(0x080808) }, // near-black core
        uColorMid:    { value: new THREE.Color(0x888888) }, // mid grey
        uColorBright: { value: new THREE.Color(0xd8d8d8) }  // soft off-white highlight
      },
      vertexShader: PLASMA_VS,
      fragmentShader: PLASMA_FS,
      transparent: true,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      depthWrite: false
    });
    const plasmaMesh = new THREE.Mesh(plasmaGeo, plasmaMat);
    group.add(plasmaMesh);
    plasmaMatRef.current = plasmaMat;
    plasmaMeshRef.current = plasmaMesh;

    // Particles
    const pCount = 600;
    const pPos = new Float32Array(pCount * 3);
    const pSizes = new Float32Array(pCount);
    for (let i = 0; i < pCount; i++) {
      const r = 0.95 * Math.cbrt(Math.random());
      const th = Math.random() * Math.PI * 2;
      const ph = Math.acos(2 * Math.random() - 1);
      pPos[i * 3] = r * Math.sin(ph) * Math.cos(th);
      pPos[i * 3 + 1] = r * Math.sin(ph) * Math.sin(th);
      pPos[i * 3 + 2] = r * Math.cos(ph);
      pSizes[i] = Math.random();
    }
    const pGeo = new THREE.BufferGeometry();
    pGeo.setAttribute("position", new THREE.BufferAttribute(pPos, 3));
    pGeo.setAttribute("aSize", new THREE.BufferAttribute(pSizes, 1));
    const pMat = new THREE.ShaderMaterial({
      uniforms: { uTime: { value: 0 }, uMic: { value: 0 } },
      vertexShader: PARTICLE_VS,
      fragmentShader: PARTICLE_FS,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });
    group.add(new THREE.Points(pGeo, pMat));
    particleMatRef.current = pMat;

    // Animation loop — use performance.now() instead of deprecated THREE.Clock
    const startTime = startTimeRef.current;
    function animate() {
      animFrameRef.current = requestAnimationFrame(animate);
      const t = (performance.now() - startTime) / 1000;

      let micLevel = 0;
      if (analyserRef.current && freqArrRef.current) {
        // Frequency data → smooth blob animation
        analyserRef.current.getByteFrequencyData(freqArrRef.current);
        let sum = 0;
        for (let i = 0; i < freqArrRef.current.length; i++) sum += freqArrRef.current[i];
        micLevel = (sum / freqArrRef.current.length) / 128.0;

        // ── SINGLE CLAP DETECTION (toggle wake/sleep) ─────────
        if (timeDomainArrRef.current) {
          analyserRef.current.getByteTimeDomainData(timeDomainArrRef.current);
          let peak = 0;
          for (let i = 0; i < timeDomainArrRef.current.length; i++) {
            const dev = Math.abs(timeDomainArrRef.current[i] - 128);
            if (dev > peak) peak = dev;
          }

          if (peak > 65 && !clapCooldownRef.current) {
            clapCooldownRef.current = true;
            setTimeout(() => { clapCooldownRef.current = false; }, 600);

            // Flash the blob ring
            setClapFlash(true);
            setTimeout(() => setClapFlash(false), 300);

            if (!isAwakeRef.current) {
              // Wake up
              setIsAwake(true);
              clearTimeout(autoSleepTimerRef.current);
              autoSleepTimerRef.current = setTimeout(() => {
                setIsAwake(false);
              }, 120000); // auto-sleep after 2 min
            } else {
              // Go back to sleep
              setIsAwake(false);
              clearTimeout(autoSleepTimerRef.current);
            }
          }
        }
      }

      smoothMicRef.current += (micLevel - smoothMicRef.current) * 0.12;
      const sm = smoothMicRef.current;

      // ── Sleeping: gentle idle pulse / Awake: full mic-reactive ──
      const idlePulse = (Math.sin(t * 0.8) * 0.5 + 0.5) * 0.08;
      const effectiveMic = isAwakeRef.current ? Math.max(sm, 0.02) : idlePulse;

      const timeScale = isAwakeRef.current ? 1.2 : 0.35;
      plasmaMat.uniforms.uTime.value = t * timeScale;
      plasmaMat.uniforms.uMic.value = effectiveMic;
      pMat.uniforms.uTime.value = t;
      pMat.uniforms.uMic.value = effectiveMic;

      shellFrontMat.uniforms.uOp.value = isAwakeRef.current
        ? 0.41 + sm * 0.4
        : 0.25 + idlePulse * 1.5;

      const scale = isAwakeRef.current
        ? 1.0 + sm * 0.35
        : 1.0 + idlePulse * 0.12;
      group.scale.set(scale, scale, scale);

      const rotSpeed = isAwakeRef.current ? 1.0 : 0.3;
      plasmaMesh.rotation.y = t * 0.08 * rotSpeed;
      group.rotation.x += 0.002 * rotSpeed;
      group.rotation.y += 0.005 * rotSpeed;

      renderer.render(scene, camera);
    }
    animate();

    const ro = new ResizeObserver(() => {
      const w = el.clientWidth;
      const h = el.clientHeight;
      renderer.setSize(w, h);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
    });
    ro.observe(el);

    return () => {
      cancelAnimationFrame(animFrameRef.current);
      ro.disconnect();
      renderer.dispose();
      if (el.contains(renderer.domElement)) el.removeChild(renderer.domElement);
    };
  }, []);

  // ── Microphone + Speech Recognition ───────────────────────────
  useEffect(() => {
    let isActive = true;
    let recognition = null;
    let restartTimer = null;
    let backoffDelay = 1000;      // start at 1s, doubles on each network error
    let consecutiveErrors = 0;

    const startRecognition = () => {
      if (!isActive || !recognition) return;
      try {
        recognition.lang = speechLangRef.current;
        recognition.start();
      } catch (e) {
        // Already started — ignore
      }
    };

    const enableListening = async () => {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        if (!isActive) return;

        // ── Create & immediately resume AudioContext ──────
        const ctx = new (window.AudioContext || window.webkitAudioContext)();
        await ctx.resume();

        const src = ctx.createMediaStreamSource(stream);
        const analyser = ctx.createAnalyser();
        analyser.fftSize = 256;
        src.connect(analyser);
        analyserRef.current = analyser;
        freqArrRef.current = new Uint8Array(analyser.frequencyBinCount);
        timeDomainArrRef.current = new Uint8Array(analyser.fftSize);

        setMicEnabled(true);

        // ── Speech Recognition ─────────────────────────────────
        const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
        if (!SpeechRecognition) {
          if (onSpeechRecognized) onSpeechRecognized("[Web Speech API not supported]");
          return;
        }

        recognition = new SpeechRecognition();
        recognitionRef.current = recognition;
        recognition.continuous = true;
        recognition.interimResults = true; // keep true for live display
        recognition.lang = speechLangRef.current;
        recognition.maxAlternatives = 1;

        recognition.onresult = (event) => {
          consecutiveErrors = 0;
          backoffDelay = 1000;
          let interimText = '';
          let finalText = '';

          for (let i = event.resultIndex; i < event.results.length; i++) {
            const result = event.results[i];
            if (result.isFinal) finalText += result[0].transcript;
            else interimText += result[0].transcript;
          }

          // Forward speech only when awake
          if (isAwakeRef.current) {
            if (interimText && onSpeechRecognized) {
              onSpeechRecognized(interimText, false);
            }
            if (finalText && onSpeechRecognized) {
              console.log('[JARVIS] Sending to backend:', finalText);
              onSpeechRecognized(finalText, true);
            }
          }
        };

        recognition.onerror = (event) => {
          if (event.error === 'not-allowed' || event.error === 'service-not-allowed') {
            setMicDenied(true);
            isActive = false;
            return;
          }
          if (event.error === 'network') {
            // Exponential backoff: 1s → 2s → 4s → 8s … capped at 15s
            consecutiveErrors++;
            backoffDelay = Math.min(1000 * Math.pow(2, consecutiveErrors - 1), 15000);
          }
          // no-speech / aborted: keep default delay, don't escalate
        };

        recognition.onend = () => {
          if (!isActive) return;
          restartTimer = setTimeout(() => {
            startRecognition();
          }, backoffDelay);
        };

        recognition.start();
      } catch (err) {
        console.error("Mic access denied:", err);
        setMicDenied(true);
      }
    };

    enableListening();

    return () => {
      isActive = false;
      clearTimeout(restartTimer);
      if (recognition) {
        recognition.onend = null;
        recognition.onerror = null;
        try { recognition.stop(); } catch (e) {}
      }
    };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div
      style={{
        width: `${blobSize || 200}px`,
        height: `${blobSize || 200}px`,
        position: "fixed",
        left: `${blobPosition?.x || 0}px`,
        top: `${blobPosition?.y || 0}px`,
        zIndex: 500,
        background: "transparent",
        cursor: isDraggingMode ? "grab" : "default",
        touchAction: "none"
      }}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerUp}
    >
      <div
        ref={mountRef}
        style={{
          width: "100%",
          height: "100%",
          background: "transparent",
          pointerEvents: isDraggingMode ? "none" : "auto"
        }}
      />

      {/* Clap flash ring */}
      {clapFlash && (
        <div style={{
          position: "absolute", inset: -6,
          borderRadius: "50%",
          border: "3px solid #ffffff",
          opacity: 0.9,
          pointerEvents: "none",
          boxShadow: "0 0 18px 4px rgba(255,255,255,0.6)"
        }} />
      )}

      {/* Status label */}
      {!isAwake && micEnabled && (
        <div style={{
          position: "absolute", bottom: -28, left: "50%", transform: "translateX(-50%)",
          fontSize: 10, color: "rgba(255,255,255,0.3)",
          letterSpacing: "2px", textTransform: "uppercase",
          pointerEvents: "none", whiteSpace: "nowrap",
          fontFamily: "'Orbitron', monospace", fontWeight: 600
        }}>
          sleeping  ·  clap to wake
        </div>
      )}
      {isAwake && (
        <div style={{
          position: "absolute", bottom: -28, left: "50%", transform: "translateX(-50%)",
          fontSize: 10, color: "rgba(255,255,255,0.7)", letterSpacing: "2px",
          textTransform: "uppercase",
          pointerEvents: "none", whiteSpace: "nowrap",
          fontFamily: "'Orbitron', monospace", fontWeight: 600
        }}>
          listening
        </div>
      )}
      {micDenied && (
        <div style={{
          position: "absolute", bottom: -28, left: "50%", transform: "translateX(-50%)",
          fontSize: 10, color: "rgba(255,255,255,0.4)", letterSpacing: "2px",
          textTransform: "uppercase", pointerEvents: "none",
          whiteSpace: "nowrap", fontFamily: "'Orbitron', monospace"
        }}>
          mic denied
        </div>
      )}
    </div>
  );
}
