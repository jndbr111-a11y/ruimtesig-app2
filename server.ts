import 'dotenv/config';
import express from 'express';
import cookieParser from 'cookie-parser';
import { google } from 'googleapis';
import { createServer as createViteServer } from 'vite';
import archiver from 'archiver';
import path from 'path';
import jwt from 'jsonwebtoken';
import bcrypt from 'bcryptjs';
import { v4 as uuidv4 } from 'uuid';

import { Dropbox } from 'dropbox';

const app = express();
const PORT = 3000;
const JWT_SECRET = process.env.JWT_SECRET || 'multitel-secret-key';

app.use(cookieParser());
app.use(express.json({ limit: '50mb' }));

// Auth Middleware
const authenticateToken = (req: any, res: any, next: any) => {
  // In the new version, we use Firebase Auth on the frontend.
  // For backend routes that need authentication, we could verify the Firebase ID token.
  // For now, we'll keep this as a placeholder or adapt if needed.
  const token = req.cookies.token;
  if (!token) return res.status(401).json({ error: 'Unauthorized' });

  jwt.verify(token, JWT_SECRET, (err: any, user: any) => {
    if (err) return res.status(403).json({ error: 'Forbidden' });
    req.user = user;
    next();
  });
};

// OAuth Configuration
const getOAuth2Client = () => {
  const appUrl = process.env.APP_URL?.replace(/\/$/, '');
  if (!process.env.GOOGLE_CLIENT_ID || !process.env.GOOGLE_CLIENT_SECRET) {
    throw new Error('GOOGLE_CLIENT_ID or GOOGLE_CLIENT_SECRET not set.');
  }
  return new google.auth.OAuth2(
    process.env.GOOGLE_CLIENT_ID,
    process.env.GOOGLE_CLIENT_SECRET,
    `${appUrl}/auth/callback`
  );
};

// API Routes
app.get('/api/health', (req, res) => {
  res.json({ status: 'ok' });
});

app.get('/api/download-project', (req, res) => {
  const archive = archiver('zip', {
    zlib: { level: 9 } // Sets the compression level.
  });

  res.attachment('project.zip');

  archive.pipe(res);

  // Append files from the current directory, excluding node_modules, .git, dist
  archive.glob('**/*', {
    cwd: process.cwd(),
    ignore: ['node_modules/**', '.git/**', 'dist/**', '.DS_Store']
  });

  archive.finalize();
});

app.get('/api/auth/url', (req, res) => {
  const scopes = [
    'https://www.googleapis.com/auth/calendar',
    'https://www.googleapis.com/auth/documents'
  ];

  const url = getOAuth2Client().generateAuthUrl({
    access_type: 'offline',
    scope: scopes,
    prompt: 'consent' // Force refresh token
  });

  res.json({ url });
});

app.post('/api/export-to-docs', async (req, res) => {
  console.log('Cookies:', req.cookies);
  const authToken = req.cookies.auth_token;
  if (!authToken) {
    console.error('Export failed: No auth token');
    return res.status(401).json({ error: 'Not authenticated' });
  }

  try {
    const session = JSON.parse(authToken);
    if (session.provider !== 'google') {
      console.error('Export failed: Invalid provider', session.provider);
      return res.status(400).json({ error: 'Only Google provider supported' });
    }
    
    const tokens = session.data;
    console.log('Tokens:', tokens ? 'Present' : 'Missing');
    const client = getOAuth2Client();
    client.setCredentials(tokens);
    
    const docs = google.docs({ version: 'v1', auth: client });
    const { title, content } = req.body;

    console.log('Creating document:', title);
    const doc = await docs.documents.create({
      requestBody: {
        title: title
      }
    });

    const docId = doc.data.documentId;
    if (!docId) {
      console.error('Failed to create document, doc object:', JSON.stringify(doc));
      throw new Error('Failed to create document');
    }
    console.log('Document created:', docId);

    // Insert content. Google Docs API uses reverse order for inserts to maintain indices
    // or just insert at the end. Inserting at index 1 is fine for a new empty doc.
    console.log('Attempting to insert content of length:', content?.length);
    try {
      await docs.documents.batchUpdate({
        documentId: docId,
        requestBody: {
          requests: [
            {
              insertText: {
                text: content || '',
                location: {
                  index: 1
                }
              }
            }
          ]
        }
      });
      console.log('Content inserted into document');
    } catch (insertError) {
      console.error('Error during batchUpdate (insertText):', insertError);
      throw insertError;
    }

    res.json({ url: `https://docs.google.com/document/d/${docId}/edit` });
  } catch (error) {
    console.error('Error exporting to Google Docs:', error);
    res.status(500).json({ error: 'Failed to export to Google Docs', details: error instanceof Error ? error.message : 'Unknown' });
  }
});

