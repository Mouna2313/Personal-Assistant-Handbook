import {
  BadRequestException,
  Body,
  Controller,
  Get,
  HttpCode,
  Post,
  Query,
  Req,
  Res,
  ServiceUnavailableException,
  UnauthorizedException,
  UseGuards,
} from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { User } from '@prisma/client';
import { randomBytes, timingSafeEqual } from 'crypto';
import { CookieOptions, Request, Response } from 'express';
import { ChangePasswordDto, ForgotPasswordDto, LoginDto, RegisterDto, ResetPasswordDto, TokenDto } from './auth.dto';
import { AuthGuard, SESSION_COOKIE, UserId } from './auth.guard';
import { AuthService } from './auth.service';

const STATE_COOKIE = 'dbk_oauth_state';
const THIRTY_DAYS_MS = 30 * 24 * 60 * 60 * 1000;
/** Sign-in routes get a much tighter limit than the rest of the API, to slow password guessing. */
const SIGN_IN_LIMIT = { default: { ttl: 60_000, limit: 10 } };

@Controller('auth')
export class AuthController {
  constructor(private readonly auth: AuthService) {}

  private cookieOptions(maxAge: number): CookieOptions {
    return { httpOnly: true, sameSite: 'lax', secure: this.auth.isProduction, path: '/', maxAge };
  }

  private async startSession(res: Response, user: User) {
    res.cookie(SESSION_COOKIE, await this.auth.sessionToken(user), this.cookieOptions(THIRTY_DAYS_MS));
  }

  /** Tells the sign-in screen which options to show. */
  @Get('config')
  config() {
    return { google: this.auth.googleConfigured, registration: this.auth.registrationOpen };
  }

  @Post('register')
  @Throttle(SIGN_IN_LIMIT)
  async register(@Body() body: RegisterDto, @Res({ passthrough: true }) res: Response) {
    await this.startSession(res, await this.auth.register(body.name, body.email, body.password));
    return { ok: true };
  }

  @Post('login')
  @HttpCode(200)
  @Throttle(SIGN_IN_LIMIT)
  async login(@Body() body: LoginDto, @Res({ passthrough: true }) res: Response) {
    await this.startSession(res, await this.auth.login(body.email, body.password));
    return { ok: true };
  }

  @Post('password')
  @HttpCode(200)
  @UseGuards(AuthGuard)
  @Throttle(SIGN_IN_LIMIT)
  async changePassword(@UserId() userId: string, @Body() body: ChangePasswordDto, @Res({ passthrough: true }) res: Response) {
    // Every older session stops working; this browser gets a fresh one.
    await this.startSession(res, await this.auth.changePassword(userId, body.currentPassword, body.newPassword));
    return { ok: true };
  }

  /** Emails a reset link if the address has an account. The answer is the same either way. */
  @Post('forgot')
  @HttpCode(200)
  @Throttle({ default: { ttl: 60_000, limit: 5 } })
  async forgot(@Body() body: ForgotPasswordDto) {
    await this.auth.requestPasswordReset(body.email);
    return { ok: true };
  }

  /** Sets a new password from an emailed link and signs the person in. */
  @Post('reset')
  @HttpCode(200)
  @Throttle(SIGN_IN_LIMIT)
  async reset(@Body() body: ResetPasswordDto, @Res({ passthrough: true }) res: Response) {
    await this.startSession(res, await this.auth.resetPassword(body.token, body.newPassword));
    return { ok: true };
  }

  @Post('verify')
  @HttpCode(200)
  @Throttle(SIGN_IN_LIMIT)
  async verify(@Body() body: TokenDto) {
    await this.auth.verifyEmail(body.token);
    return { ok: true };
  }

  @Post('verify/resend')
  @HttpCode(200)
  @UseGuards(AuthGuard)
  @Throttle({ default: { ttl: 60_000, limit: 5 } })
  async resendVerification(@UserId() userId: string) {
    return { sent: await this.auth.resendVerification(userId) };
  }

  @Get('google')
  @Throttle(SIGN_IN_LIMIT)
  startGoogle(@Res() res: Response) {
    if (!this.auth.googleConfigured) throw new ServiceUnavailableException('Google sign-in is not set up yet');
    const state = randomBytes(24).toString('hex');
    res.cookie(STATE_COOKIE, state, this.cookieOptions(10 * 60 * 1000));
    res.redirect(this.auth.googleAuthUrl(state));
  }

  @Get('google/callback')
  @Throttle(SIGN_IN_LIMIT)
  async googleCallback(
    @Query('code') code: string,
    @Query('state') state: string,
    @Query('error') error: string,
    @Req() req: Request,
    @Res() res: Response,
  ) {
    const expected: string | undefined = req.cookies?.[STATE_COOKIE];
    res.clearCookie(STATE_COOKIE, { path: '/' });
    const screens = this.auth.screensUrl;
    if (error) return res.redirect(`${screens}/?signin=cancelled`);
    // The state value proves this callback belongs to the sign-in this browser started.
    const stateOk =
      !!expected && !!state && expected.length === state.length && timingSafeEqual(Buffer.from(expected), Buffer.from(state));
    if (!code || !stateOk) throw new BadRequestException('Sign-in could not be verified. Start again.');

    try {
      const user = await this.auth.signInWithGoogle(await this.auth.googleProfile(code));
      await this.startSession(res, user);
      return res.redirect(`${screens}/`);
    } catch (e) {
      const denied = (e as { status?: number })?.status === 403;
      return res.redirect(`${screens}/?signin=${denied ? 'denied' : 'failed'}`);
    }
  }

  @Get('me')
  @UseGuards(AuthGuard)
  async me(@UserId() userId: string) {
    const user = await this.auth.profile(userId);
    if (!user) throw new UnauthorizedException('Account no longer exists');
    return user;
  }

  @Post('logout')
  @HttpCode(200)
  logout(@Res({ passthrough: true }) res: Response) {
    res.clearCookie(SESSION_COOKIE, { path: '/' });
    return { ok: true };
  }
}
