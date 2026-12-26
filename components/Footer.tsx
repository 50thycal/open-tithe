import Link from "next/link";

export default function Footer() {
  return (
    <footer className="foot small">
      <Link href="/about">How it works</Link>
      <Link href="/agents">Point your AI</Link>
      <Link href="/submit">Submit a report</Link>
      <Link href="/ideas">Suggest an improvement</Link>
      <Link href="/terms">Terms</Link>
      <Link href="/privacy">Privacy</Link>
    </footer>
  );
}
