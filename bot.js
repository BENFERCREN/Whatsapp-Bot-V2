require('dotenv').config();
const { Client, LocalAuth, MessageMedia } = require('whatsapp-web.js');
const qrcode = require('qrcode-terminal');
const logger = require('./src/utils/logger');
const config = require('./src/config/config');
const { productos, mediosPago, infoSoporte } = require('./src/config/productos');
const databaseService = require('./src/services/database.service');
const sheetsService = require('./src/services/sheets.service');
const Validators = require('./src/utils/validators');

// ==================== ESTADO DEL BOT ====================
const conversaciones = {};
const mensajesPendientes = {};
const timersUsuarios = {};
const pedidosPendientes = {};
const ventasPerdidas = {};

const MAX_CONVERSACIONES_ACTIVAS = 100;

// ==================== CLASES AUXILIARES ====================

// Sistema de salud del bot
class BotHealth {
    constructor() {
        this.stats = {
            iniciado: new Date(),
            mensajesRecibidos: 0,
            mensajesEnviados: 0,
            errores: 0,
            ultimoMensaje: null,
            ultimoError: null
        };
    }

    incrementar(tipo) {
        this.stats[tipo]++;
        if (tipo === 'mensajesRecibidos') {
            this.stats.ultimoMensaje = new Date();
        }
    }

    registrarError(error) {
        this.stats.errores++;
        this.stats.ultimoError = {
            mensaje: error.message,
            fecha: new Date()
        };
        logger.error('Error registrado en health', { error: error.message });
    }

    getStats() {
        const uptime = Math.floor((new Date() - this.stats.iniciado) / 1000);
        return {
            ...this.stats,
            uptimeSegundos: uptime,
            uptimeFormato: this._formatUptime(uptime)
        };
    }

    _formatUptime(seconds) {
        const days = Math.floor(seconds / 86400);
        const hours = Math.floor((seconds % 86400) / 3600);
        const minutes = Math.floor((seconds % 3600) / 60);
        return `${days}d ${hours}h ${minutes}m`;
    }
}

// Rate limiting OPTIMIZADO
class RateLimiter {
    constructor(maxPorMinuto = 30) {
        this.maxPorMinuto = maxPorMinuto;
        this.contadores = new Map();
        this.ventana = 60000; // 1 minuto
    }

    verificar(numero) {
        const ahora = Date.now();
        
        if (!this.contadores.has(numero)) {
            this.contadores.set(numero, [ahora]);
            return true;
        }

        const timestamps = this.contadores.get(numero);
        
        // Eliminar timestamps antiguos (más eficiente que filter)
        while (timestamps.length > 0 && ahora - timestamps[0] >= this.ventana) {
            timestamps.shift();
        }

        if (timestamps.length >= this.maxPorMinuto) {
            logger.warn('Rate limit excedido', { 
                numero: numero.substring(0, 10) + '...',
                intentos: timestamps.length 
            });
            return false;
        }

        timestamps.push(ahora);
        return true;
    }

    limpiar() {
        // Solo limpiar entradas antiguas, no todo
        const ahora = Date.now();
        for (const [numero, timestamps] of this.contadores.entries()) {
            const validos = timestamps.filter(t => ahora - t < this.ventana);
            if (validos.length === 0) {
                this.contadores.delete(numero);
            } else {
                this.contadores.set(numero, validos);
            }
        }
        logger.debug('Rate limiter limpiado', { 
            usuariosActivos: this.contadores.size 
        });
    }
}

const botHealth = new BotHealth();
const rateLimiter = new RateLimiter(config.limites.maxMensajesPorMinuto);

// Limpiar rate limiter cada 5 minutos
setInterval(() => rateLimiter.limpiar(), 300000);

// ==================== FUNCIONES AUXILIARES ====================

function esAdmin(numero) {
    return config.admins.includes(numero);
}

function estaEnHorarioAtencion() {
    const ahora = new Date();
    const hora = ahora.getHours();
    const dia = ahora.getDay() === 0 ? 7 : ahora.getDay();
    return hora >= config.horario.horaInicio && 
           hora < config.horario.horaFin && 
           config.horario.diasSemana.includes(dia);
}

function obtenerSaludoPersonalizado() {
    const hora = new Date().getHours();
    if (hora >= 5 && hora < 12) return '¡Buenos días! ☀️';
    if (hora >= 12 && hora < 18) return '¡Buenas tardes! 🌤️';
    return '¡Buenas noches! 🌙';
}

function obtenerMenuPrincipal() {
    return `${obtenerSaludoPersonalizado()}\n\n🎉 *¡Bienvenido a Multiplay Multimarca!*\n\n📱 Escribe el nombre del servicio:\nEjemplo: _netflix_, _spotify_\n\n🎬 *STREAMING:* Netflix, Disney+, HBO Max, Prime Video\n🎵 *MÚSICA:* Spotify, Deezer, Tidal\n📺 *TV:* DirecTV GO, Flujo TV\n🎌 *ANIME:* Crunchyroll, Viki\n📺 *YOUTUBE:* Premium 30/90 días\n🛠️ *HERRAMIENTAS:* ChatGPT, Canva, Office 365\n\n📜 *HISTORIAL* - Ver tus compras\n🛠️ *SOPORTE* - Ayuda`;
}

// Búsqueda mejorada con tolerancia a typos
function calcularSimilitud(s1, s2) {
    const longer = s1.length > s2.length ? s1 : s2;
    const shorter = s1.length > s2.length ? s2 : s1;
    
    if (longer.length === 0) return 1.0;
    
    const editDistance = levenshteinDistance(longer, shorter);
    return (longer.length - editDistance) / longer.length;
}

function levenshteinDistance(s1, s2) {
    const costs = [];
    for (let i = 0; i <= s1.length; i++) {
        let lastValue = i;
        for (let j = 0; j <= s2.length; j++) {
            if (i === 0) {
                costs[j] = j;
            } else if (j > 0) {
                let newValue = costs[j - 1];
                if (s1.charAt(i - 1) !== s2.charAt(j - 1)) {
                    newValue = Math.min(Math.min(newValue, lastValue), costs[j]) + 1;
                }
                costs[j - 1] = lastValue;
                lastValue = newValue;
            }
        }
        if (i > 0) costs[s2.length] = lastValue;
    }
    return costs[s2.length];
}

