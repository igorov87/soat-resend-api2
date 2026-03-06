import { SoatBackendIntegration, CertificateNotAvailableError } from '../src/integrations/soat-backend.integration';
import { Context } from '../src/middleware/context';

jest.mock('../src/utils/environment', () => ({
    environmentConfig: {
        getSoatBackendApiUrl: jest.fn().mockReturnValue('http://mock-backend-api'),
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

const MOCK_VALIDATE_PLATE_RESPONSE = {
    car: {
        plate: 'ABC-123',
        make: 'Toyota',
        model: 'Corolla',
        year: 2020,
        seats: 5,
        serial: 'SER001',
        category: 'M1',
        use: 'PARTICULAR',
    },
    client: {
        name: 'Juan',
        paternalsurname: 'Perez',
        maternalsurname: 'Lopez',
        email: 'juan@correo.com',
        document: '12345678',
        documenttype: 'DNI',
    },
};

describe('SoatBackendIntegration', () => {

    let integration: SoatBackendIntegration;

    beforeEach(() => {
        jest.clearAllMocks();
        integration = new SoatBackendIntegration(MOCK_CONTEXT);
    });

    describe('validatePlate', () => {

        describe('Happy path', () => {
            it('debe retornar datos del cliente cuando la API responde correctamente', async () => {
                // Arrange
                global.fetch = jest.fn().mockResolvedValue({
                    ok: true,
                    status: 200,
                    json: jest.fn().mockResolvedValue(MOCK_VALIDATE_PLATE_RESPONSE),
                } as unknown as Response);

                // Act
                const result = await integration.validatePlate('ABC-123');

                // Assert
                expect(result.fullName).toBe('Juan Perez Lopez');
                expect(result.documentType).toBe('DNI');
                expect(result.documentNumber).toBe('12345678');
                expect(result.email).toBe('juan@correo.com');
            });

            it('debe llamar al endpoint correcto con la placa como query param', async () => {
                // Arrange
                global.fetch = jest.fn().mockResolvedValue({
                    ok: true,
                    status: 200,
                    json: jest.fn().mockResolvedValue(MOCK_VALIDATE_PLATE_RESPONSE),
                } as unknown as Response);

                // Act
                await integration.validatePlate('ABC-123');

                // Assert
                expect(global.fetch).toHaveBeenCalledWith(
                    'http://mock-backend-api/aut01b/v1/quote/validate-plate?plate=ABC-123',
                    expect.objectContaining({
                        method: 'GET',
                        headers: expect.objectContaining({
                            'Content-Type': 'application/json',
                            'Transaction-ID': 'test-tx-id',
                            'Application-ID': 'test-app-id',
                        }),
                    }),
                );
            });

            it('debe construir fullName correctamente cuando falta el apellido materno', async () => {
                // Arrange
                const responseWithoutMaternal = {
                    ...MOCK_VALIDATE_PLATE_RESPONSE,
                    client: { ...MOCK_VALIDATE_PLATE_RESPONSE.client, maternalsurname: '' },
                };
                global.fetch = jest.fn().mockResolvedValue({
                    ok: true,
                    status: 200,
                    json: jest.fn().mockResolvedValue(responseWithoutMaternal),
                } as unknown as Response);

                // Act
                const result = await integration.validatePlate('ABC-123');

                // Assert
                expect(result.fullName).toBe('Juan Perez');
            });

            it('debe construir fullName correctamente cuando solo hay nombre', async () => {
                // Arrange
                const responseOnlyName = {
                    ...MOCK_VALIDATE_PLATE_RESPONSE,
                    client: {
                        ...MOCK_VALIDATE_PLATE_RESPONSE.client,
                        paternalsurname: '',
                        maternalsurname: '',
                    },
                };
                global.fetch = jest.fn().mockResolvedValue({
                    ok: true,
                    status: 200,
                    json: jest.fn().mockResolvedValue(responseOnlyName),
                } as unknown as Response);

                // Act
                const result = await integration.validatePlate('ABC-123');

                // Assert
                expect(result.fullName).toBe('Juan');
            });
        });

        describe('Error: fallo en la API', () => {
            it('debe lanzar Error cuando la API responde 500', async () => {
                // Arrange
                global.fetch = jest.fn().mockResolvedValue({
                    ok: false,
                    status: 500,
                    text: jest.fn().mockResolvedValue('Internal Server Error'),
                } as unknown as Response);

                // Act & Assert
                await expect(integration.validatePlate('ABC-123'))
                    .rejects.toThrow('Error al consultar soat-backend validate-plate: 500');
            });

            it('debe lanzar Error cuando la API responde 400', async () => {
                // Arrange
                global.fetch = jest.fn().mockResolvedValue({
                    ok: false,
                    status: 400,
                    text: jest.fn().mockResolvedValue('Bad Request'),
                } as unknown as Response);

                // Act & Assert
                await expect(integration.validatePlate('ABC-123'))
                    .rejects.toThrow('Error al consultar soat-backend validate-plate: 400');
            });

            it('debe propagar el error cuando fetch falla por red', async () => {
                // Arrange
                global.fetch = jest.fn().mockRejectedValue(new Error('Network unreachable'));

                // Act & Assert
                await expect(integration.validatePlate('ABC-123'))
                    .rejects.toThrow('Network unreachable');
            });
        });
    });

    describe('getCertificatePdf', () => {

        describe('Happy path', () => {
            it('debe retornar el contenido del PDF en base64 cuando la API responde correctamente', async () => {
                // Arrange
                const pdfBuffer = Buffer.from('%PDF-1.4 mock content');
                global.fetch = jest.fn().mockResolvedValue({
                    ok: true,
                    status: 200,
                    headers: { get: jest.fn().mockReturnValue('application/pdf') },
                    arrayBuffer: jest.fn().mockResolvedValue(pdfBuffer.buffer.slice(
                        pdfBuffer.byteOffset,
                        pdfBuffer.byteOffset + pdfBuffer.byteLength,
                    )),
                } as unknown as Response);

                // Act
                const result = await integration.getCertificatePdf('ABC-123');

                // Assert
                expect(typeof result).toBe('string');
                expect(result).toBe(pdfBuffer.toString('base64'));
            });

            it('debe llamar al endpoint correcto con la placa codificada', async () => {
                // Arrange
                const pdfBuffer = Buffer.from('%PDF-1.4 mock');
                global.fetch = jest.fn().mockResolvedValue({
                    ok: true,
                    status: 200,
                    headers: { get: jest.fn().mockReturnValue('application/pdf') },
                    arrayBuffer: jest.fn().mockResolvedValue(pdfBuffer.buffer.slice(
                        pdfBuffer.byteOffset,
                        pdfBuffer.byteOffset + pdfBuffer.byteLength,
                    )),
                } as unknown as Response);

                // Act
                await integration.getCertificatePdf('ABC-123');

                // Assert
                expect(global.fetch).toHaveBeenCalledWith(
                    'http://mock-backend-api/aut01b/v1/public/certificate/ABC-123',
                    expect.objectContaining({
                        method: 'GET',
                        headers: expect.objectContaining({
                            'Transaction-ID': 'test-tx-id',
                            'Application-ID': 'test-app-id',
                        }),
                    }),
                );
            });
        });

        describe('Error: certificado no disponible', () => {
            it('debe lanzar CertificateNotAvailableError cuando la API responde 404', async () => {
                // Arrange
                global.fetch = jest.fn().mockResolvedValue({
                    ok: false,
                    status: 404,
                } as unknown as Response);

                // Act & Assert
                await expect(integration.getCertificatePdf('ABC-123'))
                    .rejects.toThrow(CertificateNotAvailableError);
            });

            it('debe lanzar CertificateNotAvailableError cuando la API responde 422', async () => {
                // Arrange
                global.fetch = jest.fn().mockResolvedValue({
                    ok: false,
                    status: 422,
                } as unknown as Response);

                // Act & Assert
                await expect(integration.getCertificatePdf('ABC-123'))
                    .rejects.toThrow(CertificateNotAvailableError);
            });

            it('debe lanzar CertificateNotAvailableError cuando el content-type no es PDF', async () => {
                // Arrange
                global.fetch = jest.fn().mockResolvedValue({
                    ok: true,
                    status: 200,
                    headers: { get: jest.fn().mockReturnValue('text/html') },
                } as unknown as Response);

                // Act & Assert
                await expect(integration.getCertificatePdf('ABC-123'))
                    .rejects.toThrow(CertificateNotAvailableError);
            });

            it('debe lanzar CertificateNotAvailableError cuando content-type es nulo', async () => {
                // Arrange
                global.fetch = jest.fn().mockResolvedValue({
                    ok: true,
                    status: 200,
                    headers: { get: jest.fn().mockReturnValue(null) },
                } as unknown as Response);

                // Act & Assert
                await expect(integration.getCertificatePdf('ABC-123'))
                    .rejects.toThrow(CertificateNotAvailableError);
            });

            it('debe incluir la placa en el mensaje de CertificateNotAvailableError', async () => {
                // Arrange
                global.fetch = jest.fn().mockResolvedValue({
                    ok: false,
                    status: 404,
                } as unknown as Response);

                // Act & Assert
                await expect(integration.getCertificatePdf('ABC-123'))
                    .rejects.toThrow("El documento PDF de la póliza no se encuentra disponible para la placa 'ABC-123'.");
            });
        });

        describe('Error: fallo en la API', () => {
            it('debe lanzar Error genérico cuando la API responde 503', async () => {
                // Arrange
                global.fetch = jest.fn().mockResolvedValue({
                    ok: false,
                    status: 503,
                    text: jest.fn().mockResolvedValue('Service Unavailable'),
                } as unknown as Response);

                // Act & Assert
                await expect(integration.getCertificatePdf('ABC-123'))
                    .rejects.toThrow('Error al consultar soat-backend certificate: 503');
            });

            it('debe propagar el error cuando fetch falla por red', async () => {
                // Arrange
                global.fetch = jest.fn().mockRejectedValue(new Error('Connection refused'));

                // Act & Assert
                await expect(integration.getCertificatePdf('ABC-123'))
                    .rejects.toThrow('Connection refused');
            });
        });
    });
});
