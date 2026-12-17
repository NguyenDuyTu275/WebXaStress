import { Module } from '@nestjs/common';
import { MethodsModule } from '../methods/methods.module';
import { UniversitiesModule } from '../universities/universities.module';
import { RateLimitGuard } from './rate-limit.guard';
import { StatsController } from './stats.controller';
import { StatsService } from './stats.service';

@Module({
  imports: [UniversitiesModule, MethodsModule],
  controllers: [StatsController],
  providers: [StatsService, RateLimitGuard],
})
export class StatsModule {}
