import { useEffect } from 'react';
import { useRouter } from 'next/router';
import HomePage from '@/components/HomePage';
import { useAuth } from '@/context/AuthContext';

export default function SignupPage() {
  const router = useRouter();
  const { isAuthenticated } = useAuth();
  useEffect(() => { if (isAuthenticated) router.replace('/'); }, [isAuthenticated, router]);
  return <HomePage initialMode="signup" />;
}
