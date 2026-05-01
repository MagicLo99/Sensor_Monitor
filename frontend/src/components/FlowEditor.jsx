import React, { useState, useEffect } from 'react';
import {
    ReactFlow, Background, Controls,
    useNodesState, useEdgesState,
    Handle, Position,
} from '@xyflow/react';
import '@xyflow/react/dist/style.css';
import { Plus, Play, Trash2, Power, PowerOff, Zap, Edit2, X, GitMerge } from 'lucide-react';

const API = 'http://localhost:3000';
const OPERATORS = ['>', '>=', '<', '<=', '==', '!='];
const EMPTY_CONDITION = { sensor_id: '', operator: '>', value: '', logic: 'AND' }; // logic used from index 1 onwards

// ─── Custom Flow Nodes ────────────────────────────────────────────────────────

function SensorInputNode({ data }) {
    const isOutOfBounds = (data.ucl !== null && data.ucl !== undefined && data.ucl !== '' && data.liveValue > data.ucl) || 
                         (data.lcl !== null && data.lcl !== undefined && data.lcl !== '' && data.liveValue < data.lcl);

    return (
        <div style={{ 
            background: isOutOfBounds ? 'rgba(239, 68, 68, 0.15)' : 'rgba(59,130,246,0.15)', 
            border: isOutOfBounds ? '1px solid #ef4444' : '1px solid #3b82f6', 
            borderRadius: '12px', 
            padding: '1rem', 
            minWidth: '180px', 
            color: '#f8fafc',
            boxShadow: isOutOfBounds ? '0 0 15px rgba(239, 68, 68, 0.3)' : 'none'
        }}>
            <div style={{ fontSize: '0.7rem', color: isOutOfBounds ? '#ef4444' : '#60a5fa', textTransform: 'uppercase', marginBottom: '0.3rem' }}>📡 Sensor</div>
            <div style={{ fontWeight: '600' }}>{data.label}</div>
            {data.liveValue !== undefined && (
                <div 
                    className={isOutOfBounds ? 'blink' : ''} 
                    style={{ 
                        fontSize: '1.1rem', 
                        fontWeight: '700', 
                        color: isOutOfBounds ? '#ef4444' : '#60a5fa', 
                        marginTop: '0.4rem' 
                    }}
                >
                    {data.liveValue} {data.unit}
                </div>
            )}
            <Handle type="target" position={Position.Left} style={{ background: isOutOfBounds ? '#ef4444' : '#3b82f6', opacity: data.isFirst ? 0 : 1 }} />
            <Handle type="source" position={Position.Right} style={{ background: isOutOfBounds ? '#ef4444' : '#3b82f6' }} />
        </div>
    );
}

function ConditionNode({ data }) {
    return (
        <div style={{ background: 'rgba(245,158,11,0.15)', border: '1px solid #f59e0b', borderRadius: '12px', padding: '1rem', minWidth: '140px', color: '#f8fafc', textAlign: 'center' }}>
            <div style={{ fontSize: '0.7rem', color: '#f59e0b', textTransform: 'uppercase', marginBottom: '0.3rem' }}>⚙️ IF</div>
            <div style={{ fontSize: '1.3rem', fontWeight: '700', color: '#f59e0b' }}>{data.operator} {data.value}</div>
            <Handle type="target" position={Position.Left} style={{ background: '#f59e0b' }} />
            <Handle type="source" position={Position.Right} style={{ background: '#f59e0b' }} />
        </div>
    );
}

