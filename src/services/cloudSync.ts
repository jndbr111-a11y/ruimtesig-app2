import { getMeetings, type Meeting } from './db';

export async function syncMeetingsToCloud(provider: 'google' | 'dropbox'): Promise<{ success: number; failed: number }> {
  const meetings = await getMeetings();
  let successCount = 0;
  let failedCount = 0;

  for (const meeting of meetings) {
    try {
      // Convert audioBlob to base64 if it exists
      let audioBase64 = '';
      if (meeting.audioBlob) {
        audioBase64 = await blobToBase64(meeting.audioBlob);
      }

      const endpoint = provider === 'google' ? '/api/cloud/google/upload' : '/api/cloud/dropbox/upload';
      
      const response = await fetch(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          meeting: {
            ...meeting,
            audioBlob: undefined // Don't send the blob in the JSON part
          },
          audioBase64
        }),
      });

      if (response.ok) {
        successCount++;
      } else {
        failedCount++;
      }
    } catch (error) {
      console.error(`Failed to sync meeting ${meeting.id} to ${provider}:`, error);
      failedCount++;
    }
  }

  return { success: successCount, failed: failedCount };
}

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const base64String = (reader.result as string).split(',')[1];
      resolve(base64String);
    };
    reader.onerror = reject;
    reader.readAsDataURL(blob);
  });
}
