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
import type * as auth_session_management from "../auth/session_management.js";
import type * as auth_sessions from "../auth/sessions.js";
import type * as crons from "../crons.js";
import type * as emails_client from "../emails/client.js";
import type * as emails_config from "../emails/config.js";
import type * as emails_templates_verification from "../emails/templates/verification.js";
import type * as health from "../health.js";
import type * as http from "../http.js";
import type * as investments_catalog from "../investments/catalog.js";
import type * as investments_policy from "../investments/policy.js";
import type * as investments_positions from "../investments/positions.js";
import type * as investments_seed from "../investments/seed.js";
import type * as investments_return_scheduler from "../investments/return_scheduler.js";
import type * as investments_returns from "../investments/returns.js";
import type * as investments_table from "../investments/table.js";
import type * as kyc_admin from "../kyc/admin.js";
import type * as kyc_applications from "../kyc/applications.js";
import type * as kyc_document_actions from "../kyc/document_actions.js";
import type * as kyc_documents from "../kyc/documents.js";
import type * as kyc_eligibility from "../kyc/eligibility.js";
import type * as kyc_policy from "../kyc/policy.js";
import type * as kyc_review_policy from "../kyc/review_policy.js";
import type * as kyc_selfie from "../kyc/selfie.js";
import type * as kyc_selfie_actions from "../kyc/selfie_actions.js";
import type * as kyc_submission from "../kyc/submission.js";
import type * as kyc_table from "../kyc/table.js";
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
import type * as withdrawals_requests from "../withdrawals/requests.js";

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
  "auth/session_management": typeof auth_session_management;
  "auth/sessions": typeof auth_sessions;
  crons: typeof crons;
  "emails/client": typeof emails_client;
  "emails/config": typeof emails_config;
  "emails/templates/verification": typeof emails_templates_verification;
  health: typeof health;
  http: typeof http;
  "investments/catalog": typeof investments_catalog;
  "investments/policy": typeof investments_policy;
  "investments/positions": typeof investments_positions;
  "investments/seed": typeof investments_seed;
  "investments/return_scheduler": typeof investments_return_scheduler;
  "investments/returns": typeof investments_returns;
  "investments/table": typeof investments_table;
  "kyc/admin": typeof kyc_admin;
  "kyc/applications": typeof kyc_applications;
  "kyc/document_actions": typeof kyc_document_actions;
  "kyc/documents": typeof kyc_documents;
  "kyc/eligibility": typeof kyc_eligibility;
  "kyc/policy": typeof kyc_policy;
  "kyc/review_policy": typeof kyc_review_policy;
  "kyc/selfie": typeof kyc_selfie;
  "kyc/selfie_actions": typeof kyc_selfie_actions;
  "kyc/submission": typeof kyc_submission;
  "kyc/table": typeof kyc_table;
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
  "withdrawals/requests": typeof withdrawals_requests;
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
