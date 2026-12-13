"use client";

import Card from "@/src/components/ui/Card/Card";
import AccountGroupIcon from "@iconify-react/mdi/account-group";
import BookOpenOutlineIcon from "@iconify-react/mdi/book-open-outline";
import FileDocumentOutlineIcon from "@iconify-react/mdi/file-document-outline";
import GraduationCapIcon from "@iconify-react/mdi/graduation-cap";
import MapMarkerPathIcon from "@iconify-react/mdi/map-marker-path";

const cards = [
  {
    title: "Meet the researchers",
    description:
      "Discover academic experts, research interests, and university connections.",
    icon: <AccountGroupIcon />,
    intent: "primary" as const,
    cardAction: "View researchers",
    href: "/research?tab=researchers",
  },
  {
    title: "Find where to publish",
    description:
      "Compare journals by research area, access model, metrics, and publication fees.",
    icon: <BookOpenOutlineIcon />,
    intent: "accent" as const,
    cardAction: "Compare publications",
    href: "/research?tab=publications",
  },
  {
    title: "Explore academic papers",
    description:
      "Browse studies in semiconductor design, embedded systems, and applied research.",
    icon: <FileDocumentOutlineIcon />,
    intent: "primary" as const,
    cardAction: "Explore papers",
    href: "/research?tab=papers",
  },
  {
    title: "Follow a study roadmap",
    description:
      "Learn step by step with courses, topics, and shared material from Egyptian engineering faculties.",
    icon: <MapMarkerPathIcon />,
    intent: "accent" as const,
    cardAction: "Explore roadmaps",
    href: "/roadmaps",
  },
  {
    title: "Discover graduation projects",
    description:
      "See student ideas, academic supervisors, and industry-supported projects.",
    icon: <GraduationCapIcon />,
    intent: "primary" as const,
    cardAction: "Browse projects",
    href: "/research?tab=projects",
  },
];

const AcademicEcosystem = () => {
  return (
    <section
      aria-labelledby="academic-ecosystem-heading"
      className="mx-auto flex flex-col w-full max-w-7xl px-5 sm:px-8 py-10 lg:py-16 gap-6"
    >
      <div className="flex flex-col gap-2 max-w-2xl">
        <h2
          id="academic-ecosystem-heading"
          className="font-main font-normal text-primary-200 text-h2-sm capitalize lg:text-h2"
        >
          Explore the academic ecosystem
        </h2>
        <p className="font-main font-normal text-neutral-100 text-base sm:text-lg lg:text-xl">
          Access researchers, papers, study roadmaps, and graduation projects —
          all in one place.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 lg:gap-8 w-full">
        {cards.map((card) => (
          <Card
            key={card.href}
            icon={card.icon}
            align="start"
            intent={card.intent}
            variant="outlined"
            title={card.title}
            description={card.description}
            clickable
            callToAction={card.cardAction}
            href={card.href}
            className="w-full h-full items-start border!"
          />
        ))}
      </div>
    </section>
  );
};

export default AcademicEcosystem;
