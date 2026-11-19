import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';

function EnrollmentChart({ data }) {
  return (
    <ResponsiveContainer width="100%" height="100%">
      <AreaChart data={data} margin={{ top: 12, right: 8, left: -18, bottom: 0 }}>
        <defs><linearGradient id="enrollmentFill" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#7763e8" stopOpacity={0.2} /><stop offset="95%" stopColor="#7763e8" stopOpacity={0.01} /></linearGradient></defs>
        <CartesianGrid stroke="#edf0f6" vertical={false} />
        <XAxis dataKey="label" axisLine={false} tickLine={false} tick={{ fill: '#9299aa', fontSize: 11 }} dy={10} />
        <YAxis axisLine={false} tickLine={false} tick={{ fill: '#9299aa', fontSize: 11 }} />
        <Tooltip contentStyle={{ border: '1px solid #edf0f6', borderRadius: 10, boxShadow: '0 8px 24px rgba(32, 42, 70, .1)' }} />
        <Area type="monotone" dataKey="enrollments" name="Enrollments" stroke="#7661e8" strokeWidth={2.5} fill="url(#enrollmentFill)" activeDot={{ r: 5, fill: '#7661e8', stroke: '#fff', strokeWidth: 2 }} />
      </AreaChart>
    </ResponsiveContainer>
  );
}

export default EnrollmentChart;