function LogicNode({ data }) {
    return (
        <div style={{ background: data.op === 'AND' ? 'rgba(139,92,246,0.2)' : 'rgba(236,72,153,0.2)', border: `1px solid ${data.op === 'AND' ? '#8b5cf6' : '#ec4899'}`, borderRadius: '50%', width: '60px', height: '60px', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#f8fafc', fontWeight: '700', fontSize: '0.85rem' }}>
            {data.op}
            <Handle type="target" position={Position.Left} style={{ background: data.op === 'AND' ? '#8b5cf6' : '#ec4899' }} />
            <Handle type="source" position={Position.Right} style={{ background: data.op === 'AND' ? '#8b5cf6' : '#ec4899' }} />
        </div>
    );
}

function ActionNode({ data }) {
    return (
        <div style={{ background: 'rgba(16,185,129,0.15)', border: '1px solid #10b981', borderRadius: '12px', padding: '1rem', minWidth: '180px', color: '#f8fafc' }}>
            <div style={{ fontSize: '0.7rem', color: '#10b981', textTransform: 'uppercase', marginBottom: '0.3rem' }}>⚡ THEN</div>
            <div style={{ fontWeight: '600' }}>{data.label}</div>
            <div style={{ fontSize: '0.85rem', color: '#94a3b8', marginTop: '0.3rem' }}>Write: <span style={{ color: '#10b981', fontWeight: '600' }}>{data.actionValue}</span></div>
            <Handle type="target" position={Position.Left} style={{ background: '#10b981' }} />
        </div>
    );
}

const nodeTypes = { sensorInput: SensorInputNode, condition: ConditionNode, logic: LogicNode, action: ActionNode };

// ─── Flow Card ────────────────────────────────────────────────────────────────

function FlowCard({ flow, sensors, onDelete, onToggle, onEdit }) {
    const actionSensor = sensors.find(s => s.id === flow.action_sensor_id);
    let conditions = [];
    try { conditions = flow.conditions_json ? JSON.parse(flow.conditions_json) : []; } catch(e) {}
    if (conditions.length === 0 && flow.trigger_sensor_id) {
        conditions = [{ sensor_id: flow.trigger_sensor_id, operator: flow.condition_operator, value: flow.condition_value }];
    }
    return (
        <div style={{ background: 'rgba(30,41,59,0.5)', border: `1px solid ${flow.enabled ? 'rgba(59,130,246,0.3)' : 'rgba(255,255,255,0.05)'}`, borderRadius: '12px', padding: '1.2rem 1.5rem', display: 'flex', alignItems: 'center', gap: '1.5rem', opacity: flow.enabled ? 1 : 0.55, transition: 'all 0.2s' }}>
            <div style={{ flex: 1 }}>
                <div style={{ fontWeight: '600', display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '0.5rem' }}>
                    <Zap size={16} color={flow.enabled ? '#60a5fa' : '#64748b'} />
                    {flow.name}
                    <span style={{ fontSize: '0.7rem', background: flow._logicOp === 'OR' ? 'rgba(236,72,153,0.15)' : 'rgba(139,92,246,0.15)', color: flow._logicOp === 'OR' ? '#ec4899' : '#8b5cf6', padding: '0.1rem 0.4rem', borderRadius: '4px', fontWeight: '700' }}>
                        {flow.logic_operator || 'AND'}
                    </span>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', flexWrap: 'wrap', fontSize: '0.82rem' }}>
                    <span style={{ color: '#64748b' }}>IF</span>
                    {conditions.map((c, i) => {
                        const s = sensors.find(s => s.id === parseInt(c.sensor_id));
                        return (
                            <React.Fragment key={i}>
                                {i > 0 && (
                                    <span style={{ fontWeight: '700', color: c.logic === 'OR' ? '#f472b6' : '#a78bfa' }}>
                                        {c.logic || 'AND'}
                                    </span>
                                )}
                                <span style={{ background: 'rgba(59,130,246,0.12)', color: '#60a5fa', padding: '0.15rem 0.5rem', borderRadius: '4px' }}>
                                    {s?.name || `Sensor ${c.sensor_id}`} <span style={{ color: '#f59e0b', fontWeight: '700' }}>{c.operator} {c.value}</span>
                                </span>
                            </React.Fragment>
                        );
                    })}
                    <span style={{ color: '#64748b' }}>→ WRITE</span>
                    <span style={{ background: 'rgba(16,185,129,0.12)', color: '#10b981', padding: '0.15rem 0.5rem', borderRadius: '4px' }}>
                        {actionSensor?.name || `Sensor ${flow.action_sensor_id}`} = {flow.action_value}
                    </span>
                </div>
                {flow.description && <div style={{ fontSize: '0.75rem', color: '#64748b', marginTop: '0.3rem' }}>{flow.description}</div>}
            </div>
            <div style={{ display: 'flex', gap: '0.5rem', flexShrink: 0 }}>
                <button onClick={(e) => { e.stopPropagation(); onEdit(flow); }} style={{ padding: '0.4rem 0.8rem', fontSize: '0.8rem', background: 'rgba(59,130,246,0.15)', color: '#60a5fa', border: '1px solid rgba(59,130,246,0.3)' }}>
                    <Edit2 size={14} /> Edit
                </button>
                <button onClick={(e) => { e.stopPropagation(); onToggle(flow.id, !flow.enabled); }} style={{ padding: '0.4rem 0.8rem', fontSize: '0.8rem', background: flow.enabled ? 'rgba(30,41,59,0.8)' : 'rgba(59,130,246,0.15)', color: flow.enabled ? '#94a3b8' : '#60a5fa', border: '1px solid', borderColor: flow.enabled ? 'rgba(255,255,255,0.1)' : 'rgba(59,130,246,0.3)' }}>
                    {flow.enabled ? <><PowerOff size={14} /> Disable</> : <><Power size={14} /> Enable</>}
                </button>
                <button className="danger" onClick={(e) => { e.stopPropagation(); onDelete(flow.id); }} style={{ padding: '0.4rem 0.8rem', fontSize: '0.8rem' }}>
                    <Trash2 size={14} />
                </button>
            </div>
        </div>
    );
}

// ─── Main Component ───────────────────────────────────────────────────────────

export default function FlowEditor({ sensorData }) {
    const [flows, setFlows] = useState([]);
    const [sensors, setSensors] = useState([]);
    const [showForm, setShowForm] = useState(false);
    const [editingId, setEditingId] = useState(null);
    const [saving, setSaving] = useState(false);
    const [selectedFlow, setSelectedFlow] = useState(null);
    const [nodes, setNodes, onNodesChange] = useNodesState([]);
    const [edges, setEdges, onEdgesChange] = useEdgesState([]);

    const defaultForm = {
        name: '',
        conditions: [{ sensor_id: '', operator: '>', value: '' }], // first condition has no logic field
        action_sensor_id: '',
        action_type: 'write_coil',
        action_value: '1',
        description: '',
        enabled: true
    };
    const [form, setForm] = useState(defaultForm);

    useEffect(() => {
        fetch(`${API}/api/sensors`).then(r => r.json()).then(setSensors);
        fetchFlows();
    }, []);

    const fetchFlows = () => fetch(`${API}/api/flows`).then(r => r.json()).then(setFlows);

    const handleTopChange = (e) => {
        const { name, value } = e.target;
        setForm(prev => ({ ...prev, [name]: value }));
    };

    const handleConditionChange = (index, field, value) => {
        setForm(prev => {
            const conds = [...prev.conditions];
            conds[index] = { ...conds[index], [field]: value };
            return { ...prev, conditions: conds };
        });
    };

    const addCondition = () => setForm(prev => ({
        ...prev,
        conditions: [...prev.conditions, { sensor_id: '', operator: '>', value: '', logic: 'AND' }]
    }));
    const removeCondition = (i) => setForm(prev => ({ ...prev, conditions: prev.conditions.filter((_, idx) => idx !== i) }));

    const handleSave = async (e) => {
        e.preventDefault();
        setSaving(true);
        const payload = {
            ...form,
            conditions: form.conditions.map((c, i) => ({
                ...c,
                sensor_id: parseInt(c.sensor_id),
                value: parseFloat(c.value),
                // First condition has no logic connector
                logic: i === 0 ? undefined : (c.logic || 'AND')
            })),
            action_sensor_id: parseInt(form.action_sensor_id),
            action_value: parseFloat(form.action_value),
        };

        await fetch(editingId ? `${API}/api/flows/${editingId}` : `${API}/api/flows`, {
            method: editingId ? 'PUT' : 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload)
        });
        setShowForm(false);
        setEditingId(null);
        setSaving(false);
        setForm(defaultForm);
        fetchFlows();
    };

    const handleEdit = (flow) => {
        let conditions = [];
        try { conditions = flow.conditions_json ? JSON.parse(flow.conditions_json) : []; } catch(e) {}
        if (conditions.length === 0 && flow.trigger_sensor_id) {
            conditions = [{ sensor_id: String(flow.trigger_sensor_id), operator: flow.condition_operator, value: String(flow.condition_value) }];
        }
        setForm({
            name: flow.name,
            conditions: conditions.map((c, i) => ({
                sensor_id: String(c.sensor_id),
                operator: c.operator,
                value: String(c.value),
                logic: i === 0 ? undefined : (c.logic || 'AND')
            })),
            action_sensor_id: String(flow.action_sensor_id),
            action_type: flow.action_type,
            action_value: String(flow.action_value),
            description: flow.description || '',
            enabled: !!flow.enabled
        });
        setEditingId(flow.id);
        setShowForm(true);
        window.scrollTo({ top: 0, behavior: 'smooth' });
    };

    const handleCancelForm = () => { setShowForm(false); setEditingId(null); setForm(defaultForm); };
    const handleDelete = async (id) => { if (!confirm('Delete this flow?')) return; await fetch(`${API}/api/flows/${id}`, { method: 'DELETE' }); fetchFlows(); };
    const handleToggle = async (id, enabled) => { await fetch(`${API}/api/flows/${id}/toggle`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ enabled }) }); fetchFlows(); };

    const handlePreviewFlow = (flow) => {
        setSelectedFlow(flow);
        let conditions = [];
        try { conditions = flow.conditions_json ? JSON.parse(flow.conditions_json) : []; } catch(e) {}
        if (conditions.length === 0 && flow.trigger_sensor_id) {
            conditions = [{ sensor_id: flow.trigger_sensor_id, operator: flow.condition_operator, value: flow.condition_value }];
        }

        const newNodes = [];
        const newEdges = [];
        const ROW_Y = 100;
        const COL_W = 220;
        let x = 0;
        let lastId = null;

        conditions.forEach((cond, i) => {
            const s = sensors.find(sensor => sensor.id === parseInt(cond.sensor_id));
            const liveData = sensorData?.[parseInt(cond.sensor_id)];
            const liveValue = liveData?.length ? liveData[liveData.length - 1]?.value : undefined;

            // 1. Logic Node (if not first)
            if (i > 0) {
                const logicId = `logic-${i}`;
                const op = cond.logic || 'AND';
                newNodes.push({
                    id: logicId,
                    type: 'logic',
                    position: { x, y: ROW_Y + 20 }, // slight offset for circular node
                    data: { op }
                });
                newEdges.push({ 
                    id: `e-logic-${i}`, 
                    source: lastId, 
                    target: logicId, 
                    animated: !!flow.enabled, 
                    style: { stroke: op === 'OR' ? '#ec4899' : '#8b5cf6', strokeWidth: 2 } 
                });
                x += 100;
                lastId = logicId;
            }

            // 2. Sensor Node
            const triggerId = `trigger-${i}`;
            newNodes.push({ 
                id: triggerId, 
                type: 'sensorInput', 
                position: { x, y: ROW_Y }, 
                data: { 
                    label: s?.name || `Sensor ${cond.sensor_id}`, 
                    sensorId: cond.sensor_id, 
                    liveValue, 
                    unit: s?.unit || '',
                    ucl: s?.ucl,
                    lcl: s?.lcl,
                    isFirst: i === 0
                } 
            });
            if (lastId) {
                newEdges.push({ 
                    id: `e-slink-${i}`, 
                    source: lastId, 
                    target: triggerId, 
                    animated: !!flow.enabled, 
                    style: { stroke: (conditions[i].logic || 'AND') === 'OR' ? '#ec4899' : '#8b5cf6' } 
                });
            }
            x += COL_W;

            // 3. Condition Node
            const condId = `cond-${i}`;
            newNodes.push({ 
                id: condId, 
                type: 'condition', 
                position: { x, y: ROW_Y + 5 }, 
                data: { operator: cond.operator, value: cond.value } 
            });
            newEdges.push({ 
                id: `e-tc-${i}`, 
                source: triggerId, 
                target: condId, 
                animated: !!flow.enabled, 
                style: { stroke: '#3b82f6' } 
            });
            x += 180;
            lastId = condId;
        });

        // 4. Final Action Node
        const actionS = sensors.find(s => s.id === flow.action_sensor_id);
        newNodes.push({ 
            id: 'action', 
            type: 'action', 
            position: { x, y: ROW_Y }, 
            data: { 
                label: actionS?.name || `Sensor ${flow.action_sensor_id}`, 
                actionType: flow.action_type, 
                actionValue: flow.action_value 
            } 
        });
        newEdges.push({ 
            id: 'e-action', 
            source: lastId, 
            target: 'action', 
            animated: !!flow.enabled, 
            style: { stroke: '#10b981', strokeWidth: 2 } 
        });

        setNodes(newNodes);
        setEdges(newEdges);
    };

    return (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
            {/* Header */}
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <div>
                    <h2 style={{ margin: 0, display: 'flex', alignItems: 'center', gap: '0.5rem' }}><Zap size={24} color="#60a5fa" /> Automation Flows</h2>
                    <p style={{ margin: '0.3rem 0 0', color: 'var(--text-muted)', fontSize: '0.9rem' }}>Define multi-condition IF/AND/OR → THEN automation rules.</p>
                </div>
                <button className="primary" onClick={() => { setEditingId(null); setForm(defaultForm); setShowForm(true); }}>
                    <Plus size={18} /> New Flow
                </button>
            </div>

            {/* Form */}
            {showForm && (
                <div className="card settings-panel">
                    <h3 style={{ marginBottom: '1.5rem' }}>{editingId ? '✏️ Edit Flow' : '⚡ Create New Flow'}</h3>
                    <form onSubmit={handleSave}>
                        {/* Name + Description */}
                        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem', marginBottom: '1.5rem' }}>
                            <div className="form-group">
                                <label>Flow Name</label>
                                <input name="name" className="form-control" value={form.name} onChange={handleTopChange} required placeholder="e.g. High Temp Shutdown" />
                            </div>
                            <div className="form-group">
                                <label>Description (optional)</label>
                                <input name="description" className="form-control" value={form.description} onChange={handleTopChange} placeholder="What does this flow do?" />
                            </div>
                        </div>

                {/* No global AND/OR toggle — logic is per-condition (from index 1) */}

                        {/* Conditions List */}
                        <div style={{ background: 'rgba(59,130,246,0.04)', border: '1px solid rgba(59,130,246,0.15)', borderRadius: '12px', padding: '1.25rem', marginBottom: '1rem' }}>
                            <div style={{ color: '#60a5fa', fontSize: '0.8rem', textTransform: 'uppercase', letterSpacing: '0.1em', marginBottom: '1rem' }}>📡 Trigger Conditions (IF)</div>
                            {form.conditions.map((cond, i) => (
                                <div key={i}>
                                    {/* Logic connector between conditions — each picks its own AND/OR */}
                                    {i > 0 && (
                                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', padding: '0.4rem 0', margin: '0.3rem 0' }}>
                                            <div style={{ flex: 1, height: '1px', background: 'rgba(255,255,255,0.06)' }} />
                                            {['AND', 'OR'].map(op => (
                                                <button key={op} type="button"
                                                    onClick={() => handleConditionChange(i, 'logic', op)}
                                                    style={{
                                                        padding: '0.25rem 0.9rem', fontWeight: '700', fontSize: '0.8rem',
                                                        background: (cond.logic || 'AND') === op
                                                            ? (op === 'AND' ? 'rgba(139,92,246,0.35)' : 'rgba(236,72,153,0.35)')
                                                            : 'rgba(255,255,255,0.04)',
                                                        color: (cond.logic || 'AND') === op
                                                            ? (op === 'AND' ? '#a78bfa' : '#f472b6')
                                                            : '#475569',
                                                        border: `1px solid ${(cond.logic || 'AND') === op ? (op === 'AND' ? '#8b5cf6' : '#ec4899') : 'rgba(255,255,255,0.08)'}`,
                                                        borderRadius: '4px'
                                                    }}
                                                >{op}</button>
                                            ))}
                                            <div style={{ flex: 1, height: '1px', background: 'rgba(255,255,255,0.06)' }} />
                                        </div>
                                    )}
                                    <div style={{ display: 'grid', gridTemplateColumns: '1fr auto 1fr auto', gap: '0.75rem', alignItems: 'end', marginBottom: '0.5rem' }}>
                                        <div className="form-group" style={{ marginBottom: 0 }}>
                                            <label>Sensor to Watch {i > 0 && `#${i+1}`}</label>
                                            <select className="form-control" value={cond.sensor_id} onChange={e => handleConditionChange(i, 'sensor_id', e.target.value)} required>
                                                <option value="">Select sensor...</option>
                                                {sensors.map(s => <option key={s.id} value={s.id}>{s.name} (ID:{s.id})</option>)}
                                            </select>
                                        </div>
                                        <div className="form-group" style={{ marginBottom: 0 }}>
                                            <label>Operator</label>
                                            <select className="form-control" value={cond.operator} onChange={e => handleConditionChange(i, 'operator', e.target.value)}>
                                                {OPERATORS.map(op => <option key={op} value={op}>{op}</option>)}
                                            </select>
                                        </div>
                                        <div className="form-group" style={{ marginBottom: 0 }}>
                                            <label>Threshold</label>
                                            <input type="number" step="any" className="form-control" value={cond.value} onChange={e => handleConditionChange(i, 'value', e.target.value)} required placeholder="e.g. 30" />
                                        </div>
                                        <div style={{ paddingBottom: '2px' }}>
                                            {form.conditions.length > 1 && (
                                                <button type="button" className="danger" onClick={() => removeCondition(i)} style={{ padding: '0.5rem 0.7rem' }} title="Remove this condition">
                                                    <Trash2 size={16} />
                                                </button>
                                            )}
                                        </div>
                                    </div>
                                </div>
                            ))}
                            <button type="button" onClick={addCondition} style={{ marginTop: '0.75rem', padding: '0.4rem 1rem', fontSize: '0.85rem', background: 'rgba(59,130,246,0.1)', color: '#60a5fa', border: '1px dashed rgba(59,130,246,0.4)' }}>
                                <Plus size={14} /> Add Condition
                            </button>
                        </div>

                        {/* Action */}
                        <div style={{ background: 'rgba(16,185,129,0.04)', border: '1px solid rgba(16,185,129,0.15)', borderRadius: '12px', padding: '1.25rem', marginBottom: '1.5rem' }}>
                            <div style={{ color: '#10b981', fontSize: '0.8rem', textTransform: 'uppercase', letterSpacing: '0.1em', marginBottom: '0.75rem' }}>⚡ Action (THEN)</div>
                            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '0.75rem', alignItems: 'end' }}>
                                <div className="form-group" style={{ marginBottom: 0 }}>
                                    <label>Target Sensor to Write</label>
                                    <select name="action_sensor_id" className="form-control" value={form.action_sensor_id} onChange={handleTopChange} required>
                                        <option value="">Select sensor...</option>
                                        {sensors.map(s => <option key={s.id} value={s.id}>{s.name} (ID:{s.id})</option>)}
                                    </select>
                                </div>
                                <div className="form-group" style={{ marginBottom: 0 }}>
                                    <label>Write Type</label>
                                    <select name="action_type" className="form-control" value={form.action_type} onChange={handleTopChange}>
                                        <option value="write_coil">Write Coil (Boolean)</option>
                                        <option value="write_register">Write Register (Numeric)</option>
                                    </select>
                                </div>
                                <div className="form-group" style={{ marginBottom: 0 }}>
                                    <label>Write Value</label>
                                    <input name="action_value" type="number" step="any" className="form-control" value={form.action_value} onChange={handleTopChange} required placeholder="e.g. 1" />
                                </div>
                            </div>
                        </div>

                        <div style={{ display: 'flex', gap: '1rem' }}>
                            <button type="submit" className="primary" disabled={saving}>
                                {editingId ? <><Edit2 size={18} /> {saving ? 'Saving...' : 'Update Flow'}</> : <><Play size={18} /> {saving ? 'Saving...' : 'Create Flow'}</>}
                            </button>
                            <button type="button" onClick={handleCancelForm}><X size={18} /> Cancel</button>
                        </div>
                    </form>
                </div>
            )}

            {/* Flow Preview Graph */}
            {selectedFlow && (
                <div className="card" style={{ padding: '1rem' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.75rem' }}>
                        <h3 style={{ margin: 0 }}>Preview: <span style={{ color: '#60a5fa' }}>{selectedFlow.name}</span></h3>
                        <button onClick={() => setSelectedFlow(null)}>✕ Close</button>
                    </div>
                    <div style={{ height: '300px', background: 'rgba(15,23,42,0.6)', borderRadius: '8px' }}>
                        <ReactFlow nodes={nodes} edges={edges} onNodesChange={onNodesChange} onEdgesChange={onEdgesChange} nodeTypes={nodeTypes} fitView attributionPosition="bottom-right">
                            <Background color="#1e293b" gap={24} />
                            <Controls />
                        </ReactFlow>
                    </div>
                </div>
            )}

            {/* Flow List */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                {flows.length === 0 ? (
                    <div className="card empty-state">
                        <Zap />
                        <h3>No Automation Flows Yet</h3>
                        <p>Click "New Flow" to define your first IF/THEN automation rule.</p>
                    </div>
                ) : (
                    flows.map(flow => (
                        <div key={flow.id} onClick={() => handlePreviewFlow(flow)} style={{ cursor: 'pointer' }}>
                            <FlowCard flow={flow} sensors={sensors} onDelete={handleDelete} onToggle={handleToggle} onEdit={handleEdit} />
                        </div>
                    ))
                )}
            </div>
        </div>
    );
}
