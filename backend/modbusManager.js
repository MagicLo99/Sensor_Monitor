const ModbusRTU = require("modbus-serial");
const db = require('./database');
const questdb = require('./questdb');
const mqttManager = require('./mqttManager');

class ModbusManager {
    constructor(io) {
        this.io = io;
        this.clients = {}; // Map of sensor ID to client instance
        this.rtuClients = {}; // Map of comPort to shared client instance
        this.rtuRefCount = {}; // Map of comPort to number of sensors using it
        this.intervals = {}; // Map of sensor ID to setInterval timer
        this.failCount = {}; // Map of sensor ID to consecutive failure count
        this.activeWarnings = {}; // Map of sensor ID to true if an active warning is logged

        // Initialize QuestDB
        questdb.init();
        // Initialize MQTT
        mqttManager.init(this.io);
    }

    async init() {
        // Initialize active warnings latch from DB
        db.getActiveWarnings((err, warnings) => {
            if (!err) {
                warnings.forEach(w => {
                    this.activeWarnings[w.sensor_id] = true;
                });
                console.log(`[ModbusManager] Resumed ${Object.keys(this.activeWarnings).length} active warning latch(es).`);
            }
        });

        db.getSensors(async (err, sensors) => {
            if (err) {
                console.error("Failed to load sensors from DB:", err);
                return;
            }

            const active   = sensors.filter(s => s.isActive === 1 || s.isActive === true);
            const inactive = sensors.filter(s => !(s.isActive === 1 || s.isActive === true));

            inactive.forEach(sensor => {
                console.log(`Sensor ID ${sensor.id} (${sensor.name}) is inactive, skipping.`);
                db.updateSensorStatus(sensor.id, 'disconnected');
            });

            const tcpSensors = active.filter(s => s.protocol === 'TCP');
            const rtuSensors = active.filter(s => s.protocol === 'RTU');

            // TCP: connect all in parallel (independent sockets)
            await Promise.allSettled(tcpSensors.map(s => this.connectAndPoll(s)));

            // RTU: group by COM port, connect each group SEQUENTIALLY
            // to avoid "Access denied" race on the same serial port
            const rtuByPort = {};
            rtuSensors.forEach(s => {
                if (!rtuByPort[s.comPort]) rtuByPort[s.comPort] = [];
                rtuByPort[s.comPort].push(s);
            });

            for (const [port, portSensors] of Object.entries(rtuByPort)) {
                for (const sensor of portSensors) {
                    await this.connectAndPoll(sensor);
                    // Small stabilization delay between slaves on the same port
                    await new Promise(r => setTimeout(r, 500));
                }
            }
        });
    }

    async connectAndPoll(sensor) {
        let client;

        try {
            if (sensor.protocol === 'TCP') {
                client = new ModbusRTU();
                client.setID(sensor.slaveId);
                client.setTimeout(2000);
                await client.connectTCP(sensor.ip, { port: sensor.port });
                console.log(`Connected to Modbus TCP sensor ID ${sensor.id} at ${sensor.ip}:${sensor.port}`);
                this.clients[sensor.id] = client;
            } else if (sensor.protocol === 'RTU') {
                const port = sensor.comPort;
                if (!this.rtuClients[port] || !this.rtuClients[port].isOpen) {
                    client = new ModbusRTU();
                    client.setTimeout(2000);
                    await client.connectRTUBuffered(port, { baudRate: sensor.baudRate });
                    console.log(`Connected to Modbus RTU Port ${port}`);
                    this.rtuClients[port] = client;
                    this.rtuRefCount[port] = 0;
                }
                
                client = this.rtuClients[port];
                this.rtuRefCount[port]++;
                this.clients[sensor.id] = client;
                console.log(`Sensor ID ${sensor.id} (Slave ${sensor.slaveId}) attached to RTU Port ${port}`);
            }
            
            db.updateSensorStatus(sensor.id, 'connected');
            this.io.emit('sensor_status', { id: sensor.id, status: 'connected' });
            this.failCount[sensor.id] = 0;

            // Start polling
            this.intervals[sensor.id] = setInterval(() => {
                this.poll(sensor);
            }, sensor.refreshRate || 1000);

        } catch (e) {
            console.error(`Failed to connect to sensor ID ${sensor.id}:`, e.message);
            db.updateSensorStatus(sensor.id, 'error');
            this.io.emit('sensor_status', { id: sensor.id, status: 'error', error: e.message });
        }
    }

