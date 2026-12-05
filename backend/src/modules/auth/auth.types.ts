import type { UserEntity } from '../users/user.entities.js';

declare module '@nestjs/authentication' {
  interface AuthenticationTypes {
    user: UserEntity;
  }
}
