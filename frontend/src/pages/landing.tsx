import { useEffect } from 'react';
import { useRouter } from 'next/router';

// The home page now lives at "/" (it shows the dashboard once signed in)
export default function LandingRedirect() {
  const router = useRouter();
  useEffect(() => { router.replace('/'); }, [router]);
  return null;
}
