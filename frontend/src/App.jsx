import React, { useState, useEffect } from 'react';
import { Activity, Settings as SettingsIcon, Terminal, ChevronUp, ChevronDown, AlertTriangle, Info, Database, Zap, Layout } from 'lucide-react';
import Dashboard from './components/Dashboard';
import Settings from './components/Settings';
import SensorDetails from './components/SensorDetails';
import SystemSetup from './components/SystemSetup';
import FlowEditor from './components/FlowEditor';
import WarningHistory from './components/WarningHistory';
import HmiEditor from './components/HmiEditor';
import LoginPage from './components/LoginPage';
import io from 'socket.io-client';

function App() {
  const [isLoggedIn, setIsLoggedIn] = useState(localStorage.getItem('isLoggedIn') === 'true');
  const [currentView, setCurrentView] = useState('dashboard');
  const [sensors, setSensors] = useState([]);
  const [sensorData, setSensorData] = useState({});
  const [socket, setSocket] = useState(null);
  const [logs, setLogs] = useState([]);
  const [isLogsExpanded, setIsLogsExpanded] = useState(false);
  const [activeWarnings, setActiveWarnings] = useState([]);

  const handleLogin = () => {
    setIsLoggedIn(true);
    localStorage.setItem('isLoggedIn', 'true');
  };

  const handleLogout = () => {
    setIsLoggedIn(false);
    localStorage.removeItem('isLoggedIn');
  };

  const fetchSensors = async () => {
    try {
      const res = await fetch('http://localhost:3000/api/sensors');
      const data = await res.json();
      setSensors(data);
    } catch (err) {
      console.error("Failed to fetch sensors", err);
    }
  };

  useEffect(() => {
    if (!isLoggedIn) return;

    // Fetch initial data
    fetchSensors();
    
    fetch('http://localhost:3000/api/config/db')
      .then(res => res.json())
      .catch(err => console.error("Failed to fetch system config", err));

    fetch('http://localhost:3000/api/warnings/active')
      .then(res => res.json())
      .then(data => setActiveWarnings(data))
      .catch(err => console.error("Failed to fetch active warnings", err));

    // Setup WebSocket
    const newSocket = io('http://localhost:3000');
    setSocket(newSocket);

    newSocket.on('sensor_data', (msg) => {
      setSensorData(prev => {
        const history = prev[msg.id] ? [...prev[msg.id]] : [];
        const newPoint = { value: msg.data[0], timestamp: msg.timestamp, timeStr: new Date(msg.timestamp).toLocaleTimeString() };
        
        history.push(newPoint);
        
        // Filter out data older than 60 seconds
        const sixtySecondsAgo = new Date(Date.now() - 60000);
        const filteredHistory = history.filter(p => new Date(p.timestamp) >= sixtySecondsAgo);
        
        return {
          ...prev,
          [msg.id]: filteredHistory
        };
      });
    });

    newSocket.on('sensor_status', (msg) => {
      setSensors(prev => prev.map(s => s.id === msg.id ? { ...s, status: msg.status } : s));
    });
    
    newSocket.on('system_log', (log) => {
      setLogs(prev => [log, ...prev].slice(0, 50)); // Keep last 50 logs
    });

    newSocket.on('sensor_deleted', (msg) => {
      setSensors(prev => prev.filter(s => s.id !== msg.id));
      setSensorData(prev => {
        const newData = { ...prev };
        delete newData[msg.id];
        return newData;
      });
    });

    newSocket.on('new_warning', (warning) => {
      setActiveWarnings(prev => [warning, ...prev]);
      // Use system logs to notify for now, could add a toast later
      console.log(`[ALERT] ${warning.sensor_name}: ${warning.message}`);
    });

    newSocket.on('warning_resolved', (msg) => {
      setActiveWarnings(prev => prev.filter(w => w.id !== msg.id));
    });

    newSocket.on('warning_cleared', (msg) => {
      // This is just the "in-range" trigger, we don't necessarily remove it from active UI
      // unless we want it to disappear automatically. Let's keep it until resolved.
    });

    return () => newSocket.close();
  }, [isLoggedIn]);



  const [sensorToEdit, setSensorToEdit] = useState(null);
  const [sensorToView, setSensorToView] = useState(null);

  const handleEditSensor = (sensor) => {
    setSensorToEdit(sensor);
    setCurrentView('settings');
  };

  const handleViewDetails = (sensor) => {
    setSensorToView(sensor);
    setCurrentView('details');
  };

  const handleAddSensor = async (newSensor) => {
    try {
      const res = await fetch('http://localhost:3000/api/sensors', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(newSensor)
      });
      const data = await res.json();
      setSensors(prev => [...prev, data]);
    } catch (err) {
      console.error("Failed to add sensor", err);
    }
  };

  const handleUpdateSensor = async (id, updatedSensor) => {
    try {
      const res = await fetch(`http://localhost:3000/api/sensors/${id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(updatedSensor)
      });
      const data = await res.json();
      setSensors(prev => prev.map(s => s.id === id ? data : s));
    } catch (err) {
      console.error("Failed to update sensor", err);
    }
  };

  const handleDeleteSensor = async (id) => {
    try {
      await fetch(`http://localhost:3000/api/sensors/${id}`, { method: 'DELETE' });
    } catch (err) {
      console.error("Failed to delete sensor", err);
    }
  };

  const handleToggleConnection = async (id, active) => {
    try {
      await fetch(`http://localhost:3000/api/sensors/${id}/toggle`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ active })
      });
      setSensors(prev => prev.map(s => s.id === id ? { 
        ...s, 
        isActive: active ? 1 : 0,
        status: active ? s.status : 'disconnected'
      } : s));
    } catch (err) {
      console.error("Failed to toggle connection", err);
    }
  };

  if (!isLoggedIn) {
    return <LoginPage onLogin={handleLogin} />;
  }

  return (
    <div className="app-container" style={{
      paddingBottom: currentView === 'hmi' ? (isLogsExpanded ? `${250 + 55 + 10}px` : `${45 + 55 + 10}px`) : (isLogsExpanded ? '280px' : '80px'),
      transition: 'padding 0.3s ease'
    }}>
      <header>
        <div className="logo">
          <Activity size={28} color="#60a5fa" />
          Velotiq Connect
        </div>
        <div className="nav-buttons">
          <button 
            className={currentView === 'dashboard' ? 'primary' : ''} 
            onClick={() => {
              setCurrentView('dashboard');
              setSensorToEdit(null);
            }}
          >
            <Activity size={18} /> Dashboard
          </button>
          <button 
            className={currentView === 'settings' ? 'primary' : ''} 
            onClick={() => setCurrentView('settings')}
          >
            <SettingsIcon size={18} /> Configuration
          </button>
          <button 
            className={currentView === 'setup' ? 'primary' : ''} 
            onClick={() => setCurrentView('setup')}
          >
            <Database size={18} /> Setup
          </button>
          <button 
            className={currentView === 'flows' ? 'primary' : ''} 
            onClick={() => setCurrentView('flows')}
          >
            <Zap size={18} /> Flows
          </button>
          <button 
            className={currentView === 'hmi' ? 'primary' : ''} 
            onClick={() => setCurrentView('hmi')}
          >
            <Layout size={18} /> Visual HMI
          </button>
          <button 
            className={currentView === 'warnings' ? 'primary' : ''} 
            onClick={() => setCurrentView('warnings')}
            style={{ position: 'relative' }}
          >
            <AlertTriangle size={18} /> 
            Warnings
            {activeWarnings.length > 0 && (
              <span className="badge danger" style={{ 
                position: 'absolute', 
                top: '-8px', 
                right: '-8px', 
                fontSize: '0.65rem',
                minWidth: '18px',
                height: '18px',
                padding: '0',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                borderRadius: '50%'
              }}>
                {activeWarnings.length}
              </span>
            )}
          </button>
          <button 
            onClick={handleLogout}
            style={{ marginLeft: 'auto', background: 'rgba(239, 68, 68, 0.1)', color: 'var(--danger)', border: '1px solid rgba(239, 68, 68, 0.2)' }}
          >
            <Info size={18} /> Logout
          </button>
        </div>
      </header>

      <main>
        {currentView === 'dashboard' ? (
          <Dashboard 
            sensors={sensors} 
            sensorData={sensorData} 
            activeWarnings={activeWarnings}
            onEditSensor={handleEditSensor} 
            onViewDetails={handleViewDetails}
            onViewWarnings={() => setCurrentView('warnings')}
            onToggleActive={handleToggleConnection}
          />
        ) : currentView === 'details' ? (
          <SensorDetails 
            sensor={sensorToView} 
            onBack={() => setCurrentView('dashboard')} 
          />
        ) : currentView === 'setup' ? (
          <SystemSetup />
        ) : currentView === 'flows' ? (
          <FlowEditor sensorData={sensorData} />
        ) : currentView === 'warnings' ? (
          <WarningHistory activeWarnings={activeWarnings} />
        ) : currentView === 'hmi' ? (
          <HmiEditor sensors={sensors} sensorData={sensorData} isLogsExpanded={isLogsExpanded} />
        ) : (
          <Settings 
            sensors={sensors} 
            onAddSensor={handleAddSensor} 
            onUpdateSensor={handleUpdateSensor}
            onDeleteSensor={handleDeleteSensor} 
            onToggleConnection={handleToggleConnection}
            initialEditSensor={sensorToEdit}
            onClearEditSensor={() => setSensorToEdit(null)}
          />
        )}
      </main>

      <div style={{
        position: 'fixed',
        bottom: 0,
        left: 0,
        right: 0,
        background: 'rgba(15, 23, 42, 0.95)',
        backdropFilter: 'blur(12px)',
        borderTop: '1px solid var(--border)',
        zIndex: 1000,
        transition: 'height 0.3s ease',
        height: isLogsExpanded ? '250px' : '45px',
        display: 'flex',
        flexDirection: 'column',
        boxShadow: '0 -4px 20px rgba(0,0,0,0.3)'
      }}>
        <div 
          onClick={() => setIsLogsExpanded(!isLogsExpanded)}
          style={{ 
            padding: '0.6rem 2rem', 
            display: 'flex', 
            alignItems: 'center', 
            gap: '0.75rem', 
            cursor: 'pointer',
            background: 'rgba(255,255,255,0.02)',
            borderBottom: isLogsExpanded ? '1px solid var(--border)' : 'none'
          }}
        >
          <Terminal size={18} color="var(--accent)" />
          <span style={{ fontSize: '0.9rem', fontWeight: '600', letterSpacing: '0.02em' }}>SYSTEM LOGS</span>
          <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
            {logs.length} events • {isLogsExpanded ? 'Minimize' : 'Expand'}
          </span>
          <div style={{ marginLeft: 'auto', color: 'var(--text-muted)' }}>
            {isLogsExpanded ? <ChevronDown size={18} /> : <ChevronUp size={18} />}
          </div>
        </div>
        
        <div style={{ 
          flex: 1,
          overflowY: 'auto', 
          padding: isLogsExpanded ? '1rem 2rem' : '0',
          fontFamily: 'monospace', 
          fontSize: '0.8rem',
          display: 'flex',
          flexDirection: 'column',
          gap: '0.3rem',
          opacity: isLogsExpanded ? 1 : 0,
          transition: 'opacity 0.2s ease'
        }}>
          {logs.length === 0 ? (
            <div style={{ color: 'var(--text-muted)', textAlign: 'center', padding: '1rem' }}>Waiting for system events...</div>
          ) : (
            logs.map((log, index) => (
              <div key={index} style={{ 
                display: 'flex', 
                gap: '1rem', 
                padding: '0.2rem 0.5rem', 
                borderRadius: '4px',
                background: log.type === 'error' ? 'rgba(239, 68, 68, 0.1)' : 'transparent',
                borderLeft: `3px solid ${log.type === 'error' ? 'var(--danger)' : 'var(--accent)'}`
              }}>
                <span style={{ color: 'var(--text-muted)', minWidth: '85px' }}>[{log.timestamp}]</span>
                <span style={{ color: log.type === 'error' ? 'var(--danger)' : 'var(--text-main)', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                  {log.type === 'error' ? <AlertTriangle size={14} /> : <Info size={14} />}
                  {log.message}
                </span>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}

export default App;
