import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis, type TooltipContentProps } from 'recharts';
import { useFormats } from '@/lib/client/useFormats';
import type { Budget } from '@/lib/domain/budget';

const TEXT = { fontSize: 12, fill: 'var(--text-muted)' };

/** The cost of each day. The page has the same amounts in a table. */
export function BudgetChart({ days, currency }: { days: Budget['days']; currency: string }) {
  const { formatAxisMoney, formatDate } = useFormats();
  const most = Math.max(...days.map(({ totalMinor }) => totalMinor));
  return (
    <ResponsiveContainer width="100%" height="100%">
      <BarChart data={days} margin={{ top: 8, right: 0, bottom: 0, left: 0 }} barCategoryGap={days.length > 60 ? 0 : 2} accessibilityLayer={false}>
        <CartesianGrid vertical={false} stroke="var(--border-subtle)" />
        <XAxis
          dataKey="date"
          tickFormatter={(date: string) => formatDate(date, 'short')}
          tick={TEXT}
          tickLine={false}
          axisLine={{ stroke: 'var(--border)' }}
          minTickGap={16}
        />
        <YAxis
          width="auto"
          tickFormatter={(minor: number) => formatAxisMoney(minor, currency, most)}
          tick={TEXT}
          tickLine={false}
          axisLine={false}
          tickCount={5}
        />
        <Tooltip
          cursor={{ fill: 'var(--ivory-dim)' }}
          isAnimationActive={false}
          content={(props) => <DayCost {...props} currency={currency} />}
        />
        <Bar dataKey="totalMinor" fill="var(--terracotta)" maxBarSize={24} radius={[4, 4, 0, 0]} isAnimationActive={false} />
      </BarChart>
    </ResponsiveContainer>
  );
}

function DayCost({ active, payload, currency }: Pick<TooltipContentProps, 'active' | 'payload'> & { currency: string }) {
  const { formatDate, formatMoney } = useFormats();
  const day = payload?.[0]?.payload as Budget['days'][number] | undefined;
  if (!active || !day) return null;
  return (
    <div className="px-3 py-2 rounded-xl text-sm shadow-md bg-white border border-[var(--border)]">
      <p className="text-xs text-[var(--text-muted)]">{formatDate(day.date, 'day')}</p>
      <p className="font-semibold text-[var(--deep-forest)]">{formatMoney(day.totalMinor, currency)}</p>
    </div>
  );
}
