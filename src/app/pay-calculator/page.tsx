import Link from 'next/link';
import PayCalculator from '@/components/PayCalculator';
import { readParams } from '@/lib/payCalc';

export const metadata = {
  title: '8th Pay Commission salary calculator',
  description:
    'Estimate your central government pay in hand now (7th CPC, DA 63%) and after the 8th Pay Commission: basic pay, DA, HRA, TA, NPS, CGHS and income tax. Free, no sign-in, with a link you can share.',
  alternates: { canonical: '/pay-calculator' },
};

export default async function PayCalculatorPage({
  searchParams,
}: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const initial = readParams(await searchParams);

  return (
    <>
      <div className="border-b border-line bg-gradient-to-b from-brand-soft to-bg">
        <div className="mx-auto max-w-6xl px-4 pt-5 pb-6">
          <nav className="text-sm text-muted flex gap-2" aria-label="Breadcrumb">
            <Link href="/" className="hover:text-brand">Home</Link><span aria-hidden>›</span>
            <span className="text-brand">Pay calculator</span>
          </nav>
          <h1 className="mt-3 text-2xl sm:text-3xl">8th Pay Commission salary calculator</h1>
          <p className="text-muted mt-2 max-w-2xl">
            See your pay in hand today under the 7th CPC rules, and an estimate of what it could be
            after the 8th Pay Commission. Pick your level and city; results update as you go, and the
            share link keeps your choices.
          </p>
        </div>
      </div>

      <PayCalculator initial={initial} />
    </>
  );
}
