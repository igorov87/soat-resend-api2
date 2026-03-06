import { SoatPolicyIntegration, PolicyNotFoundError } from '../src/integrations/soat-policy.integration';
import { Context } from '../src/middleware/context';

jest.mock('../src/utils/environment', () => ({
    environmentConfig: {
        getSoatPolicyApiUrl: jest.fn().mockReturnValue('http://mock-policy-api'),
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

const MOCK_POLICY_RESPONSE = {
    data: {
        policyNumber: 'SOAT-2024-00123456',
        startDate: '2024-01-01',
        endDate: '2025-01-01',
        status: 'vigente',
        saleId: 100,
    },
};

describe('SoatPolicyIntegration.getLastPolicyByPlate', () => {

    let integration: SoatPolicyIntegration;

    beforeEach(() => {
        jest.clearAllMocks();
        integration = new SoatPolicyIntegration(MOCK_CONTEXT);
    });

    describe('Happy path', () => {
        it('debe retornar los datos de la póliza cuando la API responde 200', async () => {
            // Arrange
            global.fetch = jest.fn().mockResolvedValue({
                ok: true,
                status: 200,
                json: jest.fn().mockResolvedValue(MOCK_POLICY_RESPONSE),
            } as unknown as Response);

            // Act
            const result = await integration.getLastPolicyByPlate('ABC-123');

            // Assert
            expect(result.policyNumber).toBe('SOAT-2024-00123456');
            expect(result.startDate).toBe('2024-01-01');
            expect(result.endDate).toBe('2025-01-01');
            expect(result.status).toBe('vigente');
            expect(result.saleId).toBe(100);
        });

        it('debe llamar al endpoint correcto con la placa y headers de contexto', async () => {
            // Arrange
            global.fetch = jest.fn().mockResolvedValue({
                ok: true,
                status: 200,
                json: jest.fn().mockResolvedValue(MOCK_POLICY_RESPONSE),
            } as unknown as Response);

            // Act
            await integration.getLastPolicyByPlate('ABC-123');

            // Assert
            expect(global.fetch).toHaveBeenCalledWith(
                'http://mock-policy-api/v1/policy/last-policy-by-plate/ABC-123',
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

        it('debe codificar caracteres especiales en la placa al construir la URL', async () => {
            // Arrange
            global.fetch = jest.fn().mockResolvedValue({
                ok: true,
                status: 200,
                json: jest.fn().mockResolvedValue(MOCK_POLICY_RESPONSE),
            } as unknown as Response);

            // Act
            await integration.getLastPolicyByPlate('ABC 123');

            // Assert
            expect(global.fetch).toHaveBeenCalledWith(
                'http://mock-policy-api/v1/policy/last-policy-by-plate/ABC%20123',
                expect.anything(),
            );
        });
    });

    describe('Error: póliza no encontrada', () => {
        it('debe lanzar PolicyNotFoundError cuando la API responde 404', async () => {
            // Arrange
            global.fetch = jest.fn().mockResolvedValue({
                ok: false,
                status: 404,
            } as unknown as Response);

            // Act & Assert
            await expect(integration.getLastPolicyByPlate('XYZ-999'))
                .rejects.toThrow(PolicyNotFoundError);
        });

        it('debe incluir la placa en el mensaje de PolicyNotFoundError', async () => {
            // Arrange
            global.fetch = jest.fn().mockResolvedValue({
                ok: false,
                status: 404,
            } as unknown as Response);

            // Act & Assert
            await expect(integration.getLastPolicyByPlate('XYZ-999'))
                .rejects.toThrow("No se encontró la placa 'XYZ-999' en el sistema.");
        });

        it('debe tener el nombre correcto en PolicyNotFoundError', async () => {
            // Arrange
            global.fetch = jest.fn().mockResolvedValue({
                ok: false,
                status: 404,
            } as unknown as Response);

            // Act & Assert
            try {
                await integration.getLastPolicyByPlate('XYZ-999');
            } catch (err) {
                expect(err).toBeInstanceOf(PolicyNotFoundError);
                expect((err as PolicyNotFoundError).name).toBe('PolicyNotFoundError');
            }
        });
    });

    describe('Error: fallo en la API', () => {
        it('debe lanzar Error genérico cuando la API responde 500', async () => {
            // Arrange
            global.fetch = jest.fn().mockResolvedValue({
                ok: false,
                status: 500,
                text: jest.fn().mockResolvedValue('Internal Server Error'),
            } as unknown as Response);

            // Act & Assert
            await expect(integration.getLastPolicyByPlate('ABC-123'))
                .rejects.toThrow('Error al consultar api-soat-policy: 500');
        });

        it('debe lanzar Error genérico cuando la API responde 503', async () => {
            // Arrange
            global.fetch = jest.fn().mockResolvedValue({
                ok: false,
                status: 503,
                text: jest.fn().mockResolvedValue('Service Unavailable'),
            } as unknown as Response);

            // Act & Assert
            await expect(integration.getLastPolicyByPlate('ABC-123'))
                .rejects.toThrow('Error al consultar api-soat-policy: 503');
        });

        it('debe propagar el error cuando fetch falla por red', async () => {
            // Arrange
            global.fetch = jest.fn().mockRejectedValue(new Error('Network error'));

            // Act & Assert
            await expect(integration.getLastPolicyByPlate('ABC-123'))
                .rejects.toThrow('Network error');
        });
    });
});
