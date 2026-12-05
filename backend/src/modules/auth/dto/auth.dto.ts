import { IsEmail, IsIn, IsOptional, IsString, MaxLength, MinLength } from 'class-validator';
import { MeDto } from '../../account/dto/account.dto.js';

/** A provider credential: sign-in (POST /auth/social) or link (POST /me/identities). */
export class SocialCredentialBody {
  @IsIn(['GOOGLE', 'FACEBOOK', 'APPLE']) provider: 'GOOGLE' | 'FACEBOOK' | 'APPLE';
  /** Google/Apple: id_token. Facebook: user access token. */
  @IsString() @MinLength(10) @MaxLength(8192) token: string;
  /** Apple: authorization code, exchanged for a refresh token (revoked on deletion) */
  @IsOptional() @IsString() @MaxLength(2048) authorizationCode?: string;
  /** Apple sends the name to the client once, at first sign-in */
  @IsOptional() @IsString() @MaxLength(100) displayName?: string;
}

/** Development sign-in (DEV_LOGIN_ENABLED, never in production). */
export class DevSignInBody {
  @IsEmail() @MaxLength(200) email: string;
  @IsOptional() @IsString() @MaxLength(100) displayName?: string;
}

export class RefreshBody {
  @IsString() @MinLength(10) @MaxLength(512) refreshToken: string;
}

export class TokenPairDto {
  /** Bearer token for the API */
  accessToken: string;
  /** Seconds until accessToken expires */
  expiresIn: number;
  /** Single use: POST /auth/refresh returns a new pair */
  refreshToken: string;
}

export class SignInDto extends TokenPairDto {
  user: MeDto;
  isNewUser: boolean;
}

export class SignInResponseDto {
  data: SignInDto;
}

export class TokenPairResponseDto {
  data: TokenPairDto;
}

export class AuthProvidersDto {
  /** Web OAuth client ID, null when Google sign-in is off */
  googleClientId: string | null;
  facebookAppId: string | null;
  /** Services ID for Sign in with Apple JS */
  appleClientId: string | null;
  devLogin: boolean;
}

export class AuthProvidersResponseDto {
  data: AuthProvidersDto;
}
