import { CanActivate, createParamDecorator, ExecutionContext, Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Request } from 'express';
import { PrismaService } from '../prisma.module';

export const SESSION_COOKIE = 'dbk_session';

export interface SessionUser {
  id: string;
  email: string;
}

export interface SessionPayload {
  sub: string;
  email: string;
  /** The account's token version when the session started. Changing the password raises it, which ends older sessions. */
  v: number;
}

/** Requires a valid session cookie and puts the signed-in user on the request. */
@Injectable()
export class AuthGuard implements CanActivate {
  constructor(
    private readonly jwt: JwtService,
    private readonly prisma: PrismaService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const req = context.switchToHttp().getRequest<Request & { user?: SessionUser }>();
    const token = req.cookies?.[SESSION_COOKIE];
    if (!token) throw new UnauthorizedException('Not signed in');

    let payload: SessionPayload;
    try {
      payload = await this.jwt.verifyAsync<SessionPayload>(token);
    } catch {
      throw new UnauthorizedException('Session expired');
    }
    const user = await this.prisma.user.findUnique({ where: { id: payload.sub }, select: { id: true, email: true, tokenVersion: true } });
    if (!user || user.tokenVersion !== payload.v) throw new UnauthorizedException('Session expired');

    req.user = { id: user.id, email: user.email };
    return true;
  }
}

/** The signed-in user's id. Every data query is filtered by it. */
export const UserId = createParamDecorator((_: unknown, context: ExecutionContext): string => {
  return context.switchToHttp().getRequest<{ user: SessionUser }>().user.id;
});
