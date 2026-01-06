const logger = require('./logger');

class Validators {
    static esNumeroValido(numero) {
        if (!numero || typeof numero !== 'string') {
            return false;
        }
        
        // Validar formato de WhatsApp
        const regex = /^(\d{10,15}@c\.us|\d{10,15}@lid)$/;
        return regex.test(numero);
    }

    static esTextoSeguro(texto) {
        if (!texto || typeof texto !== 'string') {
            return false;
        }
        
        const textoLimpio = texto.trim();
        
        // Longitud razonable
        if (textoLimpio.length === 0 || textoLimpio.length > 5000) {
            logger.warn('Texto fuera de rango', { longitud: texto.length });
            return false;
        }
        
        // Detectar spam (muchos caracteres repetidos)
        if (/(.)\1{30,}/.test(textoLimpio)) {
            logger.warn('Spam detectado - caracteres repetidos');
            return false;
        }
        
        // Detectar flood de emojis
        const emojiCount = (textoLimpio.match(/[\u{1F600}-\u{1F64F}\u{1F300}-\u{1F5FF}\u{1F680}-\u{1F6FF}\u{2600}-\u{26FF}\u{2700}-\u{27BF}]/gu) || []).length;
        if (emojiCount > 50) {
            logger.warn('Spam detectado - muchos emojis');
            return false;
        }
        
        // Detectar scripts maliciosos
        const patronesPeligrosos = [
            /<script/i,
            /javascript:/i,
            /on\w+\s*=/i,  // onclick=, onerror=, etc.
            /eval\(/i
        ];
        
        if (patronesPeligrosos.some(patron => patron.test(textoLimpio))) {
            logger.error('⚠️ Contenido peligroso detectado');
            return false;
        }
        
        return true;
    }

    static esPrecioValido(precio) {
        if (!precio || typeof precio !== 'string') {
            return false;
        }
        
        // Acepta tanto punto como coma como separador de miles
        // Ejemplos válidos: $9.000, $9,000, $9000
        const regex = /^\$[\d,.]+$/;
        return regex.test(precio);
    }

    static sanitizarNumero(numero) {
        if (!numero) return null;
        
        // Remover caracteres no numéricos excepto @c.us y @lid
        let sanitizado = numero.toString().trim();
        
        // Si ya tiene formato correcto, retornar
        if (this.esNumeroValido(sanitizado)) {
            return sanitizado;
        }
        
        // Intentar limpiar y formatear
        const soloNumeros = sanitizado.replace(/[^\d]/g, '');
        
        // Si comienza con 57 (Colombia), mantenerlo
        if (soloNumeros.length >= 10) {
            // Detectar si es @lid o @c.us del original
            if (sanitizado.includes('@lid')) {
                return `${soloNumeros}@lid`;
            }
            return `${soloNumeros}@c.us`;
        }
        
        return null;
    }

    static validarProducto(producto) {
        const required = ['nombre', 'descripcion', 'precio', 'duracion', 'imagen', 'palabrasClave'];
        
        for (const field of required) {
            if (producto[field] === undefined || producto[field] === null) {
                logger.error('Producto inválido - campo faltante', { 
                    field, 
                    producto: producto?.nombre || 'desconocido' 
                });
                return false;
            }
        }
        
        // Validar tipos
        if (typeof producto.nombre !== 'string' || producto.nombre.length === 0) {
            logger.error('Producto inválido - nombre inválido');
            return false;
        }
        
        if (!this.esPrecioValido(producto.precio)) {
            logger.error('Producto inválido - precio inválido', { precio: producto.precio });
            return false;
        }
        
        if (typeof producto.duracion !== 'number' || producto.duracion < 0) {
            logger.error('Producto inválido - duración inválida');
            return false;
        }
        
        if (!Array.isArray(producto.palabrasClave) || producto.palabrasClave.length === 0) {
            logger.error('Producto inválido - palabras clave inválidas');
            return false;
        }
        
        return true;
    }

    static validarEmail(email) {
        if (!email || typeof email !== 'string') {
            return false;
        }
        
        const regex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
        return regex.test(email);
    }

    static sanitizarTexto(texto) {
        if (!texto) return '';
        
        return texto
            .toString()
            .trim()
            .replace(/[<>]/g, '') // Remover < y >
            .substring(0, 5000);   // Limitar longitud
    }
}

module.exports = Validators;
