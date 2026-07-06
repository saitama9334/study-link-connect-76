import { createFileRoute } from "@tanstack/react-router";
import { Navbar } from "@/components/landing/Navbar";
import { Hero } from "@/components/landing/Hero";
import { Features } from "@/components/landing/Features";
import { HowItWorks } from "@/components/landing/HowItWorks";
import { Testimonials } from "@/components/landing/Testimonials";
import { CTA } from "@/components/landing/CTA";
import { Footer } from "@/components/landing/Footer";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "StudyLink — Find Your Study Partner. Achieve More Together." },
      { name: "description", content: "Connect with students who share your goals, subjects, and learning interests. Smart matching, resource library, messaging, and progress tracking." },
      { property: "og:title", content: "StudyLink — Find. Connect. Learn Together." },
      { property: "og:description", content: "The platform for serious learners to find compatible study partners and achieve academic goals together." },
      { property: "og:type", content: "website" },
      { property: "og:url", content: "/" },
    ],
    links: [{ rel: "canonical", href: "/" }],
    scripts: [
      {
        type: "application/ld+json",
        children: JSON.stringify({
          "@context": "https://schema.org",
          "@type": "WebSite",
          name: "StudyLink",
          url: "/",
          potentialAction: {
            "@type": "SearchAction",
            target: "/discover?q={search_term_string}",
            "query-input": "required name=search_term_string",
          },
        }),
      },
      {
        type: "application/ld+json",
        children: JSON.stringify({
          "@context": "https://schema.org",
          "@type": "Organization",
          name: "StudyLink",
          url: "/",
          logo: "/favicon.ico",
          description: "StudyLink connects students with compatible study partners through smart matching, a shared resource library, messaging, and progress tracking.",
        }),
      },
    ],
  }),
  component: Landing,
});

function Landing() {
  return (
    <div className="min-h-screen bg-background">
      <Navbar />
      <main>
        <Hero />
        <Features />
        <HowItWorks />
        <Testimonials />
        <CTA />
      </main>
      <Footer />
    </div>
  );
}
