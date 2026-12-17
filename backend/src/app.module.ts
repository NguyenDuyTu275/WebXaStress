import { Module } from '@nestjs/common';
import { ServeStaticModule } from '@nestjs/serve-static';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { HealthController } from './health.controller';
import { MethodsModule } from './methods/methods.module';
import { StatsModule } from './stats/stats.module';
import { UniversitiesModule } from './universities/universities.module';

/**
 * Khi đã build frontend (frontend/dist), NestJS phục vụ luôn giao diện React
 * => chỉ cần chạy 1 server duy nhất khi deploy lên domain.
 */
const clientDist = process.env.CLIENT_DIST ?? join(__dirname, '..', '..', 'frontend', 'dist');
const serveClient = existsSync(join(clientDist, 'index.html'));

@Module({
  imports: [
    UniversitiesModule,
    MethodsModule,
    StatsModule,
    ...(serveClient
      ? [
          ServeStaticModule.forRoot({
            rootPath: clientDist,
            exclude: ['/api/{*path}'],
            serveStaticOptions: {
              // index.html luôn lấy bản mới để mỗi lần deploy người dùng thấy ngay;
              // file trong /assets có hash trong tên nên cache vĩnh viễn được
              setHeaders: (res: { setHeader(name: string, value: string): void }, filePath: string) => {
                if (filePath.endsWith('.html')) {
                  res.setHeader('Cache-Control', 'no-cache');
                } else if (/[\\/]assets[\\/]/.test(filePath)) {
                  res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
                } else {
                  res.setHeader('Cache-Control', 'public, max-age=3600');
                }
              },
            },
          }),
        ]
      : []),
  ],
  controllers: [HealthController],
})
export class AppModule {}

export const CLIENT_INFO = { clientDist, serveClient };