function buscarProductoPorNombre(texto) {
    const textoLower = texto.toLowerCase().trim();
    
    // Búsqueda exacta primero
    for (const [codigo, producto] of Object.entries(productos)) {
        if (producto.palabrasClave.some(p => textoLower === p)) {
            return { encontrado: true, codigo, confianza: 'alta' };
        }
    }
    
    // Búsqueda parcial
    for (const [codigo, producto] of Object.entries(productos)) {
        if (producto.palabrasClave.some(p => textoLower.includes(p) || p.includes(textoLower))) {
            return { encontrado: true, codigo, confianza: 'media' };
        }
    }
    
    // Búsqueda fuzzy (tolerancia a typos)
    let mejorMatch = null;
    let mejorSimilitud = 0.7; // Umbral mínimo
    
    for (const [codigo, producto] of Object.entries(productos)) {
        for (const palabra of producto.palabrasClave) {
            const similitud = calcularSimilitud(textoLower, palabra);
            if (similitud > mejorSimilitud) {
                mejorSimilitud = similitud;
                mejorMatch = codigo;
            }
        }
    }
    
    if (mejorMatch) {
        return { encontrado: true, codigo: mejorMatch, confianza: 'baja' };
    }
    
    return { encontrado: false };
}

function detectarIntencion(texto) {
    const textoLower = texto.toLowerCase().trim();
    const saludos = ['hola', 'buenas', 'buenos dias', 'buenas tardes', 'buenas noches', 'hey', 'hi'];
    const despedidas = ['chao', 'adios', 'bye', 'gracias'];
    const menuKeywords = ['menu', 'catalogo', 'productos', 'inicio'];
    const soporteKeywords = ['soporte', 'ayuda', 'problema'];
    const historialKeywords = ['historial', 'mis compras', 'pedidos'];
    const afirmaciones = ['si', 'sí', 'yes', 'ok', 'claro', 'dale'];
    const negaciones = ['no', 'nop', 'paso'];
    
    if (historialKeywords.some(k => textoLower.includes(k))) return { tipo: 'historial' };
    if (saludos.some(s => textoLower.includes(s))) return { tipo: 'saludo' };
    if (despedidas.some(d => textoLower.includes(d))) return { tipo: 'despedida' };
    if (menuKeywords.some(k => textoLower.includes(k))) return { tipo: 'menu' };
    if (soporteKeywords.some(k => textoLower.includes(k))) return { tipo: 'soporte' };
    if (afirmaciones.some(a => textoLower === a)) return { tipo: 'afirmacion' };
    if (negaciones.some(n => textoLower === n)) return { tipo: 'negacion' };
    
    const busqueda = buscarProductoPorNombre(textoLower);
    if (busqueda.encontrado) return { tipo: 'producto', codigo: busqueda.codigo };
    
    if (productos[textoLower.toUpperCase()]) return { tipo: 'producto', codigo: textoLower.toUpperCase() };
    
    return { tipo: 'desconocido' };
}

function programarRespuesta(msg, procesarCallback) {
    const numero = msg.from;
    if (timersUsuarios[numero]) clearTimeout(timersUsuarios[numero]);
    mensajesPendientes[numero] = msg;
    timersUsuarios[numero] = setTimeout(async () => {
        const mensajeFinal = mensajesPendientes[numero];
        delete mensajesPendientes[numero];
        delete timersUsuarios[numero];
        await procesarCallback(mensajeFinal);
    }, config.timeouts.respuesta);
}

// Limpieza de conversaciones antiguas
function limpiarConversacionesAntiguas() {
    const ahora = Date.now();
    const TIMEOUT_CONVERSACION = 30 * 60 * 1000; // 30 minutos
    
    let eliminadas = 0;
    for (const [numero, datos] of Object.entries(conversaciones)) {
        if (datos.ultimaActividad && ahora - datos.ultimaActividad > TIMEOUT_CONVERSACION) {
            delete conversaciones[numero];
            eliminadas++;
        }
    }
    
    if (eliminadas > 0) {
        logger.debug('Conversaciones limpiadas por inactividad', { eliminadas });
    }
    
    // Si aún hay muchas, eliminar las más antiguas
    if (Object.keys(conversaciones).length > MAX_CONVERSACIONES_ACTIVAS) {
        const sorted = Object.entries(conversaciones)
            .sort((a, b) => (a[1].ultimaActividad || 0) - (b[1].ultimaActividad || 0));
        
        const aEliminar = sorted.slice(0, sorted.length - MAX_CONVERSACIONES_ACTIVAS);
        aEliminar.forEach(([numero]) => {
            delete conversaciones[numero];
        });
        
        logger.warn('Conversaciones limpiadas por límite', { eliminadas: aEliminar.length });
    }
}

// Ejecutar limpieza cada 10 minutos
setInterval(limpiarConversacionesAntiguas, 600000);

// ==================== FUNCIONES DE MENSAJERÍA ====================

async function enviarProducto(msg, codigoProducto) {
    const producto = productos[codigoProducto.toUpperCase()];
    if (!producto) {
        await msg.reply('❌ Producto no encontrado.');
        return;
    }

    // Indicador de "escribiendo..."
    try {
        const chat = await msg.getChat();
        await chat.sendStateTyping();
    } catch (e) {
        // Silenciar error si no se puede enviar estado
    }

    let duracionTexto = producto.duracion > 0 ? 
        (producto.duracion >= 365 ? ` - ${Math.floor(producto.duracion / 365)} año` : ` - ${producto.duracion} días`) : '';
    let mensajeProducto = `📦 *${producto.nombre}*\n\n${producto.descripcion}\n\n💰 *Precio:* ${producto.precio}${duracionTexto}`;

    if (producto.imagen && require('fs').existsSync(producto.imagen)) {
        try {
            const media = MessageMedia.fromFilePath(producto.imagen);
            await client.sendMessage(msg.from, media, { caption: mensajeProducto });
            botHealth.incrementar('mensajesEnviados');
        } catch (error) {
            logger.warn('Error enviando imagen, enviando solo texto', { error: error.message });
            await msg.reply(mensajeProducto);
            botHealth.incrementar('mensajesEnviados');
        }
    } else {
        await msg.reply(mensajeProducto);
        botHealth.incrementar('mensajesEnviados');
    }

    conversaciones[msg.from] = { 
        estado: 'producto_mostrado', 
        producto: codigoProducto.toUpperCase(),
        ultimaActividad: Date.now()
    };
    await client.sendMessage(msg.from, '¿Te interesa?\n\n✅ *SI* para ver medios de pago\n❌ *MENU* para volver');
    botHealth.incrementar('mensajesEnviados');
}

