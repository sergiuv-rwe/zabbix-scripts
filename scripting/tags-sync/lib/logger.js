const fs = require('fs');
class Logger {
    constructor(logFile = null) {
        this.logFile = logFile;
    }
    
    log(level, message) {
        const timestamp = new Date().toISOString();
        const logMessage = `${timestamp} - ${level.toUpperCase()} - ${message}`;
        
        console.log(logMessage);
        
        if (this.logFile) {
            fs.appendFileSync(this.logFile, logMessage + '\n');
        }
    }
    
    info(message) { this.log('INFO', message); }
    warn(message) { this.log('WARN', message); }
    error(message) { this.log('ERROR', message); }
}

module.exports = { Logger };