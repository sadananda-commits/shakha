import { Activity } from '@/lib/types';

export default function ActivityCard({ activity }: { activity: Activity }) {
  return (
    <div className="group flex h-full flex-col gap-2 rounded-card border border-ink/10 bg-paper-raised p-5 shadow-soft transition-all hover:-translate-y-0.5 hover:border-marigold hover:shadow-md motion-reduce:transform-none">
      <span className="inline-flex w-fit rounded-full bg-marigold/15 px-2.5 py-0.5 text-xs font-semibold uppercase tracking-wide text-marigold-dark">
        {activity.Category}
      </span>
      <h3 className="text-lg font-bold text-ink">{activity['Activity Name']}</h3>
      <p className="text-sm leading-relaxed text-ink-light">{activity.Description}</p>
    </div>
  );
}
