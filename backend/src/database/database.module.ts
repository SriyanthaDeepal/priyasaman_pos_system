import { Global, Module, Controller, Get, ServiceUnavailableException } from '@nestjs/common';
import { DatabaseService } from './database.service.js';
@Controller('health')
class DatabaseHealthController {
 constructor(private readonly db: DatabaseService) {}
 @Get('database') async health() { try { await this.db.client.$queryRaw`SELECT 1`; return { status: 'ok' }; } catch { throw new ServiceUnavailableException('Database unavailable'); } }
}
@Global()
@Module({ providers: [DatabaseService], exports: [DatabaseService], controllers: [DatabaseHealthController] })
export class DatabaseModule {}
