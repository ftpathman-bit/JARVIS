import React, { useState, useEffect, useRef, useCallback } from 'react';
import './App.css';
import Navbar from './components/Navbar';
import PlasmaBlob from './components/PlasmaBlob';
import Terminal from './components/Terminal';

const WS_URL = 'ws://localhost:8000/ws';

function App() {
  // ── Blob / UI state ──────────────────────────────────────────
  const [blobColor, setBlobColor] = useState('#888888');
  const [blobSize, setBlobSize] = useState(320);
  const [blobPosition, setBlobPosition] = useState({
    x: typeof window !== 'undefined' ? Math.max(window.innerWidth / 2 - 160, 20) : 600,
    y: typeof window !== 'undefined' ? Math.max((window.innerHeight - 320) / 2, 80) : 260,
  });
  const [isDraggingMode, setIsDraggingMode] = useState(false);
  const [speechLang, setSpeechLang] = useState('en-IN');

  // ── JARVIS state ──────────────────────────────────────────────
  const [isInitialized, setIsInitialized] = useState(false);
  const [isAwake, setIsAwake] = useState(false);
  const [wsConnected, setWsConnected] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [isPlayingAudio, setIsPlayingAudio] = useState(false);
  const [interimTranscript, setInterimTranscript] = useState('');
  const [chatHistory, setChatHistory] = useState([]);

  // ── Refs ──────────────────────────────────────────────────────
  const wsRef = useRef(null);
  const isProcessingRef = useRef(false);
  const speechLangRef = useRef(speechLang);
  const chatHistoryRef = useRef([]);
  const audioCtxRef = useRef(null);
  const audioQueueRef = useRef([]);
  const isPlayingRef = useRef(false);
  const pendingQueueRef = useRef([]);

  useEffect(() => { speechLangRef.current = speechLang; }, [speechLang]);
  useEffect(() => { isProcessingRef.current = isProcessing; }, [isProcessing]);
  useEffect(() => { chatHistoryRef.current = chatHistory; }, [chatHistory]);

  // ── Audio queue — plays MP3 chunks in order via Audio element ──
  const playNextAudio = useCallback(async () => {
    if (isPlayingRef.current || audioQueueRef.current.length === 0) return;
    isPlayingRef.current = true;
    setIsPlayingAudio(true);

    const base64 = audioQueueRef.current.shift();
    try {
      const audio = new Audio(`data:audio/mp3;base64,${base64}`);
      audio.onended = () => {
        isPlayingRef.current = false;
        if (audioQueueRef.current.length > 0) {
          playNextAudio();
        } else {
          setIsPlayingAudio(false);
        }
      };
      audio.onerror = (err) => {
        console.error('Audio playback error:', err);
        isPlayingRef.current = false;
        setIsPlayingAudio(false);
        playNextAudio();
      };
      await audio.play();
    } catch (err) {
      console.error('Audio play error:', err);
      isPlayingRef.current = false;
      setIsPlayingAudio(false);
      playNextAudio();
    }
  }, []);

  const enqueueAudio = useCallback((base64) => {
    audioQueueRef.current.push(base64);
    playNextAudio();
  }, [playNextAudio]);

  // ── WebSocket connection ───────────────────────────────────────
  useEffect(() => {
    let ws;
    let reconnectTimer;
    let isMounted = true;

    const connect = () => {
      ws = new WebSocket(WS_URL);
      wsRef.current = ws;

      ws.onopen = () => {
        if (!isMounted) return;
        setWsConnected(true);
        console.log('[WS] Connected to JARVIS backend');
      };

      ws.onclose = () => {
        if (!isMounted) return;
        setWsConnected(false);
        setIsProcessing(false);
        console.log('[WS] Disconnected — retrying in 3s');
        reconnectTimer = setTimeout(connect, 3000);
      };

      ws.onerror = (e) => {
        console.error('[WS] Error:', e);
      };

      ws.onmessage = (event) => {
        if (!isMounted) return;
        try {
          const msg = JSON.parse(event.data);

          if (msg.type === 'token') {
            // Append streamed token to the last assistant message
            setChatHistory(prev => {
              const updated = [...prev];
              const last = updated[updated.length - 1];
              if (last && last.role === 'assistant') {
                updated[updated.length - 1] = { ...last, content: last.content + msg.content };
              }
              return updated;
            });
          } else if (msg.type === 'done') {
            setIsProcessing(false);
            // Drain pending speech queue
            if (pendingQueueRef.current.length > 0) {
              const next = pendingQueueRef.current.shift();
              setTimeout(() => sendToBackend(next), 200);
            }
          } else if (msg.type === 'audio') {
            enqueueAudio(msg.data);
          } else if (msg.type === 'error') {
            console.error('[JARVIS] Backend error:', msg.message);
            setIsProcessing(false);
            setChatHistory(prev => {
              const updated = [...prev];
              const last = updated[updated.length - 1];
              if (last && last.role === 'assistant' && !last.content) {
                updated[updated.length - 1] = { ...last, content: '[Connection error — check backend]' };
              }
              return updated;
            });
          }
        } catch (e) {
          console.error('[WS] Parse error:', e);
        }
      };
    };

    connect();
    return () => {
      isMounted = false;
      clearTimeout(reconnectTimer);
      if (ws) { ws.onclose = null; ws.close(); }
    };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enqueueAudio]);

  // ── Send text to backend via WebSocket ────────────────────────
  const sendToBackend = useCallback((text) => {
    if (!wsRef.current || wsRef.current.readyState !== WebSocket.OPEN) {
      pendingQueueRef.current.push(text);
      return;
    }
    const clean = text.trim();
    if (!clean || clean.length < 2) return;

    setIsProcessing(true);
    setInterimTranscript('');

    // Add user message + empty assistant placeholder
    setChatHistory(prev => [
      ...prev,
      { role: 'user', content: clean },
      { role: 'assistant', content: '' },
    ]);

    wsRef.current.send(JSON.stringify({
      type: 'speech',
      text: clean,
      lang: speechLangRef.current,
      history: chatHistoryRef.current,
    }));
  }, []);

  // ── Speech recognized callback from PlasmaBlob ───────────────
  const handleSpeechRecognized = useCallback((text, isFinal) => {
    if (text.startsWith('[') && text.includes('Error')) return;

    if (!isFinal) {
      setInterimTranscript(text);
      return;
    }

    setInterimTranscript('');
    const clean = text.replace(/[^\w\u0B80-\u0BFF\u0900-\u097Fa-zA-Z0-9 ]/g, '').trim();
    if (!clean || clean.length < 2) return;

    if (isProcessingRef.current) {
      pendingQueueRef.current.push(clean);
      return;
    }
    sendToBackend(clean);
  }, [sendToBackend]);

  // ── Wake state change from PlasmaBlob ────────────────────────
  const handleWakeChange = useCallback((awake) => {
    setIsAwake(awake);
  }, []);

  if (!isInitialized) {
    return (
      <div className="App" style={{display: 'flex', justifyContent: 'center', alignItems: 'center', height: '100vh', background: '#000', color: '#fff'}}>
        <div style={{textAlign: 'center'}}>
          <h1 style={{fontFamily: "'Orbitron', monospace", letterSpacing: '4px', marginBottom: '40px', color: '#ccc'}}>J.A.R.V.I.S.</h1>
          <button 
            onClick={async () => {
              // Ensure AudioContext is unlocked for browser autoplay policies
              const ctx = new (window.AudioContext || window.webkitAudioContext)();
              if (ctx.state === 'suspended') {
                await ctx.resume();
              }
              setIsInitialized(true);
            }}
            style={{
              padding: '20px 40px', 
              fontSize: '18px', 
              background: 'transparent', 
              border: '2px solid #555', 
              color: '#ccc', 
              cursor: 'pointer', 
              fontFamily: "'Orbitron', monospace",
              borderRadius: '8px',
              textTransform: 'uppercase',
              letterSpacing: '2px',
              transition: 'all 0.3s'
            }}
            onMouseOver={(e) => { e.target.style.borderColor = '#fff'; e.target.style.color = '#fff'; }}
            onMouseOut={(e) => { e.target.style.borderColor = '#555'; e.target.style.color = '#ccc'; }}
          >
            Initialize Systems
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="App">
      <Navbar
        blobColor={blobColor} setBlobColor={setBlobColor}
        blobSize={blobSize} setBlobSize={setBlobSize}
        isDraggingMode={isDraggingMode} setIsDraggingMode={setIsDraggingMode}
        speechLang={speechLang} setSpeechLang={setSpeechLang}
        wsConnected={wsConnected}
      />
      <PlasmaBlob
        blobColor={blobColor}
        blobSize={blobSize}
        blobPosition={blobPosition} setBlobPosition={setBlobPosition}
        isDraggingMode={isDraggingMode}
        onSpeechRecognized={handleSpeechRecognized}
        onWakeChange={handleWakeChange}
        speechLang={speechLang}
        isPlayingAudio={isPlayingAudio}
      />
      <Terminal
        liveTranscript={interimTranscript}
        chatHistory={chatHistory}
        isProcessing={isProcessing}
        isAwake={isAwake}
        wsConnected={wsConnected}
        isPlayingAudio={isPlayingAudio}
      />
    </div>
  );
}

export default App;
