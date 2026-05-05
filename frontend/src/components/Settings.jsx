import React, { useState, useEffect } from 'react';
import { Plus, Trash2, Edit2, X, Power, PowerOff, Search, Loader } from 'lucide-react';

function Settings({ sensors, onAddSensor, onUpdateSensor, onDeleteSensor, onToggleConnection, initialEditSensor, onClearEditSensor }) {
  const defaultFormState = {
    name: '',
    protocol: 'TCP',
    ip: '192.168.200.199',
    port: 502,
    comPort: 'COM3',
    baudRate: 9600,
    slaveId: 1,
    registerAddress: 0,
    registerCount: 1,
    registerType: 'holding',
    dataType: 'Int16',
    multiplier: 1.0,
    unit: '',
    refreshRate: 1000,
    isOneBased: false,
    isActive: true,
    formula: '',
    ucl: '',
    lcl: '',
    remedial_action: ''
  };

  const [formData, setFormData] = useState(defaultFormState);
  const [editingSensorId, setEditingSensorId] = useState(null);
  const [isScanning, setIsScanning] = useState(false);
  const [discoveredIps, setDiscoveredIps] = useState([]);

  useEffect(() => {
    if (initialEditSensor) {
      handleEditClick(initialEditSensor);
      // We don't want to clear it immediately because handleEditClick might need it, 
      // but in this implementation handleEditClick is synchronous.
      // However, it's better to let the parent know we've "consumed" it.
    }
  }, [initialEditSensor]);

  const handleChange = (e) => {
    const { name, value, type, checked } = e.target;
    const val = type === 'checkbox' ? checked : (type === 'number' ? Number(value) : value);
    
    setFormData(prev => {
      const newState = { ...prev, [name]: val };
      
      // Auto-adjust registerCount for 32-bit types
      if (name === 'dataType') {
        if (['Int32', 'UInt32', 'Float32'].includes(val)) {
          newState.registerCount = 2;
        } else {
          newState.registerCount = 1;
        }
      }
      
      return newState;
    });
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    if (editingSensorId) {
      onUpdateSensor(editingSensorId, formData);
    } else {
      onAddSensor(formData);
    }
    setFormData(defaultFormState);
    setEditingSensorId(null);
    if (onClearEditSensor) onClearEditSensor();
  };

  const handleEditClick = (sensor) => {
    setEditingSensorId(sensor.id);
    setFormData({
      name: sensor.name,
      protocol: sensor.protocol,
      ip: sensor.ip || '192.168.200.199',
      port: sensor.port || 502,
      comPort: sensor.comPort || 'COM3',
      baudRate: sensor.baudRate || 9600,
      slaveId: sensor.slaveId,
      registerAddress: sensor.registerAddress,
      registerCount: sensor.registerCount,
      registerType: sensor.registerType,
      dataType: sensor.dataType || 'Int16',
      multiplier: sensor.multiplier || 1.0,
      unit: sensor.unit || '',
      refreshRate: sensor.refreshRate || 1000,
      isOneBased: sensor.isOneBased === 1 || sensor.isOneBased === true,
      isActive: sensor.isActive === 1 || sensor.isActive === true,
      formula: sensor.formula || '',
      ucl: sensor.ucl !== null && sensor.ucl !== undefined ? sensor.ucl : '',
      lcl: sensor.lcl !== null && sensor.lcl !== undefined ? sensor.lcl : '',
      remedial_action: sensor.remedial_action || ''
    });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleCancelEdit = () => {
    setEditingSensorId(null);
    setFormData(defaultFormState);
    if (onClearEditSensor) onClearEditSensor();
  };

  const handleDiscover = async () => {
    setIsScanning(true);
    setDiscoveredIps([]);
    try {
      const res = await fetch(`http://localhost:3000/api/discover?port=${formData.port}`);
      const data = await res.json();
      setDiscoveredIps(data);
    } catch (err) {
      console.error('Discovery failed:', err);
    } finally {
      setIsScanning(false);
    }
  };

  // Get unique IPs used for the current port to show as suggestions
  // Include discovered IPs that are not yet in the configured sensors list
  const configuredIps = sensors
    .filter(s => s.protocol === 'TCP' && s.port === formData.port && s.ip)
    .map(s => s.ip);

  const suggestedIps = Array.from(new Set([
    ...configuredIps,
    ...discoveredIps.filter(ip => !configuredIps.includes(ip))
  ]));

  return (
    <div className="settings-panel">
      <div className="settings-header">
        <h2>{editingSensorId ? 'Edit Sensor Connection' : 'Add New Sensor Connection'}</h2>
      </div>

      <form onSubmit={handleSubmit}>
        <div className="form-grid-4">
          <div className="form-group">
            <label>Sensor Name</label>
            <input 
              type="text" 
              name="name" 
              className="form-control" 
              value={formData.name} 
              onChange={handleChange} 
              required 
              placeholder="e.g. Main Tank Temperature"
            />
          </div>
          <div className="form-group">
            <label>Protocol</label>
            <select name="protocol" className="form-control" value={formData.protocol} onChange={handleChange}>
              <option value="TCP">Modbus TCP</option>
              <option value="RTU">Modbus RTU</option>
            </select>
          </div>

          {formData.protocol === 'TCP' ? (
            <>
              <div className="form-group">
                <label style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  IP Address
                  <button 
                    type="button" 
                    onClick={handleDiscover}
                    disabled={isScanning}
                    style={{ 
                      padding: '0.2rem 0.5rem', 
                      fontSize: '0.7rem', 
                      background: 'rgba(59, 130, 246, 0.1)',
                      color: 'var(--accent)',
                      border: '1px solid rgba(59, 130, 246, 0.2)',
                      display: 'flex',
                      alignItems: 'center',
                      gap: '0.3rem'
                    }}
                  >
                    {isScanning ? <Loader size={12} className="animate-spin" /> : <Search size={12} />}
                    {isScanning ? 'Scanning...' : 'Discover'}
                  </button>
                </label>
                <input 
                  type="text" 
                  name="ip" 
                  className="form-control" 
                  value={formData.ip} 
                  onChange={handleChange} 
                  required 
                  list="ip-suggestions"
                  placeholder="e.g. 192.168.1.10"
                />
                <datalist id="ip-suggestions">
                  {suggestedIps.map(ip => (
                    <option key={ip} value={ip} />
                  ))}
                </datalist>
                {suggestedIps.length > 0 && (
                  <small style={{ color: 'var(--accent)', fontSize: '0.75rem', marginTop: '4px', display: 'block' }}>
                    {suggestedIps.length} available IP(s) on port {formData.port}
                  </small>
                )}
              </div>
              <div className="form-group">
                <label>Port</label>
                <input type="number" name="port" className="form-control" value={formData.port} onChange={handleChange} required />
              </div>
            </>
          ) : (
            <>
              <div className="form-group">
                <label>COM Port</label>
                <input type="text" name="comPort" className="form-control" value={formData.comPort} onChange={handleChange} required />
              </div>
              <div className="form-group">
                <label>Baud Rate</label>
                <select name="baudRate" className="form-control" value={formData.baudRate} onChange={handleChange}>
                  <option value={9600}>9600</option>
                  <option value={19200}>19200</option>
                  <option value={38400}>38400</option>
                  <option value={115200}>115200</option>
                </select>
              </div>
            </>
          )}

          <div className="form-group">
            <label>Slave ID</label>
            <input type="number" name="slaveId" className="form-control" value={formData.slaveId} onChange={handleChange} required />
          </div>
          <div className="form-group">
            <label>Register Type</label>
            <select name="registerType" className="form-control" value={formData.registerType} onChange={handleChange}>
              <option value="coil">Coil Status (0xxxx)</option>
              <option value="discrete">Discrete Input (1xxxx)</option>
              <option value="holding">Holding Register (4xxxx)</option>
              <option value="input">Input Register (3xxxx)</option>
            </select>
          </div>
          <div className="form-group">
            <label>Register Address</label>
            <input type="number" name="registerAddress" className="form-control" value={formData.registerAddress} onChange={handleChange} required />
            <small style={{ color: 'var(--text-muted)', fontSize: '0.75rem', marginTop: '4px', display: 'block' }}>
              The address sent to the device (Protocol Address).
            </small>
            {formData.registerAddress > 1000 && (
              <small style={{ color: '#ffcc00', fontSize: '0.75rem', marginTop: '4px', display: 'block' }}>
                ⚠️ Large address detected. Did you mean 0 or 1? (Don't include the 40xxx or 30xxx prefix here).
              </small>
            )}
          </div>
          <div className="form-group" style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', paddingTop: '1.5rem' }}>
            <input 
              type="checkbox" 
              name="isOneBased" 
              id="isOneBased" 
              checked={formData.isOneBased} 
              onChange={handleChange} 
            />
            <label htmlFor="isOneBased" style={{ marginBottom: 0, cursor: 'pointer' }}>1-Based Indexing</label>
          </div>
          <div className="form-group">
            <label>Register Count</label>
            <input type="number" name="registerCount" className="form-control" value={formData.registerCount} onChange={handleChange} required />
          </div>
          {formData.registerType !== 'coil' && formData.registerType !== 'discrete' && (
            <>
              <div className="form-group">
                <label>Data Type</label>
                <select name="dataType" className="form-control" value={formData.dataType} onChange={handleChange}>
                  <option value="Int16">Int16 (Signed 16-bit)</option>
                  <option value="UInt16">UInt16 (Unsigned 16-bit)</option>
                  <option value="Int32">Int32 (Signed 32-bit)</option>
                  <option value="UInt32">UInt32 (Unsigned 32-bit)</option>
                  <option value="Float32">Float32 (Floating Point)</option>
                </select>
              </div>
              <div className="form-group">
                <label>Multiplier (Scale)</label>
                <input type="number" step="any" name="multiplier" className="form-control" value={formData.multiplier} onChange={handleChange} required disabled={formData.formula !== ''} />
                {formData.formula && <small style={{color: 'var(--text-muted)'}}>Disabled because Formula is active</small>}
              </div>
              <div className="form-group">
                <label>Formula (e.g. x/10 + 2)</label>
                <input type="text" name="formula" className="form-control" value={formData.formula} onChange={handleChange} placeholder="x / 10 + 2" />
                <small style={{ color: 'var(--text-muted)', fontSize: '0.75rem' }}>'x' is the raw value. Overrides Multiplier.</small>
              </div>
            </>
          )}
          <div className="form-group">
            <label>Unit (Optional)</label>
            <input type="text" name="unit" className="form-control" value={formData.unit} onChange={handleChange} placeholder="e.g. °C, bar, %" />
          </div>
          <div className="form-group">
            <label>Refresh Rate (ms)</label>
            <input type="number" name="refreshRate" className="form-control" value={formData.refreshRate} onChange={handleChange} required />
          </div>
          <div className="form-group">
            <label>UCL (Upper Limit)</label>
            <input type="number" step="any" name="ucl" className="form-control" value={formData.ucl} onChange={handleChange} placeholder="Optional" />
          </div>
          <div className="form-group">
            <label>LCL (Lower Limit)</label>
            <input type="number" step="any" name="lcl" className="form-control" value={formData.lcl} onChange={handleChange} placeholder="Optional" />
          </div>
          <div className="form-group" style={{ gridColumn: 'span 2' }}>
            <label>Remedial Process Description</label>
            <textarea 
              name="remedial_action" 
              className="form-control" 
              value={formData.remedial_action} 
              onChange={handleChange} 
              placeholder="What to do when this sensor goes out of bounds..."
              rows="2"
            />
          </div>
        </div>

        <div style={{ display: 'flex', gap: '1rem', marginTop: '1rem' }}>
          <button type="submit" className="primary">
            {editingSensorId ? (
              <><Edit2 size={18} /> Update Sensor Connection</>
            ) : (
              <><Plus size={18} /> Add Sensor Connection</>
            )}
          </button>
          
          {editingSensorId && (
            <button type="button" onClick={handleCancelEdit} style={{ background: 'var(--bg-secondary)', color: 'var(--text-main)' }}>
              <X size={18} /> Cancel
            </button>
          )}
        </div>
      </form>

      <div className="settings-header" style={{ marginTop: '3rem' }}>
        <h2>Configured Sensors</h2>
      </div>

      {sensors.length === 0 ? (
        <p style={{ color: 'var(--text-muted)' }}>No sensors configured yet.</p>
      ) : (
        <table>
          <thead>
            <tr>
              <th>Name</th>
              <th>Protocol</th>
              <th>Connection Details</th>
              <th>Slave ID</th>
              <th>Register</th>
              <th>Format</th>
              <th>Refresh</th>
              <th>Action</th>
            </tr>
          </thead>
          <tbody>
            {sensors.map(sensor => (
              <tr key={sensor.id}>
                <td>{sensor.name}</td>
                <td>{sensor.protocol}</td>
                <td>
                  {sensor.protocol === 'TCP' ? `${sensor.ip}:${sensor.port}` : `${sensor.comPort} (${sensor.baudRate})`}
                </td>
                <td>{sensor.slaveId}</td>
                <td>
                  {sensor.registerType} {sensor.registerAddress} 
                  {sensor.isOneBased ? <span style={{fontSize: '0.7rem', color: 'var(--accent)', marginLeft: '4px'}}>(1-based)</span> : ''}
                </td>
                <td>
                  {sensor.registerType === 'coil' || sensor.registerType === 'discrete' 
                    ? 'Boolean' 
                    : `${sensor.dataType} (x${sensor.multiplier})`
                  }
                </td>
                <td>{sensor.refreshRate}ms</td>
                <td style={{ display: 'flex', gap: '0.8rem', alignItems: 'center' }}>
                  <label className="switch" title={(sensor.isActive === 1 || sensor.isActive === true) ? 'Disable Polling' : 'Enable Polling'}>
                    <input 
                      type="checkbox" 
                      checked={sensor.isActive === 1 || sensor.isActive === true} 
                      onChange={(e) => onToggleConnection(sensor.id, e.target.checked)}
                    />
                    <span className="slider round"></span>
                  </label>
                  <button onClick={() => handleEditClick(sensor)} style={{ padding: '0.4rem 0.8rem', fontSize: '0.85rem' }}>
                    <Edit2 size={16} /> Edit
                  </button>
                  <button className="danger" onClick={() => onDeleteSensor(sensor.id)} style={{ padding: '0.4rem 0.8rem', fontSize: '0.85rem' }}>
                    <Trash2 size={16} /> Delete
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}

export default Settings;
