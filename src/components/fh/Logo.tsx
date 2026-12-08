import logo from "@/assets/fullhouse-logo.png.asset.json";

export function Logo({ className = "h-10 w-10" }: { className?: string }) {
  return <img src={logo.url} alt="FullHouse logo" className={`${className} rounded-xl object-cover`} />;
}
