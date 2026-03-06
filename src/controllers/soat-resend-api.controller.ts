import { Request, ResponseToolkit } from '@hapi/hapi';
import * as Boom from '@hapi/boom';
import { getLogger } from '../utils/logger';
import { Context, ContextRequestApplicationState } from '../middleware/context';
import { ResendPolicyRequest } from '../entities/soat-resend-api.entity';
import { ResendPolicyService } from '../services/soat-resend-api.service';
import { SoatPolicyIntegration, PolicyNotFoundError } from '../integrations/soat-policy.integration';
import { SoatBackendIntegration, CertificateNotAvailableError } from '../integrations/soat-backend.integration';
import { NotifyIntegration } from '../integrations/notify.integration';

/**
 * Controlador para el endpoint de reenvío de póliza SOAT
 */
export class SoatResendApiController {

    constructor() { }

    /**
     * Maneja la solicitud de reenvío de la última póliza SOAT vigente por placa
     * @param request - Solicitud HTTP con { plate, recipientEmail }
     * @param h - ResponseToolkit de Hapi
     */
    async resendPolicy(request: Request, h: ResponseToolkit) {
        const ctx = this.getContext(request);
        const payload = request.payload as ResendPolicyRequest;

        getLogger(ctx).info('Solicitud de reenvío de póliza recibida', {
            plate: payload.plate,
            recipientEmail: payload.recipientEmail,
        });

        const service = new ResendPolicyService(
            ctx,
            new SoatPolicyIntegration(ctx),
            new SoatBackendIntegration(ctx),
            new NotifyIntegration(ctx),
        );

        const result = await service.resendPolicy(payload);

        return h.response(result).code(200);
    }

    private getContext(request: Request): Context {
        return (request.app as ContextRequestApplicationState).context;
    }
}

export const soatResendApiController = new SoatResendApiController();

export const errorHandlerExtension = {
    name: 'soat-resend-error-handler',
    register: async (server: import('@hapi/hapi').Server) => {
        server.ext('onPreResponse', (request: Request, h: ResponseToolkit) => {
            const response = request.response;

            if (!('isBoom' in response) || !response.isBoom) {
                return h.continue;
            }

            const ctx = (request.app as ContextRequestApplicationState).context;
            const error = response as Boom.Boom & { data?: unknown };

            if (error instanceof PolicyNotFoundError) {
                getLogger(ctx).warn('Póliza no encontrada', { message: error.message });
                return h.response({
                    success: false,
                    error: { code: 'PLATE_NOT_FOUND', message: error.message },
                }).code(404);
            }

            if (error instanceof CertificateNotAvailableError) {
                getLogger(ctx).warn('Certificado no disponible', { message: error.message });
                return h.response({
                    success: false,
                    error: { code: 'DOCUMENT_NOT_AVAILABLE', message: error.message },
                }).code(422);
            }

            const statusCode = error.output?.statusCode ?? 500;
            getLogger(ctx).error('Error en la solicitud', {
                message: error.message,
                statusCode,
                url: request.url.pathname,
            });

            if (statusCode >= 400 && statusCode < 500) {
                return h.response({
                    success: false,
                    error: { code: 'VALIDATION_ERROR', message: error.message },
                }).code(statusCode);
            }

            return h.response({
                success: false,
                error: { code: 'INTERNAL_SERVER_ERROR', message: 'Ocurrió un error inesperado. Por favor intente nuevamente.' },
            }).code(500);
        });
    },
};
