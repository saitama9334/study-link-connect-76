export const SUBJECTS = [
  "Mathematics", "Physics", "Chemistry", "Biology", "Computer Science",
  "Economics", "Business", "Psychology", "History", "Literature",
  "Philosophy", "Engineering", "Medicine", "Law", "Languages",
  "Art & Design", "Music", "Statistics", "Data Science", "Machine Learning",
] as const;

export const LEARNING_GOALS = [
  "Pass exams", "Master fundamentals", "Build a project",
  "Career transition", "Standardized tests (SAT/GRE/MCAT)",
  "Daily practice", "Research", "Certification prep",
] as const;

export const AVAILABILITY = [
  "Weekday mornings", "Weekday afternoons", "Weekday evenings",
  "Weekend mornings", "Weekend afternoons", "Weekend evenings",
] as const;

export const SKILL_LEVELS = [
  { value: "beginner", label: "Beginner", desc: "Just getting started" },
  { value: "intermediate", label: "Intermediate", desc: "Comfortable with basics" },
  { value: "advanced", label: "Advanced", desc: "Looking to go deeper" },
] as const;
