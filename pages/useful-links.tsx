import Layout from '@/components/Layout';
import UsefulLinks from '@/components/UsefulLinks';

export default function UsefulLinksPage() {
  return (
    <Layout>
      <section className="mx-auto w-full max-w-5xl px-4 py-10 sm:px-6 sm:py-14">
        <p className="mb-2 font-mono text-xs uppercase tracking-widest text-marigold-dark">Resources</p>
        <h1 className="font-display text-3xl font-semibold text-ink sm:text-4xl">Useful Links</h1>
        <p className="mt-2 mb-8 max-w-xl text-ink-light">Handy websites, forms and documents for the community, all in one place.</p>
        <UsefulLinks />
      </section>
    </Layout>
  );
}