async function enviarMediosPago(msg) {
    if (mediosPago.imagen && require('fs').existsSync(mediosPago.imagen)) {
        try {
            const media = MessageMedia.fromFilePath(mediosPago.imagen);
            await client.sendMessage(msg.from, media, { caption: mediosPago.texto });
            botHealth.incrementar('mensajesEnviados');
        } catch (error) {
            logger.warn('Error enviando QR de pago, enviando solo texto', { error: error.message });
            await msg.reply(mediosPago.texto);
            botHealth.incrementar('mensajesEnviados');
        }
    } else {
        await msg.reply(mediosPago.texto);
        botHealth.incrementar('mensajesEnviados');
    }

    // Guardar información del producto antes de registrar
    let codigoProducto = null;
    let producto = null;
    
    if (conversaciones[msg.from]?.producto) {
        codigoProducto = conversaciones[msg.from].producto;
        producto = productos[codigoProducto];
        
        if (producto) {
            // Registrar compra pendiente en DB
            await databaseService.registrarCompra(msg.from, codigoProducto, producto, false);
            await notificarAdminVentaPendiente(msg, codigoProducto);
            
            // Guardar en ventas perdidas para seguimiento
            ventasPerdidas[msg.from] = {
                producto: codigoProducto,
                nombreProducto: producto.nombre,
                timestamp: new Date(),
                notificado: false
            };
            
            logger.info('Producto guardado para seguimiento', {
                cliente: msg.from.substring(0, 15) + '...',
                producto: codigoProducto,
                nombre: producto.nombre
            });
        }
    }

    conversaciones[msg.from] = { 
        estado: 'medios_pago_mostrados', 
        esperandoPago: true,
        producto: codigoProducto, // IMPORTANTE: Mantener referencia al producto
        timestampMediosPago: new Date().toISOString(),
        ultimaActividad: Date.now()
    };
    
    await client.sendMessage(msg.from, '🛒 *¿Deseas realizar tu pedido?*\n\nEnvíanos el comprobante\n\n*MENU* para volver');
    botHealth.incrementar('mensajesEnviados');
}

async function enviarHistorial(msg) {
    const historial = databaseService.getCliente(msg.from);
    
    if (!historial || historial.compras.length === 0) {
        await msg.reply('📋 *Historial*\n\nAún no tienes compras.\n\n*MENU* para ver productos');
        botHealth.incrementar('mensajesEnviados');
        return;
    }
    
    let mensaje = `📋 *TU HISTORIAL*\n\n👤 Cliente desde: ${new Date(historial.primeraCompra).toLocaleDateString('es-CO')}\n📦 Total: ${historial.compras.length}\n\n`;
    
    historial.compras.slice(-5).reverse().forEach((compra, i) => {
        mensaje += `${i + 1}. *${compra.nombreProducto}*\n   💰 ${compra.precio}\n   📅 ${new Date(compra.fechaCompra).toLocaleDateString('es-CO')}\n`;
        if (compra.fechaVencimiento) {
            const dias = Math.ceil((new Date(compra.fechaVencimiento) - new Date()) / 86400000);
            mensaje += `   ${dias > 0 ? `⏰ Vence en ${dias} días` : '❌ Vencido'}\n`;
        }
        mensaje += `\n`;
    });
    
    mensaje += `*MENU* para ver productos`;
    await msg.reply(mensaje);
    botHealth.incrementar('mensajesEnviados');
}

// ==================== NOTIFICACIONES ====================

async function notificarAdminVentaPendiente(msg, codigoProducto) {
    try {
        const producto = productos[codigoProducto.toUpperCase()];
        const numero = msg.from.replace('@c.us', '').replace('57', '');
        const notif = 
        `🔔 *VENTA PENDIENTE*\n\n` +
        `👤 Cliente WhatsApp\n` +
        `📱 ${numero}\n` +
        `📦 ${producto.nombre}\n` +
        `💰 ${producto.precio}\n` +
        `⏰ ${new Date().toLocaleString('es-CO')}`;

        for (const admin of config.admins) {
            try { 
                await client.sendMessage(admin, notif); 
                logger.debug('Notificación enviada a admin', { admin: admin.substring(0, 10) + '...' });
            } catch (e) {
                logger.warn('Error notificando admin', { error: e.message });
            }
        }
    } catch (e) {
        logger.error('Error en notificación a admin', { error: e.message });
    }
}

