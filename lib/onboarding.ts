import { z } from "zod";

export const targetTitles = ["RAN Engineer", "NOC Engineer", "Incident Manager", "Major Incident Manager", "Incident Coordinator", "Service Assurance Engineer", "Service Delivery Manager", "Telecom Automation Engineer", "Network Automation Engineer", "Telecom Data Analyst", "BI Analyst", "Technical Support Engineer"] as const;
export const defaultTitles = ["RAN Engineer", "NOC Engineer", "Major Incident Manager", "Service Assurance Engineer", "Telecom Automation Engineer", "Telecom Data Analyst", "Technical Support Engineer"];
export const countryOptions = ["Egypt", "United Arab Emirates", "Saudi Arabia", "Europe", "Remote (Egypt eligible)"] as const;
export const workModes = ["onsite", "hybrid", "remote"] as const;

export const onboardingSchema = z.object({
  titles: z.array(z.enum(targetTitles)).min(1).max(targetTitles.length).transform(items => [...new Set(items)]),
  countries: z.array(z.enum(countryOptions)).min(1).max(countryOptions.length).transform(items => [...new Set(items)]).refine(items => items[0] === "Egypt", "Egypt must be first"),
  modes: z.array(z.enum(workModes)).min(1).max(3).transform(items => [...new Set(items)]),
  contactEmail: z.string().trim().max(320).refine(value => value === "" || z.email().safeParse(value).success),
  signature: z.string().trim().max(2000),
});
