/**
 * Flow Engine - Multi-condition automation processor
 * Each condition (from the 2nd onwards) carries its own logic connector (AND/OR),
 * allowing mixed logic: Cond1 AND Cond2 OR Cond3
 * Evaluation is left-to-right.
 */

class FlowEngine {
    constructor(io) {
        this.io = io;
        this.modbusManager = null;
        this.flows = [];
        this.sensorValues = {};
        this.cooldowns = {};
        this.COOLDOWN_MS = 3000;
    }

    setModbusManager(manager) {
        this.modbusManager = manager;
    }

    onSensorValue(sensorId, value) {
        this.sensorValues[sensorId] = value;
        this.evaluateFlowsForSensor(sensorId);
    }

    async reload(db) {
        return new Promise((resolve, reject) => {
            db.getFlows((err, flows) => {
                if (err) return reject(err);
                this.flows = flows
                    .filter(f => f.enabled === 1 || f.enabled === true)
                    .map(f => {
                        let conditions = [];
                        if (f.conditions_json) {
                            try { conditions = JSON.parse(f.conditions_json); } catch(e) {}
                        }
                        // Legacy fallback: single condition with no logic field
                        if (conditions.length === 0 && f.trigger_sensor_id) {
                            conditions = [{
                                sensor_id: f.trigger_sensor_id,
                                operator: f.condition_operator,
                                value: f.condition_value
                            }];
                        }
                        return { ...f, _conditions: conditions };
                    });
                console.log(`[FlowEngine] Loaded ${this.flows.length} active flow(s)`);
                resolve();
            });
        });
    }

    evaluateFlowsForSensor(sensorId) {
        if (!this.modbusManager) return;
        const sid = parseInt(sensorId);
        const matching = this.flows.filter(f =>
            f._conditions.some(c => parseInt(c.sensor_id) === sid)
        );
        for (const flow of matching) {
            if (this.evaluateAllConditions(flow)) {
                const now = Date.now();
                if (now - (this.cooldowns[flow.id] || 0) > this.COOLDOWN_MS) {
                    this.cooldowns[flow.id] = now;
                    this.executeAction(flow);
                }
            }
        }
    }

    /**
     * Evaluate conditions left-to-right.
     * Each condition (from index 1) has a `logic` field: 'AND' | 'OR'
     * Example: [condA, {logic:'AND', ...condB}, {logic:'OR', ...condC}]
     * = condA AND condB OR condC  (left-to-right, no precedence)
     */
    evaluateAllConditions(flow) {
        const conds = flow._conditions;
        if (!conds || conds.length === 0) return false;

        let result = this.checkSingle(conds[0]);

        for (let i = 1; i < conds.length; i++) {
            const cond = conds[i];
            const condResult = this.checkSingle(cond);
            const logic = (cond.logic || 'AND').toUpperCase();

            if (logic === 'OR') {
                result = result || condResult;
            } else {
                result = result && condResult;
            }
        }
        return result;
    }

    checkSingle(cond) {
        const sid = parseInt(cond.sensor_id);
        const current = this.sensorValues[sid];
        if (current === undefined || current === null) return false;
        const threshold = parseFloat(cond.value);
        switch (cond.operator) {
            case '>':  return current > threshold;
            case '>=': return current >= threshold;
            case '<':  return current < threshold;
            case '<=': return current <= threshold;
            case '==': return current == threshold;
            case '!=': return current != threshold;
            default:   return false;
        }
    }

    async executeAction(flow) {
        try {
            const actionSensorId = flow.action_sensor_id;
            const actionValue = parseFloat(flow.action_value);

            if (flow.action_type === 'write_coil') {
                await this.modbusManager.writeCoil(actionSensorId, actionValue !== 0);
            } else if (flow.action_type === 'write_register') {
                await this.modbusManager.writeRegister(actionSensorId, actionValue);
            }

            // Build readable summary
            const condSummary = flow._conditions.map((c, i) => {
                const prefix = i === 0 ? '' : ` ${(c.logic || 'AND').toUpperCase()} `;
                return `${prefix}Sensor${c.sensor_id} ${c.operator} ${c.value}`;
            }).join('');

            console.log(`[Flow: "${flow.name}"] Triggered — IF ${condSummary} → Write ${actionValue} to Sensor ${actionSensorId}`);

            this.io.emit('flow_triggered', {
                flowId: flow.id,
                flowName: flow.name,
                conditions: flow._conditions,
                actionSensorId,
                actionValue,
                timestamp: new Date().toISOString()
            });
        } catch (err) {
            console.error(`[FlowEngine] Error executing flow "${flow.name}":`, err.message);
        }
    }
}

module.exports = FlowEngine;