async function notificarAdminComprobante(msg) {
    try {
        const numeroCliente = msg.from.replace('@c.us', '').replace('@lid', '').replace(/^57/, '');

        let productoTexto = 'Producto no identificado';
        let codigoProducto = null;
        let precioProducto = 'N/A';

        // Intentar obtener el producto de la conversación activa
        if (conversaciones[msg.from]?.producto) {
            codigoProducto = conversaciones[msg.from].producto;
            const prod = productos[codigoProducto];
            if (prod) {
                productoTexto = prod.nombre;
                precioProducto = prod.precio;
                logger.info('Producto identificado desde conversación', {
                    producto: codigoProducto,
                    nombre: productoTexto
                });
            }
        }

        // Si no hay producto en conversación, buscar en la última compra del cliente
        if (!codigoProducto) {
            const clienteDB = databaseService.getCliente(msg.from);
            if (clienteDB && clienteDB.compras && clienteDB.compras.length > 0) {
                const ultimaCompra = clienteDB.compras[clienteDB.compras.length - 1];
                if (!ultimaCompra.confirmada) {
                    codigoProducto = ultimaCompra.producto;
                    productoTexto = ultimaCompra.nombreProducto;
                    precioProducto = ultimaCompra.precio;
                    logger.info('Producto identificado desde última compra', {
                        producto: codigoProducto,
                        nombre: productoTexto
                    });
                }
            }
        }

        pedidosPendientes[msg.from] = {
            producto: codigoProducto,
            nombreProducto: productoTexto,
            nombreCliente: numeroCliente,
            numeroCliente,
            precio: precioProducto,
            timestamp: new Date().toISOString(),
            comprobante: true
        };

        const notif =
            `💳 *COMPROBANTE RECIBIDO*\n\n` +
            `👤 Cliente: ${numeroCliente}\n` +
            `📦 ${productoTexto}\n` +
            `💰 ${precioProducto}\n` +
            `⏰ ${new Date().toLocaleString('es-CO')}\n\n` +
            `✅ *CONFIRMAR ${numeroCliente}*\n` +
            `❌ *RECHAZAR ${numeroCliente}*\n` +
            `📋 *PENDIENTES*`;

        for (const admin of config.admins) {
            if (!admin.endsWith('@c.us') && !admin.endsWith('@lid')) continue;

            try {
                await client.sendMessage(admin, notif);
                logger.debug('Notificación de comprobante enviada', {
                    admin: admin.substring(0, 10) + '...',
                    producto: codigoProducto || 'sin identificar'
                });
            } catch (e) {
                logger.warn('Error notificando admin', {
                    admin,
                    error: e.message
                });
            }
        }

    } catch (error) {
        logger.error('Error notificando comprobante', { error: error.message });
    }
}

async function verificarVentasPerdidas() {
    const ahora = new Date();
    for (const [numero, venta] of Object.entries(ventasPerdidas)) {
        const tiempo = (ahora - venta.timestamp) / 60000;
        if (tiempo >= 30 && !venta.notificado) {
            try {
                await client.sendMessage(numero, `👋 *¡Hola de nuevo!*\n\nVeo que te interesó *${venta.nombreProducto}*.\n\n¿Tuviste algún problema con el pago?\n\n*SOPORTE* o *MENU*`);
                venta.notificado = true;
                logger.info('Seguimiento venta perdida enviado', { producto: venta.nombreProducto });
            } catch (e) {
                logger.warn('Error enviando seguimiento', { error: e.message });
            }
        }
        if (tiempo >= 1440) delete ventasPerdidas[numero];
    }
}

async function verificarRenovaciones() {
    const ahora = new Date();
    const clientesDB = databaseService.getAllClientes();
    
    for (const [numero, datos] of Object.entries(clientesDB)) {
        if (!datos.compras) continue;
        
        for (const compra of datos.compras) {
            if (!compra.fechaVencimiento || !compra.entregada) continue;
            
            const dias = Math.ceil((new Date(compra.fechaVencimiento) - ahora) / 86400000);
            
            if (dias === 7 && !compra.notificadoRenovacion7dias) {
                try {
                    await client.sendMessage(numero, `🔔 *RENOVACIÓN*\n\n*${compra.nombreProducto}* vence en 7 días.\n\n¿Renovar ahora?\n\n*${compra.producto}* para renovar`);
                    compra.notificadoRenovacion7dias = true;
                    await databaseService.save(true);
                    logger.info('Notificación 7 días enviada', { producto: compra.nombreProducto });
                } catch (e) {}
            }
            if (dias === 3 && !compra.notificadoRenovacion3dias) {
                try {
                    await client.sendMessage(numero, `⚠️ *ÚLTIMA OPORTUNIDAD!*\n\n*${compra.nombreProducto}* vence en 3 días.\n\n*MENU* para renovar`);
                    compra.notificadoRenovacion3dias = true;
                    await databaseService.save(true);
                    logger.info('Notificación 3 días enviada', { producto: compra.nombreProducto });
                } catch (e) {}
            }
            if (dias === 1 && !compra.notificadoRenovacion1dia) {
                try {
                    await client.sendMessage(numero, `🚨 *¡VENCE MAÑANA!*\n\n*${compra.nombreProducto}*\n\n*${compra.producto}* para renovar`);
                    compra.notificadoRenovacion1dia = true;
                    await databaseService.save(true);
                    logger.info('Notificación 1 día enviada', { producto: compra.nombreProducto });
                } catch (e) {}
            }
        }
    }
}

// ==================== COMANDOS ADMIN ====================

