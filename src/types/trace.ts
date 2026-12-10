export type ItemCategory =
  | 'Backpack'
  | 'Electronics'
  | 'Audio'
  | 'Bottle'
  | 'Wallet'
  | 'Keys'
  | 'ID Card'
  | 'Notebook'
  | 'Other';

export type ItemStatus =
  | 'open'
  | 'investigating'
  | 'matched'
  | 'verified'
  | 'recovered'
  | 'flagged';

export type MatchConfidence = 'strong' | 'possible' | 'weak' | 'low';

export type MatchStatus =
  | 'pending'
  | 'verification_requested'
  | 'verified'
  | 'rejected'
  | 'recovered';

export type VerificationStatus =
  | 'pending_answers'
  | 'under_review'
  | 'approved'
  | 'escalated'
  | 'rejected';

export type NotificationCategory =
  | 'potential_match'
  | 'verification_request'
  | 'ownership_verified'
  | 'admin_approval'
  | 'collection_pending'
  | 'item_recovered';

export type AgentName =
  | 'Vision Agent'
  | 'Description Agent'
  | 'Location Agent'
  | 'Matching Agent'
  | 'Verification Agent'
  | 'Notification Agent'
  | 'Recovery Agent';

export type AgentExecutionStatus =
  | 'queued'
  | 'running'
  | 'completed'
  | 'flagged'
  | 'failed';

export interface VisualFingerprint {
  category: string;
  primary_color: string;
  secondary_color: string;
  shape: string;
  brand: string;
  visible_features: string[];
  confidence?: number;
  analyzedBy?: 'gemini' | 'demo';
}

export interface LostItem {
  id: string;
  ownerId: string;
  ownerName?: string;
  itemName: string;
  category: ItemCategory | string;
  brand: string;
  primaryColor: string;
  secondaryColor?: string;
  description: string;
  distinctiveFeatures?: string; // Private in Firestore subcollection, masked for non-owners
  location: string;
  lostDate: string;
  lostTime: string;
  imageUrl: string;
  contactInfo?: string; // Private in Firestore subcollection, masked for non-owners
  visualFingerprint?: VisualFingerprint;
  visibility: 'campus' | 'restricted';
  status: ItemStatus;
  isDemo: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface FoundItem {
  id: string;
  finderId: string;
  finderName?: string;
  itemName: string;
  category: ItemCategory | string;
  brand: string;
  primaryColor: string;
  secondaryColor?: string;
  description: string;
  distinctiveCharacteristics?: string; // Private in Firestore subcollection
  location: string;
  foundDate: string;
  foundTime: string;
  imageUrl: string;
  contactInfo?: string; // Private in Firestore subcollection
  visualFingerprint?: VisualFingerprint;
  visibility: 'campus' | 'restricted';
  status: ItemStatus;
  isDemo: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface MatchScoreBreakdown {
  overallScore: number;
  imageScore: number;
  descriptionScore: number;
  locationScore: number;
  timeScore: number;
  categoryScore: number;
  confidenceLevel: MatchConfidence;
  confidenceLabel: string;
  explanation: string;
  matchingReasons: string[];
}

export interface MatchRecord extends MatchScoreBreakdown {
  id: string;
  lostItemId: string;
  foundItemId: string;
  lostOwnerId: string;
  finderId: string;
  status: MatchStatus;
  isDemo?: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface VerificationRecord {
  id: string;
  matchId: string;
  lostItemId: string;
  foundItemId: string;
  claimantId: string;
  questions: string[];
  claimantAnswers?: string[];
  attempts: number;
  maxAttempts: number;
  evaluationScore?: number;
  evaluationSummary?: string;
  status: VerificationStatus;
  reviewedBy?: string;
  isDemo?: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface NotificationRecord {
  id: string;
  recipientId: string;
  matchId?: string;
  category: NotificationCategory;
  title: string;
  message: string;
  read: boolean;
  isDemo?: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface AgentStepOutput {
  agentName: AgentName;
  status: AgentExecutionStatus;
  task: string;
  progress: number;
  findings: string;
  durationMs: number;
  resultSummary: string;
  data?: Record<string, unknown>;
}

export interface InvestigationSession {
  id: string;
  ownerId: string;
  targetItemId: string;
  candidateFoundId?: string;
  mode: 'gemini' | 'demo';
  status: 'running' | 'completed' | 'escalated' | 'failed';
  summary: string;
  agents: AgentStepOutput[];
  topMatch?: MatchRecord;
  createdAt: string;
  updatedAt: string;
}

export interface RecoveryRecord {
  id: string;
  referenceCode: string;
  matchId: string;
  lostItemId: string;
  foundItemId: string;
  claimantId: string;
  finderId: string;
  itemName: string;
  pickupLocation: string;
  status: 'ready_for_collection' | 'collected' | 'cancelled';
  isDemo?: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface CampusLocation {
  id: string;
  name: string;
  zone: string;
  x: number; // Percentage 0-100 on campus map
  y: number; // Percentage 0-100 on campus map
  nearbyIds: string[];
  securityDesk: string;
}

export interface UserProfile {
  uid: string;
  displayName: string;
  email: string;
  role: 'student' | 'staff' | 'admin';
  department?: string;
  photoURL?: string;
  emailVerified: boolean;
}
