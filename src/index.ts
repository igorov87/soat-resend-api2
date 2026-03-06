/**
 * soat-resend-api
 * API para el reenvio de SOAT
 *
 * @author Ernesto Laura
 */

// Cargar variables de entorno desde archivo .env
import * as dotenv from 'dotenv';
dotenv.config();

import * as Hapi from "@hapi/hapi";
import { soatResendApiRoutes } from './routes/soat-resend-api.route';
import { contextServerMiddleware, responseHeadersMiddleware } from './middleware/context';
import { errorHandlerExtension } from './controllers/soat-resend-api.controller';
import { HealthPlugin } from 'hapi-k8s-health';
import { validateEnvironments } from './utils/environment';

const init = async () => {
  const server = Hapi.server({
    port: process.env.PORT || 8080,
    host: '0.0.0.0',
    routes: {
      cors: {
        origin: ["*"]
      }
    }
  });

  // Registra el path /liveness y /readiness para que se puedan hacer pruebas de salud
  await server.register({
    plugin: HealthPlugin,
    options: {
      livenessProbes: {
        status: () => Promise.resolve('OK')
      },
      readinessProbes: {
        environments: () => {
          try {
            validateEnvironments();
            return Promise.resolve('OK');
          } catch (error: any) {
            return Promise.reject(error.message);
          }
        }
      }
    }
  });

  // Contexto de la aplicación
  contextServerMiddleware(server);
  // Headers de respuesta
  responseHeadersMiddleware(server);
  // Error handler centralizado
  await server.register(errorHandlerExtension);
  // Inicia los routes
  soatResendApiRoutes(server);
  // Inicia el servidor
  await server.start();
  console.info(`[soat-resend-api] Server running on ${server.info.uri}`);
};

process.on('unhandledRejection', (err) => {
  console.error(err);
  process.exit(1);
});

init();
