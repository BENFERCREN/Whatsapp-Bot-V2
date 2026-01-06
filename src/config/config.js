require('dotenv').config();

const config = {
    // WhatsApp
    admins: process.env.NUMEROS_ADMIN?.split(',').map(n => n.trim()) || [],
    
    // Google Sheets
    sheets: {
        enabled: process.env.GOOGLE_SHEETS_ENABLED === 'true',
        credentialsFile: process.env.GOOGLE_CREDENTIALS_FILE || './credentials.json',
        spreadsheetId: process.env.SPREADSHEET_ID || '',
        sheetName: process.env.SHEET_NAME || 'Hoja 1'
    },
    
    // Horario
    horario: {
        horaInicio: parseInt(process.env.HORA_INICIO) || 8,
        horaFin: parseInt(process.env.HORA_FIN) || 22,
        diasSemana: [1, 2, 3, 4, 5, 6, 7], // 1=Lunes, 7=Domingo
        mensajeFueraHorario: `🌙 *¡Gracias por contactarnos!*\n\nNuestro horario de atención es:\n📅 Lunes a Domingo\n🕐 8:00 AM - 10:00 PM\n\n💤 En este momento estamos fuera de horario.\n⏰ Te responderemos mañana.\n\n¡Que descanses! 😊`
    },
    
    // Timeouts (en milisegundos)
    timeouts: {
        respuesta: parseInt(process.env.TIMEOUT_RESPUESTA) || 4000,
        ventaPerdida: parseInt(process.env.TIMEOUT_VENTA_PERDIDA) || 1800000, // 30 min
        verificacionRenovaciones: parseInt(process.env.TIMEOUT_VERIFICACION_RENOVACIONES) || 3600000 // 1 hora
    },
    
    // Archivos
    archivos: {
        clientesDB: './clientes_db.json',
        productosDir: './productos',
        mediosPagoDir: './medios_pago'
    },
    
    // Límites
    limites: {
        maxReintentos: 3,
        timeoutReintento: 2000,
        maxMensajesPorMinuto: 30,
        maxTextoLongitud: 5000
    },
    
    // Health Server
    healthServer: {
        enabled: process.env.ENABLE_HEALTH_SERVER === 'true',
        port: parseInt(process.env.HEALTH_PORT) || 3000
    },
    
    // Ambiente
    env: process.env.NODE_ENV || 'development',
    isDevelopment: process.env.NODE_ENV !== 'production',
    isProduction: process.env.NODE_ENV === 'production'
};

// Validación básica
if (config.admins.length === 0) {
    console.warn('⚠️ ADVERTENCIA: No hay números de administrador configurados');
}

if (config.sheets.enabled && !config.sheets.spreadsheetId) {
    console.warn('⚠️ ADVERTENCIA: Google Sheets habilitado pero sin spreadsheetId');
}

module.exports = config;