import { PortfolioRagEngine } from "./portfolioRag.js";
import {
  PRITIKA_IDENTITY_ANCHOR,
  pritikaKnowledgeBase,
} from "../knowledge/pritikaKnowledge.js";

export const pritikaRagIndex = new PortfolioRagEngine({
  ownerName: "Pritika Kumari",
  identityAnchor: PRITIKA_IDENTITY_ANCHOR,
  chunks: pritikaKnowledgeBase,
  categoryPatterns: [
    {
      category: "profile",
      pattern:
        /\b(who|about|bio|contact|email|phone|linkedin|location|noida|pritika|hire|resume|languages?)\b/i,
    },
    {
      category: "skills",
      pattern:
        /\b(skill|skills|expertise|tools|hrms|zoho|payroll|excel|power\s?bi|sql|python|onboarding|exit|compliance|recruitment|sap|workday|keka|slack|naukri)\b/i,
    },
    {
      category: "experience",
      pattern:
        /\b(experience|work|job|career|sengar|hirezy|intern|internship|executive|associate|timeline)\b/i,
    },
    {
      category: "projects",
      pattern:
        /\b(project|projects|dashboard|analysis|analytics|attrition|workforce|reporting)\b/i,
    },
    {
      category: "certificates",
      pattern:
        /\b(education|mba|ba|economics|degree|mangalmay|aktu|ddu|cert|certificate|certificates|certification|udemy|tds|labour)\b/i,
    },
  ],
});
