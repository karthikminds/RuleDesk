import { notFound, redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import LoadFiles from './LoadFiles';

/** Temporary (Dec 31 2026): admin-only upload of prepared question rows into a
 *  locked staging table. Nothing here reaches students. Removed after the load. */
export const metadata = { title: 'Load papers', robots: { index: false, follow: false } };
export const dynamic = 'force-dynamic';

export default async function LoadPage() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect('/login?next=/admin/load');
  const { data: isAdmin } = await supabase.rpc('is_admin');
  if (isAdmin !== true) notFound();
  return (
    <div className="mx-auto max-w-3xl px-4 py-10">
      <h1 className="text-2xl font-bold">Load papers</h1>
      <p className="text-muted mt-2 text-sm">
        Choose a prepared .txt file. Its rows go to a holding table that only the database can read;
        students see nothing until the rows are checked and published.
      </p>
      <LoadFiles />
    </div>
  );
}
