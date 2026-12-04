import 'dotenv/config';
import { DatabaseModule } from './database/database.module.js';
import { Module } from '@nestjs/common';
import { AppController } from './app.controller.js';
import { AppService } from './app.service.js';
import { RetailModule } from './retail/retail.module.js';

@Module({
  imports: [DatabaseModule, RetailModule],
  controllers: [AppController],
  providers: [AppService],
})
export class AppModule {}
