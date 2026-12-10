import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from './firebase';
import type {
  AgentStepOutput,
  FoundItem,
  LostItem,
  MatchRecord,
  NotificationRecord,
  RecoveryRecord,
  UserProfile,
  VerificationRecord,
} from '../types/trace';

export async function ensureUserProfile(user: {
  uid: string;
  displayName: string | null;
  email: string | null;
  emailVerified: boolean;
}): Promise<UserProfile> {
  if (!db) {
    return {
      uid: user.uid,
      displayName: user.displayName || 'Campus User',
      email: user.email || '',
      role: 'student',
      emailVerified: user.emailVerified,
    };
  }

  const userRef = doc(db, 'users', user.uid);
  const privateRef = doc(db, 'users', user.uid, 'private', 'info');
  let role: 'student' | 'staff' | 'admin' = 'student';

  try {
    const snap = await getDoc(userRef);
    const isBootstrapAdmin = user.email === 'akhilsai2k7@gmail.com' && user.emailVerified;
    let adminExists = false;
    try {
      const adminSnap = await getDoc(doc(db, 'admins', user.uid));
      adminExists = adminSnap.exists();
    } catch {
      adminExists = false;
    }

    if (!snap.exists()) {
      await setDoc(userRef, {
        uid: user.uid,
        displayName: (user.displayName || user.email?.split('@')[0] || 'Campus User').slice(0, 120),
        role: 'student',
        department: 'General Campus',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      const data = snap.data();
      if (data.role === 'admin' || data.role === 'staff') {
        role = data.role;
      }
    }

    if (isBootstrapAdmin || adminExists) {
      role = 'admin';
    }

    if (user.email) {
      await setDoc(
        privateRef,
        {
          uid: user.uid,
          email: user.email.slice(0, 200),
          updatedAt: serverTimestamp(),
        },
        { merge: true }
      );
    }

    return {
      uid: user.uid,
      displayName: user.displayName || user.email?.split('@')[0] || 'Campus User',
      email: user.email || '',
      role,
      emailVerified: user.emailVerified,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `users/${user.uid}`);
  }
}

function serializeTimestamp(val: unknown): string {
  if (val && typeof val === 'object' && 'toDate' in val && typeof (val as { toDate: () => Date }).toDate === 'function') {
    return (val as { toDate: () => Date }).toDate().toISOString();
  }
  if (typeof val === 'string') return val;
  return new Date().toISOString();
}

export async function fetchCampusLostItems(): Promise<LostItem[]> {
  if (!db) return [];
  try {
    const q = query(
      collection(db, 'lost_items'),
      where('visibility', '==', 'campus'),
      orderBy('createdAt', 'desc'),
      limit(40)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        ...(data as Omit<LostItem, 'createdAt' | 'updatedAt'>),
        id: d.id,
        createdAt: serializeTimestamp(data.createdAt),
        updatedAt: serializeTimestamp(data.updatedAt),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'lost_items');
  }
}

export async function fetchCampusFoundItems(): Promise<FoundItem[]> {
  if (!db) return [];
  try {
    const q = query(
      collection(db, 'found_items'),
      where('visibility', '==', 'campus'),
      orderBy('createdAt', 'desc'),
      limit(40)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        ...(data as Omit<FoundItem, 'createdAt' | 'updatedAt'>),
        id: d.id,
        createdAt: serializeTimestamp(data.createdAt),
        updatedAt: serializeTimestamp(data.updatedAt),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'found_items');
  }
}

export async function createLostItemInFirestore(item: LostItem): Promise<void> {
  if (!db) return;
  try {
    const batch = writeBatch(db);
    const itemRef = doc(db, 'lost_items', item.id);
    const privateRef = doc(db, 'lost_items', item.id, 'private', 'details');

    batch.set(itemRef, {
      id: item.id,
      ownerId: item.ownerId,
      itemName: item.itemName.slice(0, 120),
      category: item.category.slice(0, 60),
      brand: (item.brand || 'Unknown').slice(0, 80),
      primaryColor: item.primaryColor.slice(0, 50),
      secondaryColor: (item.secondaryColor || 'None').slice(0, 50),
      description: item.description.slice(0, 1200),
      location: item.location.slice(0, 120),
      lostDate: item.lostDate.slice(0, 30),
      lostTime: (item.lostTime || '').slice(0, 30),
      imageUrl: (item.imageUrl || '').slice(0, 2048),
      ...(item.visualFingerprint ? { visualFingerprint: item.visualFingerprint } : {}),
      visibility: 'campus',
      status: 'open',
      isDemo: false,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    batch.set(privateRef, {
      itemId: item.id,
      ownerId: item.ownerId,
      contactInfo: (item.contactInfo || 'Campus Email').slice(0, 240),
      distinctiveFeatures: (item.distinctiveFeatures || '').slice(0, 800),
      updatedAt: serverTimestamp(),
    });

    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `lost_items/${item.id}`);
  }
}

export async function createFoundItemInFirestore(item: FoundItem): Promise<void> {
  if (!db) return;
  try {
    const batch = writeBatch(db);
    const itemRef = doc(db, 'found_items', item.id);
    const privateRef = doc(db, 'found_items', item.id, 'private', 'details');

    batch.set(itemRef, {
      id: item.id,
      finderId: item.finderId,
      itemName: item.itemName.slice(0, 120),
      category: item.category.slice(0, 60),
      brand: (item.brand || 'Unknown').slice(0, 80),
      primaryColor: item.primaryColor.slice(0, 50),
      secondaryColor: (item.secondaryColor || 'None').slice(0, 50),
      description: item.description.slice(0, 1200),
      location: item.location.slice(0, 120),
      foundDate: item.foundDate.slice(0, 30),
      foundTime: (item.foundTime || '').slice(0, 30),
      imageUrl: (item.imageUrl || '').slice(0, 2048),
      ...(item.visualFingerprint ? { visualFingerprint: item.visualFingerprint } : {}),
      visibility: 'campus',
      status: 'open',
      isDemo: false,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    batch.set(privateRef, {
      itemId: item.id,
      ownerId: item.finderId,
      contactInfo: (item.contactInfo || 'Campus Desk').slice(0, 240),
      distinctiveFeatures: (item.distinctiveCharacteristics || '').slice(0, 800),
      updatedAt: serverTimestamp(),
    });

    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `found_items/${item.id}`);
  }
}

export async function saveInvestigationArtifactsToFirestore(params: {
  ownerId: string;
  investigationId: string;
  targetItemId: string;
  mode: 'gemini' | 'demo';
  summary: string;
  status: 'running' | 'completed' | 'escalated' | 'failed';
  agents: AgentStepOutput[];
  match?: MatchRecord;
  notification?: NotificationRecord;
}): Promise<void> {
  if (!db) return;
  const firestore = db;
  try {
    const batch = writeBatch(firestore);
    const invRef = doc(firestore, 'investigations', params.investigationId);
    batch.set(invRef, {
      id: params.investigationId,
      ownerId: params.ownerId,
      targetItemId: params.targetItemId,
      mode: params.mode,
      summary: params.summary.slice(0, 1200),
      status: params.status,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    params.agents.forEach((agent, idx) => {
      const logId = `${params.investigationId}-step-${idx + 1}`;
      batch.set(doc(firestore, 'agent_logs', logId), {
        id: logId,
        investigationId: params.investigationId,
        ownerId: params.ownerId,
        agentName: agent.agentName.slice(0, 60),
        task: agent.task.slice(0, 240),
        status: agent.status,
        durationMs: Math.max(0, Math.min(300000, Math.round(agent.durationMs))),
        findings: agent.findings.slice(0, 1000),
        createdAt: serverTimestamp(),
      });
    });

    if (params.match) {
      batch.set(doc(db, 'matches', params.match.id), {
        id: params.match.id,
        lostItemId: params.match.lostItemId,
        foundItemId: params.match.foundItemId,
        lostOwnerId: params.match.lostOwnerId,
        finderId: params.match.finderId,
        overallScore: params.match.overallScore,
        imageScore: params.match.imageScore,
        descriptionScore: params.match.descriptionScore,
        locationScore: params.match.locationScore,
        timeScore: params.match.timeScore,
        categoryScore: params.match.categoryScore,
        confidenceLevel: params.match.confidenceLevel,
        explanation: params.match.explanation.slice(0, 1500),
        matchingReasons: params.match.matchingReasons.slice(0, 8),
        status: 'pending',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    if (params.notification) {
      batch.set(doc(db, 'notifications', params.notification.id), {
        id: params.notification.id,
        recipientId: params.notification.recipientId,
        ...(params.notification.matchId ? { matchId: params.notification.matchId } : {}),
        category: params.notification.category,
        title: params.notification.title.slice(0, 140),
        message: params.notification.message.slice(0, 600),
        read: false,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `investigations/${params.investigationId}`);
  }
}

export async function markNotificationReadInFirestore(notificationId: string): Promise<void> {
  if (!db) return;
  try {
    await updateDoc(doc(db, 'notifications', notificationId), {
      read: true,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `notifications/${notificationId}`);
  }
}

export async function saveVerificationInFirestore(v: VerificationRecord): Promise<void> {
  if (!db) return;
  try {
    await setDoc(doc(db, 'verifications', v.id), {
      id: v.id,
      matchId: v.matchId,
      lostItemId: v.lostItemId,
      foundItemId: v.foundItemId,
      claimantId: v.claimantId,
      questions: v.questions.slice(0, 5),
      attempts: v.attempts,
      maxAttempts: v.maxAttempts,
      status: v.status,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `verifications/${v.id}`);
  }
}

export async function saveRecoveryRecordInFirestore(rec: RecoveryRecord): Promise<void> {
  if (!db) return;
  try {
    await setDoc(doc(db, 'recovery_records', rec.id), {
      id: rec.id,
      referenceCode: rec.referenceCode,
      matchId: rec.matchId,
      lostItemId: rec.lostItemId,
      foundItemId: rec.foundItemId,
      claimantId: rec.claimantId,
      finderId: rec.finderId,
      pickupLocation: rec.pickupLocation,
      status: rec.status,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `recovery_records/${rec.id}`);
  }
}