async function confirmarEntrega(numeroCliente) {
    const formatos = [
        numeroCliente,
        `57${numeroCliente}@c.us`,
        `${numeroCliente}@c.us`,
        numeroCliente.includes('@c.us') ? numeroCliente : null,
        numeroCliente.includes('@lid') ? numeroCliente : null
    ].filter(Boolean);
    
    let pedido = null;
    let numEncontrado = null;
    
    for (const formato of formatos) {
        if (pedidosPendientes[formato]) {
            pedido = pedidosPendientes[formato];
            numEncontrado = formato;
            break;
        }
    }
    
    if (!pedido) {
        for (const [num, ped] of Object.entries(pedidosPendientes)) {
            if (num.includes(numeroCliente) || ped.numeroCliente === numeroCliente) {
                pedido = ped;
                numEncontrado = num;
                break;
            }
        }
    }
    
    if (!pedido) {
        return { exito: false, mensaje: '❌ No hay pedidos pendientes\n\n*PENDIENTES* para ver la lista' };
    }
    
    try {
        // Confirmar en base de datos
        await databaseService.confirmarCompra(numEncontrado);
        
        // Obtener info del producto para mensaje y sheets
        let nombreProductoReal = pedido.nombreProducto || 'Producto';
        let precioProductoReal = 'N/A';
        
        if (pedido.producto && productos[pedido.producto]) {
            const productoCompleto = productos[pedido.producto];
            nombreProductoReal = productoCompleto.nombre;
            precioProductoReal = productoCompleto.precio;
        }
        
        // Exportar a Sheets si está habilitado
        if (sheetsService.isInitialized && pedido.producto) {
            await sheetsService.exportarVenta({
                fecha: new Date().toISOString(),
                nombreCliente: pedido.nombreCliente || pedido.numeroCliente,
                cliente: pedido.numeroCliente,
                producto: nombreProductoReal,
                precio: precioProductoReal,
                confirmada: true
            });
        }
        
        // Notificar al cliente
        await client.sendMessage(numEncontrado, 
            `✅ *¡PAGO CONFIRMADO!*\n\n` +
            `🎉 Tu pedido de *${nombreProductoReal}* ha sido procesado.\n\n` +
            `📬 Recibirás tu producto en minutos.\n\n` +
            `¡Gracias por tu compra! 😊`
        );
        
        delete pedidosPendientes[numEncontrado];
        
        // Limpiar venta perdida si existe
        if (ventasPerdidas[numEncontrado]) {
            delete ventasPerdidas[numEncontrado];
        }
        
        logger.success('Entrega confirmada', { 
            cliente: pedido.nombreCliente || pedido.numeroCliente, 
            producto: nombreProductoReal 
        });
        
        return { 
            exito: true, 
            mensaje: `✅ *ENTREGA CONFIRMADA*\n\n` +
                    `👤 ${pedido.nombreCliente || pedido.numeroCliente}\n` +
                    `📦 ${nombreProductoReal}\n` +
                    `💰 ${precioProductoReal}\n\n` +
                    `Cliente notificado${sheetsService.isInitialized ? '\n📊 Exportado a Sheets' : ''}`
        };
    } catch (error) {
        logger.error('Error confirmando entrega', { error: error.message });
        return { exito: false, mensaje: '❌ Error al procesar' };
    }
}

async function rechazarPedido(numeroCliente) {
    const formatos = [
        numeroCliente,
        `57${numeroCliente}@c.us`,
        `${numeroCliente}@c.us`,
        numeroCliente.includes('@c.us') ? numeroCliente : null,
        numeroCliente.includes('@lid') ? numeroCliente : null
    ].filter(Boolean);
    
    let pedido = null;
    let numEncontrado = null;
    
    for (const formato of formatos) {
        if (pedidosPendientes[formato]) {
            pedido = pedidosPendientes[formato];
            numEncontrado = formato;
            break;
        }
    }
    
    if (!pedido) {
        for (const [num, ped] of Object.entries(pedidosPendientes)) {
            if (num.includes(numeroCliente) || ped.numeroCliente === numeroCliente) {
                pedido = ped;
                numEncontrado = num;
                break;
            }
        }
    }
    
    if (!pedido) {
        return { exito: false, mensaje: '❌ No hay pedidos pendientes\n\n*PENDIENTES* para ver la lista' };
    }
    
    try {
        await client.sendMessage(numEncontrado, `⚠️ *INFORMACIÓN*\n\nHemos revisado tu comprobante.\n\nContacta con *SOPORTE*`);
        delete pedidosPendientes[numEncontrado];
        
        logger.info('Pedido rechazado', { cliente: pedido.nombreCliente || pedido.numeroCliente });
        
        return { exito: true, mensaje: `❌ *RECHAZADO*\n\n${pedido.nombreCliente || pedido.numeroCliente}\nCliente notificado` };
    } catch (error) {
        logger.error('Error rechazando pedido', { error: error.message });
        return { exito: false, mensaje: '❌ Error' };
    }
}

function listarPedidosPendientes() {
    const pendientes = Object.entries(pedidosPendientes);
    if (pendientes.length === 0) return '✅ *NO HAY PENDIENTES*\n\nTodo procesado';
    
    let lista = `📋 *PEDIDOS PENDIENTES*\n\nTotal: ${pendientes.length}\n\n`;
    pendientes.forEach(([, pedido], i) => {
        const tiempo = Math.floor((new Date() - new Date(pedido.timestamp)) / 60000);
        const numeroParaComando = pedido.numeroCliente;
        
        lista += `${i + 1}. *${pedido.nombreCliente || pedido.numeroCliente}*\n`;
        lista += `   📱 ${numeroParaComando}\n`;
        lista += `   📦 ${pedido.nombreProducto}\n`;
        lista += `   ⏰ Hace ${tiempo} min\n`;
        lista += `   ✅ Para confirmar copia:\n`;
        lista += `   *CONFIRMAR ${numeroParaComando}*\n\n`;
    });
    lista += `━━━━━━━━━━━━━━━━\n`;
    lista += `💡 Copia y pega el comando exacto\n`;
    lista += `💡 O: *RECHAZAR ${pendientes[0][1].numeroCliente}*`;
    return lista;
}

async function generarReporteVentas() {
    const hoy = new Date();
    hoy.setHours(0, 0, 0, 0);
    
    const clientesDB = databaseService.getAllClientes();
    let ventasHoy = [];
    let totalIngresos = 0;
    
    for (const [numero, datos] of Object.entries(clientesDB)) {
        if (!datos.compras) continue;
        datos.compras.forEach(compra => {
            if (new Date(compra.fechaCompra) >= hoy) {
                ventasHoy.push({ numero, ...compra });
                const precio = parseInt(compra.precio.replace(/[^0-9]/g, ''));
                if (!isNaN(precio)) totalIngresos += precio;
            }
        });
    }
    
    let reporte = `📊 *REPORTE DEL DÍA*\n📅 ${new Date().toLocaleDateString('es-CO')}\n\n📦 Ventas: ${ventasHoy.length}\n💰 Ingresos: ${totalIngresos.toLocaleString('es-CO')}\n\n`;
    
    if (ventasHoy.length === 0) {
        reporte += `ℹ️ Sin ventas hoy`;
    } else {
        reporte += `📋 *DETALLE:*\n\n`;
        ventasHoy.forEach((venta, i) => {
            const hora = new Date(venta.fechaCompra).toLocaleTimeString('es-CO', { hour: '2-digit', minute: '2-digit' });
            reporte += `${i + 1}. ${venta.nombreProducto}\n   💰 ${venta.precio}\n   ⏰ ${hora}\n\n`;
        });
    }
    return reporte;
}

