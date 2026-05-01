import React from 'react';
import { Activity } from 'lucide-react';
import { LineChart, Line, YAxis, ResponsiveContainer } from 'recharts';

function Dashboard({ sensors, sensorData, onEditSensor, onViewDetails }) {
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
    <div className="dashboard-grid">
      {sensors.map(sensor => {
        const history = sensorData[sensor.id] || [];
        const latestPoint = history.length > 0 ? history[history.length - 1] : null;
        const value = latestPoint ? latestPoint.value : '--';
        const isConnected = sensor.status === 'connected' && (sensor.isActive === 1 || sensor.isActive === true);
        const isActive = sensor.isActive === 1 || sensor.isActive === true;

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

        const isOutOfBounds = (sensor.ucl !== null && sensor.ucl !== undefined && sensor.ucl !== '' && value > sensor.ucl) || 
                             (sensor.lcl !== null && sensor.lcl !== undefined && sensor.lcl !== '' && value < sensor.lcl);

        return (
          <div 
            key={sensor.id} 
            className="card" 
            style={{ 
              opacity: isActive ? 1 : 0.7,
              border: isOutOfBounds ? '1px solid var(--danger)' : '1px solid var(--glass-border)',
              boxShadow: isOutOfBounds ? '0 0 20px rgba(239, 68, 68, 0.2)' : '0 8px 32px 0 rgba(0, 0, 0, 0.2)'
            }}
          >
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
              <span className={`status-badge status-${isActive ? sensor.status : 'inactive'}`}>
                {isActive ? sensor.status : 'inactive'}
              </span>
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
  );
}

export default Dashboard;
