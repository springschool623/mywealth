import { Controller, Get } from '@nestjs/common';
import type { HealthCheckData } from '@mywealth/shared';

@Controller('health')
export class HealthController {
  @Get()
  getHealth(): HealthCheckData {
    return {
      status: 'ok',
      service: 'mywealth-backend',
      version: '0.1.0',
    };
  }
}
