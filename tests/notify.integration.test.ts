import { NotifyIntegration } from '../src/integrations/notify.integration';
import { NotifyEmailPayload } from '../src/integrations/notify.integration';
import { Context } from '../src/middleware/context';

jest.mock('../src/utils/environment', () => ({
    environmentConfig: {
        getNotifyApiUrl: jest.fn().mockReturnValue('http://mock-notify-api'),
    },
}));

jest.mock('../src/utils/logger', () => ({
    getLogger: jest.fn().mockReturnValue({
        info: jest.fn(),
        debug: jest.fn(),
        warn: jest.fn(),
        error: jest.fn(),
    }),
}));

const MOCK_CONTEXT: Context = {
    transactionId: 'test-tx-id',
    applicationId: 'test-app-id',
};

const buildEmailPayload = (overrides: Partial<NotifyEmailPayload> = {}): NotifyEmailPayload => ({
    title: 'Póliza SOAT – ABC-123',
    subject: 'Reenvío de Póliza SOAT – Placa [ABC-123]',
    htmlContent: '<html><body><p>Contenido del correo</p></body></html>',
    from: { email: 'noreply@interseguro.com.pe', name: 'Interseguro' },
    to: [{ email: 'cliente@correo.com' }],
    attachments: [{ name: 'SOAT_ABC-123_SOAT-2024-001.pdf', content: 'base64content==' }],
    ...overrides,
});

describe('NotifyIntegration.sendEmail', () => {

    let integration: NotifyIntegration;

    beforeEach(() => {
        jest.clearAllMocks();
        integration = new NotifyIntegration(MOCK_CONTEXT);
    });

    describe('Happy path', () => {
        it('debe retornar la respuesta con idCreated cuando el correo se encola exitosamente', async () => {
            // Arrange
            const mockResponse = { idCreated: 'email-id-001', status: 'queued', message: 'Email queued successfully' };
            global.fetch = jest.fn().mockResolvedValue({
                ok: true,
                status: 200,
                json: jest.fn().mockResolvedValue(mockResponse),
            } as unknown as Response);

            // Act
            const result = await integration.sendEmail(buildEmailPayload());

            // Assert
            expect(result.idCreated).toBe('email-id-001');
            expect(result.status).toBe('queued');
            expect(result.message).toBe('Email queued successfully');
        });

        it('debe llamar al endpoint correcto con método POST y headers de contexto', async () => {
            // Arrange
            const mockResponse = { idCreated: 'email-id-002', status: 'queued', message: 'ok' };
            global.fetch = jest.fn().mockResolvedValue({
                ok: true,
                status: 200,
                json: jest.fn().mockResolvedValue(mockResponse),
            } as unknown as Response);

            const payload = buildEmailPayload();

            // Act
            await integration.sendEmail(payload);

            // Assert
            expect(global.fetch).toHaveBeenCalledWith(
                'http://mock-notify-api/v1/notify/email',
                expect.objectContaining({
                    method: 'POST',
                    headers: expect.objectContaining({
                        'Content-Type': 'application/json',
                        'Transaction-ID': 'test-tx-id',
                        'Application-ID': 'test-app-id',
                    }),
                    body: JSON.stringify(payload),
                }),
            );
        });

        it('debe enviar el payload completo serializado en el body de la petición', async () => {
            // Arrange
            const mockResponse = { idCreated: 'email-id-003', status: 'queued', message: 'ok' };
            global.fetch = jest.fn().mockResolvedValue({
                ok: true,
                status: 200,
                json: jest.fn().mockResolvedValue(mockResponse),
            } as unknown as Response);

            const payload = buildEmailPayload({
                to: [{ email: 'destinatario1@correo.com' }, { email: 'destinatario2@correo.com' }],
            });

            // Act
            await integration.sendEmail(payload);

            // Assert
            const callArgs = (global.fetch as jest.Mock).mock.calls[0][1];
            const sentBody = JSON.parse(callArgs.body);
            expect(sentBody.to).toHaveLength(2);
            expect(sentBody.to[0].email).toBe('destinatario1@correo.com');
            expect(sentBody.attachments[0].name).toBe('SOAT_ABC-123_SOAT-2024-001.pdf');
        });

        it('debe enviar el correo sin adjuntos cuando no se proporcionan attachments', async () => {
            // Arrange
            const mockResponse = { idCreated: 'email-id-004', status: 'queued', message: 'ok' };
            global.fetch = jest.fn().mockResolvedValue({
                ok: true,
                status: 200,
                json: jest.fn().mockResolvedValue(mockResponse),
            } as unknown as Response);

            const payload = buildEmailPayload({ attachments: undefined });

            // Act
            const result = await integration.sendEmail(payload);

            // Assert
            expect(result.idCreated).toBe('email-id-004');
            expect(global.fetch).toHaveBeenCalledTimes(1);
        });
    });

    describe('Error: fallo en notify-api', () => {
        it('debe lanzar Error cuando la API responde 500', async () => {
            // Arrange
            global.fetch = jest.fn().mockResolvedValue({
                ok: false,
                status: 500,
                text: jest.fn().mockResolvedValue('Internal Server Error'),
            } as unknown as Response);

            // Act & Assert
            await expect(integration.sendEmail(buildEmailPayload()))
                .rejects.toThrow('Error al enviar correo via notify-api: 500');
        });

        it('debe lanzar Error cuando la API responde 503', async () => {
            // Arrange
            global.fetch = jest.fn().mockResolvedValue({
                ok: false,
                status: 503,
                text: jest.fn().mockResolvedValue('Service Unavailable'),
            } as unknown as Response);

            // Act & Assert
            await expect(integration.sendEmail(buildEmailPayload()))
                .rejects.toThrow('Error al enviar correo via notify-api: 503');
        });

        it('debe lanzar Error cuando la API responde 422', async () => {
            // Arrange
            global.fetch = jest.fn().mockResolvedValue({
                ok: false,
                status: 422,
                text: jest.fn().mockResolvedValue('Unprocessable Entity'),
            } as unknown as Response);

            // Act & Assert
            await expect(integration.sendEmail(buildEmailPayload()))
                .rejects.toThrow('Error al enviar correo via notify-api: 422');
        });

        it('debe propagar el error cuando fetch falla por red', async () => {
            // Arrange
            global.fetch = jest.fn().mockRejectedValue(new Error('Network unreachable'));

            // Act & Assert
            await expect(integration.sendEmail(buildEmailPayload()))
                .rejects.toThrow('Network unreachable');
        });
    });
});
