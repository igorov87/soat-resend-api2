import { getLogger } from '../utils/logger';
import { Context } from '../middleware/context';
import { environmentConfig } from '../utils/environment';

interface NotifyEmailAttachment {
    name: string;
    content?: string;
    url?: string;
}

interface NotifyEmailPayload {
    title: string;
    subject: string;
    htmlContent: string;
    from: {
        email: string;
        name?: string;
    };
    to: Array<{ email: string }>;
    attachments?: NotifyEmailAttachment[];
}

interface NotifyEmailResponse {
    status: string;
    message: string;
    idCreated: string;
}

/**
 * Integración con notify-api para envío de correos electrónicos
 */
export class NotifyIntegration {

    constructor(private readonly ctx: Context) { }

    /**
     * Encola un correo electrónico con adjunto opcional
     * @param payload - Datos del correo a enviar
     * @returns ID del correo creado en notify-api
     */
    async sendEmail(payload: NotifyEmailPayload): Promise<NotifyEmailResponse> {
        const baseUrl = environmentConfig.getNotifyApiUrl();
        const url = `${baseUrl}/v1/notify/email`;

        getLogger(this.ctx).info('Enviando correo via notify-api', {
            to: payload.to.map(t => t.email),
            subject: payload.subject,
        });

        const response = await fetch(url, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Transaction-ID': this.ctx.transactionId,
                'Application-ID': this.ctx.applicationId,
            },
            body: JSON.stringify(payload),
        });

        if (!response.ok) {
            const errorBody = await response.text();
            getLogger(this.ctx).error('Error al enviar correo via notify-api', {
                status: response.status,
                errorBody,
            });
            throw new Error(`Error al enviar correo via notify-api: ${response.status}`);
        }

        const body = await response.json() as NotifyEmailResponse;

        getLogger(this.ctx).info('Correo encolado exitosamente', { idCreated: body.idCreated });

        return body;
    }
}

export type { NotifyEmailPayload, NotifyEmailAttachment };
