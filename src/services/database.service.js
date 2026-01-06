const fs = require('fs').promises;
const fsSync = require('fs');
const logger = require('../utils/logger');
const config = require('../config/config');
const Validators = require('../utils/validators');

class DatabaseService {
    constructor() {
        this.dbPath = config.archivos.clientesDB;
        this.db = null;
        this.isInitialized = false;
        this.saveQueue = [];
        this.isSaving = false;
        this.pendingChanges = false;
        this.saveTimer = null;
    }

    async init() {
        try {
            if (fsSync.existsSync(this.dbPath)) {
                const data = await fs.readFile(this.dbPath, 'utf8');
                this.db = JSON.parse(data);
                logger.info('Base de datos cargada', { clientes: Object.keys(this.db).length });
            } else {
                this.db = {};
                await this._doSave();
                logger.info('Base de datos inicializada');
            }
            this.isInitialized = true;
            return true;
        } catch (error) {
            logger.error('Error inicializando BD', { error: error.message });
            this.db = {};
            return false;
        }
    }

    async save(immediate = false) {
        this.pendingChanges = true;

        // Si es inmediato (confirmación de compra), guardar ya
        if (immediate) {
            return this._doSave();
        }

        // Si no, programar guardado en 5 segundos
        if (this.saveTimer) {
            clearTimeout(this.saveTimer);
        }

        this.saveTimer = setTimeout(() => {
            if (this.pendingChanges) {
                this._doSave();
            }
        }, 5000);

        return true;
    }

    async _doSave() {
        if (this.isSaving) {
            return new Promise((resolve) => {
                this.saveQueue.push(resolve);
            });
        }

        this.isSaving = true;
        this.pendingChanges = false;

        try {
            // Crear backup antes de guardar
            if (fsSync.existsSync(this.dbPath)) {
                const backupPath = `${this.dbPath}.backup`;
                await fs.copyFile(this.dbPath, backupPath);
            }

            await fs.writeFile(
                this.dbPath,
                JSON.stringify(this.db, null, 2),
                'utf8'
            );

            logger.debug('BD guardada exitosamente');

            // Resolver promesas en cola
            while (this.saveQueue.length > 0) {
                const resolve = this.saveQueue.shift();
                resolve();
            }

            return true;
        } catch (error) {
            logger.error('Error guardando BD', { error: error.message });
            return false;
        } finally {
            this.isSaving = false;
        }
    }

    getCliente(numero) {
        return this.db[numero] || null;
    }

    async registrarCompra(numeroCliente, codigoProducto, producto, confirmada = false) {
        try {
            // Validación y sanitización
            const numeroLimpio = Validators.sanitizarNumero(numeroCliente);
            if (!numeroLimpio) {
                throw new Error('Número de cliente inválido');
            }

            if (!Validators.validarProducto(producto)) {
                throw new Error('Producto inválido');
            }

            if (!this.db[numeroLimpio]) {
                this.db[numeroLimpio] = {
                    compras: [],
                    primeraCompra: new Date().toISOString()
                };
            }

            const fechaCompra = new Date();
            const fechaVencimiento = new Date(fechaCompra);
            fechaVencimiento.setDate(fechaVencimiento.getDate() + producto.duracion);

            const compra = {
                producto: codigoProducto.toUpperCase(),
                nombreProducto: producto.nombre,
                precio: producto.precio,
                fechaCompra: fechaCompra.toISOString(),
                fechaVencimiento: producto.duracion > 0 ? fechaVencimiento.toISOString() : null,
                duracion: producto.duracion,
                confirmada,
                entregada: false,
                notificadoRenovacion7dias: false,
                notificadoRenovacion3dias: false,
                notificadoRenovacion1dia: false
            };

            this.db[numeroLimpio].compras.push(compra);
            await this.save(false); // Guardado diferido

            logger.info('Compra registrada', {
                cliente: numeroLimpio.substring(0, 10) + '...',
                producto: producto.nombre,
                confirmada
            });

            return compra;
        } catch (error) {
            logger.error('Error registrando compra', { error: error.message });
            throw error;
        }
    }

    async confirmarCompra(numeroCliente, index = -1) {
        try {
            const cliente = this.db[numeroCliente];
            if (!cliente || !cliente.compras.length) {
                return false;
            }

            const compra = index === -1 
                ? cliente.compras[cliente.compras.length - 1]
                : cliente.compras[index];

            if (!compra) return false;

            compra.confirmada = true;
            compra.entregada = true;
            compra.fechaEntrega = new Date().toISOString();

            await this.save(true); // IMPORTANTE: Guardado inmediato

            logger.info('Compra confirmada', {
                cliente: numeroCliente.substring(0, 10) + '...',
                producto: compra.nombreProducto
            });

            return true;
        } catch (error) {
            logger.error('Error confirmando compra', { error: error.message });
            return false;
        }
    }

    getAllClientes() {
        return this.db;
    }

    async actualizarUltimaInteraccion(numeroCliente) {
        try {
            if (!this.db[numeroCliente]) {
                this.db[numeroCliente] = {
                    compras: [],
                    primeraCompra: null,
                    ultimaInteraccion: new Date().toISOString()
                };
            } else {
                this.db[numeroCliente].ultimaInteraccion = new Date().toISOString();
            }

            await this.save(false); // Guardado diferido

            logger.debug('Última interacción actualizada', {
                cliente: numeroCliente.substring(0, 10) + '...'
            });

            return true;
        } catch (error) {
            logger.error('Error actualizando última interacción', {
                error: error.message
            });
            return false;
        }
    }

    async getEstadisticas() {
        const clientes = Object.keys(this.db).length;
        let totalCompras = 0;
        let comprasConfirmadas = 0;
        let ingresos = 0;

        for (const cliente of Object.values(this.db)) {
            totalCompras += cliente.compras?.length || 0;
            
            for (const compra of (cliente.compras || [])) {
                if (compra.confirmada) {
                    comprasConfirmadas++;
                    
                    // Calcular ingresos
                    const precio = parseInt(compra.precio.replace(/[^0-9]/g, ''));
                    if (!isNaN(precio)) {
                        ingresos += precio;
                    }
                }
            }
        }

        const comprasPendientes = totalCompras - comprasConfirmadas;

        return {
            clientes,
            totalCompras,
            comprasConfirmadas,
            comprasPendientes,
            tasaConfirmacion: totalCompras > 0 ? 
                ((comprasConfirmadas / totalCompras) * 100).toFixed(2) : 0,
            ingresos: ingresos.toLocaleString('es-CO')
        };
    }
}

module.exports = new DatabaseService();