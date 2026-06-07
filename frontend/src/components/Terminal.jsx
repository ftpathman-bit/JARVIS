import React, { useEffect, useRef } from 'react';
import './Terminal.css';

const Terminal = ({ liveTranscript, chatHistory, isProcessing, isAwake, wsConnected, isPlayingAudio }) => {
  const endRef = useRef(null);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [liveTranscript, chatHistory]);

  return (
    <div className="terminal-container">
      {/* Header */}
      <div className="terminal-header">
        <div className="terminal-dots">
          <span /><span /><span />
        </div>
        <div className="terminal-title">J.A.R.V.I.S. COMMS</div>
        <div className="terminal-status-bar">
          {/* WebSocket status */}
          <span className={`status-badge ${wsConnected ? 'connected' : 'disconnected'}`}>
            <span className="status-dot" />
            {wsConnected ? 'Backend Online' : 'Backend Offline'}
          </span>
          {/* Wake state */}
          <span className={`status-badge ${isAwake ? 'awake' : 'sleeping'}`}>
            <span className="status-dot" />
            {isAwake ? 'Active' : 'Sleeping'}
          </span>
          {/* Audio playing */}
          {isPlayingAudio && (
            <span className="status-badge speaking">
              <span className="waveform">
                <span /><span /><span /><span /><span />
              </span>
              Speaking
            </span>
          )}
        </div>
      </div>

      {/* Body */}
      <div className="terminal-body">
        {chatHistory.length === 0 && !liveTranscript && !isProcessing && (
          <p className="terminal-prompt">
            <span className="prompt-symbol">&gt; </span>
            {isAwake ? 'Listening — speak now...' : 'Sleeping — clap to wake.'}
          </p>
        )}

        {chatHistory.map((msg, i) => (
          <div key={i} className={`chat-message ${msg.role}`}>
            <span className={`prompt-symbol ${msg.role === 'user' ? 'user' : 'jarvis'}`}>
              {msg.role === 'user' ? 'YOU › ' : 'JARVIS › '}
            </span>
            <span className={`message-content ${msg.role}`}>
              {msg.content}
              {/* Blinking cursor on the currently streaming assistant message */}
              {msg.role === 'assistant' && isProcessing && i === chatHistory.length - 1 && (
                <span className="cursor-blink">▋</span>
              )}
            </span>
          </div>
        ))}

        {/* Live interim transcript */}
        {liveTranscript && (
          <p className="terminal-text live-typing">
            <span className="prompt-symbol user">YOU › </span>
            {liveTranscript}
          </p>
        )}

        {/* Processing indicator (before first token arrives) */}
        {isProcessing && chatHistory.length > 0 && !chatHistory[chatHistory.length - 1]?.content && (
          <p className="terminal-prompt">
            <span className="prompt-symbol jarvis">JARVIS › </span>
            <span className="processing-dots"><span /><span /><span /></span>
          </p>
        )}

        <div ref={endRef} />
      </div>
    </div>
  );
};

export default Terminal;
