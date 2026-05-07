import React, { useState, useEffect } from 'react';
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Brush, ReferenceLine, Label } from 'recharts';
import { ArrowLeft, Activity } from 'lucide-react';
import DatePicker from "react-datepicker";
import "react-datepicker/dist/react-datepicker.css";

function SensorDetails({ sensor, onBack }) {
    const [history, setHistory] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState(null);
    const [timeRange, setTimeRange] = useState('1h');
    const [mode, setMode] = useState('predefined'); // 'predefined' or 'custom'
    const [customStart, setCustomStart] = useState(null);
    const [customEnd, setCustomEnd] = useState(null);
    const [dbConfig, setDbConfig] = useState({ host: '...', port: '...' });

    useEffect(() => {
        fetch('http://localhost:3000/api/config/db')
            .then(res => res.json())
            .then(data => setDbConfig(data))
            .catch(err => console.error('Error fetching DB info:', err));
    }, []);

    useEffect(() => {
        if (!sensor) return;
        
        let url = `http://localhost:3000/api/sensors/${sensor.id}/history`;
        if (mode === 'predefined') {
            url += `?range=${timeRange}`;
        } else if (mode === 'custom' && customStart && customEnd) {
            const startStr = customStart.toLocaleDateString('en-CA') + ' ' + customStart.toLocaleTimeString('en-GB');
            const endStr = customEnd.toLocaleDateString('en-CA') + ' ' + customEnd.toLocaleTimeString('en-GB');
            url += `?start=${startStr}&end=${endStr}`;
        } else {
            return;
        }

        setLoading(true);
        fetch(url)
            .then(res => {
                if (!res.ok) throw new Error('Failed to fetch historical data');
                return res.json();
            })
            .then(data => {
                const formattedData = data.map(item => ({
                    ...item,
                    timeStr: new Date(item.timestamp).toLocaleTimeString([], { hour12: false }),
                    chartValue: typeof item.value === 'boolean' ? (item.value ? 1 : 0) : item.value
                }));
                setHistory(formattedData);
                setLoading(false);
            })
            .catch(err => {
                console.error(err);
                setError(err.message);
                setLoading(false);
            });
    }, [sensor, timeRange, mode, customStart, customEnd]);

    if (!sensor) return null;

    const isBoolean = sensor.registerType === 'coil' || sensor.registerType === 'discrete';

    const getRegisterTypeName = (type) => {
        switch(type) {
            case 'holding': return 'Holding Register';
            case 'input': return 'Input Register';
            case 'coil': return 'Coil Status';
            case 'discrete': return 'Discrete Input';
            default: return 'Register';
        }
    };

    return (
        <div className="card" style={{ padding: '2rem', display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
            {/* Top Navigation Row */}
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', borderBottom: '1px solid var(--border)', paddingBottom: '1.5rem' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '1.5rem' }}>
                    <button className="icon-button" onClick={onBack} title="Back to Dashboard" style={{ background: 'rgba(255,255,255,0.05)', border: '1px solid var(--border)', borderRadius: '12px', padding: '0.75rem' }}>
                        <ArrowLeft size={24} />
                    </button>
                    <div>
                        <h2 style={{ margin: 0, display: 'flex', alignItems: 'center', gap: '0.75rem', fontSize: '1.75rem' }}>
                            <Activity color="#60a5fa" size={28} />
                            {sensor.name}
                        </h2>
                        <p style={{ margin: '0.4rem 0 0', color: 'var(--text-muted)', fontSize: '0.9rem' }}>
                            Historical Insights • {getRegisterTypeName(sensor.registerType)} • Slave {sensor.slaveId}
                        </p>
                    </div>
                </div>
                <div style={{ textAlign: 'right' }}>
                    <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.1em' }}>Data Source</div>
                    <div style={{ color: '#10b981', fontWeight: '600', fontSize: '0.9rem' }}>QuestDB ({dbConfig.host}:{dbConfig.port})</div>
                </div>
            </div>

            {/* Filter Bar Row */}
            <div style={{ 
                display: 'flex', 
                flexWrap: 'wrap', 
                gap: '1.5rem', 
                alignItems: 'center', 
                justifyContent: 'space-between',
                background: 'rgba(15, 23, 42, 0.4)',
                padding: '1rem',
                borderRadius: '12px',
                border: '1px solid rgba(255,255,255,0.05)'
            }}>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '1rem', alignItems: 'center' }}>
                    <div style={{ display: 'flex', gap: '0.25rem', backgroundColor: 'rgba(0,0,0,0.3)', padding: '0.25rem', borderRadius: '8px', border: '1px solid rgba(255,255,255,0.05)' }}>
                        {['1h', '6h', '24h', '7d', 'all'].map(range => (
                            <button 
                                key={range}
                                style={{
                                    padding: '0.5rem 1rem',
                                    border: 'none',
                                    borderRadius: '6px',
                                    cursor: 'pointer',
                                    backgroundColor: mode === 'predefined' && timeRange === range ? '#3b82f6' : 'transparent',
                                    color: mode === 'predefined' && timeRange === range ? '#fff' : 'var(--text-muted)',
                                    fontWeight: '600',
                                    fontSize: '0.85rem',
                                    transition: 'all 0.2s'
                                }}
                                onClick={() => {
                                    setMode('predefined');
                                    setTimeRange(range);
                                }}
                            >
                                {range.toUpperCase()}
                            </button>
                        ))}
                    </div>

                    <div style={{ width: '1px', height: '24px', background: 'rgba(255,255,255,0.1)' }}></div>

                    <div style={{ display: 'flex', gap: '0.75rem', alignItems: 'center' }}>
                        <div className="custom-date-group" style={{ display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
                            <DatePicker 
                                selected={customStart}
                                onChange={(date) => setCustomStart(date)}
                                showTimeSelect
                                timeFormat="HH:mm"
                                timeIntervals={15}
                                dateFormat="yyyy/MM/dd HH:mm"
                                placeholderText="Start Time"
                                className="form-control"
                                wrapperClassName="date-picker-wrapper"
                            />
                            <span style={{color: 'var(--text-muted)'}}>to</span>
                            <DatePicker 
                                selected={customEnd}
                                onChange={(date) => setCustomEnd(date)}
                                showTimeSelect
                                timeFormat="HH:mm"
                                timeIntervals={15}
                                dateFormat="yyyy/MM/dd HH:mm"
                                placeholderText="End Time"
                                className="form-control"
                                wrapperClassName="date-picker-wrapper"
                            />
                        </div>
                        <button 
                            className="primary" 
                            style={{ padding: '0.6rem 1.25rem', borderRadius: '8px' }}
                            onClick={() => setMode('custom')}
                            disabled={!customStart || !customEnd}
                        >
                            Apply Filter
                        </button>
                    </div>
                </div>

                <div style={{ fontSize: '0.85rem', color: 'var(--text-muted)' }}>
                    Showing <span style={{ color: '#fff', fontWeight: '600' }}>{history.length}</span> data points
                </div>
            </div>

            {loading ? (
                <div style={{ height: '400px', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--text-muted)' }}>
                    Loading history from QuestDB...
                </div>
            ) : error ? (
                <div style={{ height: '400px', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#ef4444' }}>
                    Error: {error}
                </div>
            ) : history.length === 0 ? (
                <div style={{ height: '400px', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--text-muted)' }}>
                    No historical data found in QuestDB.
                </div>
            ) : (
                <div style={{ height: '500px', width: '100%', marginTop: '1rem' }}>
                    <ResponsiveContainer width="100%" height="100%">
                        <LineChart data={history} margin={{ top: 5, right: 60, left: -10, bottom: 0 }}>
                            <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.1)" />
                            <XAxis 
                                dataKey="timeStr" 
                                stroke="var(--text-muted)" 
                                tick={{ fill: 'var(--text-muted)', fontSize: 10 }}
                                angle={-45}
                                textAnchor="end"
                                height={60}
                                interval={"preserveStartEnd"}
                            />
                            <YAxis 
                                stroke="var(--text-muted)" 
                                tick={{ fill: 'var(--text-muted)' }}
                                domain={['auto', 'auto']}
                            />
                            <Tooltip 
                                contentStyle={{ backgroundColor: 'var(--bg-card)', border: '1px solid var(--border-color)', borderRadius: '8px' }}
                                itemStyle={{ color: 'var(--text-main)' }}
                            />
                            {sensor.ucl !== null && sensor.ucl !== undefined && sensor.ucl !== '' && (
                                <ReferenceLine 
                                    y={Number(sensor.ucl)} 
                                    stroke="#ef4444" 
                                    strokeDasharray="5 5" 
                                    strokeWidth={2}
                                    label={{ position: 'right', value: `UCL: ${sensor.ucl}`, fill: '#ef4444', fontSize: 12, fontWeight: 'bold' }} 
                                />
                            )}
                            {sensor.lcl !== null && sensor.lcl !== undefined && sensor.lcl !== '' && (
                                <ReferenceLine 
                                    y={Number(sensor.lcl)} 
                                    stroke="#ef4444" 
                                    strokeDasharray="5 5" 
                                    strokeWidth={2}
                                    label={{ position: 'right', value: `LCL: ${sensor.lcl}`, fill: '#ef4444', fontSize: 12, fontWeight: 'bold' }} 
                                />
                            )}
                            <Line 
                                type={isBoolean ? "stepAfter" : "monotone"} 
                                dataKey="chartValue" 
                                stroke="#60a5fa" 
                                strokeWidth={2} 
                                dot={false} 
                                activeDot={{ r: 8 }} 
                                isAnimationActive={false} 
                            />
                            <Brush 
                                dataKey="timeStr" 
                                height={30} 
                                stroke="#60a5fa" 
                                fill="rgba(15, 23, 42, 0.6)"
                                travellerWidth={10}
                                gap={1}
                            >
                                <LineChart>
                                    <Line type={isBoolean ? "stepAfter" : "monotone"} dataKey="chartValue" stroke="#60a5fa" dot={false} isAnimationActive={false} />
                                </LineChart>
                            </Brush>
                        </LineChart>
                    </ResponsiveContainer>
                </div>
            )}
        </div>
    );
}

export default SensorDetails;
