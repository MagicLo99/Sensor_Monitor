const axios = require('axios');

const TDENGINE_URL = 'http://192.168.1.250:6041/rest/sql';
const USERNAME = 'root';
const PASSWORD = 'taosdata';
const AUTH_TOKEN = Buffer.from(`${USERNAME}:${PASSWORD}`).toString('base64');

const headers = {
    'Authorization': `Basic ${AUTH_TOKEN}`,
    'Content-Type': 'text/plain'
};

async function test() {
    try {
        console.log("Checking database...");
        let res = await axios.post(TDENGINE_URL, "SHOW DATABASES;", { headers });
        console.log("Databases:", JSON.stringify(res.data, null, 2));

        console.log("\nChecking tables...");
        res = await axios.post(TDENGINE_URL, "SHOW sensor_db.STABLES;", { headers });
        console.log("Stables:", JSON.stringify(res.data, null, 2));

        console.log("\nChecking data...");
        res = await axios.post(TDENGINE_URL, "SELECT * FROM sensor_db.sensor_data LIMIT 5;", { headers });
        console.log("Data:", JSON.stringify(res.data, null, 2));
    } catch (e) {
        if (e.response) {
            console.error("HTTP Error:", e.response.status, JSON.stringify(e.response.data));
        } else {
            console.error("Error:", e.message);
        }
    }
}

test();
