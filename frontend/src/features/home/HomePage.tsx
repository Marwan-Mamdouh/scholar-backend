import { getHubStats } from "@/src/components/hub";
import AcademicEcosystem from "./AcademicEcosystem";
import GrowthInsights from "./GrowthInsights";
import HeroSection from "./Hero";
import { homeStats } from "./homeStats";
import Industry from "./Industry";

export default async function HomePage() {
  const stats = await getHubStats();

  return (
    <main className="overflow-hidden flex flex-col gap-2.5 last:gap-0">
      <HeroSection />
      <GrowthInsights stats={homeStats(stats)} />
      <Industry />
      <AcademicEcosystem />
    </main>
  );
}
