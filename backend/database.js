const sqlite3 = require('sqlite3').verbose();
const path = require('path');

const dbPath = path.resolve(__dirname, 'sensors.db');

const db = new sqlite3.Database(dbPath, (err) => {
    if (err) {
        console.error('Error opening database', err.message);
    } else {
        console.log('Connected to the SQLite database.');
        
        // Enable foreign keys
        db.run('PRAGMA foreign_keys = ON');

        // Create table for sensor configurations
        db.run(`CREATE TABLE IF NOT EXISTS sensors (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            name TEXT NOT NULL,
            protocol TEXT NOT NULL, -- 'TCP' or 'RTU'
            ip TEXT,
            port INTEGER,
            comPort TEXT,
            baudRate INTEGER,
            slaveId INTEGER NOT NULL,
            registerAddress INTEGER NOT NULL,
            registerCount INTEGER NOT NULL,
            registerType TEXT NOT NULL, -- 'holding' or 'input'
            status TEXT DEFAULT 'disconnected',
            dataType TEXT DEFAULT 'Int16',
            multiplier REAL DEFAULT 1.0,
            unit TEXT DEFAULT '',
            refreshRate INTEGER DEFAULT 1000,
            isOneBased INTEGER DEFAULT 0,
            isActive INTEGER DEFAULT 1,
            formula TEXT,
            ucl REAL,
            lcl REAL
        )`, (err) => {
            if (!err) {
                // Try adding columns for existing databases
                db.run(`ALTER TABLE sensors ADD COLUMN dataType TEXT DEFAULT 'Int16'`, () => {});
                db.run(`ALTER TABLE sensors ADD COLUMN multiplier REAL DEFAULT '1.0'`, () => {});
                db.run(`ALTER TABLE sensors ADD COLUMN unit TEXT DEFAULT ''`, () => {});
                db.run(`ALTER TABLE sensors ADD COLUMN refreshRate INTEGER DEFAULT 1000`, () => {});
                db.run(`ALTER TABLE sensors ADD COLUMN isOneBased INTEGER DEFAULT 0`, () => {});
                db.run(`ALTER TABLE sensors ADD COLUMN isActive INTEGER DEFAULT 1`, () => {});
                db.run(`ALTER TABLE sensors ADD COLUMN formula TEXT`, () => {});
                db.run(`ALTER TABLE sensors ADD COLUMN ucl REAL`, () => {});
                db.run(`ALTER TABLE sensors ADD COLUMN lcl REAL`, () => {});
                db.run(`ALTER TABLE sensors ADD COLUMN remedial_action TEXT`, () => {});
            }
        });

        // Create table for warnings/alerts history
        db.run(`CREATE TABLE IF NOT EXISTS warnings (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            sensor_id INTEGER NOT NULL,
            sensor_name TEXT NOT NULL,
            value REAL NOT NULL,
            ucl REAL,
            lcl REAL,
            timestamp TEXT DEFAULT (datetime('now', 'localtime')),
            message TEXT,
            remedial_action TEXT,
            status TEXT DEFAULT 'active' -- 'active' or 'resolved'
        )`, () => {
            // Check if status column exists (for older versions)
            db.run(`ALTER TABLE warnings ADD COLUMN status TEXT DEFAULT 'active'`, () => {});
        });

        // Create table for general settings
        db.run(`CREATE TABLE IF NOT EXISTS settings (
            key TEXT PRIMARY KEY,
            value TEXT
        )`, (err) => {
            if (!err) {
                // Initialize default settings
                const defaults = [
                    ['questdb_host', ''],
                    ['questdb_port', '9000'],
                    ['questdb_user', 'admin'],
                    ['questdb_pass', 'quest'],
                    ['mqtt_host', ''],
                    ['mqtt_port', '1883'],
                    ['mqtt_user', ''],
                    ['mqtt_pass', ''],
                    ['mqtt_topic', 'sensors'],
                    ['admin_password', '123456']
                ];
                
                defaults.forEach(([key, val]) => {
                    db.run(`INSERT OR IGNORE INTO settings (key, value) VALUES (?, ?)`, [key, val]);
                });

                // Clear legacy default IP if it exists
                db.run(`UPDATE settings SET value = NULL WHERE key = 'questdb_host' AND value = '192.168.1.250'`);
            }
        });

        // Use serialize to ensure tables are created in correct order
        db.serialize(() => {
            // Create table for automation flows
            db.run(`CREATE TABLE IF NOT EXISTS flows (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                name TEXT NOT NULL,
                enabled INTEGER DEFAULT 1,
                trigger_sensor_id INTEGER,
                condition_operator TEXT,
                condition_value REAL,
                action_sensor_id INTEGER NOT NULL,
                action_type TEXT NOT NULL,
                action_value REAL NOT NULL,
                last_triggered TEXT,
                description TEXT,
                conditions_json TEXT,
                logic_operator TEXT DEFAULT 'AND'
            )`, () => {
                // Add new columns if upgrading from old schema
                db.run(`ALTER TABLE flows ADD COLUMN conditions_json TEXT`, () => {});
                db.run(`ALTER TABLE flows ADD COLUMN logic_operator TEXT DEFAULT 'AND'`, () => {});
            });

            // Create table for HMI pages
            db.run(`CREATE TABLE IF NOT EXISTS hmi_pages (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                name TEXT NOT NULL,
                background_url TEXT
            )`, (err) => {
                if (!err) {
                    // Check if we need to create a default page
                    db.get(`SELECT COUNT(*) as count FROM hmi_pages`, (err, row) => {
                        if (row && row.count === 0) {
                            db.get(`SELECT value FROM settings WHERE key = 'hmi_background'`, (err, settingRow) => {
                                const bg = settingRow ? settingRow.value : null;
                                db.run(`INSERT INTO hmi_pages (name, background_url) VALUES (?, ?)`, ['Default Page', bg]);
                            });
                        }
                    });
                }
            });

            // Create table for HMI widgets
            db.run(`CREATE TABLE IF NOT EXISTS hmi_widgets (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                page_id INTEGER DEFAULT 1,
                sensor_id INTEGER,
                type TEXT NOT NULL, -- 'value', 'label', 'indicator', 'gauge'
                x REAL NOT NULL,
                y REAL NOT NULL,
                w REAL,
                h REAL,
                label_text TEXT,
                settings_json TEXT, -- Store color, font size, etc.
                FOREIGN KEY (page_id) REFERENCES hmi_pages(id) ON DELETE CASCADE
            )`, () => {
                // Migration: Add page_id if it doesn't exist
                db.run(`ALTER TABLE hmi_widgets ADD COLUMN page_id INTEGER DEFAULT 1`, () => {});
            });
        });
    }
});

