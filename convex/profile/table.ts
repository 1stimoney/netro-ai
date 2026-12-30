import { defineTable } from 'convex/server';
import { v } from 'convex/values';

/* ========================================
   NETRO AI — GENDER VALIDATOR
======================================== */

export const genderValidator = v.union(
  v.literal('male'),
  v.literal('female'),
  v.literal('non_binary'),
  v.literal('another_identity'),
  v.literal('prefer_not_to_say'),
  v.null(),
);

/* ========================================
   PERSONAL INFORMATION VALIDATOR
======================================== */

export const personalDetailsValidator = v.object({
  dateOfBirth: v.string(),

  gender: genderValidator,

  country: v.string(),

  addressLine1: v.string(),
  addressLine2: v.string(),

  city: v.string(),
  region: v.string(),
  postalCode: v.string(),
});

/* ========================================
   PRIVATE PERSONAL DETAILS TABLE
======================================== */

export const personalDetailsTable = defineTable({
  userId: v.id('users'),

  details: personalDetailsValidator,

  revision: v.number(),

  createdAt: v.number(),
  updatedAt: v.number(),
}).index('by_user', ['userId']);
