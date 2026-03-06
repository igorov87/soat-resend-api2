import { ResendPolicyService } from '../src/services/soat-resend-api.service';
import { SoatPolicyIntegration, PolicyNotFoundError } from '../src/integrations/soat-policy.integration';
import { SoatBackendIntegration, CertificateNotAvailableError } from '../src/integrations/soat-backend.integration';
import { NotifyIntegration } from '../src/integrations/notify.integration';
import { Context } from '../src/middleware/context';
import { PolicyData, ClientData } from '../src/entities/soat-resend-api.entity';

jest.mock('../src/utils/environment', () => ({
    environmentConfig: {
        getSoatPolicyApiUrl: jest.fn().mockReturnValue('http://mock-policy'),
        getSoatBackendApiUrl: jest.fn().mockReturnValue('http://mock-backend'),
        getNotifyApiUrl: jest.fn().mockReturnValue('http://mock-notify'),
        getNotifyFromEmail: jest.fn().mockReturnValue('noreply@interseguro.com.pe'),
        getNotifyFromName: jest.fn().mockReturnValue('Interseguro'),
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
    transactionId: 'test-transaction-id',
    applicationId: 'test-app-id',
};

const MOCK_POLICY_DATA: PolicyData = {
    policyNumber: 'SOAT-2024-00123456',
    startDate: '2024-01-01',
    endDate: '2025-01-01',
    status: 'vigente',
    saleId: 100,
};

const MOCK_CLIENT_DATA: ClientData = {
    fullName: 'Juan Perez Lopez',
    documentType: 'DNI',
    documentNumber: '12345678',
    email: 'juan.perez@email.com',
};

const MOCK_PDF_BASE64 = Buffer.from('%PDF-1.4 mock').toString('base64');

const buildService = (
    policyIntegration: Partial<SoatPolicyIntegration>,
    backendIntegration: Partial<SoatBackendIntegration>,
    notifyIntegration: Partial<NotifyIntegration>,
): ResendPolicyService => {
    return new ResendPolicyService(
        MOCK_CONTEXT,
        policyIntegration as SoatPolicyIntegration,
        backendIntegration as SoatBackendIntegration,
        notifyIntegration as NotifyIntegration,
    );
};

describe('ResendPolicyService.resendPolicy', () => {

    afterEach(() => {
        jest.clearAllMocks();
    });

    describe('Happy path', () => {
        it('debe reenviar la póliza exitosamente cuando todos los servicios responden correctamente', async () => {
            // Arrange
            const getLastPolicyByPlate = jest.fn().mockResolvedValue(MOCK_POLICY_DATA);
            const validatePlate = jest.fn().mockResolvedValue(MOCK_CLIENT_DATA);
            const getCertificatePdf = jest.fn().mockResolvedValue(MOCK_PDF_BASE64);
            const sendEmail = jest.fn().mockResolvedValue({ idCreated: 'email-001', status: 'queued', message: 'ok' });

            const service = buildService(
                { getLastPolicyByPlate },
                { validatePlate, getCertificatePdf },
                { sendEmail },
            );

            // Act
            const result = await service.resendPolicy({ plate: 'ABC-123', recipientEmail: 'cliente@correo.com' });

            // Assert
            expect(result.success).toBe(true);
            expect(result.message).toBe('La póliza SOAT fue reenviada exitosamente al correo indicado.');
            expect(result.data.plate).toBe('ABC-123');
            expect(result.data.policyNumber).toBe('SOAT-2024-00123456');
            expect(result.data.recipientEmail).toBe('cliente@correo.com');
            expect(result.data.attachmentName).toBe('SOAT_ABC-123_SOAT-2024-00123456.pdf');

            expect(getLastPolicyByPlate).toHaveBeenCalledWith('ABC-123');
            expect(validatePlate).toHaveBeenCalledWith('ABC-123');
            expect(getCertificatePdf).toHaveBeenCalledWith('ABC-123');
            expect(sendEmail).toHaveBeenCalledWith(
                expect.objectContaining({
                    subject: 'Reenvío de Póliza SOAT – Placa [ABC-123]',
                    to: [{ email: 'cliente@correo.com' }],
                    attachments: [
                        expect.objectContaining({
                            name: 'SOAT_ABC-123_SOAT-2024-00123456.pdf',
                            content: MOCK_PDF_BASE64,
                        }),
                    ],
                }),
            );
        });

        it('debe construir el correo con los datos correctos del cliente y póliza', async () => {
            // Arrange
            const getLastPolicyByPlate = jest.fn().mockResolvedValue(MOCK_POLICY_DATA);
            const validatePlate = jest.fn().mockResolvedValue(MOCK_CLIENT_DATA);
            const getCertificatePdf = jest.fn().mockResolvedValue(MOCK_PDF_BASE64);
            const sendEmail = jest.fn().mockResolvedValue({ idCreated: 'email-002', status: 'queued', message: 'ok' });

            const service = buildService(
                { getLastPolicyByPlate },
                { validatePlate, getCertificatePdf },
                { sendEmail },
            );

            // Act
            await service.resendPolicy({ plate: 'XYZ-789', recipientEmail: 'asesor@interseguro.com.pe' });

            // Assert
            const emailPayload = sendEmail.mock.calls[0][0];
            expect(emailPayload.htmlContent).toContain('Juan Perez Lopez');
            expect(emailPayload.htmlContent).toContain('SOAT-2024-00123456');
            expect(emailPayload.htmlContent).toContain('XYZ-789');
            expect(emailPayload.from.email).toBe('noreply@interseguro.com.pe');
            expect(emailPayload.from.name).toBe('Interseguro');
        });

        it('debe generar el nombre del adjunto con el formato correcto SOAT_[placa]_[póliza].pdf', async () => {
            // Arrange
            const policyData: PolicyData = { ...MOCK_POLICY_DATA, policyNumber: 'SOAT-2025-00999' };
            const getLastPolicyByPlate = jest.fn().mockResolvedValue(policyData);
            const validatePlate = jest.fn().mockResolvedValue(MOCK_CLIENT_DATA);
            const getCertificatePdf = jest.fn().mockResolvedValue(MOCK_PDF_BASE64);
            const sendEmail = jest.fn().mockResolvedValue({ idCreated: 'email-003', status: 'queued', message: 'ok' });

            const service = buildService(
                { getLastPolicyByPlate },
                { validatePlate, getCertificatePdf },
                { sendEmail },
            );

            // Act
            const result = await service.resendPolicy({ plate: 'DEF-456', recipientEmail: 'otro@correo.com' });

            // Assert
            expect(result.data.attachmentName).toBe('SOAT_DEF-456_SOAT-2025-00999.pdf');
        });
    });

    describe('Error: póliza no encontrada', () => {
        it('debe lanzar PolicyNotFoundError cuando la placa no existe en el sistema', async () => {
            // Arrange
            const getLastPolicyByPlate = jest.fn().mockRejectedValue(
                new PolicyNotFoundError('ABC-123'),
            );
            const validatePlate = jest.fn();
            const getCertificatePdf = jest.fn();
            const sendEmail = jest.fn();

            const service = buildService(
                { getLastPolicyByPlate },
                { validatePlate, getCertificatePdf },
                { sendEmail },
            );

            // Act & Assert
            await expect(
                service.resendPolicy({ plate: 'ABC-123', recipientEmail: 'cliente@correo.com' }),
            ).rejects.toThrow(PolicyNotFoundError);

            expect(validatePlate).not.toHaveBeenCalled();
            expect(getCertificatePdf).not.toHaveBeenCalled();
            expect(sendEmail).not.toHaveBeenCalled();
        });
    });

    describe('Error: fallo al validar placa en soat-backend', () => {
        it('debe propagar el error cuando validatePlate falla y no llama a getCertificatePdf ni sendEmail', async () => {
            // Arrange
            const getLastPolicyByPlate = jest.fn().mockResolvedValue(MOCK_POLICY_DATA);
            const validatePlate = jest.fn().mockRejectedValue(
                new Error('Error al consultar soat-backend validate-plate: 503'),
            );
            const getCertificatePdf = jest.fn();
            const sendEmail = jest.fn();

            const service = buildService(
                { getLastPolicyByPlate },
                { validatePlate, getCertificatePdf },
                { sendEmail },
            );

            // Act & Assert
            await expect(
                service.resendPolicy({ plate: 'ABC-123', recipientEmail: 'cliente@correo.com' }),
            ).rejects.toThrow('Error al consultar soat-backend validate-plate: 503');

            expect(getLastPolicyByPlate).toHaveBeenCalledTimes(1);
            expect(validatePlate).toHaveBeenCalledTimes(1);
            expect(getCertificatePdf).not.toHaveBeenCalled();
            expect(sendEmail).not.toHaveBeenCalled();
        });
    });

    describe('Error: certificado PDF no disponible', () => {
        it('debe lanzar CertificateNotAvailableError cuando el PDF no está disponible', async () => {
            // Arrange
            const getLastPolicyByPlate = jest.fn().mockResolvedValue(MOCK_POLICY_DATA);
            const validatePlate = jest.fn().mockResolvedValue(MOCK_CLIENT_DATA);
            const getCertificatePdf = jest.fn().mockRejectedValue(
                new CertificateNotAvailableError('ABC-123'),
            );
            const sendEmail = jest.fn();

            const service = buildService(
                { getLastPolicyByPlate },
                { validatePlate, getCertificatePdf },
                { sendEmail },
            );

            // Act & Assert
            await expect(
                service.resendPolicy({ plate: 'ABC-123', recipientEmail: 'cliente@correo.com' }),
            ).rejects.toThrow(CertificateNotAvailableError);

            expect(sendEmail).not.toHaveBeenCalled();
        });
    });

    describe('Error: fallo en notify-api', () => {
        it('debe propagar el error cuando notify-api falla al enviar el correo', async () => {
            // Arrange
            const getLastPolicyByPlate = jest.fn().mockResolvedValue(MOCK_POLICY_DATA);
            const validatePlate = jest.fn().mockResolvedValue(MOCK_CLIENT_DATA);
            const getCertificatePdf = jest.fn().mockResolvedValue(MOCK_PDF_BASE64);
            const sendEmail = jest.fn().mockRejectedValue(
                new Error('Error al enviar correo via notify-api: 500'),
            );

            const service = buildService(
                { getLastPolicyByPlate },
                { validatePlate, getCertificatePdf },
                { sendEmail },
            );

            // Act & Assert
            await expect(
                service.resendPolicy({ plate: 'ABC-123', recipientEmail: 'cliente@correo.com' }),
            ).rejects.toThrow('Error al enviar correo via notify-api: 500');

            expect(getLastPolicyByPlate).toHaveBeenCalledTimes(1);
            expect(validatePlate).toHaveBeenCalledTimes(1);
            expect(getCertificatePdf).toHaveBeenCalledTimes(1);
            expect(sendEmail).toHaveBeenCalledTimes(1);
        });
    });
});
