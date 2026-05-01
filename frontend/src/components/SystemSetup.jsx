import React, { useState, useEffect } from 'react';
import { Database, Save, CheckCircle, Monitor, Settings } from 'lucide-react';

function SystemSetup() {
    const [config, setConfig] = useState({
        host: '',
        port: '',
        user: '',
        pass: '',
        dashboard_refresh_interval: '5'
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

    if (loading) return <div className="card">Loading system setup...</div>;

    return (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '2rem' }}>
            <div className="settings-panel card">
                <div className="settings-header">
                    <h2 style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                        <Settings size={24} color="var(--accent)" />
                        System Setup
                    </h2>
                    <p style={{ color: 'var(--text-muted)', marginTop: '0.5rem' }}>
                        Configure global application settings and dashboard behavior.
                    </p>
                </div>

                <div className="form-group" style={{ maxWidth: '400px' }}>
                    <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                        <Monitor size={16} />
                        Dashboard Auto-Refresh Interval (seconds)
                    </label>
                    <input
                        type="number"
                        name="dashboard_refresh_interval"
                        className="form-control"
                        value={config.dashboard_refresh_interval}
                        onChange={handleChange}
                        min="1"
                        required
                    />
                    <small style={{ color: 'var(--text-muted)', marginTop: '4px', display: 'block' }}>
                        How often the dashboard syncs with the server to ensure data consistency.
                    </small>
                </div>
            </div>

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
                    <div className="form-grid-2" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1.5rem', marginBottom: '1.5rem' }}>
                        <div className="form-group">
                            <label>QuestDB Host IP</label>
                            <input
                                type="text"
                                name="host"
                                className="form-control"
                                value={config.host}
                                onChange={handleChange}
                                placeholder="e.g. 192.168.1.250"
                                required
                            />
                        </div>
                        <div className="form-group">
                            <label>REST API Port</label>
                            <input
                                type="text"
                                name="port"
                                className="form-control"
                                value={config.port}
                                onChange={handleChange}
                                placeholder="e.g. 9000"
                                required
                            />
                        </div>
                    </div>

                    <div className="form-grid-2" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1.5rem', marginBottom: '1.5rem' }}>
                        <div className="form-group">
                            <label>Username</label>
                            <input
                                type="text"
                                name="user"
                                className="form-control"
                                value={config.user}
                                onChange={handleChange}
                                required
                            />
                        </div>
                        <div className="form-group">
                            <label>Password</label>
                            <input
                                type="password"
                                name="pass"
                                className="form-control"
                                value={config.pass}
                                onChange={handleChange}
                                required
                            />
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
        </div>
    );
}

export default SystemSetup;