function getSensors(callback) {
    db.all(`SELECT * FROM sensors`, [], (err, rows) => {
        if (err) {
            callback(err, null);
            return;
        }
        callback(null, rows);
    });
}

function addSensor(sensor, callback) {
    const sql = `INSERT INTO sensors 
                 (name, protocol, ip, port, comPort, baudRate, slaveId, registerAddress, registerCount, registerType, dataType, multiplier, unit, refreshRate, isOneBased, isActive, formula, ucl, lcl, remedial_action)
                 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`;
    const params = [
        sensor.name, 
        sensor.protocol, 
        sensor.ip, 
        sensor.port, 
        sensor.comPort, 
        sensor.baudRate, 
        sensor.slaveId, 
        sensor.registerAddress, 
        sensor.registerCount,
        sensor.registerType,
        sensor.dataType || 'Int16',
        sensor.multiplier || 1.0,
        sensor.unit || '',
        sensor.refreshRate || 1000,
        sensor.isOneBased ? 1 : 0,
        sensor.isActive === false ? 0 : 1,
        sensor.formula || '',
        sensor.ucl !== undefined ? sensor.ucl : null,
        sensor.lcl !== undefined ? sensor.lcl : null,
        sensor.remedial_action || ''
    ];
    
    db.run(sql, params, function(err) {
        if (err) {
            callback(err, null);
            return;
        }
        callback(null, this.lastID);
    });
}

function deleteSensor(id, callback) {
    db.run(`DELETE FROM sensors WHERE id = ?`, id, function(err) {
        callback(err, this.changes);
    });
}