// ==================== CLIENTE WHATSAPP ====================
const client = new Client({
    authStrategy: new LocalAuth(),
    puppeteer: { 
        headless: true, 
        args: [
            '--no-sandbox', 
            '--disable-setuid-sandbox',
            '--disable-dev-shm-usage',
            '--disable-accelerated-2d-canvas',
            '--no-first-run',
            '--no-zygote',
            '--disable-gpu'
        ] 
    }
});

client.on('qr', (qr) => {
    logger.info('═'.repeat(50));
    logger.info('📷 ESCANEA ESTE QR CON WHATSAPP:');
    logger.info('═'.repeat(50));
    qrcode.generate(qr, { small: true });
    logger.info('═'.repeat(50));
    logger.info('📱 WhatsApp → Dispositivos vinculados → Vincular dispositivo');
    logger.info('═'.repeat(50));
});

client.on('ready', async () => {
    logger.success('═'.repeat(50));
    logger.success('✅ BOT MULTIPLAY INICIADO Y CONECTADO');
    logger.success('═'.repeat(50));
    
    try {
        // Inicializar base de datos
        const dbOk = await databaseService.init();
        logger.info(`💾 Base de datos: ${dbOk ? '✅ OK' : '❌ ERROR'}`);
        
        // Inicializar Google Sheets
        const sheetsOk = await sheetsService.init();
        logger.info(`📊 Google Sheets: ${sheetsOk ? '✅ Conectado' : '⚠️ Desactivado'}`);
        
        // Validar productos
        logger.info('🔍 Validando productos...');
        let productosValidos = 0;
        let productosInvalidos = 0;

        for (const [codigo, producto] of Object.entries(productos)) {
            if (Validators.validarProducto(producto)) {
                productosValidos++;
            } else {
                productosInvalidos++;
                logger.error(`❌ Producto inválido: ${codigo}`);
            }
        }

        logger.info(`✅ Productos válidos: ${productosValidos}`);
        if (productosInvalidos > 0) {
            logger.warn(`⚠️ Productos inválidos: ${productosInvalidos}`);
        }
        
        // Estadísticas
        const stats = await databaseService.getEstadisticas();
        logger.info(`👥 Clientes registrados: ${stats.clientes}`);
        logger.info(`📦 Total compras: ${stats.totalCompras}`);
        logger.info(`✅ Confirmadas: ${stats.comprasConfirmadas}`);
        logger.info(`⏳ Pendientes: ${stats.comprasPendientes}`);
        logger.info(`💰 Ingresos totales: ${stats.ingresos}`);
        logger.info(`🔧 Productos disponibles: ${productosValidos}`);
        logger.info(`👑 Administradores: ${config.admins.length}`);
        logger.info(`⏰ Horario: ${config.horario.horaInicio}:00 - ${config.horario.horaFin}:00`);
        logger.info(`🌍 Ambiente: ${config.env.toUpperCase()}`);
        
        // Iniciar tareas periódicas
        verificarRenovaciones();
        verificarVentasPerdidas();

        // Procesar cola de Sheets pendientes
        if (sheetsOk) {
            const resultado = await sheetsService.procesarCola();
            if (resultado.procesadas > 0) {
                logger.info(`📤 Ventas exportadas: ${resultado.procesadas}`);
            }
        }
        
        logger.success('═'.repeat(50));
        logger.success('🚀 SISTEMA OPERATIVO AL 100%');
        logger.success('═'.repeat(50));
        
    } catch (error) {
        logger.error('Error en inicialización', { error: error.message });
        botHealth.registrarError(error);
    }
});

