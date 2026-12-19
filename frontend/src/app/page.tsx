import { HomePage } from "@/src/features/home";

// Counts change slowly; refresh at most every five minutes, matching /api/stats.
export const revalidate = 300;

export default function Home() {
  return <HomePage />;
}
