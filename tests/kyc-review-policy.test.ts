import { describe, expect, it } from 'vitest';

import { getKycReviewTransition } from '../convex/kyc/review_policy';

describe('administrator KYC review transitions', () => {
  it('moves submitted applications into review', () => {
    expect(getKycReviewTransition('submitted', 'start_review')).toBe(
      'under_review',
    );
  });

  it('allows approval and rejection only after review starts', () => {
    expect(getKycReviewTransition('under_review', 'approve')).toBe('approved');
    expect(getKycReviewTransition('under_review', 'reject')).toBe('rejected');
  });

  it('does not allow a second review or decision on terminal applications', () => {
    expect(() =>
      getKycReviewTransition('approved', 'reject'),
    ).toThrow('not allowed');
    expect(() =>
      getKycReviewTransition('rejected', 'approve'),
    ).toThrow('not allowed');
  });

  it('does not allow draft applications to be reviewed', () => {
    expect(() =>
      getKycReviewTransition('draft', 'start_review'),
    ).toThrow('not allowed');
  });
});
