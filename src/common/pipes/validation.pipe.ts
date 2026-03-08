import { Injectable, ValidationPipe } from '@nestjs/common';

@Injectable()
export class CustomValidationPipe extends ValidationPipe {
  constructor() {
    super({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
      transformOptions: {
        enableImplicitConversion: true,
      },
      exceptionFactory: (errors) => {
        return new Error(
          `Validation failed: ${errors
            .map((err) => Object.values(err.constraints || {}).join(', '))
            .join(', ')}`
        );
      },
    });
  }
}