    async poll(sensor) {
        const client = this.clients[sensor.id];
        
        if (!client || !client.isOpen) {
            this.handlePollError(sensor, "Client not found or connection closed");
            return;
        }

        try {
            // Set slave ID right before request (crucial for shared RTU ports)
            client.setID(sensor.slaveId);

            // Handle 1-based indexing (PLC style)
            const protocolAddress = sensor.isOneBased ? sensor.registerAddress - 1 : sensor.registerAddress;
            const count = sensor.registerCount;

            if (protocolAddress < 0) {
                throw new Error(`Invalid address ${sensor.registerAddress} with 1-based indexing`);
            }

            let data;
            if (sensor.registerType === 'holding') {
                data = await client.readHoldingRegisters(protocolAddress, count);
            } else if (sensor.registerType === 'input') {
                data = await client.readInputRegisters(protocolAddress, count);
            } else if (sensor.registerType === 'coil') {
                data = await client.readCoils(protocolAddress, count);
            } else if (sensor.registerType === 'discrete') {
                data = await client.readDiscreteInputs(protocolAddress, count);
            }
            
            // On successful read, reset failure count and ensure status is 'connected'
            if ((this.failCount[sensor.id] || 0) > 0) {
                console.log(`Sensor ID ${sensor.id} recovered after ${this.failCount[sensor.id]} failures.`);
                this.failCount[sensor.id] = 0;
                db.updateSensorStatus(sensor.id, 'connected');
                this.io.emit('sensor_status', { id: sensor.id, status: 'connected' });
            }

            let finalValue;
            // ... (keep the rest of the parsing logic)
            if (sensor.registerType === 'coil' || sensor.registerType === 'discrete') {
                finalValue = data.data[0]; 
            } else {
                let parsedValue = 0;
                const buffer = data.buffer;
                const dataType = sensor.dataType || 'Int16';
                const multiplier = sensor.multiplier || 1.0;

                if (buffer && buffer.length >= 2) {
                    if (dataType === 'Int16') {
                        parsedValue = buffer.readInt16BE(0);
                    } else if (dataType === 'UInt16') {
                        parsedValue = buffer.readUInt16BE(0);
                    } else if (dataType === 'Int32' && buffer.length >= 4) {
                        parsedValue = buffer.readInt32BE(0);
                    } else if (dataType === 'UInt32' && buffer.length >= 4) {
                        parsedValue = buffer.readUInt32BE(0);
                    } else if (dataType === 'Float32' && buffer.length >= 4) {
                        parsedValue = buffer.readFloatBE(0);
                    } else {
                        parsedValue = data.data[0];
                    }
                } else {
                    parsedValue = data.data ? data.data[0] : 0;
                }

                if (sensor.formula) {
                    try {
                        const formulaFunc = new Function('x', `return ${sensor.formula}`);
                        finalValue = formulaFunc(parsedValue);
                    } catch (e) {
                        console.error(`Formula error for sensor ${sensor.id}:`, e.message);
                        finalValue = parsedValue * (sensor.multiplier || 1.0);
                    }
                } else {
                    finalValue = parsedValue * (sensor.multiplier || 1.0);
                }

                finalValue = Number(finalValue.toFixed(4));
            }
            
            this.io.emit('sensor_data', {
                id: sensor.id,
                data: [finalValue],
                timestamp: new Date().toISOString()
            });

            // Store in QuestDB
            questdb.insertData(sensor.id, sensor.name, finalValue);

            // Publish to MQTT
            mqttManager.publishSensorData(sensor.name, finalValue, sensor.unit);

            // Check UCL/LCL Limits
            this.checkLimits(sensor, finalValue);

        } catch (e) {
            this.handlePollError(sensor, e.message);
        }
    }

