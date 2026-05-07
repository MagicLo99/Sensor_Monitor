import React, { useState } from 'react';
import { Lock, LogIn, Activity, AlertCircle, ShieldCheck, Cpu } from 'lucide-react';

function LoginPage({ onLogin }) {
    const [password, setPassword] = useState('');
    const [error, setError] = useState('');
    const [loading, setLoading] = useState(false);

    const handleSubmit = async (e) => {
        e.preventDefault();
        setError('');
        setLoading(true);

        try {
            const res = await fetch('http://localhost:3000/api/auth/login', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ password })
            });
            const data = await res.json();

            if (res.ok && data.success) {
                onLogin();
            } else {
                setError(data.error || 'Invalid Access Credentials');
            }
        } catch (err) {
            setError('System Offline: Connection Failed');
        } finally {
            setLoading(false);
        }
    };

    return (
        <div style={{
            height: '100vh',
            width: '100vw',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            background: '#020617',
            backgroundImage: `radial-gradient(circle at 50% 50%, #1e293b 0%, #020617 100%)`,
            position: 'fixed',
            top: 0,
            left: 0,
            zIndex: 9999,
            overflow: 'hidden',
            fontFamily: "'Inter', sans-serif"
        }}>
            {/* Animated Background Elements */}
            <div style={{
                position: 'absolute',
                width: '600px',
                height: '600px',
                background: 'rgba(56, 189, 248, 0.05)',
                borderRadius: '50%',
                filter: 'blur(100px)',
                top: '-10%',
                left: '-10%',
                animation: 'pulse 10s infinite alternate'
            }} />
            <div style={{
                position: 'absolute',
                width: '500px',
                height: '500px',
                background: 'rgba(139, 92, 246, 0.05)',
                borderRadius: '50%',
                filter: 'blur(100px)',
                bottom: '-10%',
                right: '-10%',
                animation: 'pulse 8s infinite alternate-reverse'
            }} />

            <style>{`
                @keyframes pulse {
                    from { transform: scale(1); opacity: 0.3; }
                    to { transform: scale(1.2); opacity: 0.6; }
                }
                @keyframes slideUp {
                    from { transform: translateY(20px); opacity: 0; }
                    to { transform: translateY(0); opacity: 1; }
                }
                .glass-card {
                    background: rgba(15, 23, 42, 0.7);
                    backdrop-filter: blur(20px);
                    border: 1px solid rgba(255, 255, 255, 0.08);
                    box-shadow: 0 25px 50px -12px rgba(0, 0, 0, 0.5);
                    border-radius: 24px;
                    width: 100%;
                    max-width: 420px;
                    padding: 3rem 2.5rem;
                    animation: slideUp 0.6s cubic-bezier(0.16, 1, 0.3, 1);
                    position: relative;
                    z-index: 10;
                }
                .input-group {
                    position: relative;
                    margin-bottom: 1.5rem;
                }
                .input-field {
                    width: 100%;
                    background: rgba(2, 6, 23, 0.5);
                    border: 1px solid rgba(255, 255, 255, 0.1);
                    border-radius: 12px;
                    padding: 12px 16px 12px 44px;
                    color: white;
                    font-size: 1rem;
                    transition: all 0.3s ease;
                    outline: none;
                }
                .input-field:focus {
                    border-color: #38bdf8;
                    box-shadow: 0 0 0 2px rgba(56, 189, 248, 0.2);
                    background: rgba(2, 6, 23, 0.8);
                }
                .input-icon {
                    position: absolute;
                    left: 14px;
                    top: 50%;
                    transform: translateY(-50%);
                    color: #94a3b8;
                    transition: color 0.3s ease;
                }
                .input-field:focus + .input-icon {
                    color: #38bdf8;
                }
                .login-btn {
                    width: 100%;
                    height: 52px;
                    background: linear-gradient(to right, #0ea5e9, #2563eb);
                    color: white;
                    border: none;
                    border-radius: 12px;
                    font-weight: 600;
                    font-size: 1rem;
                    display: flex;
                    align-items: center;
                    justify-content: center;
                    gap: 0.75rem;
                    cursor: pointer;
                    transition: all 0.3s ease;
                    margin-top: 1rem;
                }
                .login-btn:hover {
                    transform: translateY(-2px);
                    box-shadow: 0 10px 20px -5px rgba(37, 99, 235, 0.4);
                }
                .login-btn:active {
                    transform: translateY(0);
                }
                .login-btn:disabled {
                    opacity: 0.6;
                    cursor: not-allowed;
                    transform: none;
                }
            `}</style>

            <div className="glass-card">
                <div style={{ textAlign: 'center', marginBottom: '2.5rem' }}>
                    <div style={{ 
                        position: 'relative',
                        display: 'inline-flex',
                        marginBottom: '1.5rem'
                    }}>
                        <div style={{
                            position: 'absolute',
                            inset: '-8px',
                            background: 'linear-gradient(45deg, #0ea5e9, #8b5cf6)',
                            borderRadius: '20px',
                            opacity: 0.3,
                            filter: 'blur(8px)'
                        }} />
                        <div style={{ 
                            background: 'rgba(15, 23, 42, 0.8)',
                            padding: '1rem',
                            borderRadius: '18px',
                            border: '1px solid rgba(255, 255, 255, 0.1)',
                            position: 'relative'
                        }}>
                            <Cpu size={42} color="#38bdf8" />
                        </div>
                    </div>
                    <h1 style={{ 
                        fontSize: '2rem', 
                        fontWeight: '800', 
                        color: 'white',
                        letterSpacing: '-0.025em',
                        marginBottom: '0.5rem',
                        background: 'linear-gradient(to bottom, #ffffff, #94a3b8)',
                        WebkitBackgroundClip: 'text',
                        WebkitTextFillColor: 'transparent'
                    }}>
                        VELOTIQ CONNECT
                    </h1>
                    <div style={{ 
                        display: 'flex', 
                        alignItems: 'center', 
                        justifyContent: 'center', 
                        gap: '0.5rem',
                        color: '#64748b',
                        fontSize: '0.875rem',
                        fontWeight: '500'
                    }}>
                        <ShieldCheck size={14} />
                        INDUSTRIAL ACCESS CONTROL
                    </div>
                </div>

                <form onSubmit={handleSubmit}>
                    <div className="input-group">
                        <input 
                            type="password" 
                            className="input-field" 
                            value={password} 
                            onChange={(e) => setPassword(e.target.value)}
                            placeholder="Password"
                            autoFocus
                            required
                        />
                        <Lock className="input-icon" size={18} />
                    </div>

                    {error && (
                        <div style={{ 
                            padding: '1rem', 
                            borderRadius: '12px', 
                            background: 'rgba(239, 68, 68, 0.1)', 
                            border: '1px solid rgba(239, 68, 68, 0.2)',
                            color: '#f87171',
                            fontSize: '0.875rem',
                            display: 'flex',
                            alignItems: 'center',
                            gap: '0.75rem',
                            marginBottom: '1.5rem',
                            animation: 'slideUp 0.3s ease'
                        }}>
                            <AlertCircle size={18} />
                            {error}
                        </div>
                    )}

                    <button 
                        type="submit" 
                        className="login-btn" 
                        disabled={loading}
                    >
                        {loading ? (
                            <>
                                <div style={{ 
                                    width: '18px', 
                                    height: '18px', 
                                    border: '2px solid rgba(255,255,255,0.3)', 
                                    borderTopColor: 'white', 
                                    borderRadius: '50%',
                                    animation: 'spin 0.8s linear infinite'
                                }} />
                                <style>{`@keyframes spin { to { transform: rotate(360deg); } }`}</style>
                                VERIFYING...
                            </>
                        ) : (
                            <>
                                <LogIn size={20} />
                                LOGIN
                            </>
                        )}
                    </button>
                </form>

                <div style={{ 
                    marginTop: '2.5rem', 
                    textAlign: 'center', 
                    fontSize: '0.75rem', 
                    color: '#475569',
                    letterSpacing: '0.05em'
                }}>
                    SYSTEM SECURED BY VELOTIQ&reg; 2026
                </div>
            </div>
        </div>
    );
}

export default LoginPage;
