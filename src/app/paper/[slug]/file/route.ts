import type { NextRequest } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { openDriveFile } from '@/lib/drive';

/**
 * The question paper's bytes, for the in-site viewer only.
 *
 * - Access follows the paper page: paper_pdf_file() returns the Drive file id
 *   only when this visitor may read the paper.
 * - Only the viewer's own fetch is served (it sends X-RuleDesk-Viewer).
 *   Typing this address into the browser, or linking to it, gets a 404, so
 *   there is no download URL to hand around.
 * - The response is not a PDF to the browser (octet-stream, no file name), so
 *   it never opens in the browser's own PDF viewer with its download button.
 */
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ slug: string }> },
) {
  const dest = request.headers.get('sec-fetch-dest');
  if (request.headers.get('x-ruledesk-viewer') !== '1' || (dest && dest !== 'empty')) {
    return new Response('Not found', { status: 404 });
  }

  const { slug } = await params;
  const supabase = await createClient();
  // Signed-in visitors only (paper_pdf_file checks this again in the database).
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return new Response('Log in to view this paper', { status: 401 });
  const { data: fileId, error } = await supabase.rpc('paper_pdf_file', { p_slug: slug });
  if (error || typeof fileId !== 'string' || !fileId) {
    return new Response('Not available', { status: 403 });
  }

  let drive: Response | null = null;
  try {
    drive = await openDriveFile(fileId);
  } catch (e) {
    console.error('Drive read failed', e);
  }
  if (!drive) return new Response('Paper file unavailable', { status: 503 });

  const headers = new Headers({
    'Content-Type': 'application/octet-stream',
    'Cache-Control': 'private, no-store',
    'X-Content-Type-Options': 'nosniff',
    'X-Robots-Tag': 'noindex',
  });
  // For the viewer's progress bar only. Not Content-Length: the body may be
  // re-encoded on the way, and a wrong length breaks the response.
  const length = drive.headers.get('content-length');
  if (length) headers.set('X-File-Size', length);
  return new Response(drive.body, { status: 200, headers });
}
