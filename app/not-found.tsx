import Link from "next/link";

export default function NotFound() {
  return (
    <main className="wrap" style={{ maxWidth: 560 }}>
      <h1>That page isn&apos;t here</h1>
      <p>It may have moved, or the link may be wrong.</p>
      <Link href="/map" className="btn">Open the map</Link>
    </main>
  );
}
