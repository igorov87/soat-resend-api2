import * as dotenv from 'dotenv';
dotenv.config();

export class EnvironmentConfig {
    private static instance: EnvironmentConfig;

    /**
     * Obtiene la instancia única de EnvironmentConfig
     */
    static getInstance(): EnvironmentConfig {
        if (!EnvironmentConfig.instance) {
            EnvironmentConfig.instance = new EnvironmentConfig();
        }
        return EnvironmentConfig.instance;
    }

    // ============================================
    // Variables Generales
    // ============================================

    getLogLevel(): string {
        return process.env.LOG_LEVEL || 'info';
    }

    // ============================================
    // Variables de APIs – Reenvío de Póliza SOAT
    // ============================================

    getSoatPolicyApiUrl(): string {
        return process.env.SOAT_POLICY_API_URL || '';
    }

    getSoatBackendApiUrl(): string {
        return process.env.SOAT_BACKEND_API_URL || '';
    }

    getNotifyApiUrl(): string {
        return process.env.NOTIFY_API_URL || '';
    }

    getNotifyFromEmail(): string {
        return process.env.NOTIFY_FROM_EMAIL || '';
    }

    getNotifyFromName(): string {
        return process.env.NOTIFY_FROM_NAME || 'Interseguro';
    }
}

// ============================================
// Validación de Variables de Entorno
// ============================================

/**
 * Valida que las variables de entorno requeridas estén presentes
 * @throws Error si faltan variables requeridas
 */
export const validateEnvironments = (): void => {
    const required: string[] = [
        'SOAT_POLICY_API_URL',
        'SOAT_BACKEND_API_URL',
        'NOTIFY_API_URL',
        'NOTIFY_FROM_EMAIL',
    ];
    
    const missing = required.filter(key => !process.env[key]);
    
    if (missing.length > 0) {
        throw new Error(`Faltan variables de entorno requeridas: ${missing.join(', ')}`);
    }
};

// ============================================
// Export del Singleton (para uso en producción)
// ============================================

export const environmentConfig = EnvironmentConfig.getInstance();