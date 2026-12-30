/* eslint-disable */
/**
 * Generated `api` utility.
 *
 * THIS CODE IS AUTOMATICALLY GENERATED.
 *
 * To regenerate, run `npx convex dev`.
 * @module
 */

import type * as auth_challenges from "../auth/challenges.js";
import type * as auth_cleanup from "../auth/cleanup.js";
import type * as auth_crypto from "../auth/crypto.js";
import type * as auth_identity from "../auth/identity.js";
import type * as auth_otp from "../auth/otp.js";
import type * as auth_policy from "../auth/policy.js";
import type * as auth_sessions from "../auth/sessions.js";
import type * as crons from "../crons.js";
import type * as emails_client from "../emails/client.js";
import type * as emails_config from "../emails/config.js";
import type * as emails_templates_verification from "../emails/templates/verification.js";
import type * as health from "../health.js";
import type * as http from "../http.js";
import type * as notifications_events from "../notifications/events.js";
import type * as notifications_inbox from "../notifications/inbox.js";
import type * as notifications_table from "../notifications/table.js";
import type * as profile_completion from "../profile/completion.js";
import type * as profile_completion_policy from "../profile/completion_policy.js";
import type * as profile_personal from "../profile/personal.js";
import type * as profile_photo_actions from "../profile/photo_actions.js";
import type * as profile_photos from "../profile/photos.js";
import type * as profile_table from "../profile/table.js";
import type * as profile_validation from "../profile/validation.js";

import type {
  ApiFromModules,
  FilterApi,
  FunctionReference,
} from "convex/server";

declare const fullApi: ApiFromModules<{
  "auth/challenges": typeof auth_challenges;
  "auth/cleanup": typeof auth_cleanup;
  "auth/crypto": typeof auth_crypto;
  "auth/identity": typeof auth_identity;
  "auth/otp": typeof auth_otp;
  "auth/policy": typeof auth_policy;
  "auth/sessions": typeof auth_sessions;
  crons: typeof crons;
  "emails/client": typeof emails_client;
  "emails/config": typeof emails_config;
  "emails/templates/verification": typeof emails_templates_verification;
  health: typeof health;
  http: typeof http;
  "notifications/events": typeof notifications_events;
  "notifications/inbox": typeof notifications_inbox;
  "notifications/table": typeof notifications_table;
  "profile/completion": typeof profile_completion;
  "profile/completion_policy": typeof profile_completion_policy;
  "profile/personal": typeof profile_personal;
  "profile/photo_actions": typeof profile_photo_actions;
  "profile/photos": typeof profile_photos;
  "profile/table": typeof profile_table;
  "profile/validation": typeof profile_validation;
}>;

/**
 * A utility for referencing Convex functions in your app's public API.
 *
 * Usage:
 * ```js
 * const myFunctionReference = api.myModule.myFunction;
 * ```
 */
export declare const api: FilterApi<
  typeof fullApi,
  FunctionReference<any, "public">
>;

/**
 * A utility for referencing Convex functions in your app's internal API.
 *
 * Usage:
 * ```js
 * const myFunctionReference = internal.myModule.myFunction;
 * ```
 */
export declare const internal: FilterApi<
  typeof fullApi,
  FunctionReference<any, "internal">
>;

export declare const components: {};
