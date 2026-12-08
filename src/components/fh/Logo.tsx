export function Logo({ className = "h-10 w-10" }: { className?: string }) {
  return <img src="/logo.png" alt="FullHouse logo" className={`${className} rounded-xl object-cover`} />;
}
