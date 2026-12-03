import { useState } from 'react';
import './ClassSessionCalendar.css';

export const classSessionStorageKey = 'tusometec_class_sessions';

const weekdays = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const monthFormatter = new Intl.DateTimeFormat('en', { month: 'long', year: 'numeric' });

function getSessionDate(session) {
  const date = session.date instanceof Date ? session.date : new Date(session.date || session.time);
  return Number.isNaN(date.getTime()) ? null : date;
}

function getDateKey(date) {
  return `${date.getFullYear()}-${date.getMonth()}-${date.getDate()}`;
}

function getSessionStatus(date, today) {
  const sessionDay = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  if (sessionDay < today) return 'past';
  if (sessionDay.getTime() === today.getTime()) return 'current';
  return 'upcoming';
}

function ClassSessionCalendar({ sessions = [], onReminderToggle, isReminderSet = () => false }) {
  const [visibleMonth, setVisibleMonth] = useState(() => {
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth(), 1);
  });
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const monthStart = new Date(visibleMonth.getFullYear(), visibleMonth.getMonth(), 1);
  const monthEnd = new Date(visibleMonth.getFullYear(), visibleMonth.getMonth() + 1, 0);
  const gridStart = new Date(monthStart);
  gridStart.setDate(gridStart.getDate() - gridStart.getDay());
  const gridDays = Math.ceil((monthStart.getDay() + monthEnd.getDate()) / 7) * 7;
  const calendarDays = Array.from({ length: gridDays }, (_, index) => {
    const date = new Date(gridStart);
    date.setDate(gridStart.getDate() + index);
    return date;
  });
  const sessionsByDate = new Map();

  sessions.forEach((session) => {
    const date = getSessionDate(session);
    if (!date) return;
    const dateKey = getDateKey(date);
    sessionsByDate.set(dateKey, [...(sessionsByDate.get(dateKey) || []), { ...session, calendarDate: date }]);
  });

  return (
    <section className="session-calendar" aria-label="Class sessions calendar">
      <header className="session-calendar-toolbar">
        <div className="session-calendar-navigation">
          <button type="button" aria-label="Previous month" onClick={() => setVisibleMonth(new Date(visibleMonth.getFullYear(), visibleMonth.getMonth() - 1, 1))}>‹</button>
          <button type="button" aria-label="Next month" onClick={() => setVisibleMonth(new Date(visibleMonth.getFullYear(), visibleMonth.getMonth() + 1, 1))}>›</button>
          <h2>{monthFormatter.format(visibleMonth)}</h2>
          <button className="session-calendar-today" type="button" onClick={() => setVisibleMonth(new Date(today.getFullYear(), today.getMonth(), 1))}>Today</button>
        </div>
        <div className="session-calendar-legend" aria-label="Session status legend">
          <span className="session-calendar-status past">Past</span>
          <span className="session-calendar-status current">Current</span>
          <span className="session-calendar-status upcoming">Upcoming</span>
        </div>
      </header>
      <div className="session-calendar-scroll">
        <div className="session-calendar-grid" role="grid" aria-label={monthFormatter.format(visibleMonth)}>
          {weekdays.map((weekday, index) => (
            <div className={`session-calendar-weekday${index === 6 ? ' is-last-column' : ''}`} role="columnheader" key={weekday}>{weekday}</div>
          ))}
          {calendarDays.map((date, index) => {
            const dateKey = getDateKey(date);
            const daySessions = (sessionsByDate.get(dateKey) || []).sort((first, second) => (
              first.calendarDate - second.calendarDate
            ));
            const isToday = dateKey === getDateKey(today);
            const isCurrentMonth = date.getMonth() === visibleMonth.getMonth();
            return (
              <div
                className={`session-calendar-day${index % 7 === 6 ? ' is-last-column' : ''}${isCurrentMonth ? '' : ' is-outside-month'}${isToday ? ' is-today' : ''}`}
                role="gridcell"
                aria-label={`${date.toLocaleDateString('en', { month: 'long', day: 'numeric', year: 'numeric' })}${daySessions.length ? `, ${daySessions.length} class session${daySessions.length === 1 ? '' : 's'}` : ''}`}
                key={dateKey}
              >
                <span className="session-calendar-day-number">{date.getDate()}</span>
                <div className="session-calendar-day-events">
                  {daySessions.map((session, sessionIndex) => {
                    const status = getSessionStatus(session.calendarDate, today);
                    const sessionKey = session.id || `${session.title}-${session.calendarDate.getTime()}`;
                    return (
                      <article className={`session-calendar-event event-${sessionIndex % 3}`} key={sessionKey}>
                        <strong title={session.title}>{session.title}</strong>
                        {session.course && <span className="session-calendar-course">{session.course}</span>}
                        <span className="session-calendar-time">
                          {session.calendarDate.toLocaleTimeString('en', { hour: 'numeric', minute: '2-digit' })}
                        </span>
                        <span className={`session-calendar-status ${status}`}>{status}</span>
                        {session.link && <a href={session.link} target="_blank" rel="noopener noreferrer">Open room</a>}
                        {onReminderToggle && (
                          <button
                            className="session-calendar-reminder"
                            type="button"
                            onClick={() => onReminderToggle(session)}
                          >
                            {isReminderSet(session) ? 'Reminder set' : 'Remind me'}
                          </button>
                        )}
                      </article>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      </div>
      {!sessions.length && <p className="session-calendar-empty">No class sessions have been scheduled yet.</p>}
    </section>
  );
}

export default ClassSessionCalendar;
