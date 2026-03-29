import { useState, useEffect } from 'react';
import { collection, getDocs, query, where } from 'firebase/firestore';
import { db } from '../firebase';
import { Spinner, EmptyState } from './UI';
import Papa from 'papaparse';

export function AttendanceAnalytics() {
  const [events, setEvents] = useState([]);
  const [selectedEvent, setSelectedEvent] = useState(null);
  const [stats, setStats] = useState(null);
  const [loading, setLoading] = useState(true);
  const [registrations, setRegistrations] = useState([]);
  const [scannedUsers, setScannedUsers] = useState([]);

  useEffect(() => {
    const fetchEvents = async () => {
      try {
        const evSnap = await getDocs(collection(db, 'events'));
        const evts = evSnap.docs.map(d => ({ id: d.id, ...d.data() }));
        setEvents(evts);
        setLoading(false);
      } catch (err) {
        console.error('Error fetching events:', err);
        setLoading(false);
      }
    };
    fetchEvents();
  }, []);

  useEffect(() => {
    if (!selectedEvent) return;

    const fetchEventStats = async () => {
      try {
        // Get all registrations for event
        const regSnap = await getDocs(collection(db, `events/${selectedEvent.id}/registrations`));
        const regs = regSnap.docs.map(d => ({ id: d.id, ...d.data() }));
        setRegistrations(regs);

        // Get all scans for event
        const scanSnap = await getDocs(collection(db, `events/${selectedEvent.id}/scans`));
        const scans = scanSnap.docs.map(d => ({ id: d.id, ...d.data() }));
        setScannedUsers(scans);

        // Calculate stats
        const approvedRegs = regs.filter(r => r.status === 'approved').length;
        const attendanceRate = approvedRegs > 0 ? ((scans.length / approvedRegs) * 100).toFixed(1) : 0;
        const totalXpAwarded = scans.reduce((sum, s) => sum + (s.xpAwarded || 0), 0);

        setStats({
          totalRegistrations: regs.length,
          approvedRegistrations: approvedRegs,
          pendingRegistrations: regs.filter(r => r.status === 'pending').length,
          rejectedRegistrations: regs.filter(r => r.status === 'rejected').length,
          totalScans: scans.length,
          attendanceRate,
          totalXpAwarded,
          uniqueAttendees: scans.length,
          averageXpPerAttendee: scans.length > 0 ? (totalXpAwarded / scans.length).toFixed(0) : 0
        });
      } catch (err) {
        console.error('Error fetching stats:', err);
      }
    };

    fetchEventStats();
  }, [selectedEvent]);

  const exportToCSV = () => {
    if (!selectedEvent || !registrations.length) return;

    // Prepare data
    const data = registrations.map(reg => ({
      'Student ID': reg.id,
      'Name': reg.studentName || 'N/A',
      'Status': reg.status,
      'Registration Date': reg.registrationDate ? new Date(reg.registrationDate).toLocaleDateString() : 'N/A',
      'Attended': scannedUsers.some(s => s.uid === reg.id) ? 'Yes' : 'No',
      'Scanned Time': scannedUsers.find(s => s.uid === reg.id)?.timestamp 
        ? new Date(scannedUsers.find(s => s.uid === reg.id).timestamp.toDate()).toLocaleString()
        : 'N/A',
      'XP Awarded': scannedUsers.find(s => s.uid === reg.id)?.xpAwarded || 0
    }));

    const csv = Papa.unparse(data);
    const blob = new Blob([csv], { type: 'text/csv' });
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${selectedEvent.title}_attendance_${new Date().toISOString().split('T')[0]}.csv`;
    document.body.appendChild(a);
    a.click();
    window.URL.revokeObjectURL(url);
    document.body.removeChild(a);
  };

  if (loading) return <div className="flex justify-center p-10"><Spinner size="lg" /></div>;

  return (
    <div className="space-y-6 max-w-7xl mx-auto">
      <div>
        <h1 className="font-display text-2xl font-bold text-white">📊 Attendance Analytics</h1>
        <p className="text-slate-400 text-sm mt-1">View event attendance statistics and export reports</p>
      </div>

      {/* Event Selector */}
      <div className="grid md:grid-cols-2 lg:grid-cols-4 gap-3">
        {events.map(ev => (
          <button
            key={ev.id}
            onClick={() => setSelectedEvent(ev)}
            className={`p-4 rounded-lg border transition-all text-left ${
              selectedEvent?.id === ev.id
                ? 'bg-atc-violet/20 border-atc-violet/50'
                : 'bg-white/5 border-white/10 hover:bg-white/10'
            }`}
          >
            <div className="font-bold text-sm text-white truncate">{ev.title}</div>
            <div className="text-xs text-slate-400 mt-1">{ev.date}</div>
          </button>
        ))}
      </div>

      {selectedEvent && stats && (
        <div className="space-y-6">
          {/* Header with Export */}
          <div className="flex justify-between items-center bg-gradient-to-r from-atc-violet/20 to-purple-500/20 p-4 rounded-lg border border-white/10">
            <div>
              <h2 className="text-xl font-bold text-white">{selectedEvent.title}</h2>
              <p className="text-sm text-slate-400">📅 {selectedEvent.date} @ {selectedEvent.time} | 📍 {selectedEvent.venue}</p>
            </div>
            <button
              onClick={exportToCSV}
              className="bg-violet-600 hover:bg-violet-700 text-white px-4 py-2 rounded-lg text-sm font-bold flex items-center gap-2"
            >
              📥 Export CSV
            </button>
          </div>

          {/* Main Stats Grid */}
          <div className="grid md:grid-cols-2 lg:grid-cols-4 gap-4">
            <StatCard
              title="Total Registrations"
              value={stats.totalRegistrations}
              icon="📝"
              color="from-blue-500/20 to-blue-600/10"
            />
            <StatCard
              title="Approved"
              value={stats.approvedRegistrations}
              icon="✅"
              color="from-violet-500/20 to-violet-600/10"
              subtitle={`${stats.pendingRegistrations} pending`}
            />
            <StatCard
              title="Attendance Rate"
              value={`${stats.attendanceRate}%`}
              icon="📊"
              color="from-orange-500/20 to-orange-600/10"
            />
            <StatCard
              title="Total Scans"
              value={stats.totalScans}
              icon="🔍"
              color="from-purple-500/20 to-purple-600/10"
            />
          </div>

          {/* Secondary Stats */}
          <div className="grid md:grid-cols-3 gap-4">
            <StatCard
              title="XP Awarded"
              value={stats.totalXpAwarded}
              icon="⭐"
              color="from-yellow-500/20 to-yellow-600/10"
            />
            <StatCard
              title="Avg XP/Attendee"
              value={stats.averageXpPerAttendee}
              icon="📈"
              color="from-cyan-500/20 to-cyan-600/10"
            />
            <StatCard
              title="Rejected"
              value={stats.rejectedRegistrations}
              icon="❌"
              color="from-red-500/20 to-red-600/10"
            />
          </div>

          {/* Attendance Breakdown */}
          <div className="grid md:grid-cols-2 gap-4">
            {/* Registration Status Pie */}
            <div className="card space-y-4">
              <h3 className="font-bold text-white text-sm">Registration Status</h3>
              <div className="space-y-3">
                <StatusBar
                  label="Approved"
                  value={stats.approvedRegistrations}
                  total={stats.totalRegistrations}
                  color="violet"
                />
                <StatusBar
                  label="Pending"
                  value={stats.pendingRegistrations}
                  total={stats.totalRegistrations}
                  color="orange"
                />
                <StatusBar
                  label="Rejected"
                  value={stats.rejectedRegistrations}
                  total={stats.totalRegistrations}
                  color="red"
                />
              </div>
            </div>

            {/* Attendance Status */}
            <div className="card space-y-4">
              <h3 className="font-bold text-white text-sm">Attendance Status</h3>
              <div className="space-y-3">
                <StatusBar
                  label="Attended"
                  value={stats.totalScans}
                  total={stats.approvedRegistrations}
                  color="violet"
                />
                <StatusBar
                  label="No-show"
                  value={stats.approvedRegistrations - stats.totalScans}
                  total={stats.approvedRegistrations}
                  color="red"
                />
              </div>
            </div>
          </div>

          {/* Recent Attendees */}
          <div className="card">
            <h3 className="font-bold text-white mb-4">📋 Recent Attendees</h3>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-white/10">
                    <th className="text-left p-2 text-slate-400">Student</th>
                    <th className="text-left p-2 text-slate-400">Scanned</th>
                    <th className="text-right p-2 text-slate-400">XP</th>
                  </tr>
                </thead>
                <tbody>
                  {scannedUsers.slice(0, 10).map((scan, idx) => {
                    const reg = registrations.find(r => r.id === scan.uid);
                    return (
                      <tr key={idx} className="border-b border-white/5 hover:bg-white/5">
                        <td className="p-2 text-white font-medium">{reg?.studentName || scan.uid}</td>
                        <td className="p-2 text-slate-400 text-xs">
                          {scan.timestamp ? new Date(scan.timestamp.toDate?.()).toLocaleTimeString() : 'N/A'}
                        </td>
                        <td className="p-2 text-right text-violet-400 font-bold">{scan.xpAwarded || 0}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
              {scannedUsers.length === 0 && (
                <div className="text-center p-4 text-slate-500 text-sm">No attendees yet</div>
              )}
            </div>
          </div>
        </div>
      )}

      {!selectedEvent && events.length > 0 && (
        <EmptyState icon="📊" title="Select an Event" message="Choose an event above to view analytics" />
      )}

      {events.length === 0 && (
        <EmptyState icon="📅" title="No Events" message="No events found" />
      )}
    </div>
  );
}

function StatCard({ title, value, icon, color, subtitle }) {
  return (
    <div className={`bg-gradient-to-br ${color} border border-white/10 p-4 rounded-lg`}>
      <div className="flex items-center justify-between mb-2">
        <span className="text-2xl">{icon}</span>
      </div>
      <div className="text-3xl font-bold text-white">{value}</div>
      <div className="text-xs text-slate-400 mt-1">{title}</div>
      {subtitle && <div className="text-xs text-slate-500 mt-1">{subtitle}</div>}
    </div>
  );
}

function StatusBar({ label, value, total, color }) {
  const percentage = total > 0 ? (value / total) * 100 : 0;
  const colorMap = {
    violet: 'bg-violet-500',
    orange: 'bg-orange-500',
    red: 'bg-red-500'
  };

  return (
    <div className="space-y-1">
      <div className="flex justify-between text-xs">
        <span className="text-slate-400">{label}</span>
        <span className="font-bold text-white">{value}</span>
      </div>
      <div className="w-full bg-white/5 rounded-full h-2 overflow-hidden">
        <div
          className={`${colorMap[color]} h-full transition-all`}
          style={{ width: `${percentage}%` }}
        />
      </div>
    </div>
  );
}

export default AttendanceAnalytics;

