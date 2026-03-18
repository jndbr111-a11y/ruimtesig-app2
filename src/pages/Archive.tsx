import { useEffect, useState } from 'react';
import { getMeetings, type Meeting, getTags, type Tag } from '../services/db';
import { Link } from 'react-router-dom';
import { format } from 'date-fns';
import { Calendar, ArrowRight, Mic } from 'lucide-react';
import { motion } from 'motion/react';
import { useTranslation } from '../lib/i18n';

export default function Archive() {
  const [meetings, setMeetings] = useState([]);
  const [loading, setLoading] = useState(true);
  const { t } = useTranslation();

  useEffect(() => {
    loadMeetings();
  }, []);

  const loadMeetings = async () => {
    try {
      const meetingsData = await getMeetings();
      setMeetings(meetingsData.filter(m => m.status === 'completed'));
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="max-w-4xl mx-auto p-4 space-y-8">
      <motion.div
        initial={{ opacity: 0, y: -20 }}
        animate={{ opacity: 1, y: 0 }}
      >
        <h1 className="text-3xl font-bold text-slate-900">{t('archive_title')}</h1>
        <p className="text-slate-500">{t('archive_subtitle')}</p>
      </motion.div>

      <div className="bg-white rounded-2xl shadow-sm border border-slate-200 overflow-hidden">
        <div className="divide-y divide-slate-100">
          {loading ? (
            <div className="p-12 text-center text-slate-500">{t('loading')}</div>
          ) : meetings.length === 0 ? (
            <div className="p-16 text-center text-slate-500">
              <Mic className="w-12 h-12 mx-auto mb-4 text-slate-300" />
              {t('no_meetings_title')}
            </div>
          ) : (
            meetings.map((meeting) => (
              <Link 
                key={meeting.id} 
                to={`/meeting/${meeting.id}`}
                className="flex items-center justify-between p-6 hover:bg-slate-50 transition-colors"
              >
                <div>
                  <h3 className="font-semibold text-slate-900 text-lg">{meeting.title}</h3>
                  <p className="text-sm text-slate-500 flex items-center gap-2">
                    <Calendar className="w-4 h-4" />
                    {format(meeting.date, 'PPP p')}
                  </p>
                </div>
                <div className="text-blue-600 font-medium flex items-center gap-1">
                  {t('view')} <ArrowRight className="w-4 h-4" />
                </div>
              </Link>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
