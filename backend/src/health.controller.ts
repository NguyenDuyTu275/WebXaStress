import { Controller, Get } from '@nestjs/common';

@Controller('health')
export class HealthController {
  @Get()
  check() {
    return { status: 'ok', message: 'Server vẫn sống, trường thì chưa chắc.', time: new Date().toISOString() };
  }
}
