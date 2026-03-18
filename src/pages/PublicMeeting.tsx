import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { getMeeting, type Meeting } from '../services/db';
import { format } from 'date-fns';
import { 
  Calendar, 
  Clock, 
  Users, 
  FileText,
  Activity,
  Trophy,
  AlertTriangle,
  CheckCircle2,
  Briefcase
} from 'lucide-react';
import ReactMarkdown from 'react-markdown';
import { useTranslation } from '../lib/i18n';

export default function PublicMeeting() {
  const { id } = useParams();
  const [meeting, setMeeting] = useState(undefined);
  const [loading, setLoading] = useState(true);
  const { t } = useTranslation();

  useEffect(() => {
    if (id) {
      loadMeeting(id);
    }
  }, [id]);

  const loadMeeting = async (meetingId: string) => {
    try {
      const data = await getMeeting(meetingId);
      if (data && data.isPublished) {
        setMeeting(data);
      }
    } catch (err) {
      console.error("Failed to load public meeting", err);
    } finally {
      setLoading(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-multitel-orange"></div>
      </div>
    );
  }

  if (!meeting) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-4 text-center">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 mb-2">Meeting Not Found</h1>
          <p className="text-slate-600">This meeting may not exist or is not public.</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 py-12 px-4 sm:px-6 lg:px-8">
      <div className="max-w-4xl mx-auto">
        <div className="bg-white rounded-2xl shadow-sm border border-slate-200 overflow-hidden">
          {/* Header */}
          <div className="p-8 border-b border-slate-100">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div>
                <h1 className="text-3xl font-bold text-slate-900 mb-2">{meeting.title}</h1>
                <div className="flex flex-wrap gap-4 text-sm text-slate-500">
                  <div className="flex items-center gap-1.5">
                    <Calendar className="w-4 h-4" />
                    {format(meeting.date, 'PPP')}
                  </div>
                  <div className="flex items-center gap-1.5">
                    <Clock className="w-4 h-4" />
                    {meeting.duration ? `${Math.floor(meeting.duration / 60)}m ${meeting.duration % 60}s` : '--:--'}
                  </div>
                  {meeting.platform && (
                    <div className="flex items-center gap-1.5">
                      <Briefcase className="w-4 h-4" />
                      {meeting.platform}
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>

          <div className="p-8 space-y-8">
            {/* Participants */}
            {meeting.participants && meeting.participants.length > 0 && (
              <section>
                <h2 className="text-lg font-semibold text-slate-900 mb-3 flex items-center gap-2">
                  <Users className="w-5 h-5 text-multitel-orange" />
                  {t('participants')}
                </h2>
                <div className="flex flex-wrap gap-2">
                  {meeting.participants.map((p, i) => (
                    <span key={i} className="px-3 py-1 bg-slate-100 text-slate-700 rounded-full text-sm">
                      {p}
                    </span>
                  ))}
                </div>
              </section>
            )}

            {/* Summary */}
            {meeting.summary && (
              <section>
                <h2 className="text-lg font-semibold text-slate-900 mb-3 flex items-center gap-2">
                  <FileText className="w-5 h-5 text-multitel-orange" />
                  {t('summary')}
                </h2>
                <div className="prose prose-slate max-w-none bg-slate-50 rounded-xl p-6">
                  <ReactMarkdown>{meeting.summary}</ReactMarkdown>
                </div>
              </section>
            )}

            {/* Action Items */}
            {meeting.actionItems && meeting.actionItems.length > 0 && (
              <section>
                <h2 className="text-lg font-semibold text-slate-900 mb-3 flex items-center gap-2">
                  <CheckCircle2 className="w-5 h-5 text-multitel-orange" />
                  {t('action_items_title')}
                </h2>
                <div className="space-y-3">
                  {meeting.actionItems.map((item, i) => (
                    <div key={i} className="flex items-start gap-3 p-4 bg-white border border-slate-100 rounded-xl">
                      <div className={cn(
                        "mt-1 w-5 h-5 rounded-full border-2 flex items-center justify-center",
                        item.status === 'completed' ? "bg-emerald-500 border-emerald-500 text-white" : "border-slate-300"
                      )}>
                        {item.status === 'completed' && <CheckCircle2 className="w-3 h-3" />}
                      </div>
                      <div>
                        <p className={cn("text-slate-900 font-medium", item.status === 'completed' && "line-through text-slate-400")}>
                          {item.task}
                        </p>
                        <div className="flex gap-4 mt-1">
                          {item.assignee && (
                            <span className="text-xs text-slate-500 flex items-center gap-1">
                              <Users className="w-3 h-3" /> {item.assignee}
                            </span>
                          )}
                          {item.dueDate && (
                            <span className="text-xs text-slate-500 flex items-center gap-1">
                              <Calendar className="w-3 h-3" /> {item.dueDate}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </section>
            )}

            {/* Decisions & Risks */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              {meeting.decisions && (
                <section className="bg-emerald-50/50 rounded-xl p-6 border border-emerald-100">
                  <h2 className="text-lg font-semibold text-emerald-900 mb-3 flex items-center gap-2">
                    <Trophy className="w-5 h-5 text-emerald-600" />
                    {t('key_decisions')}
                  </h2>
                  <div className="prose prose-emerald prose-sm max-w-none">
                    <ReactMarkdown>{meeting.decisions}</ReactMarkdown>
                  </div>
                </section>
              )}
              {meeting.risks && (
                <section className="bg-amber-50/50 rounded-xl p-6 border border-amber-100">
                  <h2 className="text-lg font-semibold text-amber-900 mb-3 flex items-center gap-2">
                    <AlertTriangle className="w-5 h-5 text-amber-600" />
                    {t('risks_concerns')}
                  </h2>
                  <div className="prose prose-amber prose-sm max-w-none">
                    <ReactMarkdown>{meeting.risks}</ReactMarkdown>
                  </div>
                </section>
              )}
            </div>

            {/* Sentiment */}
            {meeting.sentiment && (
              <section>
                <h2 className="text-lg font-semibold text-slate-900 mb-3 flex items-center gap-2">
                  <Activity className="w-5 h-5 text-multitel-orange" />
                  {t('sentiment_title')}
                </h2>
                <div className="prose prose-slate prose-sm max-w-none bg-slate-50 rounded-xl p-6 italic">
                  <ReactMarkdown>{meeting.sentiment}</ReactMarkdown>
                </div>
              </section>
            )}
          </div>

          <div className="p-8 bg-slate-50 border-t border-slate-100 text-center">
            <p className="text-sm text-slate-500">
              {t('copyright')}
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}

function cn(...classes) {
  return classes.filter(Boolean).join(' ');
}
