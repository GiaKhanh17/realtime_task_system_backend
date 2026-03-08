import { Global, Module } from '@nestjs/common';
import { SocketRegistry } from './socket-registry';

@Global()
@Module({
  providers: [SocketRegistry],
  exports: [SocketRegistry],
})
export class SocketModule {}