app.get('/api/auth/url/outlook', (req, res) => {
  const scopes = 'offline_access Calendars.ReadWrite';
  const redirectUri = `${process.env.APP_URL}/auth/callback/outlook`;
  
  const url = `https://login.microsoftonline.com/common/oauth2/v2.0/authorize?client_id=${process.env.OUTLOOK_CLIENT_ID}&response_type=code&redirect_uri=${encodeURIComponent(redirectUri)}&response_mode=query&scope=${encodeURIComponent(scopes)}&state=12345`;
  
  res.json({ url });
});

app.get('/auth/callback', async (req, res) => {
  const { code } = req.query;

  try {
    const { tokens } = await getOAuth2Client().getToken(code as string);
    console.log('Tokens received:', { 
      hasAccessToken: !!tokens.access_token, 
      hasRefreshToken: !!tokens.refresh_token,
      expiryDate: tokens.expiry_date
    });
    if (!tokens.refresh_token) {
      console.warn('Warning: No refresh_token received in auth/callback!');
    }
    
    // Store tokens in httpOnly cookie
    res.cookie('auth_token', JSON.stringify({ provider: 'google', data: tokens }), {
      httpOnly: true,
      secure: true,
      sameSite: 'none',
      maxAge: 30 * 24 * 60 * 60 * 1000 // 30 days
    });

    res.send(`
      <html>
        <body>
          <script>
            if (window.opener) {
              window.opener.postMessage({ type: 'OAUTH_AUTH_SUCCESS', provider: 'google' }, '*');
              window.close();
            } else {
              window.location.href = '/';
            }
          </script>
          <p>Authentication successful. This window should close automatically.</p>
        </body>
      </html>
    `);
  } catch (error) {
    console.error('Error retrieving access token', error);
    res.status(500).send('Authentication failed');
  }
});

app.get('/auth/callback/outlook', async (req, res) => {
  const { code } = req.query;
  const redirectUri = `${process.env.APP_URL}/auth/callback/outlook`;

  try {
    const tokenResponse = await fetch('https://login.microsoftonline.com/common/oauth2/v2.0/token', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded'
      },
      body: new URLSearchParams({
        client_id: process.env.OUTLOOK_CLIENT_ID!,
        scope: 'offline_access Calendars.Read',
        code: code as string,
        redirect_uri: redirectUri,
        grant_type: 'authorization_code',
        client_secret: process.env.OUTLOOK_CLIENT_SECRET!
      })
    });

    if (!tokenResponse.ok) {
      throw new Error(`Outlook token error: ${tokenResponse.statusText}`);
    }

    const tokens = await tokenResponse.json();
    
    // Store tokens in httpOnly cookie
    res.cookie('auth_token', JSON.stringify({ provider: 'outlook', data: tokens }), {
      httpOnly: true,
      secure: true,
      sameSite: 'none',
      maxAge: 30 * 24 * 60 * 60 * 1000 // 30 days
    });

    res.send(`
      <html>
        <body>
          <script>
            if (window.opener) {
              window.opener.postMessage({ type: 'OAUTH_AUTH_SUCCESS', provider: 'outlook' }, '*');
              window.close();
            } else {
              window.location.href = '/';
            }
          </script>
          <p>Authentication successful. This window should close automatically.</p>
        </body>
      </html>
    `);
  } catch (error) {
    console.error('Error retrieving Outlook access token', error);
    res.status(500).send('Authentication failed');
  }
});

