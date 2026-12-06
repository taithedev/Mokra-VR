import Link from 'next/link';
import { developerUser } from '@/lib/developer';
import Portal from './Portal';
import styles from './portal.module.css';

export const dynamic = 'force-dynamic';
export const metadata = {title:'Developer',robots:{index:false,follow:false}};

export default async function Developer() {
  let user;
  try { user = await developerUser(); } catch {
    return <main className={styles.shell}><section className={styles.gate}><h1>Service unavailable</h1><p>Developer accounts could not be loaded.</p><Link href="/">Return to Mokra</Link></section></main>;
  }
  if (!user) return <main className={styles.shell}><section className={styles.gate}><span className={styles.eyebrow}>MOKRA / PRIVATE ACCESS</span><h1>Developer access</h1><p>Sign in with a Mokra account approved by the owner.</p><Link href="/account">Go to account →</Link><Link href="/">Return to Mokra</Link></section></main>;
  return <Portal />;
}
