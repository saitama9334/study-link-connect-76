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
