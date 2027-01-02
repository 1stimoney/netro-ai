/* eslint-disable */
/**
 * Generated `api` utility.
 *
 * THIS CODE IS AUTOMATICALLY GENERATED.
 *
 * To regenerate, run `npx convex dev`.
 * @module
 */

import type * as activity from "../activity.js";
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
import type * as payments_checkout from "../payments/checkout.js";
import type * as payments_credit from "../payments/credit.js";
import type * as payments_deposits from "../payments/deposits.js";
import type * as payments_diagnostics from "../payments/diagnostics.js";
import type * as payments_flutterwave from "../payments/flutterwave.js";
import type * as payments_flutterwave_table from "../payments/flutterwave_table.js";
import type * as payments_mock from "../payments/mock.js";
import type * as payments_settlement from "../payments/settlement.js";
import type * as payments_settlement_eligibility from "../payments/settlement_eligibility.js";
import type * as payments_settlement_table from "../payments/settlement_table.js";
import type * as payments_table from "../payments/table.js";
import type * as payments_verification from "../payments/verification.js";
import type * as wallet_accounts from "../wallet/accounts.js";
import type * as wallet_amounts from "../wallet/amounts.js";
import type * as wallet_assets from "../wallet/assets.js";
import type * as wallet_fiat from "../wallet/fiat.js";
import type * as wallet_ledger from "../wallet/ledger.js";
import type * as wallet_ledger_table from "../wallet/ledger_table.js";
import type * as wallet_provisioning from "../wallet/provisioning.js";
import type * as wallet_table from "../wallet/table.js";
import type * as wallet_usd from "../wallet/usd.js";
import type * as withdrawals_requests from "../withdrawals/requests.js";

import type {
  ApiFromModules,
  FilterApi,
  FunctionReference,
} from "convex/server";

declare const fullApi: ApiFromModules<{
  activity: typeof activity;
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
  "payments/checkout": typeof payments_checkout;
  "payments/credit": typeof payments_credit;
  "payments/deposits": typeof payments_deposits;
  "payments/diagnostics": typeof payments_diagnostics;
  "payments/flutterwave": typeof payments_flutterwave;
  "payments/flutterwave_table": typeof payments_flutterwave_table;
  "payments/mock": typeof payments_mock;
  "payments/settlement": typeof payments_settlement;
  "payments/settlement_eligibility": typeof payments_settlement_eligibility;
  "payments/settlement_table": typeof payments_settlement_table;
  "payments/table": typeof payments_table;
  "payments/verification": typeof payments_verification;
  "wallet/accounts": typeof wallet_accounts;
  "wallet/amounts": typeof wallet_amounts;
  "wallet/assets": typeof wallet_assets;
  "wallet/fiat": typeof wallet_fiat;
  "wallet/ledger": typeof wallet_ledger;
  "wallet/ledger_table": typeof wallet_ledger_table;
  "wallet/provisioning": typeof wallet_provisioning;
  "wallet/table": typeof wallet_table;
  "wallet/usd": typeof wallet_usd;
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
