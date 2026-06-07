import React, { useState } from 'react';
import './Navbar.css';

const Navbar = ({ 
  blobColor, setBlobColor, 
  blobSize, setBlobSize, 
  isDraggingMode, setIsDraggingMode,
  speechLang, setSpeechLang,
  wsConnected
}) => {
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  return (
    <nav className="navbar-container">
      <div className="navbar-glass">
        <div className="navbar-brand">
          <span className="brand-text">JARVIS</span>
          <span
            title={wsConnected ? 'Backend Online' : 'Backend Offline — start the Python server'}
            style={{
              width: 8, height: 8, borderRadius: '50%', flexShrink: 0,
              background: wsConnected ? '#27c93f' : '#ff5f56',
              boxShadow: wsConnected ? '0 0 8px #27c93f' : '0 0 8px #ff5f56',
              display: 'inline-block', marginLeft: 8
            }}
          />
        </div>
        <ul className="navbar-links">
          <li><a href="#home" className="nav-link">Home</a></li>
          <li><a href="#features" className="nav-link">Features</a></li>
          <li><a href="#about" className="nav-link">About</a></li>
          <li><a href="#contact" className="nav-link">Contact</a></li>
        </ul>
        <div className="navbar-actions">
          <button 
            className={`nav-button ${isSettingsOpen ? 'active' : ''}`}
            onClick={() => setIsSettingsOpen(!isSettingsOpen)}
          >
            Settings
          </button>
        </div>
      </div>
      
      {/* Settings Dropdown Panel */}
      {isSettingsOpen && (
        <div className="settings-panel">
          <div className="settings-item">
            <label>Color</label>
            <input 
              type="color" 
              value={blobColor} 
              onChange={(e) => setBlobColor(e.target.value)} 
            />
          </div>
          <div className="settings-item">
            <label>Size ({blobSize}px)</label>
            <input 
              type="range" 
              min="100" max="500" 
              value={blobSize} 
              onChange={(e) => setBlobSize(Number(e.target.value))} 
            />
          </div>
          <div className="settings-item">
            <label>Language</label>
            <select 
              className="glass-select"
              value={speechLang} 
              onChange={(e) => setSpeechLang(e.target.value)}
            >
              <option value="en-US">English (US)</option>
              <option value="en-IN">English (India)</option>
              <option value="hi-IN">Hindi</option>
              <option value="ta-IN">Tamil</option>
            </select>
          </div>
          <div className="settings-item">
            <label>Drag Mode</label>
            <button 
              className={`toggle-btn ${isDraggingMode ? 'on' : 'off'}`}
              onClick={() => setIsDraggingMode(!isDraggingMode)}
            >
              {isDraggingMode ? 'ON' : 'OFF'}
            </button>
          </div>
        </div>
      )}
    </nav>
  );
};

export default Navbar;
