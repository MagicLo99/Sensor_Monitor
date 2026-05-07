const express = require('express');
const http = require('http');
const cors = require('cors');
const os = require('os');
const net = require('net');
const fs = require('fs');
const path = require('path');
const { Server } = require('socket.io');
const db = require('./database');
const ModbusManager = require('./modbusManager');
const questdb = require('./questdb');
const mqttManager = require('./mqttManager');
const FlowEngine = require('./flowEngine');

const app = express();
const server = http.createServer(app);
const io = new Server(server, {
    cors: {
        origin: "*",
        methods: ["GET", "POST", "DELETE"]
    }
});

const port = 3000;

// Redirect console logs to frontend via socket
const originalLog = console.log;
const originalError = console.error;

console.log = (...args) => {
    originalLog(...args);
    io.emit('system_log', { 
        type: 'info', 
        message: args.map(arg => typeof arg === 'object' ? JSON.stringify(arg) : arg).join(' '), 
        timestamp: new Date().toLocaleTimeString() 
    });
};

console.error = (...args) => {
    originalError(...args);
    io.emit('system_log', { 
        type: 'error', 
        message: args.map(arg => typeof arg === 'object' ? JSON.stringify(arg) : arg).join(' '), 
        timestamp: new Date().toLocaleTimeString() 
    });
};

app.use(cors());
app.use(express.json({ limit: '10mb' }));

// Setup static folder for uploads
const uploadsDir = path.join(__dirname, 'uploads');
if (!fs.existsSync(uploadsDir)) {
    fs.mkdirSync(uploadsDir);
}
app.use('/uploads', express.static(uploadsDir));

const modbusManager = new ModbusManager(io);
const flowEngine = new FlowEngine(io);
flowEngine.setModbusManager(modbusManager);

// Initialize modbus connections
modbusManager.init();

// Initialize QuestDB
questdb.init();

// Load flows into the engine
flowEngine.reload(db).catch(err => console.error('[FlowEngine] Failed to load flows:', err.message));

// Feed live sensor readings into the flow engine
io.on('connection', (socket) => {
    // No-op: sensor data is emitted to all clients including flow engine via intercept below
});

// Intercept emitted sensor_data to feed flowEngine
const originalEmit = io.emit.bind(io);
io._emit = io.emit;
io.emit = (event, ...args) => {
    if (event === 'sensor_data') {
        const msg = args[0];
        if (msg && msg.id !== undefined && msg.data) {
            flowEngine.onSensorValue(msg.id, msg.data[0]);
        }
    }
    return originalEmit(event, ...args);
};

// API Routes
app.post('/api/auth/login', (req, res) => {
    const { password } = req.body;
    db.db.get(`SELECT value FROM settings WHERE key = 'admin_password'`, [], (err, row) => {
        if (err) return res.status(500).json({ error: err.message });
        if (!row) return res.status(404).json({ error: 'Password not configured' });
        
        if (row.value === password) {
            res.json({ success: true, message: 'Login successful' });
        } else {
            res.status(401).json({ success: false, error: 'Invalid password' });
        }
    });
});

app.post('/api/auth/change-password', (req, res) => {
    const { currentPassword, newPassword } = req.body;
    db.db.get(`SELECT value FROM settings WHERE key = 'admin_password'`, [], (err, row) => {
        if (err) return res.status(500).json({ error: err.message });
        if (row && row.value !== currentPassword) {
            return res.status(401).json({ error: 'Current password incorrect' });
        }
        
        db.db.run(`UPDATE settings SET value = ? WHERE key = 'admin_password'`, [newPassword], function(err) {
            if (err) return res.status(500).json({ error: err.message });
            res.json({ message: 'Password updated successfully' });
        });
    });
});

app.get('/api/sensors', (req, res) => {
    db.getSensors((err, sensors) => {
        if (err) return res.status(500).json({ error: err.message });
        res.json(sensors);
    });
});

