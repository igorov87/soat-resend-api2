# Variables de entorno

| Variable | Descripción | Valores |
|---|---|---|
| `LOG_LEVEL` | Nivel de detalle de los logs generados por la aplicación. | `debug`, `info`, `warn`, `error` |
| `SOAT_POLICY_API_URL` | URL base de la API de pólizas SOAT utilizada para consultar información de la póliza a reenviar. **(Requerida)** | `https://api-soat-policy.interseguro.com.pe` |
| `SOAT_BACKEND_API_URL` | URL base de la API del backend SOAT para operaciones complementarias del proceso de reenvío. **(Requerida)** | `https://api-soat-backend.interseguro.com.pe` |
| `NOTIFY_API_URL` | URL base de la API de notificaciones encargada del envío de correos electrónicos. **(Requerida)** | `https://api-notify.interseguro.com.pe` |
| `NOTIFY_FROM_EMAIL` | Dirección de correo electrónico remitente utilizada en el envío de la póliza. **(Requerida)** | `no-reply@interseguro.com.pe` |
| `NOTIFY_FROM_NAME` | Nombre del remitente que se mostrará en el correo electrónico enviado al asegurado. | `Interseguro` |
