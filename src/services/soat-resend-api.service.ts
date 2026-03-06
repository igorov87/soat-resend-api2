import { getLogger } from '../utils/logger';
import { Context } from '../middleware/context';
import { ResendPolicyRequest, ResendPolicyResponse } from '../entities/soat-resend-api.entity';
import { SoatPolicyIntegration, PolicyNotFoundError } from '../integrations/soat-policy.integration';
import { SoatBackendIntegration, CertificateNotAvailableError } from '../integrations/soat-backend.integration';
import { NotifyIntegration } from '../integrations/notify.integration';
import { environmentConfig } from '../utils/environment';

/**
 * Servicio de orquestación para el reenvío de pólizas SOAT
 */
export class ResendPolicyService {

    constructor(
        private readonly ctx: Context,
        private readonly soatPolicyIntegration: SoatPolicyIntegration,
        private readonly soatBackendIntegration: SoatBackendIntegration,
        private readonly notifyIntegration: NotifyIntegration,
    ) {
        getLogger(this.ctx).debug('ResendPolicyService inicializado');
    }

    /**
     * Orquesta el reenvío de la última póliza SOAT vigente al correo indicado
     * @param request - Placa del vehículo y correo destinatario
     * @returns Confirmación del reenvío con datos de la póliza enviada
     * @throws PolicyNotFoundError cuando no existe póliza para la placa
     * @throws CertificateNotAvailableError cuando el PDF no está disponible
     */
    async resendPolicy(request: ResendPolicyRequest): Promise<ResendPolicyResponse> {
        const { plate, recipientEmail } = request;

        getLogger(this.ctx).info('Iniciando reenvío de póliza SOAT', { plate, recipientEmail });

        const policyData = await this.soatPolicyIntegration.getLastPolicyByPlate(plate);

        getLogger(this.ctx).info('Póliza encontrada, obteniendo datos del cliente', {
            plate,
            policyNumber: policyData.policyNumber,
        });

        const clientData = await this.soatBackendIntegration.validatePlate(plate);

        getLogger(this.ctx).info('Datos del cliente obtenidos, descargando certificado PDF', { plate });

        const pdfBase64 = await this.soatBackendIntegration.getCertificatePdf(plate);

        const attachmentName = `SOAT_${plate}_${policyData.policyNumber}.pdf`;
        const subject = `Reenvío de Póliza SOAT – Placa [${plate}]`;
        const htmlContent = this.buildEmailHtml(plate, policyData, clientData);

        getLogger(this.ctx).info('Enviando correo con póliza adjunta', {
            plate,
            policyNumber: policyData.policyNumber,
            recipientEmail,
            attachmentName,
        });

        await this.notifyIntegration.sendEmail({
            title: `Póliza SOAT – ${plate}`,
            subject,
            htmlContent,
            from: {
                email: environmentConfig.getNotifyFromEmail(),
                name: environmentConfig.getNotifyFromName(),
            },
            to: [{ email: recipientEmail }],
            attachments: [{ name: attachmentName, content: pdfBase64 }],
        });

        getLogger(this.ctx).info('Póliza SOAT reenviada exitosamente', {
            plate,
            policyNumber: policyData.policyNumber,
            recipientEmail,
        });

        return {
            success: true,
            message: 'La póliza SOAT fue reenviada exitosamente al correo indicado.',
            data: {
                plate,
                policyNumber: policyData.policyNumber,
                recipientEmail,
                attachmentName,
            },
        };
    }

    private buildEmailHtml(
        plate: string,
        policyData: { policyNumber: string; startDate: string; endDate: string; status: string },
        clientData: { fullName: string; documentType: string; documentNumber: string; email: string },
    ): string {
        return `
<!DOCTYPE html>
<html lang="es">
<head><meta charset="UTF-8"><title>Reenvío Póliza SOAT</title></head>
<body style="font-family: Arial, sans-serif; color: #333; max-width: 600px; margin: 0 auto; padding: 20px;">
  <h2 style="color: #003087;">Reenvío de Póliza SOAT – Placa [${plate}]</h2>
  <p>Estimado/a cliente, a continuación encontrará los datos de su póliza SOAT vigente:</p>

  <h3 style="color: #003087; border-bottom: 1px solid #ccc; padding-bottom: 8px;">Datos del Cliente</h3>
  <table style="width: 100%; border-collapse: collapse;">
    <tr><td style="padding: 6px; font-weight: bold;">Nombre completo</td><td style="padding: 6px;">${clientData.fullName}</td></tr>
    <tr style="background:#f9f9f9;"><td style="padding: 6px; font-weight: bold;">Tipo de documento</td><td style="padding: 6px;">${clientData.documentType}</td></tr>
    <tr><td style="padding: 6px; font-weight: bold;">Número de documento</td><td style="padding: 6px;">${clientData.documentNumber}</td></tr>
    <tr style="background:#f9f9f9;"><td style="padding: 6px; font-weight: bold;">Correo electrónico</td><td style="padding: 6px;">${clientData.email}</td></tr>
  </table>

  <h3 style="color: #003087; border-bottom: 1px solid #ccc; padding-bottom: 8px; margin-top: 24px;">Datos de la Póliza</h3>
  <table style="width: 100%; border-collapse: collapse;">
    <tr><td style="padding: 6px; font-weight: bold;">Número de póliza</td><td style="padding: 6px;">${policyData.policyNumber}</td></tr>
    <tr style="background:#f9f9f9;"><td style="padding: 6px; font-weight: bold;">Vigencia inicio</td><td style="padding: 6px;">${policyData.startDate}</td></tr>
    <tr><td style="padding: 6px; font-weight: bold;">Vigencia fin</td><td style="padding: 6px;">${policyData.endDate}</td></tr>
    <tr style="background:#f9f9f9;"><td style="padding: 6px; font-weight: bold;">Estado</td><td style="padding: 6px;">${policyData.status}</td></tr>
    <tr><td style="padding: 6px; font-weight: bold;">Placa del vehículo</td><td style="padding: 6px;">${plate}</td></tr>
  </table>

  <p style="margin-top: 24px; font-size: 12px; color: #666;">
    El certificado SOAT se adjunta en formato PDF a este correo.<br/>
    Si tiene alguna consulta, comuníquese con su asesor de seguros.
  </p>
  <p style="font-size: 12px; color: #666;">Interseguro – Tu seguro de confianza</p>
</body>
</html>`.trim();
    }
}