function updateSensor(id, sensor, callback) {
    const sql = `UPDATE sensors SET 
                 name = ?, protocol = ?, ip = ?, port = ?, comPort = ?, baudRate = ?, slaveId = ?, registerAddress = ?, registerCount = ?, registerType = ?, dataType = ?, multiplier = ?, unit = ?, refreshRate = ?, isOneBased = ?, isActive = ?, formula = ?, ucl = ?, lcl = ?, remedial_action = ?
                 WHERE id = ?`;
    const params = [
        sensor.name, 
        sensor.protocol, 
        sensor.ip, 
        sensor.port, 
        sensor.comPort, 
        sensor.baudRate, 
        sensor.slaveId, 
        sensor.registerAddress, 
        sensor.registerCount,
        sensor.registerType,
        sensor.dataType || 'Int16',
        sensor.multiplier || 1.0,
        sensor.unit || '',
        sensor.refreshRate || 1000,
        sensor.isOneBased ? 1 : 0,
        sensor.isActive === false ? 0 : 1,
        sensor.formula || '',
        sensor.ucl !== undefined ? sensor.ucl : null,
        sensor.lcl !== undefined ? sensor.lcl : null,
        sensor.remedial_action || '',
        id
    ];
    
    db.run(sql, params, function(err) {
        callback(err, this.changes);
    });
}

function updateSensorStatus(id, status) {
    db.run(`UPDATE sensors SET status = ? WHERE id = ?`, [status, id], (err) => {
        if (err) console.error('Error updating status:', err.message);
    });
}

function toggleSensorActive(id, isActive, callback) {
    db.run(`UPDATE sensors SET isActive = ? WHERE id = ?`, [isActive ? 1 : 0, id], function(err) {
        callback(err, this.changes);
    });
}

function getDbConfig(callback) {
    db.all(`SELECT * FROM settings WHERE key LIKE 'questdb_%' OR key LIKE 'mqtt_%' OR key = 'admin_password'`, [], (err, rows) => {
        if (err) return callback(err);
        const config = {};
        rows.forEach(row => {
            let key = row.key;
            if (row.key.startsWith('questdb_')) key = row.key.replace('questdb_', 'questdb_'); // Keep prefix for clarity if we want
            // Actually let's keep prefixes to avoid collision in the state
            config[row.key] = row.value;
        });
        callback(null, config);
    });
}

function updateDbConfig(config, callback) {
    const queries = Object.entries(config).map(([key, val]) => {
        return new Promise((resolve, reject) => {
            db.run(`UPDATE settings SET value = ? WHERE key = ?`, [val, key], function(err) {
                if (err) reject(err);
                else resolve();
            });
        });
    });

    Promise.all(queries)
        .then(() => callback(null))
        .catch(err => callback(err));
}

function getFlows(callback) {
    db.all(`SELECT * FROM flows ORDER BY id ASC`, [], (err, rows) => {
        if (err) return callback(err);
        callback(null, rows);
    });
}

function addFlow(flow, callback) {
    const sql = `INSERT INTO flows (name, enabled, trigger_sensor_id, condition_operator, condition_value, action_sensor_id, action_type, action_value, description, conditions_json, logic_operator)
                 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`;
    const conditions = flow.conditions || [];
    // Backward compat: also fill legacy columns from first condition
    const firstCond = conditions[0] || {};
    db.run(sql, [
        flow.name,
        flow.enabled !== false ? 1 : 0,
        firstCond.sensor_id || flow.trigger_sensor_id || null,
        firstCond.operator || flow.condition_operator || null,
        firstCond.value !== undefined ? firstCond.value : (flow.condition_value || null),
        flow.action_sensor_id,
        flow.action_type,
        flow.action_value,
        flow.description || '',
        JSON.stringify(conditions),
        flow.logic_operator || 'AND'
    ], function(err) {
        if (err) return callback(err);
        callback(null, this.lastID);
    });
}

