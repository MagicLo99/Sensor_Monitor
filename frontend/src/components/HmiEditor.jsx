import React, { useState, useEffect, useRef } from 'react';
import { Layout, Move, Plus, Trash2, Save, Play, Edit3, Grid, Image as ImageIcon, X, XCircle, ChevronUp, ChevronDown } from 'lucide-react';

const API = 'http://localhost:3000';

export default function HmiEditor({ sensors, sensorData, isLogsExpanded }) {
    const logBarHeight = isLogsExpanded ? 250 : 45;
    const toolbarHeight = 55;
    const [pages, setPages] = useState([]);
    const [activePageId, setActivePageId] = useState(null);
    const [widgets, setWidgets] = useState([]);
    const [isEditMode, setIsEditMode] = useState(false);
    const [selectedId, setSelectedId] = useState(null);
    const [isSaving, setIsSaving] = useState(false);
    const [isLibraryOpen, setIsLibraryOpen] = useState(false);
    const [bgImage, setBgImage] = useState(null);
    const canvasRef = useRef(null);

    // Page management state
    const [isAddingPage, setIsAddingPage] = useState(false);
    const [newPageName, setNewPageName] = useState('');

    // Dragging & Resizing state
    const [draggingId, setDraggingId] = useState(null);
    const [resizingId, setResizingId] = useState(null);
    const [offset, setOffset] = useState({ x: 0, y: 0 });
    const [resizeOffset, setResizeOffset] = useState({ x: 0, y: 0, startW: 0, startH: 0 });

    useEffect(() => {
        fetchPages();
    }, []);

    const fetchPages = () => {
        fetch(`${API}/api/hmi/pages`)
            .then(res => res.json())
            .then(data => {
                setPages(data);
                if (data.length > 0 && !activePageId) {
                    setActivePageId(data[0].id);
                }
            })
            .catch(err => console.error("Failed to fetch HMI pages", err));
    };

    useEffect(() => {
        if (activePageId) {
            fetchWidgets(activePageId);
            fetchBackground(activePageId);
        }
    }, [activePageId]);

    const fetchWidgets = (pageId) => {
        fetch(`${API}/api/hmi/${pageId}`)
            .then(res => res.json())
            .then(data => {
                setWidgets(data.map(w => ({
                    ...w,
                    settings: w.settings_json ? JSON.parse(w.settings_json) : {}
                })));
            })
            .catch(err => console.error("Failed to fetch HMI widgets", err));
    };

    const fetchBackground = (pageId) => {
        fetch(`${API}/api/hmi/background/${pageId}`)
            .then(res => res.json())
            .then(data => {
                if (data.url) setBgImage(`${API}${data.url}?t=${Date.now()}`); // cache bust
                else setBgImage(null);
            })
            .catch(err => console.error("Failed to fetch HMI background", err));
    };

    const handleAddPage = () => {
        if (!newPageName.trim()) return;
        fetch(`${API}/api/hmi/pages`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ name: newPageName })
        })
        .then(async res => {
            const contentType = res.headers.get("content-type");
            let data;
            if (contentType && contentType.indexOf("application/json") !== -1) {
                data = await res.json();
            } else {
                const text = await res.text();
                throw new Error(text || 'Server returned an invalid response');
            }
            
            if (!res.ok) throw new Error(data.error || 'Failed to create page');
            return data;
        })
        .then(data => {
            setPages(prev => [...prev, data]);
            setActivePageId(data.id);
            setNewPageName('');
            setIsAddingPage(false);
        })
        .catch(err => {
            console.error("Failed to add HMI page", err);
            alert("Failed to add page: " + err.message);
        });
    };

    const handleDeletePage = (id) => {
        if (!window.confirm("Are you sure you want to delete this page and all its widgets?")) return;
        fetch(`${API}/api/hmi/pages/${id}`, { method: 'DELETE' })
            .then(() => {
                const updatedPages = pages.filter(p => p.id !== id);
                setPages(updatedPages);
                if (activePageId === id && updatedPages.length > 0) {
                    setActivePageId(updatedPages[0].id);
                } else if (updatedPages.length === 0) {
                    setActivePageId(null);
                    setWidgets([]);
                    setBgImage(null);
                }
            })
            .catch(err => console.error("Failed to delete HMI page", err));
    };

    const handleAddWidget = (sensor, x = 50, y = 50) => {
        if (!activePageId) {
            alert("Please select or create a page first.");
            return;
        }
        const newWidget = {
            id: Date.now(),
            sensor_id: sensor.id,
            type: 'value',
            x,
            y,
            w: 120,
            h: 65,
            label_text: sensor.name,
            settings: { color: '#60a5fa', fontSize: 14 }
        };
        setWidgets(prev => [...prev, newWidget]);
    };

    const handleBackgroundUpload = (e) => {
        if (!activePageId) return;
        const file = e.target.files[0];
        if (!file) return;

        const reader = new FileReader();
        reader.onload = async (event) => {
            const dataUrl = event.target.result;
            try {
                const res = await fetch(`${API}/api/hmi/background/${activePageId}`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ image: dataUrl })
                });
                const data = await res.json();
                if (res.ok && data.url) {
                    setBgImage(`${API}${data.url}?t=${Date.now()}`); // cache bust on update
                } else {
                    alert("Failed to upload background: " + (data.error || "Unknown error"));
                }
            } catch (err) {
                console.error("Upload failed", err);
                alert("Upload failed");
            }
        };
        reader.readAsDataURL(file);
    };

    const handleDragStart = (e, sensor) => {
        if (!isEditMode) {
            e.preventDefault();
            return;
        }
        e.dataTransfer.setData('application/json', JSON.stringify(sensor));
        e.dataTransfer.effectAllowed = 'copy';
    };

    const handleDrop = (e) => {
        e.preventDefault();
        if (!isEditMode) return;
        
        try {
            const sensorData = e.dataTransfer.getData('application/json');
            if (!sensorData) return;
            const sensor = JSON.parse(sensorData);
            
            const canvasRect = canvasRef.current.getBoundingClientRect();
            const newX = e.clientX - canvasRect.left;
            const newY = e.clientY - canvasRect.top;
            
            const snappedX = Math.round(newX / 10) * 10;
            const snappedY = Math.round(newY / 10) * 10;
            
            handleAddWidget(sensor, snappedX, snappedY);
        } catch (err) {
            console.error("Drop failed", err);
        }
    };

    const handleDragOver = (e) => {
        e.preventDefault();
        if (isEditMode) {
            e.dataTransfer.dropEffect = 'copy';
        }
    };

    const handleSave = async () => {
        if (!activePageId) return;
        setIsSaving(true);
        const payload = widgets.map(w => ({
            sensor_id: w.sensor_id,
            type: w.type,
            x: w.x,
            y: w.y,
            w: w.w,
            h: w.h,
            label_text: w.label_text,
            settings_json: JSON.stringify(w.settings)
        }));

        try {
            const res = await fetch(`${API}/api/hmi/${activePageId}`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(payload)
            });
            if (res.ok) alert("Layout saved successfully!");
            else alert("Save failed.");
        } catch (err) {
            console.error("Save failed", err);
        } finally {
            setIsSaving(false);
        }
    };

    const handleMouseDown = (e, id) => {
        if (!isEditMode) return;
        e.preventDefault();
        const widget = widgets.find(w => w.id === id);
        if (!widget) return;

        setDraggingId(id);
        setSelectedId(id);
        
        const rect = e.currentTarget.getBoundingClientRect();
        setOffset({
            x: e.clientX - rect.left,
            y: e.clientY - rect.top
        });
    };

    const handleResizeMouseDown = (e, id) => {
        if (!isEditMode) return;
        e.stopPropagation();
        e.preventDefault();
        const widget = widgets.find(w => w.id === id);
        if (!widget) return;

        setResizingId(id);
        setSelectedId(id);
        
        setResizeOffset({
            x: e.clientX,
            y: e.clientY,
            startW: widget.w,
            startH: widget.h
        });
    };

    const handleMouseMove = (e) => {
        if (!isEditMode) return;

        if (draggingId) {
            const canvasRect = canvasRef.current.getBoundingClientRect();
            const newX = e.clientX - canvasRect.left - offset.x;
            const newY = e.clientY - canvasRect.top - offset.y;

            // Snap to grid (10px)
            const snappedX = Math.round(newX / 10) * 10;
            const snappedY = Math.round(newY / 10) * 10;

            setWidgets(widgets.map(w => 
                w.id === draggingId ? { ...w, x: snappedX, y: snappedY } : w
            ));
        } else if (resizingId) {
            const deltaX = e.clientX - resizeOffset.x;
            const deltaY = e.clientY - resizeOffset.y;
            
            const newW = Math.max(60, resizeOffset.startW + deltaX);
            const newH = Math.max(40, resizeOffset.startH + deltaY);
            
            const snappedW = Math.round(newW / 10) * 10;
            const snappedH = Math.round(newH / 10) * 10;

            setWidgets(widgets.map(w => 
                w.id === resizingId ? { ...w, w: snappedW, h: snappedH } : w
            ));
        }
    };

    const handleMouseUp = () => {
        setDraggingId(null);
        setResizingId(null);
    };

    const removeWidget = (id) => {
        setWidgets(widgets.filter(w => w.id !== id));
        if (selectedId === id) setSelectedId(null);
    };

    return (
        <div style={{ position: 'relative', display: 'flex', flexDirection: 'column', height: 'calc(100vh - 200px)', overflow: 'hidden' }}>

            {/* Page Selection Bar */}
            <div style={{
                display: 'flex',
                alignItems: 'center',
                gap: '0.5rem',
                padding: '0.5rem 1rem',
                background: 'rgba(15, 23, 42, 0.5)',
                borderBottom: '1px solid var(--border)',
                overflowX: 'auto',
                whiteSpace: 'nowrap',
                scrollbarWidth: 'none'
            }}>
                {pages.map(page => (
                    <div 
                        key={page.id}
                        style={{
                            display: 'flex',
                            alignItems: 'center',
                            gap: '0.5rem',
                            padding: '0.25rem 0.75rem',
                            borderRadius: '6px',
                            background: activePageId === page.id ? 'var(--accent)' : 'rgba(255,255,255,0.05)',
                            cursor: 'pointer',
                            transition: 'all 0.2s',
                            border: '1px solid',
                            borderColor: activePageId === page.id ? 'var(--accent)' : 'transparent'
                        }}
                        onClick={() => setActivePageId(page.id)}
                    >
                        <span style={{ fontSize: '0.85rem', fontWeight: 600 }}>{page.name}</span>
                        {isEditMode && pages.length > 1 && (
                            <button 
                                onClick={(e) => { e.stopPropagation(); handleDeletePage(page.id); }}
                                style={{ background: 'none', border: 'none', color: 'rgba(255,255,255,0.5)', cursor: 'pointer', padding: 0, display: 'flex' }}
                            >
                                <X size={14} />
                            </button>
                        )}
                    </div>
                ))}
                
                {isEditMode && (
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                        {isAddingPage ? (
                            <div style={{ display: 'flex', alignItems: 'center', gap: '0.25rem' }}>
                                <input 
                                    type="text" 
                                    value={newPageName} 
                                    onChange={(e) => setNewPageName(e.target.value)}
                                    placeholder="Page name..."
                                    style={{ 
                                        padding: '0.2rem 0.5rem', 
                                        borderRadius: '4px', 
                                        border: '1px solid var(--border)', 
                                        background: 'rgba(0,0,0,0.2)', 
                                        color: 'white', 
                                        fontSize: '0.8rem' 
                                    }}
                                    autoFocus
                                    onKeyDown={(e) => e.key === 'Enter' && handleAddPage()}
                                />
                                <button onClick={handleAddPage} className="primary" style={{ padding: '0.2rem 0.5rem', fontSize: '0.7rem' }}>Add</button>
                                <button onClick={() => setIsAddingPage(false)} style={{ padding: '0.2rem 0.5rem', fontSize: '0.7rem', background: 'none', border: 'none', color: 'var(--text-muted)' }}>Cancel</button>
                            </div>
                        ) : (
                            <button 
                                onClick={() => setIsAddingPage(true)}
                                style={{ 
                                    display: 'flex', 
                                    alignItems: 'center', 
                                    gap: '0.25rem', 
                                    padding: '0.25rem 0.75rem', 
                                    borderRadius: '6px', 
                                    background: 'rgba(255,255,255,0.05)', 
                                    border: '1px dashed var(--border)',
                                    color: 'var(--text-muted)',
                                    fontSize: '0.8rem',
                                    cursor: 'pointer'
                                }}
                            >
                                <Plus size={14} /> New Page
                            </button>
                        )}
                    </div>
                )}
            </div>

            {/* Toggle Button - fixed above system log */}
            <button
                onClick={() => setIsLibraryOpen(!isLibraryOpen)}
                className="drawer-toggle"
                style={{
                    position: 'fixed',
                    bottom: isLibraryOpen ? `${logBarHeight + toolbarHeight}px` : `${logBarHeight}px`,
                    left: '50%',
                    transform: 'translateX(-50%)',
                    zIndex: 1100,
                    padding: '0.2rem 1.2rem',
                    borderRadius: '8px 8px 0 0',
                    background: 'var(--accent)',
                    border: 'none',
                    color: 'white',
                    boxShadow: '0 -4px 12px rgba(0,0,0,0.3)',
                    transition: 'bottom 0.3s cubic-bezier(0.4, 0, 0.2, 1)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    cursor: 'pointer'
                }}
                title={isLibraryOpen ? "Hide Library" : "Show Library"}
            >
                {isLibraryOpen ? <ChevronDown size={16} /> : <ChevronUp size={16} />}
            </button>

            {/* Viewport Area */}
            <div
                className="card hmi-canvas"
                style={{
                    flex: 1,
                    position: 'relative',
                    backgroundColor: '#0f172a',
                    overflow: 'auto',
                    borderRadius: '16px',
                    transition: 'border-radius 0.3s cubic-bezier(0.4, 0, 0.2, 1)',
                }}
            >
                {/* Drawing Area (Intrinsic Size) */}
                <div
                    ref={canvasRef}
                    style={{
                        margin: '0 auto',
                        position: 'relative',
                        width: bgImage ? 'max-content' : '100%',
                        minHeight: '100%',
                        backgroundImage: isEditMode
                            ? 'radial-gradient(circle, rgba(255,255,255,0.1) 1px, transparent 1px)'
                            : 'none',
                        backgroundSize: '20px 20px',
                        cursor: draggingId ? 'grabbing' : (resizingId ? 'se-resize' : 'default'),
                    }}
                    onMouseMove={handleMouseMove}
                    onMouseUp={handleMouseUp}
                    onMouseLeave={handleMouseUp}
                    onDragOver={handleDragOver}
                    onDrop={handleDrop}
                >
                    {/* Background image layer - natural size */}
                    {bgImage && (
                        <img 
                            src={bgImage} 
                            alt="HMI Background" 
                            style={{ 
                                display: 'block', 
                                pointerEvents: 'none',
                                userSelect: 'none',
                                zIndex: 0 
                            }} 
                            draggable={false}
                        />
                    )}
                {widgets.map(w => {
                    const sensor = sensors.find(s => s.id === w.sensor_id);
                    const data = sensorData[w.sensor_id] || [];
                    const latest = data.length > 0 ? data[data.length - 1].value : '--';
                    const displayValue = typeof latest === 'number' ? (Number.isInteger(latest) ? latest : Number(latest).toFixed(1)) : latest;
                    const isWarning = sensor && latest !== '--' && (
                        (sensor.ucl !== null && sensor.ucl !== undefined && sensor.ucl !== '' && latest > parseFloat(sensor.ucl)) || 
                        (sensor.lcl !== null && sensor.lcl !== undefined && sensor.lcl !== '' && latest < parseFloat(sensor.lcl))
                    );

                    return (
                        <div
                            key={w.id}
                            onMouseDown={(e) => handleMouseDown(e, w.id)}
                            style={{
                                position: 'absolute',
                                left: `${w.x}px`,
                                top: `${w.y}px`,
                                width: `${w.w}px`,
                                height: `${w.h}px`,
                                boxSizing: 'border-box',
                                background: 'transparent',
                                border: (isEditMode && selectedId === w.id) ? '2px solid var(--accent)' : '1px solid transparent',
                                borderRadius: '12px',
                                padding: '0.5rem',
                                color: '#f8fafc',
                                userSelect: 'none',
                                cursor: isEditMode ? 'grab' : 'default',
                                backdropFilter: 'none',
                                boxShadow: 'none',
                                zIndex: selectedId === w.id ? 100 : 1,
                                transition: draggingId === w.id ? 'none' : 'border 0.2s, background 0.2s'
                            }}
                        >
                            <div style={{
                                width: '100%',
                                height: '100%',
                                overflow: 'hidden',
                                display: 'flex',
                                flexWrap: 'wrap',
                                alignItems: 'baseline',
                                alignContent: 'flex-start',
                                gap: '0.4rem'
                            }}>
                                <div style={{ 
                                    fontSize: '0.6rem', 
                                    color: isWarning ? 'var(--danger)' : 'var(--text-muted)', 
                                    textTransform: 'uppercase', 
                                    fontWeight: '700', 
                                    overflowWrap: 'anywhere', 
                                    wordBreak: 'break-all',
                                    whiteSpace: 'normal',
                                    flexShrink: 0,
                                    textShadow: '0 1px 3px rgba(0,0,0,0.9), 0 0 2px rgba(0,0,0,1)'
                                }}>
                                    {w.label_text}
                                </div>
                                <div 
                                    className={isWarning ? 'blink' : ''}
                                    style={{ 
                                    fontSize: '1.2rem', 
                                    fontWeight: '700', 
                                    color: isWarning ? 'var(--danger)' : '#60a5fa',
                                    display: 'flex',
                                    alignItems: 'baseline',
                                    gap: '0.2rem',
                                    flexWrap: 'wrap',
                                    overflowWrap: 'anywhere',
                                    wordBreak: 'break-all',
                                    textShadow: '0 2px 5px rgba(0,0,0,0.9), 0 0 3px rgba(0,0,0,1)'
                                }}>
                                    {displayValue}
                                    <span style={{ fontSize: '0.8rem', opacity: 0.7, wordBreak: 'normal' }}>{sensor?.unit}</span>
                                </div>
                            </div>

                            {isEditMode && selectedId === w.id && (
                                <>
                                    <button 
                                        onClick={(e) => { e.stopPropagation(); removeWidget(w.id); }}
                                        style={{ 
                                            position: 'absolute', 
                                            top: '-10px', 
                                            right: '-10px', 
                                            background: 'transparent', 
                                            color: 'var(--danger)', 
                                            border: 'none', 
                                            display: 'flex', 
                                            alignItems: 'center', 
                                            justifyContent: 'center',
                                            cursor: 'pointer',
                                            padding: 0,
                                            filter: 'drop-shadow(0 2px 4px rgba(0,0,0,0.3))'
                                        }}
                                        title="Remove Sensor"
                                    >
                                        <XCircle size={22} fill="white" />
                                    </button>
                                    <div
                                        onMouseDown={(e) => handleResizeMouseDown(e, w.id)}
                                        style={{
                                            position: 'absolute',
                                            bottom: 0,
                                            right: 0,
                                            width: '16px',
                                            height: '16px',
                                            cursor: 'se-resize',
                                            background: 'var(--accent)',
                                            clipPath: 'polygon(100% 0, 100% 100%, 0 100%)',
                                            borderBottomRightRadius: '10px',
                                            zIndex: 10
                                        }}
                                        title="Resize Widget"
                                    />
                                </>
                            )}
                        </div>
                    );
                })}

                {widgets.length === 0 && (
                    <div style={{ 
                        position: 'absolute', 
                        top: '50%', 
                        left: '50%', 
                        transform: 'translate(-50%, -50%)',
                        textAlign: 'center',
                        color: 'var(--text-muted)'
                    }}>
                        <ImageIcon size={48} style={{ opacity: 0.2, marginBottom: '1rem' }} />
                        <p>HMI Canvas is empty.</p>
                        <p style={{ fontSize: '0.8rem' }}>Drag sensors from the bottom bar to place them on your canvas.</p>
                    </div>
                )}
                </div>
            </div>

            {/* Fixed Bottom Toolbar / Sensor Library - above system log */}
            <div
                className="card sensor-library-drawer"
                style={{
                    position: 'fixed',
                    bottom: `${logBarHeight}px`,
                    left: 0,
                    right: 0,
                    height: isLibraryOpen ? '55px' : '0px',
                    opacity: isLibraryOpen ? 1 : 0,
                    visibility: isLibraryOpen ? 'visible' : 'hidden',
                    overflow: 'hidden',
                    transition: 'all 0.3s cubic-bezier(0.4, 0, 0.2, 1)',
                    zIndex: 1050,
                    borderRadius: 0,
                    background: 'rgba(15, 23, 42, 0.97)',
                    backdropFilter: 'blur(12px)',
                    borderTop: '1px solid var(--border)',
                    borderBottom: '1px solid var(--border)',
                    display: 'flex',
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: '0.75rem',
                    padding: '0 1rem',
                    boxSizing: 'border-box',
                    boxShadow: 'none',
                }}
            >
                <button
                    className={isEditMode ? 'primary' : ''}
                    onClick={() => setIsEditMode(!isEditMode)}
                    style={{ padding: '0.35rem 0.75rem', fontSize: '0.8rem', whiteSpace: 'nowrap', flexShrink: 0 }}
                >
                    {isEditMode ? <><Play size={13} /> Preview</> : <><Edit3 size={13} /> Edit</>}
                </button>

                <div style={{ width: '1px', height: '28px', background: 'var(--border)', flexShrink: 0 }} />

                <div style={{ display: 'flex', flexDirection: 'row', gap: '0.5rem', overflowX: 'auto', flex: 1 }}>
                    {sensors.map(s => (
                        <div
                            key={s.id}
                            className="sensor-item"
                            style={{
                                padding: '0.35rem 0.65rem',
                                background: 'rgba(255,255,255,0.05)',
                                borderRadius: '8px',
                                cursor: isEditMode ? 'grab' : 'pointer',
                                border: '1px solid transparent',
                                transition: 'all 0.2s',
                                flexShrink: 0,
                            }}
                            onClick={() => handleAddWidget(s)}
                            draggable={isEditMode}
                            onDragStart={(e) => handleDragStart(e, s)}
                            onMouseOver={e => e.currentTarget.style.borderColor = 'var(--accent)'}
                            onMouseOut={e => e.currentTarget.style.borderColor = 'transparent'}
                        >
                            <div style={{ fontWeight: '600', fontSize: '0.8rem' }}>{s.name}</div>
                            <div style={{ fontSize: '0.65rem', color: 'var(--text-muted)' }}>{s.protocol}</div>
                        </div>
                    ))}
                </div>

                <div style={{ width: '1px', height: '28px', background: 'var(--border)', flexShrink: 0 }} />

                <label style={{ cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '0.4rem', background: 'rgba(255,255,255,0.05)', padding: '0.35rem 0.75rem', borderRadius: '8px', border: '1px solid var(--border)', color: 'var(--text-muted)', fontSize: '0.8rem', transition: 'all 0.2s', whiteSpace: 'nowrap', flexShrink: 0 }} onMouseOver={e => e.currentTarget.style.borderColor = 'var(--accent)'} onMouseOut={e => e.currentTarget.style.borderColor = 'var(--border)'}>
                    <ImageIcon size={13} /> Background
                    <input type="file" accept="image/*" style={{ display: 'none' }} onChange={handleBackgroundUpload} />
                </label>
                <button className="primary" style={{ padding: '0.35rem 0.75rem', fontSize: '0.8rem', whiteSpace: 'nowrap', flexShrink: 0 }} onClick={handleSave} disabled={isSaving}>
                    <Save size={13} /> {isSaving ? 'Saving...' : 'Save'}
                </button>
            </div>
        </div>

    );
}
