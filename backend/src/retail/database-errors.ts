import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import type { Response } from 'express';
import { isRetryableTransactionError } from '../database/transaction-retry.js';
import { Prisma } from '../generated/prisma/client.js';

@Catch(Prisma.PrismaClientKnownRequestError)
export class RetailDatabaseErrors implements ExceptionFilter {
  private readonly logger = new Logger(RetailDatabaseErrors.name);

  catch(error: Prisma.PrismaClientKnownRequestError, host: ArgumentsHost) {
    const response = host.switchToHttp().getResponse<Response>();
    if (
      isRetryableTransactionError(error) ||
      error.code === 'P2002' ||
      error.code === 'P2003'
    ) {
      return response.status(HttpStatus.CONFLICT).json({
        statusCode: HttpStatus.CONFLICT,
        message:
          'A concurrent operation or existing record conflicts with this request',
      });
    }
    if (error.code === 'P2025') {
      return response.status(HttpStatus.NOT_FOUND).json({
        statusCode: HttpStatus.NOT_FOUND,
        message: 'Record unavailable',
      });
    }
    if (error.code === 'P2020') {
      return response.status(HttpStatus.BAD_REQUEST).json({
        statusCode: HttpStatus.BAD_REQUEST,
        message: 'Value is outside the supported range',
      });
    }
    this.logger.error(`Unhandled database error ${error.code}`);
    return response.status(HttpStatus.INTERNAL_SERVER_ERROR).json({
      statusCode: HttpStatus.INTERNAL_SERVER_ERROR,
      message: 'Database operation failed',
    });
  }
}
