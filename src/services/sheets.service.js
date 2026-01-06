const { google } = require('googleapis');
const fs = require('fs');
const logger = require('../utils/logger');
const config = require('../config/config');

class SheetsService {
    constructor() {
        this.sheetsAPI = null;
        this.isInitialized = false;
        this.queue = [];
    }

    async init() {
        try {
            if (!config.sheets.enabled) {
                logger.info('Google Sheets: Desactivado en configuración');
                return false;
            }

            if (!fs.existsSync(config.sheets.credentialsFile)) {
                logger.error('Archivo de credenciales no encontrado', { 
                    path: config.sheets.credentialsFile 
                });
                return false;
            }

            const auth = new google.auth.GoogleAuth({
                keyFile: config.sheets.credentialsFile,
                scopes: ['https://www.googleapis.com/auth/spreadsheets'],
            });

            const authClient = await auth.getClient();
            this.sheetsAPI = google.sheets({ version: 'v4', auth: authClient });
            this.isInitialized = true;

            logger.success('Google Sheets conectado exitosamente');
            return true;
        } catch (error) {
            logger.error('Error inicializando Google Sheets', { 
                error: error.message,
                stack: config.isDevelopment ? error.stack : undefined
            });
            return false;
        }
    }

    async exportarVenta(venta, maxReintentos = 3) {
        if (!this.isInitialized) {
            logger.warn('Sheets no inicializado, agregando a cola', {
                producto: venta.producto
            });
            this.queue.push(venta);
            return false;
        }

        let intento = 0;
        while (intento < maxReintentos) {
            try {
                const fecha = new Date(venta.fecha);
                const valores = [[
                    fecha.toLocaleDateString('es-CO'),
                    fecha.toLocaleTimeString('es-CO'),
                    venta.nombreCliente || 'Sin nombre',
                    venta.cliente,
                    venta.producto,
                    venta.precio,
                    venta.confirmada ? 'Confirmada' : 'Pendiente',
                    venta.confirmada ? 'Sí' : 'No'
                ]];

                await this.sheetsAPI.spreadsheets.values.append({
                    spreadsheetId: config.sheets.spreadsheetId,
                    range: `${config.sheets.sheetName}!A:H`,
                    valueInputOption: 'USER_ENTERED',
                    resource: { values: valores }
                });

                logger.success('Venta exportada a Sheets', { 
                    producto: venta.producto,
                    cliente: venta.cliente.substring(0, 6) + '...'
                });
                return true;
            } catch (error) {
                intento++;
                logger.error(`Error exportando a Sheets (intento ${intento}/${maxReintentos})`, {
                    error: error.message,
                    producto: venta.producto
                });

                if (intento < maxReintentos) {
                    await this._sleep(config.limites.timeoutReintento * intento);
                } else {
                    // Agregar a cola para retry posterior
                    this.queue.push(venta);
                    return false;
                }
            }
        }

        return false;
    }

    async procesarCola() {
        if (this.queue.length === 0) {
            logger.debug('Cola de Sheets vacía');
            return { exito: true, procesadas: 0, errores: 0 };
        }

        logger.info('Procesando cola de Sheets', { pendientes: this.queue.length });

        let procesadas = 0;
        let errores = 0;
        const ventasTemp = [...this.queue];
        this.queue = [];

        for (const venta of ventasTemp) {
            const resultado = await this.exportarVenta(venta, 1);
            if (resultado) procesadas++;
            else errores++;
            
            // Pequeño delay entre exportaciones
            await this._sleep(500);
        }

        logger.info('Cola de Sheets procesada', { procesadas, errores });

        return {
            exito: errores === 0,
            procesadas,
            errores
        };
    }

    getCola() {
        return this.queue.length;
    }

    agregarACola(venta) {
        this.queue.push(venta);
        logger.debug('Venta agregada a cola de Sheets', { 
            total: this.queue.length 
        });
    }

    _sleep(ms) {
        return new Promise(resolve => setTimeout(resolve, ms));
    }
}

module.exports = new SheetsService();