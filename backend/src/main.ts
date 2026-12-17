import { Logger, ValidationPipe } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { AppModule, CLIENT_INFO } from './app.module';

function parseTrustProxy(value: string): boolean | number | string {
  if (/^\d+$/.test(value)) return Number(value);
  if (value === 'true' || value === 'false') return value === 'true';
  return value;
}

async function bootstrap() {
  const app = await NestFactory.create<NestExpressApplication>(AppModule);
  const logger = new Logger('Bootstrap');

  // Chạy sau proxy (Render, Cloudflare, Nginx...) để lấy đúng IP người dùng.
  // TRUST_PROXY = số tầng proxy đứng trước app (mặc định 1), hoặc giá trị Express khác như "loopback".
  app.set('trust proxy', parseTrustProxy(process.env.TRUST_PROXY ?? '1'));
  app.disable('x-powered-by');
  app.setGlobalPrefix('api');
  app.useGlobalPipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }));
  app.enableShutdownHooks();

  if (process.env.CORS_ORIGIN) {
    app.enableCors({ origin: process.env.CORS_ORIGIN.split(',').map((o) => o.trim()) });
  }

  const port = Number(process.env.PORT ?? 3000);
  await app.listen(port, '0.0.0.0');

  logger.log(`🔥 API đang chạy tại http://localhost:${port}/api`);
  if (CLIENT_INFO.serveClient) {
    logger.log(`🏫 Giao diện React được phục vụ từ ${CLIENT_INFO.clientDist}`);
  } else {
    logger.warn('Chưa có frontend/dist – chỉ chạy API (dev: dùng Vite ở cổng 5173)');
  }
}
void bootstrap();