    handlePollError(sensor, errorMessage) {
        const id = sensor.id;
        this.failCount[id] = (this.failCount[id] || 0) + 1;
        
        if (this.failCount[id] === 3) {
            console.error(`Sensor ID ${id} (${sensor.name}) marked as disconnected after 3 failures: ${errorMessage}`);
            db.updateSensorStatus(id, 'disconnected');
            this.io.emit('sensor_status', { id, status: 'disconnected', error: errorMessage });
        } else if (this.failCount[id] < 3) {
            console.warn(`Polling error for sensor ID ${id} (Attempt ${this.failCount[id]}): ${errorMessage}`);
            // Emit warning status for yellow light
            this.io.emit('sensor_status', { id, status: 'warning', error: errorMessage });
        }

        // Auto-retry connection every 10 failures (approx every 10s if refresh rate is 1s)
        if (this.failCount[id] % 10 === 0) {
            console.log(`[Auto-Retry] Attempting to reconnect sensor ID ${id} (${sensor.name})...`);
            this.reconnect(sensor);
        }
    }

    async reconnect(sensor) {
        // Clear existing state
        if (this.intervals[sensor.id]) {
            clearInterval(this.intervals[sensor.id]);
            delete this.intervals[sensor.id];
        }
        
        // Don't close the shared RTU client if others are using it, 
        // but we need to re-initialize the poll.
        // Actually, connectAndPoll handles creating/reusing clients.
        this.connectAndPoll(sensor);
    }

    checkLimits(sensor, value) {
        // Parse limits and treat empty strings as null
        const ucl = (sensor.ucl !== null && sensor.ucl !== undefined && sensor.ucl !== '') ? parseFloat(sensor.ucl) : null;
        const lcl = (sensor.lcl !== null && sensor.lcl !== undefined && sensor.lcl !== '') ? parseFloat(sensor.lcl) : null;
        
        let isOutOfRange = false;
        let message = '';

        if (ucl !== null && !isNaN(ucl) && value > ucl) {
            isOutOfRange = true;
            message = `Value ${value} exceeded Upper Control Limit (${ucl})`;
        } else if (lcl !== null && !isNaN(lcl) && value < lcl) {
            isOutOfRange = true;
            message = `Value ${value} dropped below Lower Control Limit (${lcl})`;
        }

        if (isOutOfRange) {
            // Only log if not already in warning state to avoid spam
            if (!this.activeWarnings[sensor.id]) {
                this.activeWarnings[sensor.id] = true;
                
                const warningData = {
                    sensor_id: sensor.id,
                    sensor_name: sensor.name,
                    value: value,
                    ucl: ucl,
                    lcl: lcl,
                    message: message,
                    remedial_action: sensor.remedial_action || 'No remedial action specified.'
                };

                db.addWarning(warningData, (err, id) => {
                    if (!err) {
                        warningData.id = id;
                        warningData.timestamp = new Date().toISOString();
                        warningData.status = 'active';
                        this.io.emit('new_warning', warningData);
                        
                        // Emit to system logs for cumulative display
                        this.io.emit('system_log', {
                            timestamp: new Date().toLocaleTimeString(),
                            message: `[ALERT] ${sensor.name}: ${message}`,
                            type: 'error'
                        });
                        
                        console.log(`[Warning] Sensor ${sensor.name} (ID: ${sensor.id}): ${message}`);
                    }
                });
            }
        } else {
            // If back in range, clear the active warning state
            if (this.activeWarnings[sensor.id]) {
                this.activeWarnings[sensor.id] = false;
                // We don't automatically resolve the DB record, 
                // but we allow a new warning to be triggered if it goes out again.
                this.io.emit('warning_cleared', { sensor_id: sensor.id });
                console.log(`[Status] Sensor ${sensor.name} (ID: ${sensor.id}) returned to normal range.`);
            }
        }
    }

    clearWarningLatch(sensorId) {
        if (this.activeWarnings[sensorId]) {
            this.activeWarnings[sensorId] = false;
            console.log(`[ModbusManager] Warning latch cleared for sensor ${sensorId} via manual resolution.`);
        }
    }

