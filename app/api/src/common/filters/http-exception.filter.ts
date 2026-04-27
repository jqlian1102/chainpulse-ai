import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
} from '@nestjs/common';
import { Response } from 'express';

@Catch()
export class HttpExceptionEnvelopeFilter implements ExceptionFilter {
  catch(exception: unknown, host: ArgumentsHost): void {
    const response = host.switchToHttp().getResponse<Response>();

    if (exception instanceof HttpException) {
      const status = exception.getStatus();
      const payload = exception.getResponse();
      const message =
        typeof payload === 'object' && payload !== null && 'message' in payload
          ? String(payload.message)
          : exception.message;

      response.status(status).json({
        code: this.mapErrorCode(status),
        message,
        data: null,
      });
      return;
    }

    response.status(HttpStatus.INTERNAL_SERVER_ERROR).json({
      code: 5001,
      message: 'internal error',
      data: null,
    });
  }

  private mapErrorCode(status: number): number {
    if (status === HttpStatus.BAD_REQUEST) {
      return 4001;
    }

    if (status === HttpStatus.UNAUTHORIZED) {
      return 4101;
    }

    if (status === HttpStatus.NOT_FOUND) {
      return 4104;
    }

    if (status === HttpStatus.CONFLICT) {
      return 4102;
    }

    return 5001;
  }
}
