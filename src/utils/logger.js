const fs = require('fs');
const path = require('path');

class Logger {
    constructor() {
        this.logsDir = path.join(__dirname, '../../logs');
        if (!fs.existsSync(this.logsDir)) {
            fs.mkdirSync(this.logsDir, { recursive: true });
        }
    }

    _getTimestamp() {
        return new Date().toISOString();
    }

    _getLogFile() {
        const fecha = new Date().toISOString().split('T')[0];
        return path.join(this.logsDir, `bot-${fecha}.log`);
    }

    _formatConsole(level, message, data) {
        const timestamp = new Date().toLocaleTimeString('es-CO');
        const colors = {
            INFO: '\x1b[36m',    // Cyan
            ERROR: '\x1b[31m',   // Red
            WARN: '\x1b[33m',    // Yellow
            DEBUG: '\x1b[90m',   // Gray
            SUCCESS: '\x1b[32m'  // Green
        };
        const reset = '\x1b[0m';
        const color = colors[level] || '';
        
        let output = `${color}[${level}]${reset} ${timestamp} - ${message}`;
        if (data) {
            output += ` ${JSON.stringify(data)}`;
        }
        return output;
    }

    _write(level, message, data = null) {
        const logEntry = {
            timestamp: this._getTimestamp(),
            level,
            message,
            ...(data && { data })
        };

        const logLine = JSON.stringify(logEntry) + '\n';
        
        // Console con colores
        console.log(this._formatConsole(level, message, data));
        
        // Archivo
        try {
            fs.appendFileSync(this._getLogFile(), logLine);
        } catch (error) {
            console.error('Error escribiendo log:', error);
        }
    }

    info(message, data) {
        this._write('INFO', message, data);
    }

    error(message, data) {
        this._write('ERROR', message, data);
    }

    warn(message, data) {
        this._write('WARN', message, data);
    }

    debug(message, data) {
        if (process.env.NODE_ENV !== 'production') {
            this._write('DEBUG', message, data);
        }
    }

    success(message, data) {
        this._write('SUCCESS', message, data);
    }
}

module.exports = new Logger();