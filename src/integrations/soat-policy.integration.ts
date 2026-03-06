import { getLogger } from '../utils/logger';
import { Context } from '../middleware/context';
import { PolicyData } from '../entities/soat-resend-api.entity';
import { environmentConfig } from '../utils/environment';

export class PolicyNotFoundError extends Error {
    constructor(plate: string) {
        super(`No se encontró la placa '${plate}' en el sistema.`);
        this.name = 'PolicyNotFoundError';
    }
}

/**
 * Integración con api-soat-policy para consulta de pólizas SOAT
 */
export class SoatPolicyIntegration {

    constructor(private readonly ctx: Context) { }

    /**
     * Obtiene la última póliza SOAT asociada a una placa vehicular
     * @param plate - Número de placa del vehículo
     * @returns Datos de la última póliza encontrada
     * @throws PolicyNotFoundError cuando no existe póliza para la placa
     */
    async getLastPolicyByPlate(plate: string): Promise<PolicyData> {
        const baseUrl = environmentConfig.getSoatPolicyApiUrl();
        const url = `${baseUrl}/v1/policy/last-policy-by-plate/${encodeURIComponent(plate)}`;

        getLogger(this.ctx).info('Consultando última póliza por placa', { plate, url });

        const response = await fetch(url, {
            method: 'GET',
            headers: {
                'Content-Type': 'application/json',
                'Transaction-ID': this.ctx.transactionId,
                'Application-ID': this.ctx.applicationId,
            },
        });

        if (response.status === 404) {
            getLogger(this.ctx).warn('Póliza no encontrada para la placa', { plate });
            throw new PolicyNotFoundError(plate);
        }

        if (!response.ok) {
            const errorBody = await response.text();
            getLogger(this.ctx).error('Error al consultar póliza por placa', { plate, status: response.status, errorBody });
            throw new Error(`Error al consultar api-soat-policy: ${response.status}`);
        }

        const body = await response.json() as { data: { startDate: string; endDate: string; policyNumber: string; saleId: number; status: string } };

        getLogger(this.ctx).info('Póliza obtenida exitosamente', { plate, policyNumber: body.data.policyNumber });

        return {
            policyNumber: body.data.policyNumber,
            startDate: body.data.startDate,
            endDate: body.data.endDate,
            status: body.data.status,
            saleId: body.data.saleId,
        };
    }
}
