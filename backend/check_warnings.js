const sqlite3 = require('sqlite3').verbose();
const db = new sqlite3.Database('sensors.db');

db.all("SELECT status, COUNT(*) as count FROM warnings GROUP BY status", [], (err, rows) => {
    if (err) {
        console.error(err);
        process.exit(1);
    }
    console.log(JSON.stringify(rows));
    db.close();
});