app.get('/api/calendar/events', async (req, res) => {
  const authToken = req.cookies.auth_token;

  if (!authToken) {
    return res.status(401).json({ error: 'Not authenticated' });
  }

  try {
    const session = JSON.parse(authToken);
    
    // Handle Google Calendar
    if (session.provider === 'google' || !session.provider) {
      // Backwards compatibility for old sessions (just tokens)
      const tokens = session.provider ? session.data : session;
      
      if (!process.env.GOOGLE_CLIENT_ID || !process.env.GOOGLE_CLIENT_SECRET) {
        throw new Error('GOOGLE_CLIENT_ID or GOOGLE_CLIENT_SECRET not configured');
      }

      const client = new google.auth.OAuth2(
        process.env.GOOGLE_CLIENT_ID,
        process.env.GOOGLE_CLIENT_SECRET,
        `${process.env.APP_URL}/auth/callback`
      );
      console.log('Setting credentials for Google Calendar:', { 
        hasAccessToken: !!tokens.access_token, 
        hasRefreshToken: !!tokens.refresh_token,
        expiryDate: tokens.expiry_date
      });
      if (!tokens.refresh_token) {
        console.warn('Warning: No refresh_token found in tokens!');
      }
      client.setCredentials(tokens);
      
      const calendar = google.calendar({ version: 'v3', auth: client });
      
      const response = await calendar.events.list({
        calendarId: 'primary',
        timeMin: new Date().toISOString(),
        maxResults: 10,
        singleEvents: true,
        orderBy: 'startTime',
      });

      const events = response.data.items || [];
      res.json(events.map((e: any) => ({
        id: e.id,
        summary: e.summary,
        start: e.start,
        end: e.end,
        location: e.location,
        attendees: e.attendees,
        htmlLink: e.htmlLink,
        provider: 'google'
      })));
      return;
    }

    // Handle Outlook Calendar
    if (session.provider === 'outlook') {
      const accessToken = session.data.access_token;
      
      const response = await fetch('https://graph.microsoft.com/v1.0/me/calendar/events?$top=10&$orderby=start/dateTime', {
        headers: {
          'Authorization': `Bearer ${accessToken}`,
          'Prefer': 'outlook.timezone="UTC"'
        }
      });

      if (!response.ok) {
        throw new Error(`Graph API error: ${response.statusText}`);
      }

      const data = await response.json();
      const events = data.value || [];
      
      res.json(events.map((e: any) => ({
        id: e.id,
        summary: e.subject,
        start: { dateTime: e.start.dateTime, timeZone: e.start.timeZone },
        end: { dateTime: e.end.dateTime, timeZone: e.end.timeZone },
        location: e.location?.displayName,
        attendees: e.attendees?.map((a: any) => ({ email: a.emailAddress.address, displayName: a.emailAddress.name })),
        htmlLink: e.webLink,
        provider: 'outlook'
      })));
      return;
    }

    res.status(400).json({ error: 'Unknown provider' });

  } catch (error) {
    console.error('Error fetching calendar events:', error);
    if (error instanceof Error && 'response' in error) {
      const responseData = (error as any).response?.data;
      console.error('Gaxios Error Response:', responseData);
      if (responseData?.error === 'invalid_request' || responseData?.error === 'invalid_grant') {
        console.warn('Refresh token invalid, clearing cookie');
        res.clearCookie('auth_token');
        return res.status(401).json({ error: 'Authentication expired, please re-authenticate' });
      }
    }
    res.status(500).json({ error: 'Failed to fetch events', details: error instanceof Error ? error.message : 'Unknown' });
  }
});

app.post('/api/calendar/events', async (req, res) => {
  const authToken = req.cookies.auth_token;
  if (!authToken) return res.status(401).json({ error: 'Not authenticated' });

  try {
    const session = JSON.parse(authToken);
    const { summary, start, end, location, attendees } = req.body;

    if (session.provider === 'google') {
      const client = getOAuth2Client();
      client.setCredentials(session.data);
      
      const calendar = google.calendar({ version: 'v3', auth: client });
      const response = await calendar.events.insert({
        calendarId: 'primary',
        requestBody: {
          summary,
          start: { dateTime: start },
          end: { dateTime: end },
          location,
          attendees: attendees?.map((a: any) => ({ email: a }))
        }
      });
      res.json(response.data);
    } else if (session.provider === 'outlook') {
      const response = await fetch('https://graph.microsoft.com/v1.0/me/calendar/events', {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${session.data.access_token}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          subject: summary,
          start: { dateTime: start, timeZone: 'UTC' },
          end: { dateTime: end, timeZone: 'UTC' },
          location: { displayName: location },
          attendees: attendees?.map((a: any) => ({ emailAddress: { address: a }, type: 'required' }))
        })
      });
      const data = await response.json();
      res.json(data);
    } else {
      res.status(400).json({ error: 'Unknown provider' });
    }
  } catch (error) {
    console.error('Error creating calendar event', error);
    res.status(500).json({ error: 'Failed to create event' });
  }
});

