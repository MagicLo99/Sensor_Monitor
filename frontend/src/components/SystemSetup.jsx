import React, { useState, useEffect } from 'react';
import { Database, Save, CheckCircle, Settings, Zap } from 'lucide-react';

function SystemSetup() {
    const [config, setConfig] = useState({
        questdb_host: '',
        questdb_port: '',
        questdb_user: '',
        questdb_pass: '',
        mqtt_host: '',
        mqtt_port: '1883',
        mqtt_user: '',
        mqtt_pass: '',
        mqtt_topic: 'sensors'
    });
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [message, setMessage] = useState('');

    useEffect(() => {
        fetch('http://localhost:3000/api/config/db')
            .then(res => res.json())
            .then(data => {
                setConfig(data);
                setLoading(false);
            })
            .catch(err => {
                console.error('Error fetching system config:', err);
                setLoading(false);
            });
    }, []);

    const handleSubmit = (e) => {
        e.preventDefault();
        setSaving(true);
        setMessage('');

        fetch('http://localhost:3000/api/config/db', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(config)
        })
            .then(res => res.json())
            .then(data => {
                setSaving(false);
                setMessage('Setup saved successfully!');
                setTimeout(() => setMessage(''), 3000);
            })
            .catch(err => {
                console.error('Error saving system config:', err);
                setSaving(false);
                setMessage('Error saving setup');
            });
    };

    const handleChange = (e) => {
        const { name, value } = e.target;
        setConfig(prev => ({ ...prev, [name]: value }));
    };

    const [passwordData, setPasswordData] = useState({
        currentPassword: '',
        newPassword: '',
        confirmPassword: ''
    });
    const [passwordMessage, setPasswordMessage] = useState({ text: '', type: '' });
    const [passwordSaving, setPasswordSaving] = useState(false);

    const handlePasswordChange = (e) => {
        const { name, value } = e.target;
        setPasswordData(prev => ({ ...prev, [name]: value }));
    };

    const handlePasswordSubmit = (e) => {
        e.preventDefault();
        if (passwordData.newPassword !== passwordData.confirmPassword) {
            setPasswordMessage({ text: 'New passwords do not match', type: 'error' });
            return;
        }

        setPasswordSaving(true);
        setPasswordMessage({ text: '', type: '' });

        fetch('http://localhost:3000/api/auth/change-password', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                currentPassword: passwordData.currentPassword,
                newPassword: passwordData.newPassword
            })
        })
            .then(res => res.json())
            .then(data => {
                setPasswordSaving(false);
                if (data.error) {
                    setPasswordMessage({ text: data.error, type: 'error' });
                } else {
                    setPasswordMessage({ text: 'Password updated successfully!', type: 'success' });
                    setPasswordData({ currentPassword: '', newPassword: '', confirmPassword: '' });
                    setTimeout(() => setPasswordMessage({ text: '', type: '' }), 3000);
                }
            })
            .catch(err => {
                console.error('Error changing password:', err);
                setPasswordSaving(false);
                setPasswordMessage({ text: 'Error changing password', type: 'error' });
            });
    };

    if (loading) return <div className="card">Loading system setup...</div>;

    return (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '2rem' }}>
            <div className="settings-panel card">
                <div className="settings-header">
                    <h2 style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                        <Database size={24} color="var(--accent)" />
                        Database Configuration
                    </h2>
                    <p style={{ color: 'var(--text-muted)', marginTop: '0.5rem' }}>
                        Configure the QuestDB connection settings for historical data storage.
                    </p>
                </div>

                <form onSubmit={handleSubmit}>
                    {/* ... QuestDB and MQTT fields remain same ... */}
                    {/* QuestDB - 4 columns */}
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: '1.5rem', marginBottom: '1.5rem' }}>
                        <div className="form-group">
                            <label>QuestDB Host IP</label>
                            <input type="text" name="questdb_host" className="form-control" value={config.questdb_host || ''} onChange={handleChange} placeholder="e.g. 192.168.1.250" />
                        </div>
                        <div className="form-group">
                            <label>REST API Port</label>
                            <input type="text" name="questdb_port" className="form-control" value={config.questdb_port || ''} onChange={handleChange} placeholder="e.g. 9000" />
                        </div>
                        <div className="form-group">
                            <label>Username</label>
                            <input type="text" name="questdb_user" className="form-control" value={config.questdb_user || ''} onChange={handleChange} />
                        </div>
                        <div className="form-group">
                            <label>Password</label>
                            <input type="password" name="questdb_pass" className="form-control" value={config.questdb_pass || ''} onChange={handleChange} />
                        </div>
                    </div>

                    <div className="settings-header" style={{ marginTop: '2rem', borderTop: '1px solid var(--border)', paddingTop: '1.5rem' }}>
                        <h2 style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                            <Zap size={24} color="var(--accent)" />
                            MQTT Configuration
                        </h2>
                        <p style={{ color: 'var(--text-muted)', marginTop: '0.5rem' }}>
                            Stream real-time sensor data to an external MQTT broker.
                        </p>
                    </div>

                    {/* MQTT - 4 columns */}
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: '1.5rem', marginBottom: '1.5rem' }}>
                        <div className="form-group">
                            <label>MQTT Broker Host</label>
                            <input type="text" name="mqtt_host" className="form-control" value={config.mqtt_host || ''} onChange={handleChange} placeholder="e.g. broker.hivemq.com" />
                        </div>
                        <div className="form-group">
                            <label>Broker Port</label>
                            <input type="text" name="mqtt_port" className="form-control" value={config.mqtt_port || ''} onChange={handleChange} placeholder="e.g. 1883" />
                        </div>
                        <div className="form-group">
                            <label>MQTT Username (Optional)</label>
                            <input type="text" name="mqtt_user" className="form-control" value={config.mqtt_user || ''} onChange={handleChange} />
                        </div>
                        <div className="form-group">
                            <label>MQTT Password (Optional)</label>
                            <input type="password" name="mqtt_pass" className="form-control" value={config.mqtt_pass || ''} onChange={handleChange} />
                        </div>
                    </div>

                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: '1.5rem', marginBottom: '1.5rem' }}>
                        <div className="form-group">
                            <label>Base Topic</label>
                            <input type="text" name="mqtt_topic" className="form-control" value={config.mqtt_topic || ''} onChange={handleChange} placeholder="e.g. sensors" />
                            <small style={{ color: 'var(--text-muted)', marginTop: '4px', display: 'block', whiteSpace: 'nowrap' }}>
                                Data will be published to: <code>{config.mqtt_topic || 'sensors'}/[sensor_name]</code>
                            </small>
                        </div>
                    </div>

                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '2rem' }}>
                        {message && (
                            <span style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', color: message.includes('Error') ? 'var(--danger)' : 'var(--success)', fontWeight: '500' }}>
                                {!message.includes('Error') && <CheckCircle size={18} />}
                                {message}
                            </span>
                        )}
                        <button type="submit" className="primary" disabled={saving} style={{ marginLeft: 'auto' }}>
                            <Save size={18} />
                            {saving ? 'Saving...' : 'Save All Setup'}
                        </button>
                    </div>
                </form>
            </div>

            <div className="settings-panel card">
                <div className="settings-header">
                    <h2 style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                        <Settings size={24} color="var(--accent)" />
                        Security Configuration
                    </h2>
                    <p style={{ color: 'var(--text-muted)', marginTop: '0.5rem' }}>
                        Update the administrator password for accessing the dashboard.
                    </p>
                </div>

                <form onSubmit={handlePasswordSubmit}>
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '1.5rem', marginBottom: '1.5rem' }}>
                        <div className="form-group">
                            <label>Current Password</label>
                            <input 
                                type="password" 
                                name="currentPassword" 
                                className="form-control" 
                                value={passwordData.currentPassword} 
                                onChange={handlePasswordChange} 
                                required 
                            />
                        </div>
                        <div className="form-group">
                            <label>New Password</label>
                            <input 
                                type="password" 
                                name="newPassword" 
                                className="form-control" 
                                value={passwordData.newPassword} 
                                onChange={handlePasswordChange} 
                                required 
                            />
                        </div>
                        <div className="form-group">
                            <label>Confirm New Password</label>
                            <input 
                                type="password" 
                                name="confirmPassword" 
                                className="form-control" 
                                value={passwordData.confirmPassword} 
                                onChange={handlePasswordChange} 
                                required 
                            />
                        </div>
                    </div>

                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '1rem' }}>
                        {passwordMessage.text && (
                            <span style={{ 
                                display: 'flex', 
                                alignItems: 'center', 
                                gap: '0.5rem', 
                                color: passwordMessage.type === 'error' ? 'var(--danger)' : 'var(--success)', 
                                fontWeight: '500' 
                            }}>
                                {passwordMessage.type === 'success' && <CheckCircle size={18} />}
                                {passwordMessage.text}
                            </span>
                        )}
                        <button type="submit" className="primary" disabled={passwordSaving} style={{ marginLeft: 'auto' }}>
                            <Save size={18} />
                            {passwordSaving ? 'Updating...' : 'Update Password'}
                        </button>
                    </div>
                </form>
            </div>
        </div>
    );
}

export default SystemSetup;
