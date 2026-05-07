import React, { useState, useEffect } from 'react';
import { AlertTriangle, CheckCircle, Clock, Info, ShieldAlert, Calendar, RefreshCcw, Edit2 } from 'lucide-react';
import DatePicker from "react-datepicker";
import "react-datepicker/dist/react-datepicker.css";

function WarningHistory({ activeWarnings = [] }) {
    const [warnings, setWarnings] = useState([]);
    const [loading, setLoading] = useState(true);
    const [startDate, setStartDate] = useState(null);
    const [endDate, setEndDate] = useState(null);
    const [editingId, setEditingId] = useState(null);
    const [editValue, setEditValue] = useState(null);
    const [currentPage, setCurrentPage] = useState(1);
    const [totalPages, setTotalPages] = useState(1);
    const [totalRecords, setTotalRecords] = useState(0);
    const [timeRange, setTimeRange] = useState('all');
    const [filterMode, setFilterMode] = useState('predefined'); // 'predefined' or 'custom'

    useEffect(() => {
        fetchWarnings(currentPage);
        // If in predefined mode and on first page, refresh periodically
        if (filterMode === 'predefined' && currentPage === 1) {
            const interval = setInterval(() => fetchWarnings(1), 10000); 
            return () => clearInterval(interval);
        }
    }, [startDate, endDate, currentPage, timeRange, filterMode]);

    const fetchWarnings = (page = 1) => {
        let url = 'http://localhost:3000/api/warnings';
        const params = new URLSearchParams();
        
        params.append('page', page);
        params.append('limit', 25);

        if (filterMode === 'predefined') {
            params.append('range', timeRange);
        } else {
            if (startDate) {
                const startStr = startDate.toLocaleDateString('en-CA') + ' ' + startDate.toLocaleTimeString('en-GB');
                params.append('start', startStr);
            }
            if (endDate) {
                const endStr = endDate.toLocaleDateString('en-CA') + ' ' + endDate.toLocaleTimeString('en-GB');
                params.append('end', endStr);
            }
        }
        
        url += `?${params.toString()}`;

        fetch(url)
            .then(res => res.json())
            .then(res => {
                const data = res.data ? res.data : (Array.isArray(res) ? res : []);
                setWarnings(data);
                setTotalPages(res.totalPages || 1);
                setTotalRecords(res.total || data.length);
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

    const activeCount = activeWarnings.length;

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
                        gap: '1rem', 
                        background: 'rgba(255,255,255,0.05)', 
                        padding: '0.5rem 1rem', 
                        borderRadius: '12px',
                        border: '1px solid var(--border)'
                    }}>
                        <div style={{ display: 'flex', gap: '0.25rem', backgroundColor: 'rgba(0,0,0,0.3)', padding: '0.25rem', borderRadius: '8px' }}>
                            {['1h', '6h', '24h', '7d', 'all'].map(range => (
                                <button 
                                    key={range}
                                    style={{
                                        padding: '0.3rem 0.6rem',
                                        border: 'none',
                                        borderRadius: '6px',
                                        cursor: 'pointer',
                                        backgroundColor: filterMode === 'predefined' && timeRange === range ? 'var(--accent)' : 'transparent',
                                        color: filterMode === 'predefined' && timeRange === range ? '#fff' : 'var(--text-muted)',
                                        fontSize: '0.75rem',
                                        fontWeight: '600'
                                    }}
                                    onClick={() => {
                                        setFilterMode('predefined');
                                        setTimeRange(range);
                                        setCurrentPage(1);
                                    }}
                                >
                                    {range.toUpperCase()}
                                </button>
                            ))}
                        </div>

                        <div style={{ width: '1px', height: '20px', background: 'var(--border)' }}></div>

                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                            <Calendar size={14} color="var(--accent)" />
                            <DatePicker 
                                selected={startDate}
                                onChange={(date) => { setStartDate(date); setFilterMode('custom'); setCurrentPage(1); }}
                                selectsStart
                                startDate={startDate}
                                endDate={endDate}
                                showTimeSelect
                                timeFormat="HH:mm"
                                timeIntervals={15}
                                dateFormat="yyyy/MM/dd HH:mm"
                                placeholderText="Start Time"
                                className="form-control-sm"
                            />
                            <span style={{ color: 'var(--text-muted)' }}>-</span>
                            <DatePicker 
                                selected={endDate}
                                onChange={(date) => { setEndDate(date); setFilterMode('custom'); setCurrentPage(1); }}
                                selectsEnd
                                startDate={startDate}
                                endDate={endDate}
                                minDate={startDate}
                                showTimeSelect
                                timeFormat="HH:mm"
                                timeIntervals={15}
                                dateFormat="yyyy/MM/dd HH:mm"
                                placeholderText="End Time"
                                className="form-control-sm"
                            />
                        </div>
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
                    <p>
                        {filterMode === 'custom' || timeRange !== 'all' 
                            ? "No warnings found for the selected time range." 
                            : "No warnings recorded yet. Everything looks good!"}
                    </p>
                    {(filterMode === 'custom' || timeRange !== 'all') && (
                        <button 
                            onClick={() => { setTimeRange('all'); setFilterMode('predefined'); setStartDate(null); setEndDate(null); setCurrentPage(1); }}
                            style={{ marginTop: '1rem', background: 'var(--accent)', color: 'white', border: 'none', padding: '0.5rem 1rem', borderRadius: '4px', cursor: 'pointer' }}
                        >
                            Show All History
                        </button>
                    )}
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

            {totalPages > 1 && (
                <div style={{ 
                    display: 'flex', 
                    justifyContent: 'center', 
                    alignItems: 'center', 
                    gap: '1rem', 
                    marginTop: '2rem',
                    padding: '1rem'
                }}>
                    <button 
                        onClick={() => setCurrentPage(prev => Math.max(1, prev - 1))}
                        disabled={currentPage === 1}
                        style={{ 
                            opacity: currentPage === 1 ? 0.5 : 1,
                            cursor: currentPage === 1 ? 'not-allowed' : 'pointer'
                        }}
                    >
                        Previous
                    </button>
                    
                    <div style={{ display: 'flex', gap: '0.5rem' }}>
                        {Array.from({ length: Math.min(5, totalPages) }, (_, i) => {
                            let pageNum;
                            if (totalPages <= 5) {
                                pageNum = i + 1;
                            } else if (currentPage <= 3) {
                                pageNum = i + 1;
                            } else if (currentPage >= totalPages - 2) {
                                pageNum = totalPages - 4 + i;
                            } else {
                                pageNum = currentPage - 2 + i;
                            }
                            
                            return (
                                <button
                                    key={pageNum}
                                    onClick={() => setCurrentPage(pageNum)}
                                    className={currentPage === pageNum ? 'primary' : ''}
                                    style={{ 
                                        minWidth: '35px', 
                                        height: '35px', 
                                        padding: 0, 
                                        justifyContent: 'center',
                                        background: currentPage === pageNum ? 'var(--accent)' : 'var(--bg-secondary)'
                                    }}
                                >
                                    {pageNum}
                                </button>
                            );
                        })}
                    </div>

                    <button 
                        onClick={() => setCurrentPage(prev => Math.min(totalPages, prev + 1))}
                        disabled={currentPage === totalPages}
                        style={{ 
                            opacity: currentPage === totalPages ? 0.5 : 1,
                            cursor: currentPage === totalPages ? 'not-allowed' : 'pointer'
                        }}
                    >
                        Next
                    </button>
                    
                    <span style={{ color: 'var(--text-muted)', fontSize: '0.9rem' }}>
                        Showing {Math.min((currentPage - 1) * 25 + 1, totalRecords)}-{Math.min(currentPage * 25, totalRecords)} of {totalRecords} records
                        {warnings.length > 0 && ` (${new Date(warnings[warnings.length - 1].timestamp).toLocaleString()} - ${new Date(warnings[0].timestamp).toLocaleString()})`}
                    </span>
                </div>
            )}
        </div>
    );
}

export default WarningHistory;