client.on('message', async (msg) => {
    // Filtros básicos
    if (msg.from.includes('@g.us') || msg.isStatus) return;
    
    // Rate limiting
    if (!rateLimiter.verificar(msg.from)) {
        await msg.reply('⏳ Por favor espera un momento antes de enviar más mensajes.');
        return;
    }

    botHealth.incrementar('mensajesRecibidos');
    
    // ==================== COMPROBANTE DE PAGO (IMAGEN) ====================
    if (msg.hasMedia && conversaciones[msg.from]?.esperandoPago) {
        logger.info('📸 Comprobante recibido', { from: msg.from.substring(0, 15) + '...' });

        // Reaccionar al mensaje con check
        try {
            await msg.react('✅');
        } catch (e) {
            logger.debug('No se pudo reaccionar al mensaje');
        }

        await notificarAdminComprobante(msg);

        await msg.reply(
            '✅ *¡Comprobante recibido!*\n\n' +
            '🔍 Estamos verificando tu pago.\n' +
            '⏳ En breve un asesor lo confirmará.\n\n' +
            '¡Gracias por tu compra! 😊'
        );

        botHealth.incrementar('mensajesEnviados');
        return;
    }

    // ==================== MENSAJES DE TEXTO ====================
    const texto = (msg.body || '').trim();

    // Validar SOLO texto
    if (!Validators.esTextoSeguro(texto)) {
        logger.warn('Texto inválido recibido', { from: msg.from.substring(0, 15) + '...' });
        return;
    }

    logger.info(`📩 Mensaje`, { 
        from: msg.from.substring(0, 15) + '...', 
        texto: texto.substring(0, 50) + (texto.length > 50 ? '...' : '')
    });
    
    try {
        // ========== COMANDOS ADMIN ==========
        if (esAdmin(msg.from)) {
            const cmd = texto.toLowerCase().trim();
            logger.debug(`👑 Comando admin: ${cmd}`);
            
            if (cmd === 'reporte' || cmd === 'ventas') {
                await msg.reply(await generarReporteVentas());
                botHealth.incrementar('mensajesEnviados');
                return;
            }
            
            if (cmd === 'estadisticas' || cmd === 'stats') {
                const stats = await databaseService.getEstadisticas();
                await msg.reply(
                    `📊 *ESTADÍSTICAS*\n\n` +
                    `👥 Clientes: ${stats.clientes}\n` +
                    `📦 Productos: ${Object.keys(productos).length}\n` +
                    `💬 Conversaciones activas: ${Object.keys(conversaciones).length}\n` +
                    `⏳ Pendientes: ${Object.keys(pedidosPendientes).length}\n` +
                    `💰 Ingresos: ${stats.ingresos}\n` +
                    `📈 Tasa confirmación: ${stats.tasaConfirmacion}%\n\n` +
                    `*REPORTE* | *PENDIENTES* | *HEALTH*`
                );
                botHealth.incrementar('mensajesEnviados');
                return;
            }
            
            if (cmd === 'pendientes') {
                await msg.reply(listarPedidosPendientes());
                botHealth.incrementar('mensajesEnviados');
                return;
            }
            
            if (cmd.startsWith('confirmar ')) {
                const num = texto.substring(10).trim();
                const res = await confirmarEntrega(num);
                await msg.reply(res.mensaje);
                botHealth.incrementar('mensajesEnviados');
                return;
            }
            
            if (cmd.startsWith('rechazar ')) {
                const num = texto.substring(9).trim();
                const res = await rechazarPedido(num);
                await msg.reply(res.mensaje);
                botHealth.incrementar('mensajesEnviados');
                return;
            }
            
            if (cmd === 'health' || cmd === 'salud') {
                const healthStats = botHealth.getStats();
                const dbStats = await databaseService.getEstadisticas();
                
                await msg.reply(
                    `🏥 *HEALTH CHECK*\n\n` +
                    `⏰ Uptime: ${healthStats.uptimeFormato}\n` +
                    `📨 Recibidos: ${healthStats.mensajesRecibidos}\n` +
                    `📤 Enviados: ${healthStats.mensajesEnviados}\n` +
                    `❌ Errores: ${healthStats.errores}\n` +
                    `🕐 Último mensaje: ${healthStats.ultimoMensaje ? new Date(healthStats.ultimoMensaje).toLocaleTimeString('es-CO') : 'N/A'}\n\n` +
                    `💾 *BASE DE DATOS*\n` +
                    `👥 Clientes: ${dbStats.clientes}\n` +
                    `📦 Compras: ${dbStats.totalCompras}\n` +
                    `✅ Confirmadas: ${dbStats.comprasConfirmadas}\n` +
                    `📊 Tasa: ${dbStats.tasaConfirmacion}%\n\n` +
                    `📋 Cola Sheets: ${sheetsService.getCola()}\n` +
                    `🌍 Ambiente: ${config.env.toUpperCase()}`
                );
                botHealth.incrementar('mensajesEnviados');
                return;
            }
            
            if (cmd === 'whoami') {
                await msg.reply(`👑 *ADMIN VERIFICADO*\n\n📱 ${msg.from}\n\n✅ Acceso completo configurado`);
                botHealth.incrementar('mensajesEnviados');
                return;
            }
            
            if (cmd === 'ayuda' || cmd === 'help') {
                await msg.reply(
                    `👑 *COMANDOS ADMIN*\n\n` +
                    `📋 *PENDIENTES* - Ver pedidos\n` +
                    `✅ *CONFIRMAR [número]* - Aprobar\n` +
                    `❌ *RECHAZAR [número]* - Rechazar\n` +
                    `📊 *REPORTE* - Ventas del día\n` +
                    `📈 *ESTADISTICAS* - Stats generales\n` +
                    `🏥 *HEALTH* - Estado del sistema\n` +
                    `👤 *WHOAMI* - Verificar admin\n` +
                    `⏰ *HORARIO* - Ver horario\n` +
                    `📤 *EXPORTAR* - Procesar cola Sheets`
                );
                botHealth.incrementar('mensajesEnviados');
                return;
            }
            
            if (cmd === 'exportar' || cmd === 'sheets') {
                if (!sheetsService.isInitialized) {
                    await msg.reply(`📊 *SHEETS*\n\n⚠️ Desactivado o no inicializado\n\nVerifica configuración`);
                } else {
                    const res = await sheetsService.procesarCola();
                    await msg.reply(
                        `📤 *EXPORTACIÓN*\n\n` +
                        `✅ Procesadas: ${res.procesadas}\n` +
                        `❌ Errores: ${res.errores}\n` +
                        `📋 Restantes: ${sheetsService.getCola()}`
                    );
                }
                botHealth.incrementar('mensajesEnviados');
                return;
            }
            
            if (cmd === 'horario') {
                await msg.reply(
                    `⏰ *HORARIO*\n\n` +
                    `Estado: ${estaEnHorarioAtencion() ? '✅ ABIERTO' : '🔴 CERRADO'}\n\n` +
                    `📅 Todos los días\n` +
                    `🕐 ${config.horario.horaInicio}:00 - ${config.horario.horaFin}:00`
                );
                botHealth.incrementar('mensajesEnviados');
                return;
            }
            
            // Si llegó aquí, comando no reconocido
            logger.warn('Comando admin no reconocido', { cmd });
            return;
        }
        
        // ========== FUERA DE HORARIO ==========
        if (!estaEnHorarioAtencion() && !conversaciones[msg.from]?.esperandoPago) {
            await msg.reply(config.horario.mensajeFueraHorario);
            botHealth.incrementar('mensajesEnviados');
            logger.info('🌙 Mensaje fuera de horario', { from: msg.from.substring(0, 15) + '...' });
            return;
        }
        
        // ========== PROCESAMIENTO CON DELAY ==========
        logger.debug(`⏳ Programando respuesta en ${config.timeouts.respuesta}ms`);

        programarRespuesta(msg, async (mensajeFinal) => {
            const textoFinal = mensajeFinal.body.trim();
            logger.debug(`✅ Procesando mensaje final: ${textoFinal.substring(0, 30)}...`);

            try {
                // Actualizar última interacción
                await databaseService.actualizarUltimaInteraccion(mensajeFinal.from);
                
                const intencion = detectarIntencion(textoFinal);
                logger.debug(`🧠 Intención detectada: ${intencion.tipo}`);

                // Actualizar última actividad en conversación
                if (conversaciones[mensajeFinal.from]) {
                    conversaciones[mensajeFinal.from].ultimaActividad = Date.now();
                }

                switch (intencion.tipo) {
                    case 'saludo':
                        await mensajeFinal.reply(obtenerMenuPrincipal());
                        botHealth.incrementar('mensajesEnviados');
                        conversaciones[mensajeFinal.from] = { 
                            estado: 'menu',
                            ultimaActividad: Date.now()
                        };
                        break;

                    case 'despedida':
                        await mensajeFinal.reply('👋 ¡Gracias! Que tengas un excelente día 😊');
                        botHealth.incrementar('mensajesEnviados');
                        delete conversaciones[mensajeFinal.from];
                        break;

                    case 'menu':
                        await mensajeFinal.reply(obtenerMenuPrincipal());
                        botHealth.incrementar('mensajesEnviados');
                        conversaciones[mensajeFinal.from] = { 
                            estado: 'menu',
                            ultimaActividad: Date.now()
                        };
                        break;

                    case 'soporte':
                        await mensajeFinal.reply(infoSoporte);
                        botHealth.incrementar('mensajesEnviados');
                        conversaciones[mensajeFinal.from] = { 
                            estado: 'soporte',
                            ultimaActividad: Date.now()
                        };
                        break;

                    case 'historial':
                        await enviarHistorial(mensajeFinal);
                        break;

                    case 'producto':
                        await enviarProducto(mensajeFinal, intencion.codigo);
                        if (ventasPerdidas[mensajeFinal.from]) {
                            delete ventasPerdidas[mensajeFinal.from];
                        }
                        break;

                    case 'afirmacion':
                        if (conversaciones[mensajeFinal.from]?.estado === 'producto_mostrado') {
                            await enviarMediosPago(mensajeFinal);
                        } else {
                            await mensajeFinal.reply('👍 ¡Perfecto!\n\n*MENU* para ver opciones');
                            botHealth.incrementar('mensajesEnviados');
                        }
                        break;

                    case 'negacion':
                        if (conversaciones[mensajeFinal.from]?.estado === 'producto_mostrado') {
                            await mensajeFinal.reply('👌 No hay problema\n\n*MENU* para ver opciones');
                            botHealth.incrementar('mensajesEnviados');
                            conversaciones[mensajeFinal.from] = { 
                                estado: 'menu',
                                ultimaActividad: Date.now()
                            };
                        } else {
                            await mensajeFinal.reply('👌 Entendido\n\n*MENU* cuando necesites');
                            botHealth.incrementar('mensajesEnviados');
                        }
                        break;

                    default:
                        await mensajeFinal.reply('🤔 No entendí\n\n💡 Escribe:\n• Nombre del servicio (netflix)\n• *MENU*\n• *HISTORIAL*\n• *SOPORTE*');
                        botHealth.incrementar('mensajesEnviados');
                        break;
                }

            } catch (error) {
                botHealth.registrarError(error);
                logger.error('Error procesando mensaje', { 
                    error: error.message, 
                    stack: config.isDevelopment ? error.stack : undefined
                });
                await mensajeFinal.reply('😔 Disculpa, ocurrió un error.\n\n*MENU* para intentar de nuevo');
                botHealth.incrementar('mensajesEnviados');
            }
        });
        
    } catch (error) {
        botHealth.registrarError(error);
        logger.error('Error en event handler de mensajes', { 
            error: error.message,
            stack: config.isDevelopment ? error.stack : undefined
        });
    }
});