app.get('/api/sensors/:id/history', async (req, res) => {
    try {
        const id = parseInt(req.params.id);
        const limit = req.query.limit ? parseInt(req.query.limit) : 5000;
        const options = {
            range: req.query.range || '1h',
            start: req.query.start,
            end: req.query.end,
            limit: limit
        };
        const history = await questdb.getHistory(id, options);
        res.json(history);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

app.get('/api/config/db', (req, res) => {
    db.getDbConfig((err, config) => {
        if (err) return res.status(500).json({ error: err.message });
        res.json(config);
    });
});

app.post('/api/config/db', (req, res) => {
    const config = req.body;
    db.updateDbConfig(config, (err) => {
        if (err) return res.status(500).json({ error: err.message });
        questdb.updateConfig(config);
        mqttManager.updateConfig(config);
        res.json({ message: 'System configuration updated successfully' });
    });
});

app.get('/api/discover', async (req, res) => {
    const port = parseInt(req.query.port) || 502;
    const interfaces = os.networkInterfaces();
    let localIp = '';
    
    for (const name of Object.keys(interfaces)) {
        for (const iface of interfaces[name]) {
            if (iface.family === 'IPv4' && !iface.internal) {
                localIp = iface.address;
                break;
            }
        }
        if (localIp) break;
    }
    
    if (!localIp) return res.status(500).json({ error: 'No local network interface found' });
    
    const subnetPrefix = localIp.split('.').slice(0, 3).join('.');
    const foundIps = [];
    const scanPromises = [];
    
    // Scan .1 to .254
    for (let i = 1; i < 255; i++) {
        const targetIp = `${subnetPrefix}.${i}`;
        const promise = new Promise((resolve) => {
            const socket = new net.Socket();
            socket.setTimeout(300); // 300ms timeout
            
            socket.on('connect', () => {
                foundIps.push(targetIp);
                socket.destroy();
                resolve();
            });
            
            socket.on('timeout', () => {
                socket.destroy();
                resolve();
            });
            
            socket.on('error', () => {
                socket.destroy();
                resolve();
            });
            
            socket.connect(port, targetIp);
        });
        scanPromises.push(promise);
    }
    
    await Promise.all(scanPromises);
    res.json(foundIps);
});

app.post('/api/sensors', async (req, res) => {
    try {
        const sensorData = req.body;
        const newSensor = await modbusManager.addSensor(sensorData);
        res.status(201).json(newSensor);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

app.put('/api/sensors/:id', async (req, res) => {
    try {
        const id = parseInt(req.params.id);
        const sensorData = req.body;
        const updatedSensor = await modbusManager.updateSensor(id, sensorData);
        res.status(200).json(updatedSensor);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

app.delete('/api/sensors/:id', async (req, res) => {
    try {
        const id = parseInt(req.params.id);
        await modbusManager.removeSensor(id);
        res.status(200).json({ message: 'Sensor deleted' });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

app.post('/api/sensors/:id/toggle', async (req, res) => {
    try {
        const id = parseInt(req.params.id);
        const { active } = req.body;
        await modbusManager.toggleSensorConnection(id, active);
        res.status(200).json({ message: 'Sensor status toggled' });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// --- Sensor Write ---
app.post('/api/sensors/:id/write', async (req, res) => {
    try {
        const id = parseInt(req.params.id);
        const { type, value } = req.body; // type: 'coil' | 'register'
        if (type === 'coil') {
            const result = await modbusManager.writeCoil(id, value);
            res.json(result);
        } else if (type === 'register') {
            const result = await modbusManager.writeRegister(id, value);
            res.json(result);
        } else {
            res.status(400).json({ error: 'Invalid write type. Use coil or register.' });
        }
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// --- Flows CRUD ---
app.get('/api/flows', (req, res) => {
    db.getFlows((err, flows) => {
        if (err) return res.status(500).json({ error: err.message });
        res.json(flows);
    });
});

app.post('/api/flows', (req, res) => {
    db.addFlow(req.body, (err, id) => {
        if (err) return res.status(500).json({ error: err.message });
        flowEngine.reload(db);
        res.status(201).json({ id, ...req.body });
    });
});

app.put('/api/flows/:id', (req, res) => {
    const id = parseInt(req.params.id);
    db.updateFlow(id, req.body, (err) => {
        if (err) return res.status(500).json({ error: err.message });
        flowEngine.reload(db);
        res.json({ id, ...req.body });
    });
});

app.delete('/api/flows/:id', (req, res) => {
    const id = parseInt(req.params.id);
    db.deleteFlow(id, (err) => {
        if (err) return res.status(500).json({ error: err.message });
        flowEngine.reload(db);
        res.json({ message: 'Flow deleted' });
    });
});

app.post('/api/flows/:id/toggle', (req, res) => {
    const id = parseInt(req.params.id);
    const { enabled } = req.body;
    db.toggleFlow(id, enabled, (err) => {
        if (err) return res.status(500).json({ error: err.message });
        flowEngine.reload(db);
        res.json({ message: 'Flow toggled' });
    });
});

// --- Warnings API ---
app.get('/api/warnings', (req, res) => {
    const page = parseInt(req.query.page) || 1;
    const limit = parseInt(req.query.limit) || 25;
    const offset = (page - 1) * limit;

    const options = {
        startDate: req.query.start,
        endDate: req.query.end,
        range: req.query.range,
        limit: limit,
        offset: offset
    };

    db.getWarningsCount(options, (err, total) => {
        if (err) return res.status(500).json({ error: err.message });
        
        db.getWarnings(options, (err, warnings) => {
            if (err) return res.status(500).json({ error: err.message });
            res.json({
                data: warnings,
                total: total,
                page: page,
                limit: limit,
                totalPages: Math.ceil(total / limit)
            });
        });
    });
});

app.get('/api/warnings/active', (req, res) => {
    db.getActiveWarnings((err, warnings) => {
        if (err) return res.status(500).json({ error: err.message });
        res.json(warnings);
    });
});

app.post('/api/warnings/:id/resolve', (req, res) => {
    const id = parseInt(req.params.id);
    db.resolveWarning(id, (err, sensorId) => {
        if (err) return res.status(500).json({ error: err.message });
        
        io.emit('warning_resolved', { id });
        
        // Clear latch in ModbusManager to allow re-triggering if still out of range
        if (sensorId) {
            modbusManager.clearWarningLatch(sensorId);
        }
        
        // Add to system logs
        io.emit('system_log', {
            timestamp: new Date().toLocaleTimeString(),
            message: `Warning #${id} has been resolved`,
            type: 'success'
        });
        
        res.json({ message: 'Warning resolved' });
    });
});

// --- HMI API ---
app.get('/api/hmi/pages', (req, res) => {
    db.getHmiPages((err, pages) => {
        if (err) return res.status(500).json({ error: err.message });
        res.json(pages);
    });
});

app.post('/api/hmi/pages', (req, res) => {
    const { name } = req.body;
    console.log(`[HMI] Attempting to create page: "${name || 'New Page'}"`);
    db.addHmiPage(name || 'New Page', (err, id) => {
        if (err) {
            console.error(`[HMI] Error creating page: ${err.message}`);
            return res.status(500).json({ error: err.message });
        }
        console.log(`[HMI] Page created successfully with ID: ${id}`);
        res.status(201).json({ id, name: name || 'New Page' });
    });
});

app.put('/api/hmi/pages/:id', (req, res) => {
    const id = parseInt(req.params.id);
    db.updateHmiPage(id, req.body, (err) => {
        if (err) return res.status(500).json({ error: err.message });
        res.json({ message: 'Page updated' });
    });
});

app.delete('/api/hmi/pages/:id', (req, res) => {
    const id = parseInt(req.params.id);
    db.deleteHmiPage(id, (err) => {
        if (err) return res.status(500).json({ error: err.message });
        res.json({ message: 'Page deleted' });
    });
});

app.get('/api/hmi/:page_id?', (req, res) => {
    const pageId = req.params.page_id ? parseInt(req.params.page_id) : null;
    db.getHmiWidgets(pageId, (err, widgets) => {
        if (err) return res.status(500).json({ error: err.message });
        res.json(widgets);
    });
});

app.post('/api/hmi/:page_id?', (req, res) => {
    const pageId = req.params.page_id ? parseInt(req.params.page_id) : null;
    const widgets = req.body; // Expecting an array
    db.saveHmiWidgets(pageId, widgets, (err) => {
        if (err) return res.status(500).json({ error: err.message });
        res.json({ message: 'HMI layout saved successfully' });
    });
});

app.get('/api/hmi/background/:page_id?', (req, res) => {
    const pageId = req.params.page_id ? parseInt(req.params.page_id) : 1;
    db.db.get(`SELECT background_url FROM hmi_pages WHERE id = ?`, [pageId], (err, row) => {
        if (err) return res.status(500).json({ error: err.message });
        res.json({ url: row ? row.background_url : null });
    });
});

app.post('/api/hmi/background/:page_id?', (req, res) => {
    const pageId = req.params.page_id ? parseInt(req.params.page_id) : 1;
    const { image } = req.body;
    if (!image) return res.status(400).json({ error: 'No image provided' });

    const matches = image.match(/^data:image\/([a-zA-Z0-9]+);base64,(.+)$/);
    if (!matches || matches.length !== 3) {
        return res.status(400).json({ error: 'Invalid base64 string' });
    }

    const ext = matches[1];
    const buffer = Buffer.from(matches[2], 'base64');
    const filename = `hmi_bg_${pageId}.${ext}`;
    const filepath = path.join(uploadsDir, filename);

    try {
        fs.writeFileSync(filepath, buffer);
        db.db.run(`UPDATE hmi_pages SET background_url = ? WHERE id = ?`, [`/uploads/${filename}`, pageId], (err) => {
            if (err) return res.status(500).json({ error: err.message });
            res.json({ message: 'Background uploaded successfully', url: `/uploads/${filename}` });
        });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

io.on('connection', (socket) => {
    console.log('Frontend client connected');
    socket.on('disconnect', () => {
        console.log('Frontend client disconnected');
    });
});

server.listen(port, () => {
    console.log(`Backend server running at http://localhost:${port}`);
});