app.put('/api/calendar/events/:id', async (req, res) => {
  const authToken = req.cookies.auth_token;
  if (!authToken) return res.status(401).json({ error: 'Not authenticated' });

  try {
    const session = JSON.parse(authToken);
    const { id } = req.params;
    const { summary, start, end, location, attendees } = req.body;

    if (session.provider === 'google') {
      const client = getOAuth2Client();
      client.setCredentials(session.data);
      
      const calendar = google.calendar({ version: 'v3', auth: client });
      const response = await calendar.events.update({
        calendarId: 'primary',
        eventId: id,
        requestBody: {
          summary,
          start: { dateTime: start },
          end: { dateTime: end },
          location,
          attendees: attendees?.map((a: any) => ({ email: a }))
        }
      });
      res.json(response.data);
    } else if (session.provider === 'outlook') {
      const response = await fetch(`https://graph.microsoft.com/v1.0/me/calendar/events/${id}`, {
        method: 'PATCH',
        headers: {
          'Authorization': `Bearer ${session.data.access_token}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          subject: summary,
          start: { dateTime: start, timeZone: 'UTC' },
          end: { dateTime: end, timeZone: 'UTC' },
          location: { displayName: location },
          attendees: attendees?.map((a: any) => ({ emailAddress: { address: a }, type: 'required' }))
        })
      });
      const data = await response.json();
      res.json(data);
    } else {
      res.status(400).json({ error: 'Unknown provider' });
    }
  } catch (error) {
    console.error('Error updating calendar event', error);
    res.status(500).json({ error: 'Failed to update event' });
  }
});

app.delete('/api/calendar/events/:id', async (req, res) => {
  const authToken = req.cookies.auth_token;
  if (!authToken) return res.status(401).json({ error: 'Not authenticated' });

  try {
    const session = JSON.parse(authToken);
    const { id } = req.params;

    if (session.provider === 'google') {
      const client = getOAuth2Client();
      client.setCredentials(session.data);
      
      const calendar = google.calendar({ version: 'v3', auth: client });
      await calendar.events.delete({
        calendarId: 'primary',
        eventId: id
      });
      res.json({ success: true });
    } else if (session.provider === 'outlook') {
      const response = await fetch(`https://graph.microsoft.com/v1.0/me/calendar/events/${id}`, {
        method: 'DELETE',
        headers: {
          'Authorization': `Bearer ${session.data.access_token}`
        }
      });
      if (response.ok) {
        res.json({ success: true });
      } else {
        throw new Error('Failed to delete event');
      }
    } else {
      res.status(400).json({ error: 'Unknown provider' });
    }
  } catch (error) {
    console.error('Error deleting calendar event', error);
    res.status(500).json({ error: 'Failed to delete event' });
  }
});

app.get('/api/auth/url/dropbox', (req, res) => {
  const appUrl = process.env.APP_URL?.replace(/\/$/, '');
  const clientId = process.env.DROPBOX_CLIENT_ID;
  const redirectUri = `${appUrl}/auth/callback/dropbox`;
  
  const url = `https://www.dropbox.com/oauth2/authorize?client_id=${clientId}&response_type=code&redirect_uri=${encodeURIComponent(redirectUri)}`;
  
  res.json({ url });
});

app.get('/auth/callback/dropbox', async (req, res) => {
  const { code } = req.query;
  const appUrl = process.env.APP_URL?.replace(/\/$/, '');
  const redirectUri = `${appUrl}/auth/callback/dropbox`;

  try {
    const tokenResponse = await fetch('https://api.dropbox.com/oauth2/token', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded'
      },
      body: new URLSearchParams({
        code: code as string,
        grant_type: 'authorization_code',
        client_id: process.env.DROPBOX_CLIENT_ID!,
        client_secret: process.env.DROPBOX_CLIENT_SECRET!,
        redirect_uri: redirectUri
      })
    });

    if (!tokenResponse.ok) {
      throw new Error(`Dropbox token error: ${tokenResponse.statusText}`);
    }

    const tokens = await tokenResponse.json();
    
    // Store tokens in httpOnly cookie
    res.cookie('auth_token', JSON.stringify({ provider: 'dropbox', data: tokens }), {
      httpOnly: true,
      secure: true,
      sameSite: 'none',
      maxAge: 30 * 24 * 60 * 60 * 1000 // 30 days
    });

    res.send(`
      <html>
        <body>
          <script>
            if (window.opener) {
              window.opener.postMessage({ type: 'OAUTH_AUTH_SUCCESS', provider: 'dropbox' }, '*');
              window.close();
            } else {
              window.location.href = '/';
            }
          </script>
          <p>Authentication successful. This window should close automatically.</p>
        </body>
      </html>
    `);
  } catch (error) {
    console.error('Error retrieving Dropbox access token', error);
    res.status(500).send('Authentication failed');
  }
});