client.on('disconnected', (reason) => {
    logger.error('❌ Bot desconectado', { reason });
    logger.warn('🔄 Intentando reconectar...');
});

client.on('auth_failure', (msg) => {
    logger.error('❌ Fallo de autenticación', { msg });
    botHealth.registrarError(new Error('Auth failure: ' + msg));
});

client.on('loading_screen', (percent) => {
    logger.info(`⏳ Cargando WhatsApp Web: ${percent}%`);
});

// ==================== TAREAS PERIÓDICAS ====================
setInterval(() => {
    verificarRenovaciones();
    verificarVentasPerdidas();
}, config.timeouts.verificacionRenovaciones);

setInterval(verificarVentasPerdidas, config.timeouts.ventaPerdida / 2);

// Procesar cola de Sheets cada 5 minutos
if (config.sheets.enabled) {
    setInterval(async () => {
        if (sheetsService.getCola() > 0) {
            logger.info('Procesando cola automática de Sheets');
            await sheetsService.procesarCola();
        }
    }, 300000); // 5 minutos
}

// ==================== MANEJO DE ERRORES GLOBALES ====================
process.on('uncaughtException', (err) => {
    logger.error('❌ Uncaught Exception', { 
        error: err.message, 
        stack: config.isDevelopment ? err.stack : undefined
    });
    botHealth.registrarError(err);
});

process.on('unhandledRejection', (err) => {
    logger.error('❌ Unhandled Rejection', { 
        error: err?.message || err, 
        stack: config.isDevelopment ? err?.stack : undefined
    });
    if (err instanceof Error) {
        botHealth.registrarError(err);
    }
});

process.on('SIGINT', async () => {
    logger.warn('🛑 Recibida señal SIGINT, cerrando bot...');
    await client.destroy();
    process.exit(0);
});

process.on('SIGTERM', async () => {
    logger.warn('🛑 Recibida señal SIGTERM, cerrando bot...');
    await client.destroy();
    process.exit(0);
});

// ==================== INICIALIZACIÓN ====================
logger.info('═'.repeat(50));
logger.info('🚀 INICIANDO BOT MULTIPLAY MULTIMARCA');
logger.info('═'.repeat(50));
logger.info('🧠 IA activada');
logger.info('📝 Historial activado');
logger.info('🔔 Notificaciones activadas');
logger.info('🔄 Recuperación ventas activada');
logger.info('⏰ Auto-respuestas fuera horario activadas');
logger.info('📊 Google Sheets preparado');
logger.info('🔒 Rate limiting activado');
logger.info('🏥 Health monitoring activado');
logger.info('═'.repeat(50));
logger.info('⏳ Esperando código QR...');
logger.info('═'.repeat(50));

client.initialize();