function updateFlow(id, flow, callback) {
    const sql = `UPDATE flows SET name=?, enabled=?, trigger_sensor_id=?, condition_operator=?, condition_value=?, action_sensor_id=?, action_type=?, action_value=?, description=?, conditions_json=?, logic_operator=? WHERE id=?`;
    const conditions = flow.conditions || [];
    const firstCond = conditions[0] || {};
    db.run(sql, [
        flow.name,
        flow.enabled !== false ? 1 : 0,
        firstCond.sensor_id || flow.trigger_sensor_id || null,
        firstCond.operator || flow.condition_operator || null,
        firstCond.value !== undefined ? firstCond.value : (flow.condition_value || null),
        flow.action_sensor_id,
        flow.action_type,
        flow.action_value,
        flow.description || '',
        JSON.stringify(conditions),
        flow.logic_operator || 'AND',
        id
    ], function(err) {
        callback(err, this.changes);
    });
}

function deleteFlow(id, callback) {
    db.run(`DELETE FROM flows WHERE id = ?`, id, function(err) {
        callback(err, this.changes);
    });
}

function toggleFlow(id, enabled, callback) {
    db.run(`UPDATE flows SET enabled = ? WHERE id = ?`, [enabled ? 1 : 0, id], function(err) {
        callback(err, this.changes);
    });
}

// --- Warnings Functions ---

function getWarnings(options = {}, callback) {
    let sql = `SELECT * FROM warnings`;
    const params = [];
    const conditions = [];

    if (options.range && options.range !== 'all') {
        let interval = '-24 hours';
        if (options.range === '1h') interval = '-1 hour';
        else if (options.range === '6h') interval = '-6 hours';
        else if (options.range === '24h') interval = '-24 hours';
        else if (options.range === '7d') interval = '-7 days';
        
        conditions.push(`timestamp >= datetime('now', 'localtime', ?)`);
        params.push(interval);
    } else if (options.startDate && options.endDate) {
        conditions.push(`timestamp BETWEEN ? AND ?`);
        params.push(options.startDate, options.endDate);
    } else if (options.startDate) {
        conditions.push(`timestamp >= ?`);
        params.push(options.startDate);
    } else if (options.endDate) {
        conditions.push(`timestamp <= ?`);
        params.push(options.endDate);
    }

    if (conditions.length > 0) {
        sql += ` WHERE ` + conditions.join(' AND ');
    }

    sql += ` ORDER BY timestamp DESC`;
    
    if (options.limit) {
        sql += ` LIMIT ?`;
        params.push(options.limit);
        
        if (options.offset !== undefined) {
            sql += ` OFFSET ?`;
            params.push(options.offset);
        }
    } else {
        sql += ` LIMIT 500`;
    }

    console.log('[Debug] getWarnings SQL:', sql, 'Params:', JSON.stringify(params));
    db.all(sql, params, (err, rows) => {
        if (err) console.error('[Debug] getWarnings Error:', err);
        else console.log('[Debug] getWarnings Rows:', rows.length);
        callback(err, rows);
    });
}

function getWarningsCount(options = {}, callback) {
    let sql = `SELECT COUNT(*) as count FROM warnings`;
    const params = [];
    const conditions = [];

    if (options.range && options.range !== 'all') {
        let interval = '-24 hours';
        if (options.range === '1h') interval = '-1 hour';
        else if (options.range === '6h') interval = '-6 hours';
        else if (options.range === '24h') interval = '-24 hours';
        else if (options.range === '7d') interval = '-7 days';
        
        conditions.push(`timestamp >= datetime('now', 'localtime', ?)`);
        params.push(interval);
    } else if (options.startDate && options.endDate) {
        conditions.push(`timestamp BETWEEN ? AND ?`);
        params.push(options.startDate, options.endDate);
    } else if (options.startDate) {
        conditions.push(`timestamp >= ?`);
        params.push(options.startDate);
    } else if (options.endDate) {
        conditions.push(`timestamp <= ?`);
        params.push(options.endDate);
    }

    if (conditions.length > 0) {
        sql += ` WHERE ` + conditions.join(' AND ');
    }

    console.log('[Debug] getWarningsCount SQL:', sql, 'Params:', JSON.stringify(params));
    db.get(sql, params, (err, row) => {
        if (err) console.error('[Debug] getWarningsCount Error:', err);
        else console.log('[Debug] getWarningsCount Result:', row ? row.count : 0);
        callback(err, row ? row.count : 0);
    });
}

