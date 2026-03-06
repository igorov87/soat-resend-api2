import axios, { AxiosInstance, AxiosError } from 'axios';
import { getLogger } from '../utils/logger';
import { Context } from '../middleware/context';
import { ClientData } from '../entities/soat-resend-api.entity';
import { environmentConfig } from '../utils/environment';

const TIMEOUT_MS = 10000;

export class CertificateNotAvailableError extends Error {
    constructor(plate: string) {
        super(`El documento PDF de la póliza no se encuentra disponible para la placa '${plate}'.`);
        this.name = 'CertificateNotAvailableError';
    }
}

interface ValidatePlateResponse {
    content: {
        car: {
            plate: string;
            make: string;
            model: string;
            year: number;
            seats: number;
            serial: string;
            category: string;
            use: string;
        };
        client: {
            name: string;
            paternalSurname: string;
            maternalSurname: string;
            email: string;
            document: string;
            documentType: string;
        };
    };
}

/**
 * Integración con soat-backend para validación de placa y obtención de certificado PDF
 */
export class SoatBackendIntegration {

    private readonly client: AxiosInstance;

    constructor(private readonly ctx: Context) {
        this.client = axios.create({
            baseURL: environmentConfig.getSoatBackendApiUrl(),
            timeout: TIMEOUT_MS,
            headers: {
                'Content-Type': 'application/json',
                'Transaction-ID': ctx.transactionId,
                'Application-ID': ctx.applicationId,
            },
        });
    }

    /**
     * Valida una placa y obtiene información del cliente titular
     * @param plate - Número de placa del vehículo
     * @returns Datos del cliente titular del vehículo
     */
    async validatePlate(plate: string): Promise<ClientData> {
        getLogger(this.ctx).info('Validando placa en soat-backend', { plate });

        try {
            const { data } = await this.client.get<ValidatePlateResponse>(
                '/aut01b/v1/quote/validate-plate',
                { params: { plate } },
            );

            const { client } = data.content;
            const fullName = [client.name, client.paternalSurname, client.maternalSurname]
                .filter(Boolean)
                .join(' ')
                .trim();

            getLogger(this.ctx).info('Datos de cliente obtenidos', { plate, documentType: client.documentType });

            return {
                fullName,
                documentType: client.documentType,
                documentNumber: client.document,
                email: client.email,
            };
        } catch (error) {
            const axiosError = error as AxiosError;
            if (axiosError.response) {
                getLogger(this.ctx).error('Error HTTP al validar placa en soat-backend', {
                    plate,
                    status: axiosError.response.status,
                    data: axiosError.response.data,
                });
                throw new Error(`Error al consultar soat-backend validate-plate: ${axiosError.response.status}`);
            }
            getLogger(this.ctx).error('Error de red al validar placa en soat-backend', {
                plate,
                message: axiosError.message,
                code: axiosError.code,
            });
            throw new Error(`Error de conexión con soat-backend validate-plate: ${axiosError.message}`);
        }
    }

    /**
     * Descarga el certificado SOAT en formato PDF para una placa dada
     * @param plate - Número de placa del vehículo
     * @returns Contenido del PDF en base64
     * @throws CertificateNotAvailableError cuando el PDF no está disponible
     */
    async getCertificatePdf(plate: string): Promise<string> {
        getLogger(this.ctx).info('Descargando certificado PDF', { plate });

        try {
            const response = await this.client.get<ArrayBuffer>(
                `/aut01b/v1/public/certificate/${encodeURIComponent(plate)}`,
                { responseType: 'arraybuffer' },
            );

            const contentType: string = response.headers['content-type'] ?? '';
            if (!contentType.includes('application/pdf')) {
                getLogger(this.ctx).warn('Respuesta no es PDF, asumiendo no disponible', { plate, contentType });
                throw new CertificateNotAvailableError(plate);
            }

            const base64 = Buffer.from(response.data).toString('base64');
            getLogger(this.ctx).info('Certificado PDF descargado exitosamente', { plate, sizeBytes: response.data.byteLength });

            return base64;
        } catch (error) {
            if (error instanceof CertificateNotAvailableError) {
                throw error;
            }

            const axiosError = error as AxiosError;
            if (axiosError.response) {
                const { status } = axiosError.response;
                if (status === 404 || status === 422) {
                    getLogger(this.ctx).warn('Certificado PDF no disponible', { plate, status });
                    throw new CertificateNotAvailableError(plate);
                }
                getLogger(this.ctx).error('Error HTTP al descargar certificado PDF', {
                    plate,
                    status,
                    data: axiosError.response.data,
                });
                throw new Error(`Error al consultar soat-backend certificate: ${status}`);
            }
            getLogger(this.ctx).error('Error de red al descargar certificado PDF', {
                plate,
                message: axiosError.message,
                code: axiosError.code,
            });
            throw new Error(`Error de conexión con soat-backend certificate: ${axiosError.message}`);
        }
    }
}
