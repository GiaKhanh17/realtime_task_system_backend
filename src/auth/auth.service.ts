import { Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcrypt';
import { UsersService } from '../common/users/users.service';
import { LoginDto } from './dto/login.dto';
import { RegisterDto } from './dto/register.dto';

@Injectable()
export class AuthService {
  constructor(
    private usersService: UsersService,
    private jwtService: JwtService,
  ) {}

  async register(registerDto: RegisterDto) {
    const existingUser = await this.usersService.findByEmail(registerDto.email);
    if (existingUser) {
      throw new UnauthorizedException('Email đã tồn tại');
    }

    const hashedPassword = await bcrypt.hash(registerDto.password, 10);
    const user = await this.usersService.create({
      email: registerDto.email,
      passwordHash: hashedPassword,
    });

    const tokens = await this.getTokens(user.id, user.email);
    return {
      user: { id: user.id, email: user.email },
      ...tokens,
    };
  }

  async login(loginDto: LoginDto) {
    const user = await this.usersService.findByEmail(loginDto.email);
    if (!user) {
      throw new UnauthorizedException('Email hoặc mật khẩu không đúng');
    }

    const isPasswordValid = await bcrypt.compare(loginDto.password, user.passwordHash);
    if (!isPasswordValid) {
      throw new UnauthorizedException('Email hoặc mật khẩu không đúng');
    }

    const tokens = await this.getTokens(user.id, user.email);
    return {
      user: { id: user.id, email: user.email },
      ...tokens,
    };
  }

  async refreshWithToken(refreshToken: string) {
    const secret = process.env.REFRESH_TOKEN_SECRET || 'dev-refresh-token-secret';
    const payload = this.jwtService.verify(refreshToken, { secret });
    return this.getTokens(payload.sub, payload.email);
  }

  private async getTokens(userId: string, email: string) {
    const [accessToken, refreshToken] = await Promise.all([
      this.jwtService.signAsync(
        { sub: userId, email },
        undefined,
      ),
      this.jwtService.signAsync(
        { sub: userId, email },
        {
          secret: process.env.REFRESH_TOKEN_SECRET || 'dev-refresh-token-secret',
          expiresIn: process.env.REFRESH_TOKEN_EXPIRES_IN || '7d',
        },
      ),
    ]);

    return {
      accessToken,
      refreshToken,
    };
  }
}