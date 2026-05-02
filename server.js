const express = require('express');
const cors = require('cors');
const path = require('path');

const app = express();
const port = 3000;

// Middleware
app.use(cors()); // Allows frontend to communicate
app.use(express.json()); // Allows parsing of JSON bodies
app.use(express.static(path.join(__dirname))); // Serve static files from project root

// --- Mock Sensor Data Simulation ---
// In a real application, this is where you would integrate with a Modbus/RTU library
let sensorData = {
    temperature: 25.5,
    pressure: 101.3,
    status: 'OK'
};

// Simulate fetching data
app.get('/api/sensors', (req, res) => {
    // Simulate some slight variation in readings
    sensorData.temperature += (Math.random() - 0.5) * 0.5;
    sensorData.pressure += (Math.random() - 0.5) * 0.2;

    res.json({
        temperature: parseFloat(sensorData.temperature.toFixed(2)),
        pressure: parseFloat(sensorData.pressure.toFixed(2)),
        status: sensorData.status
    });
});

// Start the server
app.listen(port, () => {
    console.log(`Backend server running at http://localhost:${port}`);
    console.log('Ready to serve sensor data.');
});