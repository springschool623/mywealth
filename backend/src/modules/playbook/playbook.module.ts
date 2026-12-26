import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { PlaybookController } from './playbook.controller';
import { PlaybookService } from './playbook.service';

@Module({
  imports: [AuthModule],
  controllers: [PlaybookController],
  providers: [PlaybookService],
})
export class PlaybookModule {}
