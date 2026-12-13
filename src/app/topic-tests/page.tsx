import { redirect } from 'next/navigation';

// Topic-wise tests now sit on the Topics & concepts page, with chapter practice and concept search.
export default function TopicTestsPage() {
  redirect('/concepts#topic-tests');
}
