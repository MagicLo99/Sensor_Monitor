const axios = require('axios');
const db = require('./database');

let config = {
    host: '192.168.1.250',
    port: '9000',
    user: 'admin',
    pass: 'quest'
};

let questdbUrl = `http://${config.host}:${config.port}/exec`;
let headers = {
    'Authorization': `Basic ${Buffer.from(`${config.user}:${config.pass}`).toString('base64')}`
};

function updateConfig(newConfig) {
    config = { ...config, ...newConfig };
    questdbUrl = `http://${config.host}:${config.port}/exec`;
    headers = {
        'Authorization': `Basic ${Buffer.from(`${config.user}:${config.pass}`).toString('base64')}`
    };
    console.log(`QuestDB config updated: ${config.host}:${config.port}`);
    
    // Re-initialize to ensure tables exist on the new database connection
    init();
}

// Initial load from database
db.getDbConfig((err, savedConfig) => {
    if (!err && Object.keys(savedConfig).length > 0) {
        updateConfig(savedConfig);
    }
});

async function executeSql(sql) {
    try {
        const response = await axios.get(questdbUrl, {
            params: { query: sql },
            headers
        });
        return response.data;
    } catch (error) {
        if (error.response) {
            console.error('QuestDB error:', error.response.data);
        } else {
            console.error('QuestDB Request failed:', error.message);
        }
        throw error;
    }
}

async function init() {
    try {
        // QuestDB syntax for creating a partitioned table
        const sql = `CREATE TABLE IF NOT EXISTS sensor_data (ts TIMESTAMP, sensor_id INT, sensor_name SYMBOL, val DOUBLE) TIMESTAMP(ts) PARTITION BY DAY;`;
        await executeSql(sql);
        console.log('QuestDB initialized successfully');
    } catch (error) {
        console.error('Failed to initialize QuestDB:', error.message);
    }
}

async function insertData(sensorId, sensorName, value) {
    if (value === null || value === undefined || isNaN(value)) return;
    
    // Escape single quotes in sensorName
    const safeName = (sensorName || 'Unknown').replace(/'/g, "''");
    
    // In QuestDB, SYSTIMESTAMP() gets the current time.
    const sql = `INSERT INTO sensor_data VALUES(SYSTIMESTAMP(), ${sensorId}, '${safeName}', ${value});`;
    
    // Fire and forget
    executeSql(sql).catch(e => { /* errors handled in executeSql */ });
}

async function getHistory(sensorId, options = {}) {
    const limit = options.limit || 5000;
    let timeFilter = "";
    
    if (options.start && options.end) {
        timeFilter = `AND ts >= '${options.start}' AND ts <= '${options.end}'`;
    } else {
        switch(options.range) {
            case '1h': timeFilter = "AND ts >= dateadd('h', -1, now())"; break;
            case '6h': timeFilter = "AND ts >= dateadd('h', -6, now())"; break;
            case '24h': timeFilter = "AND ts >= dateadd('h', -24, now())"; break;
            case '7d': timeFilter = "AND ts >= dateadd('d', -7, now())"; break;
            case 'all': timeFilter = ""; break;
            default: timeFilter = "AND ts >= dateadd('h', -1, now())"; break;
        }
    }

    const sql = `SELECT ts, val FROM sensor_data WHERE sensor_id = ${sensorId} ${timeFilter} ORDER BY ts DESC LIMIT ${limit};`;
    try {
        const result = await executeSql(sql);
        
        // QuestDB returns data in result.dataset
        if (result && result.dataset) {
            return result.dataset.map(row => ({
                timestamp: row[0], // QuestDB returns ISO8601 strings
                value: row[1]
            })).reverse(); // Reverse to have chronological order for the chart
        }
        return [];
    } catch (error) {
        console.error(`Failed to fetch history for sensor ${sensorId}:`, error.message);
        return [];
    }
}

module.exports = {
    init,
    insertData,
    getHistory,
    updateConfig
};