    async closeConnection(id) {
        if (this.intervals[id]) {
            clearInterval(this.intervals[id]);
            delete this.intervals[id];
        }

        const client = this.clients[id];
        if (client) {
            // Find if this is a shared RTU client
            const port = Object.keys(this.rtuClients).find(p => this.rtuClients[p] === client);
            
            if (port) {
                this.rtuRefCount[port]--;
                if (this.rtuRefCount[port] <= 0) {
                    await new Promise(resolve => client.close(resolve));
                    delete this.rtuClients[port];
                    delete this.rtuRefCount[port];
                    console.log(`Closed shared RTU Port ${port}`);
                }
            } else {
                // TCP client, just close it
                await new Promise(resolve => client.close(resolve));
            }
            delete this.clients[id];
        }
    }

    async addSensor(sensorData) {
        return new Promise((resolve, reject) => {
            db.addSensor(sensorData, (err, id) => {
                if (err) return reject(err);
                const newSensor = { id, ...sensorData, status: 'disconnected' };
                this.connectAndPoll(newSensor);
                resolve(newSensor);
            });
        });
    }

    async updateSensor(id, sensorData) {
        await this.closeConnection(id);
        
        return new Promise((resolve, reject) => {
            db.updateSensor(id, sensorData, (err, changes) => {
                if (err) return reject(err);
                if (changes === 0) return reject(new Error('Sensor not found'));
                
                const updatedSensor = { id, ...sensorData, status: 'disconnected' };
                this.connectAndPoll(updatedSensor);
                resolve(updatedSensor);
            });
        });
    }

    async removeSensor(id) {
        await this.closeConnection(id);
        
        return new Promise((resolve, reject) => {
            db.deleteSensor(id, (err) => {
                if (err) return reject(err);
                this.io.emit('sensor_deleted', { id });
                resolve();
            });
        });
    }

    async toggleSensorConnection(id, active) {
        if (!active) {
            await this.closeConnection(id);
            db.updateSensorStatus(id, 'disconnected');
            this.io.emit('sensor_status', { id, status: 'disconnected' });
        }
        
        return new Promise((resolve, reject) => {
            db.toggleSensorActive(id, active, (err) => {
                if (err) return reject(err);
                
                if (active) {
                    // Get full sensor data from DB to reconnect
                    db.getSensors((err, sensors) => {
                        const sensor = sensors.find(s => s.id === id);
                        if (sensor) this.connectAndPoll(sensor);
                        resolve();
                    });
                } else {
                    resolve();
                }
            });
        });
    }
    async writeCoil(sensorId, value) {
        const client = this.clients[sensorId];
        if (!client || !client.isOpen) throw new Error(`Sensor ID ${sensorId} is not connected`);

        // Fetch sensor config from DB to get address, slaveId etc.
        return new Promise((resolve, reject) => {
            db.getSensors((err, sensors) => {
                if (err) return reject(err);
                const sensor = sensors.find(s => s.id === sensorId);
                if (!sensor) return reject(new Error(`Sensor ID ${sensorId} not found`));

                const address = sensor.isOneBased ? sensor.registerAddress - 1 : sensor.registerAddress;
                client.setID(sensor.slaveId);
                client.writeCoil(address, value ? true : false)
                    .then(() => {
                        console.log(`[Write] Coil sensor ID ${sensorId} at addr ${address} → ${value}`);
                        resolve({ success: true });
                    })
                    .catch(reject);
            });
        });
    }

    async writeRegister(sensorId, value) {
        const client = this.clients[sensorId];
        if (!client || !client.isOpen) throw new Error(`Sensor ID ${sensorId} is not connected`);

        return new Promise((resolve, reject) => {
            db.getSensors((err, sensors) => {
                if (err) return reject(err);
                const sensor = sensors.find(s => s.id === sensorId);
                if (!sensor) return reject(new Error(`Sensor ID ${sensorId} not found`));

                const address = sensor.isOneBased ? sensor.registerAddress - 1 : sensor.registerAddress;
                client.setID(sensor.slaveId);
                // Reverse the multiplier to write raw value
                const multiplier = sensor.multiplier || 1.0;
                const rawValue = Math.round(value / multiplier);
                client.writeRegister(address, rawValue)
                    .then(() => {
                        console.log(`[Write] Register sensor ID ${sensorId} at addr ${address} → raw ${rawValue} (val ${value})`);
                        resolve({ success: true });
                    })
                    .catch(reject);
            });
        });
    }
}

module.exports = ModbusManager;
