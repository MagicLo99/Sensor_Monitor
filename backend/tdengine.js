const axios = require('axios');

const TDENGINE_URL = 'http://192.168.1.250:6041/rest/sql';
const USERNAME = 'root';
const PASSWORD = 'taosdata';
const AUTH_TOKEN = Buffer.from(`${USERNAME}:${PASSWORD}`).toString('base64');

const headers = {
    'Authorization': `Basic ${AUTH_TOKEN}`,
    'Content-Type': 'text/plain'
};

async function executeSql(sql) {
    try {
        const response = await axios.post(TDENGINE_URL, sql, { headers });
        if (response.data && response.data.code !== 0) {
            console.error('TDengine error:', response.data.desc);
        }
        return response.data;
    } catch (error) {
        console.error('TDengine Request failed:', error.message);
        throw error;
    }
}

async function init() {
    try {
        await executeSql('CREATE DATABASE IF NOT EXISTS sensor_db KEEP 3650;');
        await executeSql('CREATE STABLE IF NOT EXISTS sensor_db.sensor_data (ts timestamp, val double) TAGS (sensor_id int, sensor_name nchar(64));');
        console.log('TDengine initialized successfully');
    } catch (error) {
        console.error('Failed to initialize TDengine:', error.message);
    }
}

async function insertData(sensorId, sensorName, value) {
    if (value === null || value === undefined || isNaN(value)) return;
    
    // Escape single quotes in sensorName
    const safeName = (sensorName || 'Unknown').replace(/'/g, "''");
    const sql = `INSERT INTO sensor_db.s_${sensorId} USING sensor_db.sensor_data TAGS (${sensorId}, '${safeName}') VALUES (NOW, ${value});`;
    
    // Fire and forget
    executeSql(sql).catch(e => { /* errors handled in executeSql */ });
}

async function getHistory(sensorId, limit = 1000) {
    const sql = `SELECT ts, val FROM sensor_db.sensor_data WHERE sensor_id = ${sensorId} ORDER BY ts DESC LIMIT ${limit};`;
    try {
        const result = await executeSql(sql);
        
        // Parse result from TDengine JSON format
        // TDengine 2.x returns result.data, TDengine 3.x returns result.data as well for REST
        if (result && result.data) {
            return result.data.map(row => ({
                timestamp: new Date(row[0]).toISOString(),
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
    getHistory
};
