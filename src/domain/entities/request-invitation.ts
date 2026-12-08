/** A directed quote request: the customer asked one technician first. */
export interface RequestInvitation {
  readonly technicianName: string;
  readonly technicianSlug: string | null;
  readonly invitedAt: string;
  readonly expiresAt: string;
  readonly quotedAt: string | null;
  readonly declinedAt: string | null;
  /** Only the customer receives it. */
  readonly declineReason: string | null;
  readonly openedAt: string | null;
  /** The customer may open the request to the rest of the trade (declined, or 24 hours without an answer). */
  readonly canOpen: boolean;
}

export interface PendingInvitation {
  readonly requestId: string;
  readonly title: string;
  readonly invitedAt: string;
  readonly expiresAt: string;
}
