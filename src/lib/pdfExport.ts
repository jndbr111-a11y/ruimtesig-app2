import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import { format } from 'date-fns';
import { type Meeting } from '../services/db';

export function exportMeetingToPdf(meeting: Meeting, t: any, tagNames: string[] = []) {
  const doc = new jsPDF();
  const pageWidth = doc.internal.pageSize.getWidth();
  const margin = 20;
  let yPos = 20;

  // Header
  doc.setFontSize(22);
  doc.setTextColor(242, 125, 38); // Multitel Orange
  doc.text(t('pdf_report_title'), margin, yPos);
  
  yPos += 10;
  doc.setFontSize(10);
  doc.setTextColor(100);
  doc.text(t('pdf_generated_on', { date: format(new Date(), 'PPpp') }), margin, yPos);

  yPos += 15;
  doc.setDrawColor(242, 125, 38);
  doc.setLineWidth(0.5);
  doc.line(margin, yPos, pageWidth - margin, yPos);

  // Meeting Info
  yPos += 15;
  doc.setFontSize(16);
  doc.setTextColor(0);
  doc.text(meeting.title, margin, yPos);

  yPos += 10;
  doc.setFontSize(10);
  doc.setTextColor(80);
  doc.text(t('pdf_date', { date: format(meeting.date, 'PPpp') }), margin, yPos);
  doc.text(t('pdf_duration', { duration: `${Math.floor(meeting.duration / 60)}m ${meeting.duration % 60}s` }), margin + 80, yPos);
  
  yPos += 7;
  doc.text(t('pdf_participants', { list: meeting.participants.join(', ') }), margin, yPos);
  if (meeting.client) {
    doc.text(t('pdf_client', { name: meeting.client }), margin + 80, yPos);
  }

  if (tagNames.length > 0) {
    yPos += 7;
    doc.text(t('pdf_tags', { list: tagNames.join(', ') }), margin, yPos);
  }

  // Executive Summary
  yPos += 15;
  doc.setFontSize(14);
  doc.setTextColor(242, 125, 38);
  doc.text(t('tab_executive'), margin, yPos);
  
  yPos += 7;
  doc.setFontSize(10);
  doc.setTextColor(0);
  const summaryText = typeof meeting.executiveSummary === 'string' ? meeting.executiveSummary : 
                     (typeof meeting.summary === 'string' ? meeting.summary : t('pdf_no_summary'));
  const summaryLines = doc.splitTextToSize(summaryText, pageWidth - (margin * 2));
  doc.text(summaryLines, margin, yPos);
  yPos += (summaryLines.length * 5) + 5;

  // Key Decisions
  if (meeting.decisions) {
    doc.setFontSize(14);
    doc.setTextColor(242, 125, 38);
    doc.text(t('key_decisions'), margin, yPos);
    
    yPos += 7;
    doc.setFontSize(10);
    doc.setTextColor(0);
    const decisionsText = Array.isArray(meeting.decisions) ? meeting.decisions.join('\n') : String(meeting.decisions);
    const decisionLines = doc.splitTextToSize(decisionsText, pageWidth - (margin * 2));
    doc.text(decisionLines, margin, yPos);
    yPos += (decisionLines.length * 5) + 5;
  }

  // Risks & Concerns
  if (meeting.risks) {
    doc.setFontSize(14);
    doc.setTextColor(242, 125, 38);
    doc.text(t('risks_concerns'), margin, yPos);
    
    yPos += 7;
    doc.setFontSize(10);
    doc.setTextColor(0);
    const risksText = Array.isArray(meeting.risks) ? meeting.risks.join('\n') : String(meeting.risks);
    const riskLines = doc.splitTextToSize(risksText, pageWidth - (margin * 2));
    doc.text(riskLines, margin, yPos);
    yPos += (riskLines.length * 5) + 5;
  }

  // Action Items Table
  if (meeting.actionItems && meeting.actionItems.length > 0) {
    doc.setFontSize(14);
    doc.setTextColor(242, 125, 38);
    doc.text(t('action_items_title'), margin, yPos);
    
    yPos += 5;
    autoTable(doc, {
      startY: yPos,
      head: [[t('pdf_task_desc'), t('pdf_person_resp'), t('pdf_deadline')]],
      body: meeting.actionItems.map(item => [item.task, item.assignee, item.dueDate]),
      headStyles: { fillColor: [242, 125, 38] },
      margin: { left: margin, right: margin },
      theme: 'striped'
    });
    
    yPos = (doc as any).lastAutoTable.finalY + 15;
  }

  // Full Transcript (New Page if needed)
  if (yPos > doc.internal.pageSize.getHeight() - 40) {
    doc.addPage();
    yPos = 20;
  }

  doc.setFontSize(14);
  doc.setTextColor(242, 125, 38);
  doc.text(t('transcript'), margin, yPos);
  
  yPos += 7;
  doc.setFontSize(9);
  doc.setTextColor(60);
  
  const transcriptText = meeting.transcriptSegments && meeting.transcriptSegments.length > 0
    ? meeting.transcriptSegments.map(s => `${s.speaker}: ${s.text}`).join('\n\n')
    : (meeting.transcript || t('pdf_no_transcript'));

  const transcriptLines = doc.splitTextToSize(transcriptText, pageWidth - (margin * 2));
  
  // Handle multi-page transcript
  let currentLine = 0;
  while (currentLine < transcriptLines.length) {
    const linesPerPage = Math.floor((doc.internal.pageSize.getHeight() - yPos - margin) / 5);
    const linesToPrint = transcriptLines.slice(currentLine, currentLine + linesPerPage);
    doc.text(linesToPrint, margin, yPos);
    
    currentLine += linesPerPage;
    if (currentLine < transcriptLines.length) {
      doc.addPage();
      yPos = 20;
    }
  }

  doc.save(`${meeting.title.replace(/\s+/g, '_')}_Report.pdf`);
}
