import {
  BadGatewayException,
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  Logger,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { User } from '@prisma/client';
import { createHash, randomBytes } from 'crypto';
import { MailService } from '../mail/mail.module';
import { PrismaService } from '../prisma.module';
import { SessionPayload } from './auth.guard';
import { DUMMY_HASH, hashPassword, verifyPassword } from './password';

interface GoogleProfile {
  sub: string;
  email: string;
  email_verified: boolean;
  name?: string;
  picture?: string;
}

type TokenType = 'reset' | 'verify';
const TOKEN_LIFETIME_MS: Record<TokenType, number> = { reset: 60 * 60 * 1000, verify: 24 * 60 * 60 * 1000 };
/** A new link of the same kind is not sent again within this time, so the form cannot be used to flood an inbox. */
const RESEND_WAIT_MS = 60 * 1000;
const sha256 = (value: string) => createHash('sha256').update(value).digest('hex');

@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);

  constructor(
    private readonly config: ConfigService,
    private readonly prisma: PrismaService,
    private readonly jwt: JwtService,
    private readonly mail: MailService,
  ) {}

  private get appUrl(): string {
    return (this.config.get<string>('APP_URL') || `http://localhost:${this.config.get('PORT') || 4000}`).replace(/\/$/, '');
  }

  /**
   * Where the screens are. Locally the new app runs on its own port (FRONTEND_URL), so sign-in and
   * emailed links send people there. When it is not set, the screens are on APP_URL with the API.
   */
  get screensUrl(): string {
    return (this.config.get<string>('FRONTEND_URL') || this.appUrl).replace(/\/$/, '');
  }

  get isProduction(): boolean {
    return this.config.get('NODE_ENV') === 'production';
  }

  get googleConfigured(): boolean {
    return !!this.config.get('GOOGLE_CLIENT_ID') && !!this.config.get('GOOGLE_CLIENT_SECRET');
  }

  /** New email-and-password accounts can be switched off, for a deployment meant for one person. */
  get registrationOpen(): boolean {
    return this.config.get('ALLOW_REGISTRATION') !== 'false';
  }

  get redirectUri(): string {
    const base = this.config.get<string>('APP_URL') || `http://localhost:${this.config.get('PORT') || 4000}`;
    return `${base.replace(/\/$/, '')}/api/auth/google/callback`;
  }

  private assertAllowed(email: string) {
    const allowed = (this.config.get<string>('ALLOWED_EMAILS') ?? '')
      .split(',')
      .map((e) => e.trim().toLowerCase())
      .filter(Boolean);
    if (allowed.length && !allowed.includes(email.toLowerCase())) {
      throw new ForbiddenException('This account is not allowed to use this app');
    }
  }

  /* ---- email and password ---- */

  async register(name: string | undefined, rawEmail: string, password: string): Promise<User> {
    if (!this.registrationOpen) throw new ForbiddenException('New accounts are switched off on this server');
    const email = rawEmail.toLowerCase();
    this.assertAllowed(email);
    if (await this.prisma.user.findUnique({ where: { email } })) {
      // Never attach a password to an existing account from the sign-up form: that would let anyone take it over.
      throw new ConflictException('An account with this email already exists. Sign in instead.');
    }
    const user = await this.prisma.user.create({ data: { email, name: name ?? '', passwordHash: await hashPassword(password) } });
    await this.sendVerification(user);
    return user;
  }

  /* ---- emailed one-time links ---- */

  /** Creates a link secret, stores only its hash, and returns the secret for the email. Null while a recent one is still fresh. */
  private async issueToken(userId: string, type: TokenType): Promise<string | null> {
    const recent = await this.prisma.authToken.findFirst({
      where: { userId, type, usedAt: null, createdAt: { gt: new Date(Date.now() - RESEND_WAIT_MS) } },
    });
    if (recent) return null;
    // Older unused links of this kind stop working once a new one is sent.
    await this.prisma.authToken.deleteMany({ where: { userId, type, usedAt: null } });
    const secret = randomBytes(32).toString('base64url');
    await this.prisma.authToken.create({
      data: { userId, type, tokenHash: sha256(secret), expiresAt: new Date(Date.now() + TOKEN_LIFETIME_MS[type]) },
    });
    return secret;
  }

  /** Marks the link used and returns its owner. A link works once, and only before it expires. */
  private async redeemToken(secret: string, type: TokenType): Promise<User> {
    const invalid = new BadRequestException('This link is no longer valid. Ask for a new one.');
    const token = await this.prisma.authToken.findUnique({ where: { tokenHash: sha256(secret) }, include: { user: true } });
    if (!token || token.type !== type || token.usedAt || token.expiresAt < new Date()) throw invalid;
    // The usedAt condition makes this safe if the same link is submitted twice at the same moment.
    const claimed = await this.prisma.authToken.updateMany({ where: { id: token.id, usedAt: null }, data: { usedAt: new Date() } });
    if (claimed.count !== 1) throw invalid;
    return token.user;
  }

  /** Always succeeds from the caller's side, whether or not the email has an account. */
  async requestPasswordReset(rawEmail: string): Promise<void> {
    const user = await this.prisma.user.findUnique({ where: { email: rawEmail.toLowerCase() } });
    if (!user) return;
    const secret = await this.issueToken(user.id, 'reset');
    if (!secret) return;
    // Not awaited, so the answer takes the same time whether or not the address has an account.
    void this.mail.send({
      to: user.email,
      subject: 'Reset your Daybook password',
      lines: [
        `Hi${user.name ? ' ' + user.name.split(' ')[0] : ''},`,
        'Someone asked to reset the password for your Daybook account. If that was you, use the button below within the next hour.',
        'If it was not you, ignore this email and your password stays as it is.',
      ],
      action: { label: 'Choose a new password', url: `${this.screensUrl}/#reset=${secret}` },
    });
  }

  async resetPassword(secret: string, newPassword: string): Promise<User> {
    const user = await this.redeemToken(secret, 'reset');
    // Opening the emailed link proves the address, and the new password ends every existing session.
    return this.prisma.user.update({
      where: { id: user.id },
      data: { passwordHash: await hashPassword(newPassword), emailVerified: true, tokenVersion: { increment: 1 }, lastLoginAt: new Date() },
    });
  }

  /** Sends the "confirm your email" link. Returns false when one was sent in the last minute or the address is already confirmed. */
  async sendVerification(user: User): Promise<boolean> {
    if (user.emailVerified) return false;
    const secret = await this.issueToken(user.id, 'verify');
    if (!secret) return false;
    await this.mail.send({
      to: user.email,
      subject: 'Confirm your email for Daybook',
      lines: [
        `Hi${user.name ? ' ' + user.name.split(' ')[0] : ''},`,
        'Confirm that this email address is yours, so it can be used to recover your Daybook account. The link works for 24 hours.',
      ],
      action: { label: 'Confirm my email', url: `${this.screensUrl}/#verify=${secret}` },
    });
    return true;
  }

  async resendVerification(userId: string): Promise<boolean> {
    return this.sendVerification(await this.prisma.user.findUniqueOrThrow({ where: { id: userId } }));
  }

  async verifyEmail(secret: string): Promise<void> {
    const user = await this.redeemToken(secret, 'verify');
    await this.prisma.user.update({ where: { id: user.id }, data: { emailVerified: true } });
  }

  async login(rawEmail: string, password: string): Promise<User> {
    const user = await this.prisma.user.findUnique({ where: { email: rawEmail.toLowerCase() } });
    const ok = await verifyPassword(password, user?.passwordHash ?? (await DUMMY_HASH));
    // One message for every failure, so the form does not reveal which emails have accounts.
    if (!user || !user.passwordHash || !ok) throw new UnauthorizedException('Email or password is incorrect');
    this.assertAllowed(user.email);
    return this.prisma.user.update({ where: { id: user.id }, data: { lastLoginAt: new Date() } });
  }

  /** Sets a first password (for an account made with Google) or changes an existing one. Ends every other session. */
  async changePassword(userId: string, currentPassword: string | undefined, newPassword: string): Promise<User> {
    const user = await this.prisma.user.findUniqueOrThrow({ where: { id: userId } });
    if (user.passwordHash) {
      if (!currentPassword || !(await verifyPassword(currentPassword, user.passwordHash))) {
        throw new BadRequestException('Current password is incorrect');
      }
    }
    return this.prisma.user.update({
      where: { id: userId },
      data: { passwordHash: await hashPassword(newPassword), tokenVersion: { increment: 1 } },
    });
  }

  /* ---- Google ---- */

  googleAuthUrl(state: string): string {
    const params = new URLSearchParams({
      client_id: this.config.get<string>('GOOGLE_CLIENT_ID') ?? '',
      redirect_uri: this.redirectUri,
      response_type: 'code',
      scope: 'openid email profile',
      state,
      prompt: 'select_account',
    });
    return `https://accounts.google.com/o/oauth2/v2/auth?${params}`;
  }

  /** Swaps the one-time code from Google for the person's profile. */
  async googleProfile(code: string): Promise<GoogleProfile> {
    const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        code,
        client_id: this.config.get<string>('GOOGLE_CLIENT_ID') ?? '',
        client_secret: this.config.get<string>('GOOGLE_CLIENT_SECRET') ?? '',
        redirect_uri: this.redirectUri,
        grant_type: 'authorization_code',
      }),
    });
    if (!tokenRes.ok) {
      this.logger.warn(`Google token exchange failed with status ${tokenRes.status}`);
      throw new BadGatewayException('Google sign-in failed');
    }
    const { access_token } = (await tokenRes.json()) as { access_token: string };

    const profileRes = await fetch('https://openidconnect.googleapis.com/v1/userinfo', {
      headers: { authorization: `Bearer ${access_token}` },
    });
    if (!profileRes.ok) throw new BadGatewayException('Google sign-in failed');
    return (await profileRes.json()) as GoogleProfile;
  }

  async signInWithGoogle(profile: GoogleProfile): Promise<User> {
    if (!profile.email || !profile.email_verified) throw new ForbiddenException('Google account email is not verified');
    const email = profile.email.toLowerCase();
    this.assertAllowed(email);

    const google = { googleId: profile.sub, picture: profile.picture ?? null, emailVerified: true, lastLoginAt: new Date() };
    const existing = await this.prisma.user.findUnique({ where: { email } });
    if (!existing) return this.prisma.user.create({ data: { email, name: profile.name ?? '', ...google } });

    // The email on a password-only account was never proven. Google has now proven who owns it, so a password
    // someone else may have set on it first is removed, and any session they hold is ended.
    const unproven = !existing.emailVerified && !!existing.passwordHash;
    return this.prisma.user.update({
      where: { id: existing.id },
      data: {
        ...google,
        name: existing.name || profile.name || '',
        ...(unproven ? { passwordHash: null, tokenVersion: { increment: 1 } } : {}),
      },
    });
  }

  /* ---- sessions ---- */

  sessionToken(user: User): Promise<string> {
    const payload: SessionPayload = { sub: user.id, email: user.email, v: user.tokenVersion };
    return this.jwt.signAsync(payload);
  }

  async profile(id: string) {
    const user = await this.prisma.user.findUnique({ where: { id } });
    if (!user) return null;
    return {
      id: user.id,
      email: user.email,
      name: user.name,
      picture: user.picture,
      hasPassword: !!user.passwordHash,
      hasGoogle: !!user.googleId,
      emailVerified: user.emailVerified,
    };
  }
}