function getActiveWarnings(callback) {
    db.all(`SELECT * FROM warnings WHERE status = 'active' ORDER BY timestamp DESC`, [], (err, rows) => {
        callback(err, rows);
    });
}

function addWarning(warning, callback) {
    const sql = `INSERT INTO warnings (sensor_id, sensor_name, value, ucl, lcl, message, remedial_action, status)
                 VALUES (?, ?, ?, ?, ?, ?, ?, 'active')`;
    const params = [
        warning.sensor_id,
        warning.sensor_name,
        warning.value,
        warning.ucl,
        warning.lcl,
        warning.message,
        warning.remedial_action
    ];
    db.run(sql, params, function(err) {
        if (callback) callback(err, this ? this.lastID : null);
    });
}

function resolveWarning(id, callback) {
    db.get(`SELECT sensor_id FROM warnings WHERE id = ?`, [id], (err, row) => {
        if (err || !row) return callback(err || new Error('Warning not found'));
        const sensorId = row.sensor_id;
        db.run(`UPDATE warnings SET status = 'resolved' WHERE id = ?`, [id], function(err) {
            if (callback) callback(err, sensorId);
        });
    });
}

function resolveAllWarningsForSensor(sensorId, callback) {
    db.run(`UPDATE warnings SET status = 'resolved' WHERE sensor_id = ? AND status = 'active'`, [sensorId], function(err) {
        if (callback) callback(err, this ? this.changes : null);
    });
}

function getHmiPages(callback) {
    db.all(`SELECT * FROM hmi_pages`, [], (err, rows) => {
        callback(err, rows);
    });
}

function addHmiPage(name, callback) {
    db.run(`INSERT INTO hmi_pages (name) VALUES (?)`, [name], function(err) {
        callback(err, this ? this.lastID : null);
    });
}

function updateHmiPage(id, page, callback) {
    const sql = `UPDATE hmi_pages SET name = ?, background_url = ? WHERE id = ?`;
    db.run(sql, [page.name, page.background_url, id], function(err) {
        callback(err, this ? this.changes : null);
    });
}

function deleteHmiPage(id, callback) {
    db.serialize(() => {
        db.run(`DELETE FROM hmi_widgets WHERE page_id = ?`, [id]);
        db.run(`DELETE FROM hmi_pages WHERE id = ?`, [id], function(err) {
            callback(err, this ? this.changes : null);
        });
    });
}

function getHmiWidgets(pageId, callback) {
    const pid = pageId || 1;
    db.all(`SELECT * FROM hmi_widgets WHERE page_id = ?`, [pid], (err, rows) => {
        callback(err, rows);
    });
}

function saveHmiWidgets(pageId, widgets, callback) {
    const pid = pageId || 1;
    // We clear and re-save for simplicity in layout management
    db.run(`DELETE FROM hmi_widgets WHERE page_id = ?`, [pid], (err) => {
        if (err) return callback(err);
        
        if (widgets.length === 0) return callback(null);
        
        const placeholder = widgets.map(() => '(?, ?, ?, ?, ?, ?, ?, ?, ?)').join(', ');
        const sql = `INSERT INTO hmi_widgets (page_id, sensor_id, type, x, y, w, h, label_text, settings_json) VALUES ${placeholder}`;
        const params = [];
        widgets.forEach(w => {
            params.push(pid, w.sensor_id, w.type, w.x, w.y, w.w, w.h, w.label_text, w.settings_json);
        });
        
        db.run(sql, params, function(err) {
            callback(err);
        });
    });
}

module.exports = {
    db,
    getSensors,
    addSensor,
    deleteSensor,
    updateSensor,
    updateSensorStatus,
    toggleSensorActive,
    getDbConfig,
    updateDbConfig,
    getFlows,
    addFlow,
    updateFlow,
    deleteFlow,
    toggleFlow,
    getWarnings,
    getActiveWarnings,
    addWarning,
    resolveWarning,
    resolveAllWarningsForSensor,
    getWarningsCount,
    getHmiPages,
    addHmiPage,
    updateHmiPage,
    deleteHmiPage,
    getHmiWidgets,
    saveHmiWidgets
};