app.post('/api/cloud/google/upload', async (req, res) => {
  const authToken = req.cookies.auth_token;
  if (!authToken) return res.status(401).json({ error: 'Not authenticated' });

  try {
    const session = JSON.parse(authToken);
    if (session.provider !== 'google') return res.status(400).json({ error: 'Invalid provider' });

    const client = getOAuth2Client();
    client.setCredentials(session.data);
    
    const drive = google.drive({ version: 'v3', auth: client });
    const { meeting, audioBase64 } = req.body;

    // 1. Create a folder for the meeting if it doesn't exist
    let folderId = '';
    const folderResponse = await drive.files.list({
      q: "name = 'Multitel Meetings' and mimeType = 'application/vnd.google-apps.folder' and trashed = false",
      fields: 'files(id)',
    });

    if (folderResponse.data.files && folderResponse.data.files.length > 0) {
      folderId = folderResponse.data.files[0].id!;
    } else {
      const folder = await drive.files.create({
        requestBody: {
          name: 'Multitel Meetings',
          mimeType: 'application/vnd.google-apps.folder',
        },
        fields: 'id',
      });
      folderId = folder.data.id!;
    }

    // 2. Upload meeting JSON
    const meetingFileName = `${meeting.title}_${meeting.id}.json`;
    await drive.files.create({
      requestBody: {
        name: meetingFileName,
        parents: [folderId],
        mimeType: 'application/json',
      },
      media: {
        mimeType: 'application/json',
        body: JSON.stringify(meeting, null, 2),
      },
    });

    // 3. Upload audio if provided
    if (audioBase64) {
      const audioFileName = `${meeting.title}_${meeting.id}.webm`;
      const buffer = Buffer.from(audioBase64, 'base64');
      await drive.files.create({
        requestBody: {
          name: audioFileName,
          parents: [folderId],
          mimeType: 'audio/webm',
        },
        media: {
          mimeType: 'audio/webm',
          body: buffer,
        },
      });
    }

    res.json({ success: true });
  } catch (error) {
    console.error('Google Drive upload error:', error);
    res.status(500).json({ error: 'Failed to upload to Google Drive' });
  }
});

app.post('/api/cloud/dropbox/upload', async (req, res) => {
  const authToken = req.cookies.auth_token;
  if (!authToken) return res.status(401).json({ error: 'Not authenticated' });

  try {
    const session = JSON.parse(authToken);
    if (session.provider !== 'dropbox') return res.status(400).json({ error: 'Invalid provider' });

    const dbx = new Dropbox({ accessToken: session.data.access_token });
    const { meeting, audioBase64 } = req.body;

    // 1. Upload meeting JSON
    const meetingPath = `/Multitel Meetings/${meeting.title}_${meeting.id}.json`;
    await dbx.filesUpload({
      path: meetingPath,
      contents: JSON.stringify(meeting, null, 2),
      mode: { '.tag': 'overwrite' }
    });

    // 2. Upload audio if provided
    if (audioBase64) {
      const audioPath = `/Multitel Meetings/${meeting.title}_${meeting.id}.webm`;
      const buffer = Buffer.from(audioBase64, 'base64');
      await dbx.filesUpload({
        path: audioPath,
        contents: buffer,
        mode: { '.tag': 'overwrite' }
      });
    }

    res.json({ success: true });
  } catch (error) {
    console.error('Dropbox upload error:', error);
    res.status(500).json({ error: 'Failed to upload to Dropbox' });
  }
});

app.post('/api/auth/logout', (req, res) => {
  res.clearCookie('auth_token');
  res.json({ success: true });
});


// Vite middleware setup
async function startServer() {
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    // In production, serve static files from dist
    app.use(express.static('dist'));
    
    // Catch-all for SPA routes - must be after static and API routes
    app.get('*', (req, res) => {
      res.sendFile(path.join(process.cwd(), 'dist', 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server running on http://localhost:${PORT}`);
    console.log(`APP_URL: ${process.env.APP_URL}`);
    console.log(`GOOGLE_CLIENT_ID: ${process.env.GOOGLE_CLIENT_ID ? 'Set' : 'Not set'}`);
  });
}

startServer();
