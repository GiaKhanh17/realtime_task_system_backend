import {
  ArgumentsHost,
  Catch,
  ExceptionFilter
} from '@nestjs/common';
import { Socket } from 'socket.io';

@Catch()
export class WsExceptionFilter implements ExceptionFilter {
  catch(exception: unknown, host: ArgumentsHost) {
    const ctx = host.switchToHttp();
    const request = ctx.getRequest();
    const client = request.socket as Socket;
    const error = exception instanceof Error ? exception.message : 'Unknown error';

    client.emit('error', { message: error });
  }
}