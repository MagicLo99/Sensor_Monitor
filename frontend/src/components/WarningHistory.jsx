import React, { useState, useEffect } from 'react';
import { AlertTriangle, CheckCircle, Clock, Info, ShieldAlert, Calendar, RefreshCcw, Edit2 } from 'lucide-react';
import DatePicker from "react-datepicker";
import "react-datepicker/dist/react-datepicker.css";

function WarningHistory() {
    const [warnings, setWarnings] = useState([]);
    const [loading, setLoading] = useState(true);
    const [startDate, setStartDate] = useState(null);
    const [endDate, setEndDate] = useState(null);
    const [editingId, setEditingId] = useState(null);
    const [editValue, setEditValue] = useState(null);

    useEffect(() => {
        fetchWarnings();
        // If no custom range is set, we can refresh periodically
        if (!startDate && !endDate) {
            const interval = setInterval(fetchWarnings, 10000); 
            return () => clearInterval(interval);
        }
    }, [startDate, endDate]);

    const fetchWarnings = () => {
        let url = 'http://localhost:3000/api/warnings';
        const params = new URLSearchParams();
        
        if (startDate) {
            // Format to YYYY-MM-DD 00:00:00
            const startStr = startDate.toLocaleDateString('en-CA') + ' 00:00:00';
            params.append('start', startStr);
        }
        if (endDate) {
            // Format to YYYY-MM-DD 23:59:59
            const endStr = endDate.toLocaleDateString('en-CA') + ' 23:59:59';
            params.append('end', endStr);
        }
        
        if (params.toString()) {
            url += `?${params.toString()}`;
        }

        fetch(url)
            .then(res => res.json())
            .then(data => {
                setWarnings(data);
                setLoading(false);
            })
            .catch(err => {
                console.error('Error fetching warnings:', err);
                setLoading(false);
            });
    };

    const handleResolve = (id) => {
        fetch(`http://localhost:3000/api/warnings/${id}/resolve`, {
            method: 'POST'
        })
            .then(() => fetchWarnings())
            .catch(err => console.error('Error resolving warning:', err));
    };
    
    const handleUpdateSOP = async (sensorId, warningId) => {
        try {
            // First get the sensor current data
            const res = await fetch(`http://localhost:3000/api/sensors`);
            const sensors = await res.json();
            const sensor = sensors.find(s => s.id === sensorId);
            
            if (!sensor) throw new Error('Sensor not found');
            
            const updatedSensor = { ...sensor, remedial_action: editValue };
            
            await fetch(`http://localhost:3000/api/sensors/${sensorId}`, {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(updatedSensor)
            });
            
            setEditingId(null);
            setEditValue(null);
            fetchWarnings();
        } catch (err) {
            console.error('Error updating SOP:', err);
            alert('Failed to update SOP');
        }
    };

    if (loading) return <div className="card">Loading warning history...</div>;

    const activeCount = warnings.filter(w => w.status === 'active').length;

    return (
        <div className="warning-history">
            <div className="settings-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.5rem' }}>
                <div>
                    <h2 style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                        <ShieldAlert size={24} color={activeCount > 0 ? "var(--danger)" : "var(--success)"} />
                        Warning & Alert History
                    </h2>
                    <p style={{ color: 'var(--text-muted)', marginTop: '0.5rem' }}>
                        Track sensor limit violations and remedial actions.
                    </p>
                </div>
                <div style={{ display: 'flex', gap: '1rem', alignItems: 'center' }}>
                    <div style={{ 
                        display: 'flex', 
                        alignItems: 'center', 
                        gap: '0.5rem', 
                        background: 'rgba(255,255,255,0.05)', 
                        padding: '0.4rem 0.8rem', 
                        borderRadius: '8px',
                        border: '1px solid var(--border)'
                    }}>
                        <Calendar size={16} color="var(--accent)" />
                        <DatePicker 
                            selected={startDate}
                            onChange={(date) => setStartDate(date)}
                            selectsStart
                            startDate={startDate}
                            endDate={endDate}
                            placeholderText="Start Date"
                            className="form-control-sm"
                            dateFormat="yyyy/MM/dd"
                        />
                        <span style={{ color: 'var(--text-muted)' }}>-</span>
                        <DatePicker 
                            selected={endDate}
                            onChange={(date) => setEndDate(date)}
                            selectsEnd
                            startDate={startDate}
                            endDate={endDate}
                            minDate={startDate}
                            placeholderText="End Date"
                            className="form-control-sm"
                            dateFormat="yyyy/MM/dd"
                        />
                        {(startDate || endDate) && (
                            <button 
                                onClick={() => { setStartDate(null); setEndDate(null); }}
                                style={{ 
                                    background: 'none', 
                                    border: 'none', 
                                    color: 'var(--text-muted)', 
                                    cursor: 'pointer',
                                    display: 'flex',
                                    alignItems: 'center'
                                }}
                                title="Clear Filter"
                            >
                                <RefreshCcw size={14} />
                            </button>
                        )}
                    </div>
                    {activeCount > 0 && (
                        <div className="badge danger" style={{ padding: '0.5rem 1rem', borderRadius: '20px', fontSize: '0.9rem' }}>
                            {activeCount} Active Warnings
                        </div>
                    )}
                </div>
            </div>

            {warnings.length === 0 ? (
                <div className="card" style={{ textAlign: 'center', padding: '3rem', color: 'var(--text-muted)' }}>
                    <CheckCircle size={48} style={{ marginBottom: '1rem', opacity: 0.5 }} />
                    <p>No warnings recorded yet. Everything looks good!</p>
                </div>
            ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                    {warnings.map(warning => (
                        <div 
                            key={warning.id} 
                            className={`card warning-card ${warning.status}`} 
                            style={{ 
                                borderLeft: `4px solid ${warning.status === 'active' ? 'var(--danger)' : 'var(--success)'}`,
                                position: 'relative'
                            }}
                        >
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                                <div style={{ display: 'flex', gap: '1rem' }}>
                                    <div style={{ 
                                        background: warning.status === 'active' ? 'rgba(239, 68, 68, 0.1)' : 'rgba(16, 185, 129, 0.1)',
                                        color: warning.status === 'active' ? 'var(--danger)' : 'var(--success)',
                                        padding: '0.75rem',
                                        borderRadius: '12px'
                                    }}>
                                        {warning.status === 'active' ? <AlertTriangle size={24} /> : <CheckCircle size={24} />}
                                    </div>
                                    <div>
                                        <h3 style={{ margin: 0, fontSize: '1.1rem' }}>{warning.sensor_name}</h3>
                                        <div style={{ display: 'flex', alignItems: 'center', gap: '1rem', marginTop: '0.4rem', fontSize: '0.85rem', color: 'var(--text-muted)' }}>
                                            <span style={{ display: 'flex', alignItems: 'center', gap: '0.3rem' }}>
                                                <Clock size={14} />
                                                {new Date(warning.timestamp).toLocaleString()}
                                            </span>
                                            <span style={{ 
                                                color: warning.status === 'active' ? 'var(--danger)' : 'var(--success)',
                                                fontWeight: '600',
                                                textTransform: 'uppercase',
                                                letterSpacing: '0.05em'
                                            }}>
                                                {warning.status}
                                            </span>
                                        </div>
                                    </div>
                                </div>
                                {warning.status === 'active' && (
                                    <button 
                                        onClick={() => handleResolve(warning.id)}
                                        className="success-btn"
                                        style={{ 
                                            padding: '0.5rem 1rem', 
                                            fontSize: '0.85rem',
                                            background: 'var(--success)',
                                            color: 'white',
                                            border: 'none',
                                            borderRadius: '6px',
                                            cursor: 'pointer',
                                            display: 'flex',
                                            alignItems: 'center',
                                            gap: '0.5rem'
                                        }}
                                    >
                                        <CheckCircle size={16} />
                                        Mark as Resolved
                                    </button>
                                )}
                            </div>

                            <div style={{ marginTop: '1.5rem', display: 'grid', gridTemplateColumns: '1fr 2fr', gap: '2rem' }}>
                                <div style={{ background: 'var(--bg-secondary)', padding: '1rem', borderRadius: '8px' }}>
                                    <p style={{ margin: '0 0 0.5rem 0', fontWeight: '600', fontSize: '0.8rem', color: 'var(--text-muted)', textTransform: 'uppercase' }}>Details</p>
                                    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                                        <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                                            <span>Reading:</span>
                                            <span style={{ fontWeight: '600', color: 'var(--danger)' }}>{warning.value}</span>
                                        </div>
                                        {warning.ucl && (
                                            <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                                                <span>UCL:</span>
                                                <span style={{ color: 'var(--text-muted)' }}>{warning.ucl}</span>
                                            </div>
                                        )}
                                        {warning.lcl && (
                                            <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                                                <span>LCL:</span>
                                                <span style={{ color: 'var(--text-muted)' }}>{warning.lcl}</span>
                                            </div>
                                        )}
                                    </div>
                                </div>
                                <div>
                                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.5rem' }}>
                                        <p style={{ margin: 0, fontWeight: '600', fontSize: '0.8rem', color: 'var(--text-muted)', textTransform: 'uppercase', display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                                            <Info size={14} />
                                            Remedial Process
                                        </p>
                                        <button 
                                            onClick={() => setEditingId(editingId === warning.id ? null : warning.id)}
                                            style={{ 
                                                background: 'none', 
                                                border: 'none', 
                                                color: 'var(--accent)', 
                                                fontSize: '0.75rem', 
                                                cursor: 'pointer',
                                                display: 'flex',
                                                alignItems: 'center',
                                                gap: '0.2rem'
                                            }}
                                        >
                                            <Edit2 size={12} /> {editingId === warning.id ? 'Cancel' : 'Edit SOP'}
                                        </button>
                                    </div>
                                    
                                    {editingId === warning.id ? (
                                        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                                            <textarea 
                                                className="form-control"
                                                value={editValue !== null ? editValue : warning.remedial_action}
                                                onChange={(e) => setEditValue(e.target.value)}
                                                rows="3"
                                                style={{ fontSize: '0.9rem', width: '100%' }}
                                            />
                                            <button 
                                                className="primary" 
                                                style={{ padding: '0.4rem', fontSize: '0.8rem' }}
                                                onClick={() => handleUpdateSOP(warning.sensor_id, warning.id)}
                                            >
                                                Save SOP
                                            </button>
                                        </div>
                                    ) : (
                                        <p style={{ 
                                            margin: 0, 
                                            lineHeight: '1.6', 
                                            color: 'var(--text-main)',
                                            background: 'rgba(59, 130, 246, 0.05)',
                                            padding: '1rem',
                                            borderRadius: '8px',
                                            border: '1px dashed rgba(59, 130, 246, 0.2)'
                                        }}>
                                            {warning.remedial_action || "No specific remedial action defined."}
                                        </p>
                                    )}
                                </div>
                            </div>
                        </div>
                    ))}
                </div>
            )}
        </div>
    );
}

export default WarningHistory;
