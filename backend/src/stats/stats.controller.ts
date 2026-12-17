import { Body, Controller, Get, HttpCode, Post, UseGuards } from '@nestjs/common';
import { CreateDestructionDto } from './dto/create-destruction.dto';
import { RateLimitGuard } from './rate-limit.guard';
import { StatsService } from './stats.service';

@Controller()
export class StatsController {
  constructor(private readonly stats: StatsService) {}

  @Get('stats')
  summary() {
    return this.stats.summary();
  }

  @Post('destructions')
  @HttpCode(201)
  @UseGuards(RateLimitGuard)
  record(@Body() dto: CreateDestructionDto) {
    return this.stats.record(dto);
  }
}
