import { useEffect, useState } from 'react';
import Link from 'next/link';
import Layout from '@/components/Layout';
import FlameDivider from '@/components/FlameDivider';
import ActivityCard from '@/components/ActivityCard';
import PublicPollSection from '@/components/PublicPollSection';
import { callHssApi } from '@/lib/hssApi';
import { Activity } from '@/lib/types';

// Shown while the API isn't wired up yet, or if it fails — keeps the
// page usable during early development. Replace by setting
// NEXT_PUBLIC_HSS_API_URL once the Apps Script backend is deployed.
const FALLBACK_ACTIVITIES: Activity[] = [
  { 'Activity ID': 'ACT001', 'Activity Name': 'Khel', Description: 'Traditional games building teamwork and agility', Category: 'Physical', 'Image/Thumbnail URL': '', 'Repository Link': '', 'Display Order': 1, 'Active Status': 'Active' },
  { 'Activity ID': 'ACT002', 'Activity Name': 'Baudhik', Description: 'Value-based discussions and storytelling sessions', Category: 'Intellectual', 'Image/Thumbnail URL': '', 'Repository Link': '', 'Display Order': 2, 'Active Status': 'Active' },
  { 'Activity ID': 'ACT003', 'Activity Name': 'Yoga', Description: 'Group yoga and stretching for all ages', Category: 'Physical', 'Image/Thumbnail URL': '', 'Repository Link': '', 'Display Order': 3, 'Active Status': 'Active' },
  { 'Activity ID': 'ACT004', 'Activity Name': 'Geet', Description: 'Community singing of patriotic and devotional songs', Category: 'Cultural', 'Image/Thumbnail URL': '', 'Repository Link': '', 'Display Order': 4, 'Active Status': 'Active' },
];

export default function HomePage() {
  const [activities, setActivities] = useState<Activity[]>(FALLBACK_ACTIVITIES);

  useEffect(() => {
    callHssApi<Activity[]>('getActivities')
      .then((data) => data.length && setActivities(data))
      .catch(() => {
        /* keep fallback activities */
      });
  }, []);

  return (
    <Layout>
      <section className="relative overflow-hidden">
        <div aria-hidden="true" className="pointer-events-none absolute -right-24 -top-24 h-80 w-80 rounded-full bg-marigold/25 blur-3xl" />
        <div aria-hidden="true" className="pointer-events-none absolute -left-24 top-32 h-72 w-72 rounded-full bg-ink/10 blur-3xl" />
        <div className="relative mx-auto w-full max-w-6xl px-4 pb-14 pt-14 text-center sm:px-6 sm:pb-20 sm:pt-24">
          <p className="mx-auto inline-flex items-center gap-2 rounded-full border border-marigold/40 bg-marigold-light px-4 py-1.5 text-xs font-semibold uppercase tracking-widest text-marigold-dark">
            Hindu Swayamsevak Sangh
          </p>
          <h1 className="mx-auto mt-6 max-w-3xl text-4xl font-extrabold leading-tight text-ink sm:text-5xl lg:text-6xl">
            Our Shakha, Our Extended Family,{' '}
            <span className="bg-gradient-to-r from-marigold-dark to-vermilion bg-clip-text text-transparent">Across Denmark.</span>
          </h1>
          <p className="mx-auto mt-5 max-w-xl text-lg text-ink-light">
            Find your Shakha, confirm attendance for your family in seconds, and explore
            the activities that bring the community together.
          </p>
          <div className="my-8 flex justify-center">
            <FlameDivider />
          </div>
          <div className="flex flex-col items-stretch justify-center gap-3 sm:flex-row sm:items-center">
            <Link href="/my-shakha" className="btn-primary px-8">
              My Shakha
            </Link>
            <Link href="/find-shakha" className="btn-secondary px-8">
              Find a Shakha
            </Link>
          </div>
        </div>
      </section>

      <PublicPollSection />

      <section className="mx-auto w-full max-w-6xl px-4 py-12 sm:px-6">
        <h2 className="mb-6 text-2xl font-bold text-ink sm:text-3xl">What happens at Shakha</h2>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {activities.map((a) => (
            <ActivityCard key={a['Activity ID']} activity={a} />
          ))}
        </div>
      </section>
    </Layout>
  );
}
