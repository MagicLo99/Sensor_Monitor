import React, { useState } from 'react';
import { Activity, Info, X, ShieldAlert, CheckCircle2, WifiOff, AlertCircle, AlertTriangle, Power } from 'lucide-react';
import { LineChart, Line, YAxis, ResponsiveContainer } from 'recharts';

function Dashboard({ sensors, sensorData, activeWarnings = [], onEditSensor, onViewDetails, onViewWarnings, onToggleActive }) {
  const [showRemedialId, setShowRemedialId] = useState(null);

  if (sensors.length === 0) {
    return (
      <div className="card empty-state">
        <Activity />
        <h3>No Sensors Configured</h3>
        <p>Go to the Configuration tab to add your first Modbus sensor.</p>
      </div>
    );
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '0 0.5rem' }}>
        <h2 style={{ margin: 0, fontSize: '1.2rem', color: 'var(--text-muted)' }}>Live Sensors</h2>
        {activeWarnings.length > 0 && (
          <button 
            onClick={onViewWarnings}
            style={{ 
              background: 'rgba(239, 68, 68, 0.1)', 
              color: 'var(--danger)', 
              border: '1px solid rgba(239, 68, 68, 0.2)',
              borderRadius: '20px',
              padding: '0.4rem 1rem',
              fontSize: '0.85rem',
              fontWeight: '600',
              display: 'flex',
              alignItems: 'center',
              gap: '0.5rem',
              cursor: 'pointer'
            }}
          >
            <AlertTriangle size={16} /> {activeWarnings.length} ACTIVE ALERTS
          </button>
        )}
      </div>
      <div className="dashboard-grid">
      {sensors.map(sensor => {
        const history = sensorData[sensor.id] || [];
        const latestPoint = history.length > 0 ? history[history.length - 1] : null;
        const value = latestPoint ? latestPoint.value : '--';
        const isConnected = sensor.status === 'connected' && (sensor.isActive === 1 || sensor.isActive === true);
        const isActive = sensor.isActive === 1 || sensor.isActive === true;
        const activeWarning = activeWarnings.find(w => w.sensor_id === sensor.id);

        let displayValue = value;
        const isBoolean = sensor.registerType === 'coil' || sensor.registerType === 'discrete';
        
        if (value !== '--' && isBoolean) {
          displayValue = value ? 'ON' : 'OFF';
        }

        const getRegisterTypeName = (type) => {
          switch(type) {
            case 'holding': return 'Holding Register';
            case 'input': return 'Input Register';
            case 'coil': return 'Coil Status';
            case 'discrete': return 'Discrete Input';
            default: return 'Register';
          }
        };

        const chartData = history.map(item => ({
            ...item,
            chartValue: typeof item.value === 'boolean' ? (item.value ? 1 : 0) : item.value
        }));

        const isOutOfBounds = latestPoint ? (
          (sensor.ucl !== null && sensor.ucl !== undefined && sensor.ucl !== '' && latestPoint.value > parseFloat(sensor.ucl)) ||
          (sensor.lcl !== null && sensor.lcl !== undefined && sensor.lcl !== '' && latestPoint.value < parseFloat(sensor.lcl))
        ) : false;

        return (
          <div 
            key={sensor.id} 
            className="card" 
            style={{ 
              opacity: isActive ? 1 : 0.7,
              border: isOutOfBounds ? '1px solid var(--danger)' : '1px solid var(--glass-border)',
              boxShadow: isOutOfBounds ? '0 0 20px rgba(239, 68, 68, 0.2)' : '0 8px 32px 0 rgba(0, 0, 0, 0.2)',
              position: 'relative',
              overflow: 'hidden'
            }}
          >
            {/* Remedial Guide Overlay */}
            {showRemedialId === sensor.id && (
              <div style={{
                position: 'absolute',
                top: 0,
                left: 0,
                right: 0,
                bottom: 0,
                background: 'rgba(15, 23, 42, 0.95)',
                backdropFilter: 'blur(8px)',
                zIndex: 10,
                padding: '1.5rem',
                display: 'flex',
                flexDirection: 'column',
                animation: 'fadeIn 0.2s ease'
              }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
                  <h4 style={{ margin: 0, display: 'flex', alignItems: 'center', gap: '0.5rem', color: 'var(--accent)' }}>
                    <ShieldAlert size={18} />
                    Remedial Action
                  </h4>
                  <button 
                    onClick={(e) => { e.stopPropagation(); setShowRemedialId(null); }}
                    style={{ background: 'none', border: 'none', color: 'var(--text-muted)', cursor: 'pointer' }}
                  >
                    <X size={20} />
                  </button>
                </div>
                <div style={{ 
                  flex: 1, 
                  overflowY: 'auto', 
                  fontSize: '0.9rem', 
                  lineHeight: '1.6',
                  padding: '1rem',
                  background: 'rgba(255,255,255,0.03)',
                  borderRadius: '8px',
                  border: '1px dashed rgba(255,255,255,0.1)'
                }}>
                  {sensor.remedial_action || "No remedial action defined for this sensor. Please update sensor configuration."}
                </div>
              </div>
            )}

            <div className="sensor-header">
              <div 
                className="sensor-title"
                onClick={() => onEditSensor(sensor)}
                style={{ cursor: 'pointer', textDecoration: 'underline' }}
                title="Click to edit sensor configuration"
              >
                {isActive && <span className={`live-indicator status-${sensor.status}`}></span>}
                {sensor.name}
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                {isOutOfBounds && (
                  <button 
                    onClick={(e) => { e.stopPropagation(); setShowRemedialId(sensor.id); }}
                    title="View Remedial Action Guide"
                    className="blink"
                    style={{
                      background: 'var(--danger)',
                      color: 'white',
                      border: 'none',
                      borderRadius: '4px',
                      padding: '0.3rem 0.6rem',
                      fontSize: '0.75rem',
                      display: 'flex',
                      alignItems: 'center',
                      gap: '0.4rem',
                      cursor: 'pointer',
                      fontWeight: 'bold'
                    }}
                  >
                    <AlertTriangle size={14} /> WARNING
                  </button>
                )}
                <button 
                  onClick={(e) => { e.stopPropagation(); onToggleActive(sensor.id, !isActive); }}
                  className={`status-icon-display status-${isActive ? sensor.status : 'inactive'}`} 
                  title={isActive ? 'Click to Disconnect' : 'Click to Connect'}
                  style={{ 
                    border: 'none', 
                    background: 'transparent', 
                    cursor: 'pointer',
                    padding: 0,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center'
                  }}
                >
                  {(() => {
                    const status = isActive ? sensor.status : 'inactive';
                    switch (status) {
                      case 'connected': return <CheckCircle2 size={18} />;
                      case 'disconnected': return <WifiOff size={18} />;
                      case 'error': return <AlertCircle size={18} />;
                      case 'warning': return <AlertTriangle size={18} />;
                      case 'inactive': return <Power size={18} />;
                      default: return <Activity size={18} />;
                    }
                  })()}
                </button>
              </div>
            </div>
            
            <div 
              className="sensor-value-container" 
              onClick={() => onViewDetails(sensor)}
              title="Click to view history chart"
              style={{ cursor: 'pointer' }}
            >
              <div 
                className={`sensor-value ${isOutOfBounds ? 'blink' : ''}`} 
                style={{ 
                  color: isOutOfBounds ? 'var(--danger)' : 'inherit', 
                  background: isOutOfBounds ? 'none' : '', 
                  WebkitTextFillColor: isOutOfBounds ? 'var(--danger)' : '' 
                }}
              >
                {displayValue} {!isBoolean && <span style={{fontSize: '0.5em'}}>{sensor.unit}</span>}
              </div>
              {latestPoint && (
                <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)', opacity: 0.8, marginTop: '-0.2rem', marginBottom: '0.4rem' }}>
                  Last update: {latestPoint.timeStr}
                </div>
              )}
              <div className="sensor-unit">
                {getRegisterTypeName(sensor.registerType)} (Addr: {sensor.registerAddress})
              </div>
            </div>

            <div className="sensor-chart" style={{ height: '60px', marginTop: '0.5rem', marginBottom: '1.5rem', opacity: 0.8 }}>
              {history.length > 0 ? (
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={chartData}>
                    <YAxis domain={['auto', 'auto']} hide />
                    <Line 
                      type={isBoolean ? "stepAfter" : "monotone"} 
                      dataKey="chartValue" 
                      stroke="#60a5fa" 
                      strokeWidth={2} 
                      dot={false} 
                      isAnimationActive={false} 
                    />
                  </LineChart>
                </ResponsiveContainer>
              ) : (
                <div style={{ textAlign: 'center', color: 'var(--text-muted)', fontSize: '0.8rem', lineHeight: '60px' }}>Waiting for data...</div>
              )}
            </div>

            <div className="sensor-meta">
              <span>{sensor.protocol}</span>
              {sensor.protocol === 'TCP' ? (
                <span>{sensor.ip}:{sensor.port}</span>
              ) : (
                <span>{sensor.comPort} @ {sensor.baudRate}</span>
              )}
            </div>
          </div>
        );
      })}
      </div>
    </div>
  );
}

export default Dashboard;
