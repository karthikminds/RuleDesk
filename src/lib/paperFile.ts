import type { NextRequest } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { openDriveFile } from '@/lib/drive';

/**
 * A paper's PDF bytes (question or answer paper), for the in-site viewer only.
 *
 * - Access: the database function (paper_pdf_file / paper_answer_pdf_file)
 *   returns the Drive file id only when this signed-in visitor may read it.
 * - Only the viewer's own fetch is served (it sends X-RuleDesk-Viewer).
 *   Typing the address into the browser, or linking to it, gets a 404.
 * - The response is octet-stream with no file name, so the browser never
 *   opens it in its own PDF viewer with a download button.
 */
export async function serveViewerPdf(
  request: NextRequest,
  slug: string,
  rpc: 'paper_pdf_file' | 'paper_answer_pdf_file',
) {
  const dest = request.headers.get('sec-fetch-dest');
  if (request.headers.get('x-ruledesk-viewer') !== '1' || (dest && dest !== 'empty')) {
    return new Response('Not found', { status: 404 });
  }

  const supabase = await createClient();
  // Signed-in visitors only (the database function checks this again).
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return new Response('Log in to view this paper', { status: 401 });
  const { data: fileId, error } = await supabase.rpc(rpc, { p_slug: slug });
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
