const mqtt = require('mqtt');
const db = require('./database');

let client = null;
let config = {
    mqtt_host: '',
    mqtt_port: '1883',
    mqtt_user: '',
    mqtt_pass: '',
    mqtt_topic: 'sensors'
};
let isConnecting = false;

let io = null;

function init(socketIo) {
    io = socketIo;
    db.getDbConfig((err, savedConfig) => {
        if (!err) {
            updateConfig(savedConfig);
        }
    });
}

function updateConfig(newConfig) {
    let changed = false;
    Object.keys(newConfig).forEach(key => {
        if (key.startsWith('mqtt_') && newConfig[key] !== config[key]) {
            config[key] = newConfig[key];
            changed = true;
        }
    });

    if (changed && config.mqtt_host) {
        connect();
    } else if (changed && !config.mqtt_host && client) {
        client.end();
        client = null;
        console.log('MQTT Host cleared, disconnected.');
    }
}

function connect() {
    if (isConnecting) return;
    if (client) {
        client.end();
    }

    const brokerUrl = `mqtt://${config.mqtt_host}:${config.mqtt_port}`;
    console.log(`Connecting to MQTT Broker: ${brokerUrl}`);
    
    isConnecting = true;
    
    const options = {
        reconnectPeriod: 5000,
        connectTimeout: 30 * 1000,
    };

    if (config.mqtt_user) options.username = config.mqtt_user;
    if (config.mqtt_pass) options.password = config.mqtt_pass;

    try {
        client = mqtt.connect(brokerUrl, options);

        client.on('connect', () => {
            console.log('Connected to MQTT Broker successfully');
            isConnecting = false;
        });

        client.on('error', (err) => {
            console.error('MQTT Connection Error:', err.message);
            if (io) {
                io.emit('system_log', {
                    timestamp: new Date().toLocaleTimeString(),
                    message: `[MQTT] Connection Error: ${err.message}`,
                    type: 'error'
                });
            }
            isConnecting = false;
        });

        client.on('close', () => {
            // console.log('MQTT Connection closed');
            isConnecting = false;
        });
    } catch (err) {
        console.error('Failed to initialize MQTT client:', err.message);
        if (io) {
            io.emit('system_log', {
                timestamp: new Date().toLocaleTimeString(),
                message: `[MQTT] Init Failed: ${err.message}`,
                type: 'error'
            });
        }
        isConnecting = false;
    }
}

function publishSensorData(sensorName, value, unit) {
    if (!client || !client.connected) return;

    const baseTopic = config.mqtt_topic || 'sensors';
    const topic = `${baseTopic}/${sensorName.replace(/\s+/g, '_').toLowerCase()}`;
    
    const payload = JSON.stringify({
        value: value,
        unit: unit,
        timestamp: new Date().toISOString()
    });

    client.publish(topic, payload, { qos: 0, retain: true }, (err) => {
        if (err) {
            console.error(`Failed to publish to MQTT topic ${topic}:`, err.message);
            if (io) {
                io.emit('system_log', {
                    timestamp: new Date().toLocaleTimeString(),
                    message: `[MQTT] Publish Failed for ${sensorName}: ${err.message}`,
                    type: 'error'
                });
            }
        }
    });
}

module.exports = {
    init,
    updateConfig,
    publishSensorData
};
