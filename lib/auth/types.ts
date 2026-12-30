import type { Doc, Id } from '@/convex/_generated/dataModel';

/* ========================================
   NETRO AI — DATABASE TYPES
======================================== */

export type UserId = Id<'users'>;

export type SessionId = Id<'sessions'>;

export type UserRole = Doc<'users'>['role'];

export type AccountStatus = Doc<'users'>['status'];

/* ========================================
   SAFE AUTHENTICATED USER PROFILE
======================================== */

export interface AuthUser {
  id: UserId;

  email: string;

  firstName: string | null;
  lastName: string | null;

  avatarUrl: string | null;

  role: UserRole;
  status: AccountStatus;

  emailVerified: boolean;
  profileCompleted: boolean;

  createdAt: number;
}

/* ========================================
   AUTHENTICATION INTERFACE TYPES
======================================== */

export type AuthMode = 'register' | 'login';

export type AuthStep = 'email' | 'verification' | 'profile';

/* ========================================
   VERIFICATION CHALLENGE RESPONSE
======================================== */

export interface AuthChallenge {
  challengeId: string;
  expiresAt: number;
  resendAvailableAt: number;
}
