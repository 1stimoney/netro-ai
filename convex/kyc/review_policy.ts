export type KycReviewAction = 'start_review' | 'approve' | 'reject';

export type KycReviewStatus =
  | 'draft'
  | 'submitted'
  | 'under_review'
  | 'more_information_required'
  | 'approved'
  | 'rejected'
  | 'withdrawn';

export function getKycReviewTransition(
  current: KycReviewStatus,
  action: KycReviewAction,
): KycReviewStatus {
  if (action === 'start_review' && current === 'submitted') {
    return 'under_review';
  }

  if (action === 'approve' && current === 'under_review') {
    return 'approved';
  }

  if (action === 'reject' && current === 'under_review') {
    return 'rejected';
  }

  throw new Error(
    `KYC action ${action} is not allowed while the application is ${current}.`,
  );
}
