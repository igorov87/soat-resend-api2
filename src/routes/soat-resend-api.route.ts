import * as Joi from 'joi';
import { Request, ResponseToolkit, Server } from '@hapi/hapi';
import * as Boom from '@hapi/boom';
import { soatResendApiController } from '../controllers/soat-resend-api.controller';
import { getLogger } from '../utils/logger';
import { ContextRequestApplicationState } from '../middleware/context';

const resendPolicySchema = Joi.object({
    plate: Joi.string()
        .pattern(/^[A-Z0-9]{3}-?[0-9]{3}$/)
        .min(6)
        .max(7)
        .required()
        .messages({
            'string.pattern.base': "El campo 'plate' debe tener un formato válido (ej: ABC-123 o ABC123).",
            'any.required': "El campo 'plate' es requerido.",
        }),
    recipientEmail: Joi.string()
        .email()
        .required()
        .messages({
            'string.email': "El campo 'recipientEmail' debe ser un correo electrónico válido.",
            'any.required': "El campo 'recipientEmail' es requerido.",
        }),
});

export const soatResendApiRoutes = (server: Server): void => {
    server.route({
        method: 'POST',
        path: '/v1/policy/resend',
        options: {
            validate: {
                payload: resendPolicySchema,
                failAction: (request: Request, h: ResponseToolkit, err: Error | undefined) => {
                    const ctx = (request.app as ContextRequestApplicationState).context;
                    getLogger(ctx).warn('Validación fallida en /v1/policy/resend', {
                        error: err?.message,
                    });
                    return Boom.badRequest(err?.message ?? 'Datos de solicitud inválidos');
                },
            },
        },
        handler: (request: Request, h: ResponseToolkit) =>
            soatResendApiController.resendPolicy(request, h),
    });
};
