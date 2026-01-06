const fs = require('fs').promises;
const fsSync = require('fs');
const path = require('path');

async function backup() {
    try {
        const fecha = new Date().toISOString().split('T')[0];
        const hora = new Date().toLocaleTimeString('es-CO').replace(/:/g, '-');
        const backupDir = path.join(__dirname, '../backups', `${fecha}_${hora}`);
        
        console.log('🔄 Iniciando backup...');
        
        // Crear directorio de backup
        await fs.mkdir(backupDir, { recursive: true });
        console.log(`✅ Directorio creado: ${backupDir}`);
        
        // Backup BD
        const dbPath = path.join(__dirname, '../clientes_db.json');
        if (fsSync.existsSync(dbPath)) {
            await fs.copyFile(dbPath, path.join(backupDir, 'clientes_db.json'));
            console.log('✅ Base de datos respaldada');
        } else {
            console.log('⚠️  Base de datos no encontrada');
        }
        
        // Backup logs del día
        const logsDir = path.join(__dirname, '../logs');
        if (fsSync.existsSync(logsDir)) {
            const logs = await fs.readdir(logsDir);
            const logsDia = logs.filter(f => f.includes(fecha));
            
            if (logsDia.length > 0) {
                const logsBackupDir = path.join(backupDir, 'logs');
                await fs.mkdir(logsBackupDir, { recursive: true });
                
                for (const log of logsDia) {
                    await fs.copyFile(
                        path.join(logsDir, log),
                        path.join(logsBackupDir, log)
                    );
                }
                console.log(`✅ ${logsDia.length} archivo(s) de logs respaldados`);
            }
        }
        
        // Crear archivo de metadata
        const metadata = {
            fecha: new Date().toISOString(),
            version: '1.0.0',
            archivos: []
        };
        
        const archivos = await fs.readdir(backupDir, { recursive: true });
        metadata.archivos = archivos;
        
        await fs.writeFile(
            path.join(backupDir, 'metadata.json'),
            JSON.stringify(metadata, null, 2)
        );
        
        console.log('═'.repeat(50));
        console.log(`✅ Backup completado exitosamente`);
        console.log(`📁 Ubicación: ${backupDir}`);
        console.log(`📊 Archivos: ${archivos.length}`);
        console.log('═'.repeat(50));
        
        // Limpiar backups antiguos (más de 30 días)
        await limpiarBackupsAntiguos();
        
    } catch (error) {
        console.error('❌ Error en backup:', error.message);
        process.exit(1);
    }
}

async function limpiarBackupsAntiguos() {
    try {
        const backupsDir = path.join(__dirname, '../backups');
        if (!fsSync.existsSync(backupsDir)) return;
        
        const backups = await fs.readdir(backupsDir);
        const ahora = new Date();
        let eliminados = 0;
        
        for (const backup of backups) {
            const backupPath = path.join(backupsDir, backup);
            const stats = await fs.stat(backupPath);
            const dias = (ahora - stats.mtime) / (1000 * 60 * 60 * 24);
            
            if (dias > 30) {
                await fs.rm(backupPath, { recursive: true, force: true });
                eliminados++;
            }
        }
        
        if (eliminados > 0) {
            console.log(`🗑️  ${eliminados} backup(s) antiguo(s) eliminado(s)`);
        }
    } catch (error) {
        console.warn('⚠️  Error limpiando backups antiguos:', error.message);
    }
}

// Ejecutar
backup();