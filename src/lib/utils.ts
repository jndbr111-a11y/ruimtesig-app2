import { type ClassValue, clsx } from "clsx";
import { twMerge } from "tailwind-merge";
import { format } from "date-fns";
import { type Meeting } from "../services/db";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function exportMeetingToTxt(meeting: Meeting, t: any) {
  const transcriptText = meeting.transcriptSegments && meeting.transcriptSegments.length > 0
    ? meeting.transcriptSegments.map(s => `${s.speaker}: ${s.text}`).join('\n\n')
    : (meeting.transcript || t('txt_no_transcript'));

  const text = `
${t('txt_title', { title: meeting.title })}
${t('txt_date', { date: format(meeting.date, 'PPpp') })}
${t('txt_duration', { duration: `${Math.floor(meeting.duration / 60)}m ${meeting.duration % 60}s` })}
${t('txt_participants', { list: meeting.participants.join(', ') })}
${t('txt_context', { context: meeting.context || 'N/A' })}
${t('txt_dialect', { dialect: meeting.dialect || 'N/A' })}
${t('txt_model', { model: meeting.model || 'Standard' })}

${t('txt_summary_header')}
${meeting.summary || t('txt_no_summary')}

${t('txt_executive_header')}
${meeting.executiveSummary || t('txt_no_executive')}

${t('txt_technical_header')}
${meeting.technicalMinutes || t('txt_no_technical')}

${t('txt_email_header')}
${meeting.followUpEmail || t('txt_no_email')}

${t('txt_notes_header')}
${meeting.notes || t('txt_no_notes')}

${t('txt_transcript_header')}
${transcriptText}
  `.trim();

  const blob = new Blob([text], { type: 'text/plain' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${meeting.title.replace(/\s+/g, '_')}_transcript.txt`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
