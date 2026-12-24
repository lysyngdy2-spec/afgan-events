'use client';
import { startTransition } from 'react';
import { useRouter } from 'next/navigation';
import ErrorScreen from '@/components/ErrorScreen';

// The tab bar stays; only the screen itself is replaced.
export default function AppError({ error, reset }) {
  const router = useRouter();
  return <ErrorScreen error={error} retry={() => startTransition(() => { router.refresh(); reset(); })} />;
}
