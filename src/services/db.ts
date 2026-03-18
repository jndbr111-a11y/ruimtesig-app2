import { db, auth } from '../firebase';
import { 
  collection, 
  doc, 
  setDoc, 
  getDoc, 
  getDocs, 
  deleteDoc, 
  updateDoc,
  query, 
  where, 
  orderBy,
  Timestamp
} from 'firebase/firestore';

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId: string | undefined;
    email: string | null | undefined;
    emailVerified: boolean | undefined;
    isAnonymous: boolean | undefined;
    tenantId: string | null | undefined;
    providerInfo: {
      providerId: string;
      displayName: string | null;
      email: string | null;
      photoUrl: string | null;
    }[];
  }
}

function handleFirestoreError(error: unknown, operationType: OperationType, path: string | null) {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo: auth.currentUser?.providerData.map(provider => ({
        providerId: provider.providerId,
        displayName: provider.displayName,
        email: provider.email,
        photoUrl: provider.photoURL
      })) || []
    },
    operationType,
    path
  }
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

export interface ActionItem {
  task: string;
  assignee: string;
  dueDate: string;
  status?: 'pending' | 'completed';
}

export interface TranscriptSegment {
  speaker: string;
  text: string;
  timestamp?: string;
  confidence?: 'High' | 'Medium' | 'Low';
}

export interface Meeting {
  id: string;
  userId: string;
  title: string;
  client?: string;
  date: Date;
  duration: number; // seconds
  audioBlob?: Blob;
  transcript?: string;
  transcriptSegments?: TranscriptSegment[];
  summary?: string;
  executiveSummary?: string;
  technicalMinutes?: string;
  followUpEmail?: string;
  actionItems?: ActionItem[];
  decisions?: string;
  sentiment?: string;
  productivityScore?: number;
  risks?: string;
  notes?: string;
  participants: string[];
  platform: 'Meet' | 'Teams' | 'In-Person';
  language?: string;
  context?: string;
  dialect?: string;
  model?: string;
  urls?: string[];
  status: 'processing' | 'completed' | 'failed';
  tags?: string[];
  participantEmails?: string[];
  isPublished?: boolean;
}

export interface StoredFile {
  id: string;
  name: string;
  type: string;
  size: number;
  date: Date;
  data: Blob;
  meetingId?: string;
  tags: string[];
}

export interface Tag {
  id: string;
  userId: string;
  name: string;
  color: string;
}

export interface MeetingTemplate {
  id: string;
  userId: string;
  name: string;
  platform?: 'Meet' | 'Teams' | 'In-Person';
  language?: string;
  participants?: string[];
  participantEmails?: string[];
  context?: string;
  dialect?: string;
  model?: string;
  tags?: string[];
}

export const saveMeeting = async (meeting: Meeting) => {
  const path = `meetings/${meeting.id}`;
  try {
    const meetingData = {
      ...meeting,
      date: meeting.date.toISOString(),
      // audioBlob cannot be stored in Firestore directly, should use Storage
      // For now we'll omit it or handle it separately if needed
    };
    delete meetingData.audioBlob;
    
    await setDoc(doc(db, 'meetings', meeting.id), meetingData);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
};

export const getMeetings = async () => {
  const path = 'meetings';
  try {
    const userId = auth.currentUser?.uid;
    if (!userId) return [];

    const q = query(
      collection(db, 'meetings'), 
      where('userId', '==', userId),
      orderBy('date', 'desc')
    );
    
    const querySnapshot = await getDocs(q);
    return querySnapshot.docs.map(doc => {
      const data = doc.data();
      return {
        ...data,
        date: new Date(data.date)
      } as Meeting;
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
    return [];
  }
};

export const getMeeting = async (id: string) => {
  const path = `meetings/${id}`;
  try {
    const docSnap = await getDoc(doc(db, 'meetings', id));
    if (docSnap.exists()) {
      const data = docSnap.data();
      return {
        ...data,
        date: new Date(data.date)
      } as Meeting;
    }
    return null;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
    return null;
  }
};

export const deleteMeeting = async (id: string) => {
  const path = `meetings/${id}`;
  try {
    await deleteDoc(doc(db, 'meetings', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
};

export const updateMeeting = async (id: string, updates: Partial<Meeting>) => {
  const path = `meetings/${id}`;
  try {
    await updateDoc(doc(db, 'meetings', id), updates);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
};

export const publishMeeting = async (id: string) => {
  return updateMeeting(id, { isPublished: true });
};

export const unpublishMeeting = async (id: string) => {
  return updateMeeting(id, { isPublished: false });
};

export const searchMeetings = async (searchQuery: string): Promise<Meeting[]> => {
  const meetings = await getMeetings();
  const q = searchQuery.toLowerCase();
  const tags = await getTags();
  
  return meetings.filter(m => {
    const matchesText = m.title.toLowerCase().includes(q) || 
      m.transcript?.toLowerCase().includes(q) ||
      m.summary?.toLowerCase().includes(q);
      
    const matchesTags = m.tags?.some(tagId => {
      const tag = tags.find(t => t.id === tagId);
      return tag?.name.toLowerCase().includes(q);
    });
    
    return matchesText || matchesTags;
  });
};

// Tag Operations
export const saveTag = async (tag: Tag) => {
  const path = `tags/${tag.id}`;
  try {
    await setDoc(doc(db, 'tags', tag.id), tag);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
};

export const getTags = async () => {
  const path = 'tags';
  try {
    const userId = auth.currentUser?.uid;
    if (!userId) return [];

    const q = query(collection(db, 'tags'), where('userId', '==', userId));
    const querySnapshot = await getDocs(q);
    return querySnapshot.docs.map(doc => doc.data() as Tag);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
    return [];
  }
};

export const deleteTag = async (id: string) => {
  const path = `tags/${id}`;
  try {
    await deleteDoc(doc(db, 'tags', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
};

// Template Operations
export const saveTemplate = async (template: MeetingTemplate) => {
  const path = `templates/${template.id}`;
  try {
    await setDoc(doc(db, 'templates', template.id), template);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
};

export const getTemplates = async () => {
  const path = 'templates';
  try {
    const userId = auth.currentUser?.uid;
    if (!userId) return [];

    const q = query(collection(db, 'templates'), where('userId', '==', userId));
    const querySnapshot = await getDocs(q);
    return querySnapshot.docs.map(doc => doc.data() as MeetingTemplate);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
    return [];
  }
};

export const deleteTemplate = async (id: string) => {
  const path = `templates/${id}`;
  try {
    await deleteDoc(doc(db, 'templates', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
};

// Files are still handled locally or could be moved to Storage
// For now, keeping them as placeholders or omitting if not critical for "Publish"
export const saveFile = async (file: StoredFile) => {
  console.warn('File storage in Firestore not implemented. Use Firebase Storage.');
};

export const getFiles = async () => {
  return [];
};

export const getFilesByMeetingId = async (meetingId: string) => {
  return [];
};

export const deleteFile = async (id: string) => {
  console.warn('File deletion in Firestore not implemented.');
};

export const clearDB = async () => {
  try {
    const userId = auth.currentUser?.uid;
    if (!userId) return;

    // Clear Firestore data
    const collections = ['meetings', 'tags', 'templates'];
    for (const collName of collections) {
      const q = query(collection(db, collName), where('userId', '==', userId));
      const snapshot = await getDocs(q);
      const deletePromises = snapshot.docs.map(doc => deleteDoc(doc.ref));
      await Promise.all(deletePromises);
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, 'all');
  }
};
