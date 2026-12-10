import type { NextRequest } from 'next/server';
import { serveViewerPdf } from '@/lib/paperFile';

/** The answer / solution paper's bytes, for the in-site viewer only (see serveViewerPdf). */
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ slug: string }> },
) {
  const { slug } = await params;
  return serveViewerPdf(request, slug, 'paper_answer_pdf_file');
}
