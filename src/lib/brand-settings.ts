/** Shared customer-facing brand identity. Keep logo/contact values configurable. */
export const brandSettings = {
  name: "REPHON 24X7",
  mark: "R",
  tagline: "Door-to-door phone repair",
  description: "REPHON 24X7 collects your phone, repairs it at our workshop, and returns it to your door.",
  supportPhone: "+91 93153 34243",
  supportEmail: "",
  whatsappPhone: "919315334243",
  logoUrl: "",
} as const;

export function brandGreeting(message: string) {
  return `Hi ${brandSettings.name}, ${message}`;
}
